"""Add reviewed words to one grade of the live deck: pictures, sounds, animation sheets and their plans.

Nothing here touches the database. The words appear only after append_words.sql runs, so upload first.
Every folder this reads or writes is private.
"""
import argparse
import base64
import hashlib
import hmac
import json
import os
from pathlib import Path
import subprocess
import time
from concurrent.futures import ThreadPoolExecutor
from http.client import HTTPException
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from assets.context import validate_phrase
from assets.division import validate_breaks
from assets.store import SENSE_ID
from media.publish import BUCKET

FILMS = ("film", "loop")
WORKER = "https://talesaurus-media.rxie25.workers.dev/"
PACE = 300 / 1100
MIME = {"webp": "image/webp", "mp3": "audio/mpeg", "json": "application/json"}


def is_media(data, kind):
    if kind == "webp":
        return data[:4] == b"RIFF" and data[8:12] == b"WEBP"
    return data[:3] == b"ID3" or data[:1] == b"\xff"


def motion(grade):
    """The sheet index and the animation plans of one grade."""
    return f"motion/{grade}/v1.json", f"motion/{grade}/plan-v1.json"


def prepare(cards, root, index, held=(), grade="K"):
    """Check every word and give each file its content address. Returns the pack, files, index and plan."""
    files, plan, index = {}, {}, dict(index)
    pack = {"cards": [], "assets": []}

    def add(name, kind):
        path = (root / name).resolve()
        if not path.is_relative_to(root.resolve()):
            raise ValueError(f"{name} is outside the batch folder")
        data = path.read_bytes()
        if not is_media(data, kind):
            raise ValueError(f"{name} is not {kind}")
        digest = hashlib.sha256(data).hexdigest()
        key = f"media/{grade}/{digest}.{kind}"
        files[key] = str(path)
        return {"path": key, "sha256": digest, "bytes": len(data), "mime": MIME[kind]}

    seen = set()
    for card in cards:
        sid, word = card["key"], card["spelling"]
        if sid in held:
            continue
        if not SENSE_ID.fullmatch(sid) or sid in seen or word in seen:
            raise ValueError(f"Invalid or repeated word {sid}")
        seen.update((sid, word))
        story, duration, alt, sheet, action, boxes = card["plan"][:6]
        if not (card["ipa"].strip() and card["gloss"].strip() and alt.strip()):
            raise ValueError(f"Missing text for {sid}")
        if not 500 <= duration <= 10000 or not boxes or any(len(box) != 4 for box in boxes):
            raise ValueError(f"Check the animation of {sid}")
        # A film has one box: how many columns, how many drawings, and the size of each.
        if action in FILMS and (len(boxes) != 1 or min(boxes[0]) < 1 or boxes[0][1] > 96):
            raise ValueError(f"Check the drawings of {sid}")
        pack["cards"].append({
            "id": sid, "spelling": word, "ipa": card["ipa"], "gloss": card["gloss"], "alt": alt,
            "wordBreaks": validate_breaks(word, card["wordBreaks"]),
            **({"contextPhrase": validate_phrase(word, card["contextPhrase"])} if "contextPhrase" in card else {}),
            "ordinal": len(pack["cards"]) + 1,
        })
        for slot, field, kind in (("src", "poster", "webp"), ("voice", "voice", "mp3"),
                                  ("meaningVoice", "definition", "mp3")):
            if slot == "meaningVoice" and not card.get(field):
                continue
            pack["assets"].append({"sense_id": sid, "slot": slot, **add(card[field], kind)})
        key = add(card["sheet"], "webp")["path"]
        if index.setdefault(sheet, key) != key:
            raise ValueError(f"Two different sheets are named {sheet}")
        plan[sid] = card["plan"]
    if not pack["cards"]:
        raise ValueError("No words to add")
    stories = [entry[0] for entry in plan.values()]
    if len(set(stories)) != len(stories):
        raise ValueError("Two words share a story name")
    return pack, files, index, plan


def wrangler(*args):
    subprocess.run([os.environ.get("WRANGLER", "wrangler"), "r2", *args, "--remote"],
                   check=True, stdout=subprocess.DEVNULL)


def upload(folder, size=60):
    """Send small parts, because one dropped connection fails a whole part. A second run continues.

    Cloudflare accepts 1200 API requests in five minutes, so the parts keep a steady pace below that.
    """
    files = json.loads((folder / "files.json").read_text())
    record = folder / "sent.txt"
    sent = set(record.read_text().split()) if record.exists() else set()
    for kind in ("webp", "mp3"):
        rows = [{"key": k, "file": f} for k, f in files.items() if k.endswith(kind) and k not in sent]
        for start in range(0, len(rows), size):
            part = rows[start:start + size]
            listing = folder / "part.json"
            listing.write_text(json.dumps(part))
            began = time.monotonic()
            for attempt in range(6):
                try:
                    wrangler("bulk", "put", BUCKET, "--filename", str(listing),
                             "--content-type", MIME[kind], "--concurrency", "4")
                    break
                except subprocess.CalledProcessError:
                    if attempt == 5:
                        raise
                    time.sleep(60)
            with record.open("a") as out:
                out.writelines(row["key"] + "\n" for row in part)
            print(start + len(part), "of", len(rows), kind, flush=True)
            time.sleep(max(0, len(part) * PACE - (time.monotonic() - began)))


def grant(secret, minutes=50, grade="K"):
    """The same short signature the Worker gives a signed-in reader."""
    exp = int(time.time()) + 60 * minutes
    mac = hmac.new(secret.encode(), f"talesaurus/media/{grade}/v1/{exp}".encode(), hashlib.sha256)
    return urlencode({"exp": exp, "sig": base64.b64encode(mac.digest()).decode()})


def verify(keys, query):
    """Read every object back through the live Worker. Its name must be the hash of its bytes."""
    def check(key):
        request = Request(WORKER + key + "?" + query, headers={"User-Agent": "media-extend"})
        for attempt in range(3):
            try:
                with urlopen(request, timeout=30) as reply:
                    data, kind = reply.read(), reply.headers["Content-Type"]
                break
            except (OSError, HTTPException) as error:
                if attempt == 2:
                    return f"{key}: {error}"
                time.sleep(1 + attempt)
        name, suffix = key.rsplit("/", 1)[1].split(".")
        if hashlib.sha256(data).hexdigest() != name or kind != MIME[suffix]:
            return f"{key}: different bytes or type"
        return None

    with ThreadPoolExecutor(max_workers=24) as pool:
        return [problem for problem in pool.map(check, keys) if problem]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    make = commands.add_parser("prepare", help="Check the words and list their files")
    make.add_argument("cards", type=Path, help="Final cards, with media paths relative to --root")
    make.add_argument("folder", type=Path)
    make.add_argument("--root", type=Path, required=True)
    make.add_argument("--grade", default="K", choices=["K", *map(str, range(1, 13))])
    make.add_argument("--previous", type=Path, help="The installed motion index, once the grade has one")
    make.add_argument("--hold", type=Path, help="JSON object of sense IDs to leave out, with reasons")
    for name, text in (("upload", "Send pictures, sounds and sheets"),
                       ("verify", "Read every file back through the Worker"),
                       ("motion", "Publish the sheet index and the animation plans")):
        commands.add_parser(name, help=text).add_argument("folder", type=Path)
    commands.choices["verify"].add_argument("--secrets-file", type=Path, required=True)
    args = parser.parse_args()
    os.umask(0o077)
    folder = args.folder
    if args.command == "prepare":
        held = json.loads(args.hold.read_text()) if args.hold else {}
        if args.grade == "K" and not args.previous:
            parser.error("Kindergarten has words already. Give the installed index with --previous")
        pack, files, index, plan = prepare(
            json.loads(args.cards.read_text()), args.root,
            json.loads(args.previous.read_text()) if args.previous else {}, held, args.grade)
        pack["grade"] = args.grade
        folder.mkdir(parents=True, exist_ok=True)
        for name, value in (("pack", pack), ("files", files), ("index", index), ("plan", plan)):
            (folder / f"{name}.json").write_text(
                json.dumps(value, ensure_ascii=False, separators=(",", ":")))
        size = sum(Path(path).stat().st_size for path in files.values())
        print(len(pack["cards"]), "words,", len(files), "files,", size, "bytes,", len(held), "held")
    elif args.command == "upload":
        upload(folder)
    elif args.command == "verify":
        grade = json.loads((folder / "pack.json").read_text())["grade"]
        keys = list(json.loads((folder / "files.json").read_text()))
        secret = json.loads(args.secrets_file.read_text())["MEDIA_SECRET"]
        problems = verify(keys, grant(secret, grade=grade))
        print(len(keys) - len(problems), "of", len(keys), "verified", *problems[:9], sep="\n")
        raise SystemExit(bool(problems))
    else:
        # Plans go first. A reader never gets a sheet index that is newer than its plans.
        index, plan = motion(json.loads((folder / "pack.json").read_text())["grade"])
        for key, name in ((plan, "plan"), (index, "index")):
            wrangler("object", "put", f"{BUCKET}/{key}", "--file", str(folder / f"{name}.json"),
                     "--content-type", MIME["json"])
            print(key, "published", flush=True)


if __name__ == "__main__":
    main()
