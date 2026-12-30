"""Plan model jobs and assemble private, reviewable Talesaurus batches."""

import argparse
import hashlib
import json
import os
import re
import subprocess
import tempfile
import wave
from pathlib import Path

from assets.review import uri
from assets.store import DEFAULT, ROOT
from assets.wordlist import load_selection, select_for_plan
from learn.k100.build import render
from supabase.catalog import unpack

from .jobs import candidates, read, requests, validate, write
from .level import LEVELS, level_directory, wordlist

BASE = ROOT / ".private/generation"


def batch_path(name):
    if not re.fullmatch(r"[a-z][a-z0-9-]{0,47}", name):
        raise ValueError("Use a short lowercase batch name with digits and hyphens")
    folder = BASE / name
    if folder.resolve().parent != BASE.resolve():
        raise ValueError("Batch outside private generation folder")
    return folder


def prepare(folder, rows, check_inventory=False, *, level=None):
    # Only new batches pass through selection. Existing sheet coordinates and
    # narration timestamps must stay bound to their original manifest.
    if check_inventory and level not in (None, "K"):
        raise ValueError("The local stretch inventory check is specific to Kindergarten")
    path = level_directory(folder.parent, level or "K") / "selection.json"
    selection = load_selection(path)
    if level and not selection:
        raise ValueError(f"Build the word list for level {level} before planning")
    entries = select_for_plan(rows, selection)
    if level and any(item["id"] not in selection for item in entries):
        raise ValueError(f"Batch contains a sense outside level {level}")
    omitted = [item for item in entries if item["status"] != "keep"]
    if len(omitted) == len(rows):
        raise ValueError("No standalone targets after word list review")
    fields = {"baseWord", "baseId", "distinctMeaning", "excludeReason",
              "usage", "needsContext", "id", "inventory", "reviewLink", "nounNumber", "pluralForms", "irregularForm"}
    kept = [(row, item) for row, item in zip(rows, entries, strict=True)
            if item["status"] == "keep"]
    briefs = []
    for row, item in kept:
        brief = {k: v for k, v in row.items() if k not in fields}
        for field in ("contextPhrase", "wordBreaks"):
            if field in item and brief.setdefault(field, item[field]) != item[field]:
                raise ValueError(f"Check {field} against the level for {item['id']}")
        briefs.append(brief)
    cards = validate(briefs)
    for card, (_, item) in zip(cards, kept, strict=True):
        if card["id"] != item["id"]:
            raise ValueError(f"Use the matching senseNumber for {item['id']}")
    if check_inventory:
        eligible = set(candidates(DEFAULT))
        missing = {
            selection.get(item["id"], {}).get("inventory", item["word"]).lower()
            for _, item in kept
        } - eligible
        if missing:
            raise ValueError(f"Ineligible or previously selected words: {sorted(missing)}")
    tasks = list(requests(cards))
    folder.mkdir(mode=0o700, parents=True, exist_ok=False)
    (folder / "paint").mkdir()
    (folder / "audio").mkdir()
    if omitted:
        write(folder / "omitted.json", omitted)
    write(folder / "manifest.json", {"cards": cards, "jobs": tasks})
    for task in tasks:
        name, req = task["name"], task["request"]
        if task["kind"] == "sheet":
            (folder / "paint" / (name + ".txt")).write_text(req["prompt"])
        else:
            write(folder / "audio" / (name + ".json"), req)
    return len(tasks)


def source(folder, task):
    image = task["kind"] == "sheet"
    return folder / ("paint" if image else "audio") / (task["name"] + (".png" if image else ".wav"))


def manifest(folder):
    data = read(folder / "manifest.json")
    # The ID-to-time mapping is positional. Guard against stale or edited job files.
    cards = validate(
        [{k: v for k, v in c.items() if k not in ("id", "duration")} for c in data["cards"]],
        legacy=True,
    )
    if cards != data["cards"] or list(requests(cards)) != data["jobs"]:
        raise ValueError("Batch plan changed. Prepare a new revision.")
    for task in data["jobs"]:
        p = source(folder, task)
        if task["kind"] == "sheet":
            task["request"]["prompt"] = p.with_suffix(".txt").read_text()
            if not task["request"]["prompt"].strip():
                raise ValueError(f"Empty prompt for {task['name']}")
            continue
        # Preserve the actual timing and delivery brief of an existing take.
        req = read(p.with_suffix(".json"))
        lines = req["transcript"]
        if [line["text"] for line in lines] != [
            line["text"] for line in task["request"]["transcript"]
        ]:
            raise ValueError(f"Transcript differs from plan for {task['name']}")
        previous = 0
        for line in lines:
            if not previous <= line["start"] < line["end"] <= req["seconds"] <= 180:
                raise ValueError(f"Check transcript times for {task['name']}")
            previous = line["end"]
        task["request"] = req
    return data


def job_state(folder, job):
    path = source(folder, job)
    if path.is_file():
        return "present"
    if path.with_suffix(".claimed").exists() or path.with_suffix(".dat").exists():
        return "check receipt"
    return "missing"


def claim(folder, kind):
    """Reserve the next unsubmitted local job before a model call."""
    for job in manifest(folder)["jobs"]:
        if job["kind"] != kind or job_state(folder, job) != "missing":
            continue
        target = source(folder, job)
        try:
            with target.with_suffix(".claimed").open("x") as receipt:
                print(json.dumps(job, ensure_ascii=False), file=receipt)
        except FileExistsError:
            continue
        return {**job, "save_as": str(target)}
    return None


def recordings(folder, out, data, model, silent):
    jobs = data["jobs"]
    from .audio import recognizer, split

    if silent - {j["name"] for j in jobs if j["kind"] == "gloss"}:
        raise ValueError("Only named definition jobs can be text-only")
    path = folder / "takes.json"
    overrides = read(path) if path.exists() else {}
    audio_jobs = [j for j in jobs if j["kind"] != "sheet" and j["name"] not in silent]
    keys = {f"{j['name']}/{sid}" for j in audio_jobs for sid in j["ids"]}
    if not isinstance(overrides, dict) or overrides.keys() - keys:
        raise ValueError("Unknown replacement recording")
    hear = recognizer(model) if model else None
    clips = []
    for job in audio_jobs:
        clips.extend(split(job, folder / "audio", out, overrides, hear))
    ipa = {card["id"]: card["ipa"] for card in data["cards"]}
    for clip in clips:
        clip["ipa"] = ipa[clip["id"]]
    write(out / "clips.json", clips)
    return {(c["id"], c["kind"]): c for c in clips}


def assemble(folder, data, out, clips):
    from .sheets import inspect, webp

    images, plan, deck, items, review = {}, {}, [], [], []
    cards = {c["id"]: c for c in data["cards"]}
    for job in data["jobs"]:
        if job["kind"] != "sheet":
            continue
        path = source(folder, job)
        sheet = folder.name + "-" + job["name"]
        blob = webp(path)
        (out / (sheet + ".webp")).write_bytes(blob)
        images[sheet] = uri("image/webp", blob)
        grid = inspect(path, len(job["ids"]))
        for sid, (boxes, flags) in zip(job["ids"], grid, strict=True):
            card = cards[sid]
            picture = webp(path, boxes[card["poster"]])
            (out / (sid + ".webp")).write_bytes(picture)
            plan[sid] = [
                folder.name + "-" + sid,
                card["duration"],
                card["alt"],
                sheet,
                card["action"],
                boxes,
            ]
            entry = {k: card[k] for k in ("id", "word", "ipa", "alt")}
            entry.update(meaning=card["gloss"], src=uri("image/webp", picture))
            if "wordBreaks" in card:
                entry["wordBreaks"] = card["wordBreaks"]
            else:
                flags.append("legacy card: check dictionary divisions")
            for kind, field in (("word", "voice"), ("gloss", "meaningVoice")):
                take = clips.get((sid, kind))
                if take is None:
                    if kind == "word":
                        raise ValueError(f"Missing pronunciation for {sid}")
                    flags.append("text-only definition")
                    continue
                entry[field] = uri("audio/mpeg", (out / take["file"]).read_bytes())
                flags.extend(f"{kind}: {flag}" for flag in take["flags"])
            context = {"contextPhrase": card["contextPhrase"]} if "contextPhrase" in card else {}
            entry.update(context)
            deck.append(entry)
            items.append(
                {
                    **context,
                    "sense_id": sid,
                    "spelling": card["word"],
                    "wordBreaks": card.get("wordBreaks"),
                    "ipa": card["ipa"],
                    "gloss": card["gloss"],
                    "illustration": entry["src"],
                    "word_audio": entry["voice"],
                    "gloss_audio": entry.get("meaningVoice"),
                }
            )
            review.append({
                "id": sid, "ipa": card["ipa"], "wordBreaks": card.get("wordBreaks"),
                **context, "contextReview": "pending",
                "divisionReview": "pending", "flags": flags, "decision": "pending",
            })
    write(out / "review.json", review)
    write(out / "plan.json", plan)
    write(out / "deck.json", {"deck": deck})
    write(out / "metadata.json", unpack({"deck": deck}, allow_text_only=True)[0])
    page = render(items, plan, images, sequences_only=True)
    (out / "review.html").write_text(page, encoding="utf-8")
    return sum(bool(c["flags"]) for c in review)


def build(folder, model=None, silent=(), audio_only=False):
    data = manifest(folder)
    jobs = data["jobs"]
    silent = set(silent)
    sources = [
        source(folder, j)
        for j in jobs
        if j["name"] not in silent and not (audio_only and j["kind"] == "sheet")
    ]
    missing = [p.name for p in sources if not p.is_file()]
    if missing:
        raise ValueError("Missing inputs: " + ", ".join(missing))
    # Publish a complete revision only after every selected input passes.
    with tempfile.TemporaryDirectory(dir=folder) as temp:
        out = Path(temp)
        clips = recordings(folder, out, data, model, silent)
        flags = (
            sum(bool(c["flags"]) for c in clips.values())
            if audio_only
            else assemble(folder, data, out, clips)
        )
        inputs = sources + [folder / "manifest.json"]
        inputs.extend(
            path.with_suffix(".txt" if path.suffix == ".png" else ".json") for path in sources
        )
        if (folder / "takes.json").exists():
            inputs.append(folder / "takes.json")
            inputs.extend(folder / "audio" / clip["master"] for clip in clips.values())
        hashes = {
            str(p.relative_to(folder)): hashlib.sha256(p.read_bytes()).hexdigest()
            for p in set(inputs)
        }
        write(
            out / "report.json",
            {
                "clips": len(clips),
                "flagged": flags,
                "asr": bool(model),
                "text_only": sorted(silent),
                "inputs": hashes,
                "decision": "pending",
            },
        )
        target = folder / ("audio-review-" if audio_only else "review-")
        result = target.with_name(target.name + out.name)
        out.rename(result)
    return result


def main():
    os.umask(0o077)
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("candidates", help="List unused stretch words from the local K inventory")
    words = commands.add_parser("wordlist", help="Group a complete level before assigning batches")
    words.add_argument("input", type=Path)
    words.add_argument("--level", type=str.upper, choices=LEVELS, default="K")
    words.add_argument("--check", action="store_true", help="Compare without replacing the list")
    plan = commands.add_parser(
        "plan", help="Create ImageGen and Sound jobs in a fresh private directory"
    )
    plan.add_argument("name")
    plan.add_argument("input", type=Path)
    plan.add_argument("--check-inventory", action="store_true")
    plan.add_argument("--level", type=str.upper, choices=LEVELS,
                      help="Only admit senses from this level's word list")
    status = commands.add_parser("status", help="List supplied and missing master files")
    status.add_argument("name")
    reserve = commands.add_parser(
        "claim", help="Reserve one model job and print its request as JSON"
    )
    reserve.add_argument("name")
    reserve.add_argument("kind", choices=("sheet", "word", "gloss"))
    for name in ("split", "build"):
        command = commands.add_parser(
            name,
            help="Check audio only" if name == "split" else "Build a new local review revision",
        )
        command.add_argument("name")
        command.add_argument("--asr", type=Path, metavar="LOCAL_MODEL")
        command.add_argument("--text-only", nargs="+", default=[], metavar="GLOSS_JOB")
    args = parser.parse_args()
    if args.command == "wordlist":
        output = level_directory(BASE, args.level)
        counts = wordlist(read(args.input), output, level=args.level, check=args.check)
        print(json.dumps(counts))
        return
    if args.command == "candidates":
        print("\n".join(candidates(DEFAULT)))
        return
    folder = batch_path(args.name)
    if args.command == "plan":
        if folder.exists():
            parser.error(
                f"Batch exists. Resume with python -m assets.generation status {args.name}"
            )
        count = prepare(folder, read(args.input), args.check_inventory, level=args.level)
        if (folder / "omitted.json").exists():
            print(f"Filtered {len(read(folder / 'omitted.json'))} entries. See omitted.json")
        print(f"{count} jobs in {folder}")
    elif args.command == "claim":
        print(json.dumps(claim(folder, args.kind), ensure_ascii=False))
    elif args.command == "status":
        for job in manifest(folder)["jobs"]:
            p = source(folder, job)
            print(job_state(folder, job), p.relative_to(folder))
    else:
        result = build(folder, args.asr, args.text_only, args.command == "split")
        report = read(result / "report.json")
        print(
            f"{result}: {report['clips']} clips, {report['flagged']} flagged. Human review pending."
        )


if __name__ == "__main__":
    try:
        main()
    except (ValueError, OSError, wave.Error, subprocess.CalledProcessError) as exc:
        raise SystemExit(str(exc)) from exc
