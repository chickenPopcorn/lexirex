"""Build one private, reproducible word list without requesting any media."""

import csv
import json
import os
import re
from pathlib import Path
from tempfile import TemporaryDirectory

from assets.noun_forms import noun_forms
from assets.wordlist import base_drafts, process, study_forms

from .jobs import read, write

TEMPLATE = Path(__file__).resolve().parents[1] / "wordlist.html"
LEVELS = ("K", *(str(i) for i in range(1, 13)))


def level_directory(root, level):
    if level not in LEVELS:
        raise ValueError("Choose K or a grade from 1 to 12")
    return root / ("wordlist" if level == "K" else f"wordlist-grade-{level}")


def _csv(path, fields, rows):
    with path.open("w", encoding="utf-8-sig", newline="") as stream:
        writer = csv.DictWriter(
            stream, fieldnames=fields.split(), extrasaction="ignore"
        )
        writer.writeheader()
        writer.writerows(rows)


def _review_row(source, entry, forms, nouns):
    # A review deck can be absent in the pre-media pass. Only local links
    # are supported, and raw research fields never enter the generated page.
    link = source.get("reviewLink", "")
    if not isinstance(link, str) or (
        link
        and not re.fullmatch(
            r"(?:\.\.?/)*[\w.-]+(?:/[\w.-]+)*\.html(?:#[\w./%'-]+)?", link
        )
    ):
        raise ValueError(f"Invalid local review link for {entry['id']}")
    note = nouns.get(entry["id"], {})
    return {
        **entry,
        "heading": entry.get("contextPhrase", entry["word"]),
        "gloss": source.get("gloss", ""),
        "related": ", ".join(form["word"] for form in forms.get(entry["id"], [])),
        "displayForm": any(
            f["id"] == entry["id"] for f in forms.get(entry.get("baseId"), [])
        ),
        "numberType": note.get("kind", ""),
        "nounNote": note.get("label", ""),
        "irregularPlurals": note["forms"] if note.get("kind") == "irregular" else [],
        "link": link,
    }


def _draft_rows(group, glossary):
    for draft in sorted(group, key=lambda d: d["word"]):
        yield {
            **draft,
            "forms": ", ".join(s["word"] for s in draft["sources"]),
            "sourceIds": ", ".join(s["id"] for s in draft["sources"]),
            "studyIds": ", ".join(draft["studyIds"]),
            "linkedFormIds": ", ".join(draft["linkedFormIds"]),
            "studyMeanings": " / ".join(glossary[sid] for sid in draft["studyIds"]),
        }


def _render(rows, selection, notes, out, level):
    entries = selection["entries"]
    forms = study_forms(entries)
    nouns = noun_forms(entries, forms)
    drafts = base_drafts(entries, notes)
    review = [
        _review_row(row, item, forms, nouns)
        for row, item in zip(rows, entries, strict=True)
    ]
    glossary = {r["id"]: r["gloss"] for r in review}
    write(out / "selection.json", selection)
    write(out / "forms.json", forms)
    write(out / "noun-forms.json", nouns)
    _csv(
        out / "noun-forms.csv",
        "id word heading gloss numberType nounNote",
        (row for row in review if row["nounNote"]),
    )
    write(out / "targets.json", [r for r in entries if r["status"] == "keep"])
    write(
        out / "pending.json",
        [r for r in entries if r["status"] in ("needsBase", "review")],
    )
    write(out / "excluded.json", [r for r in entries if r["status"] == "excluded"])
    for name, group in (
        ("base-drafts", drafts),
        ("new-bases", [d for d in drafts if not d["studyIds"]]),
        ("study-matches", [d for d in drafts if d["studyIds"]]),
    ):
        write(out / (name + ".json"), group)
        _csv(
            out / (name + ".csv"),
            "word pos contextPhrase gloss forms check explanation studyIds studyMeanings linkedFormIds compareId id status reviewNote sourceIds",
            _draft_rows(group, glossary),
        )
    groups = {
        "audit": None,
        "kindergarten" if level == "K" else f"grade-{level}": "keep",
        "linked": "linked",
        "numbers": "number",
        "excluded": "excluded",
        "missing-bases": "needsBase",
        "review": "review",
    }
    for name, status in groups.items():
        records = (
            r
            for r in review
            if status is None
            or (r["status"] == status and (status != "linked" or r["displayForm"]))
        )
        _csv(
            out / (name + ".csv"),
            "id word pos heading gloss status related numberType nounNote baseWord form irregular baseId requestedBaseId reason inventory",
            records,
        )
    payload = json.dumps(
        {"rows": review, "drafts": drafts}, separators=(",", ":")
    ).replace("<", r"\u003c")
    page = (
        TEMPLATE.read_text(encoding="utf-8")
        .replace("{{LEVEL}}", "Kindergarten" if level == "K" else "Grade " + level)
        .replace("{{TOTAL}}", f"{len(rows):,}")
        .replace("{{DATA}}", payload)
    )
    (out / "index.html").write_text(page, encoding="utf-8")


def wordlist(rows, out, *, level="K", check=False):
    """Validate and render before replacing outputs. Never rewrite editorial inputs."""
    if level not in LEVELS:
        raise ValueError("Invalid grade")
    selection = process(rows)
    notes = out / "base-notes.json"
    if check and not out.is_dir():
        raise ValueError(f"No previous list to check for {level}")
    out.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    with TemporaryDirectory(dir=out.parent) as directory:
        stage = Path(directory)
        _render(rows, selection, read(notes) if notes.exists() else {}, stage, level)
        changed = [
            p
            for p in sorted(stage.iterdir())
            if not (out / p.name).is_file()
            or (out / p.name).read_bytes() != p.read_bytes()
        ]
        if check and changed:
            raise ValueError("Word list differs: " + ", ".join(p.name for p in changed))
        if not check:
            out.mkdir(mode=0o700, exist_ok=True)
            for p in changed:
                p.chmod(0o600)
                os.replace(p, out / p.name)
    return selection["counts"]
