"""Turn editorial records into ordered ImageGen and Sound requests."""

import json
import re
import sqlite3
from contextlib import closing

from assets.context import validate_phrase
from assets.division import validate_breaks
from assets.english import PARTS_OF_SPEECH, is_number, usage_reason
from assets.store import ROOT, existing
from assets.wordlist import key, load_selection

# Reuse the timings already exercised by the shipped player.
PLAN = ROOT / "learn/k100/plan.json"
FIELDS = {"word", "pos", "ipa", "gloss", "scene", "poster", "action", "alt"}
SHEET = """Paint one square watercolor animation sheet for an early reader.
Use an invisible grid of four rows by four columns on pure white unprinted paper.
Each occupied row is one subject in four successive poses, from left to right.
Place centers at 12.5%, 37.5%, 62.5%, 87.5% in each dimension. Keep a clear
margin inside each cell even at full extension. Preserve identity, anatomy,
scale, viewpoint, contact points and lighting within each row. Use transparent
natural washes, soft edges and fine dry brush detail. No lettering, lines,
borders, numbers, arrows, cartoon outlines or instructions in the artwork.
Leave all unused rows completely white."""
VOICE = """Read each entry exactly once in clear, natural US English for a young reader.
Keep a warm, even pace, articulate every syllable and final consonant, and leave
complete silence between entries. Dry close microphone. No additional sounds."""


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def write(path, value):
    path.write_text(json.dumps(value, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def candidates(database):
    """Use the original difficulty band. Exclude all previously selected spellings."""
    selected = load_selection(database.parent.parent / "generation/wordlist/selection.json")
    eligible = set()
    excluded = set()
    for entry in selected.values():
        target = eligible if entry["status"] == "keep" else excluded
        target.add(entry.get("inventory", entry["word"]).lower())
    with closing(sqlite3.connect(existing(database).resolve().as_uri() + "?mode=ro", uri=True)) as db:
        return [
            row[0]
            for row in db.execute("""
            SELECT spelling FROM word w
            WHERE grade=0 AND method='rating' AND sensitivity_grade=0
              AND median_age BETWEEN 5.6 AND 6
              AND EXISTS (SELECT 1 FROM evidence WHERE word_id=w.id)
              AND NOT EXISTS (SELECT 1 FROM selection x JOIN sense s ON x.sense_id=s.id
                              WHERE s.word_id=w.id)
            ORDER BY median_age DESC, frequency_pm DESC, spelling
        """)
            if not usage_reason(row[0]) and (
                row[0].lower() in eligible
                or (row[0].lower() not in excluded and not is_number(row[0]))
            )
        ]


def validate(rows, *, legacy=False):
    if not isinstance(rows, list) or not rows:
        raise ValueError("Expected a nonempty array of word records")
    times = {v[4]: v[1] for v in read(PLAN).values() if len(v) in (6, 7, 8)}
    cards, seen = [], set()
    for n, row in enumerate(rows, 1):
        expected = FIELDS if legacy and isinstance(row, dict) and "wordBreaks" not in row else FIELDS | {"wordBreaks"}
        if isinstance(row, dict) and "senseNumber" in row:
            expected = expected | {"senseNumber"}
        if isinstance(row, dict) and "contextPhrase" in row:
            expected = expected | {"contextPhrase"}
        if not isinstance(row, dict) or set(row) != expected:
            raise ValueError(f"Row {n} needs exactly {sorted(expected)}")
        if any(not isinstance(row[k], str) or not row[k].strip() for k in FIELDS - {"poster"}):
            raise ValueError(f"Row {n} needs nonempty text fields")
        word = row["word"]
        if not re.fullmatch(r"[A-Za-z]+(?:[ '-][A-Za-z]+)*", word) or word.lower() in seen:
            raise ValueError(f"Invalid or duplicate spelling in row {n}")
        if "contextPhrase" in row:
            validate_phrase(word, row["contextPhrase"])
        if "wordBreaks" in row:
            validate_breaks(word, row["wordBreaks"])
        if row["pos"] not in PARTS_OF_SPEECH or row["action"] not in times:
            raise ValueError(f"Unknown part of speech or motion in row {n}")
        if type(row["poster"]) is not int or not 0 <= row["poster"] < 4:
            raise ValueError(f"Poster in row {n} must be a column from 0 to 3")
        seen.add(word.lower())
        sid = key(row)
        cards.append(dict(row, id=sid, duration=times[row["action"]]))
    return cards


def requests(cards):
    for start in range(0, len(cards), 4):
        group = cards[start : start + 4]
        prompt = SHEET + "".join(f"\nRow {i}. {c['scene']}" for i, c in enumerate(group, 1))
        yield {
            "name": f"sheet-{start // 4 + 1:03}",
            "kind": "sheet",
            "ids": [c["id"] for c in group],
            "request": {"prompt": prompt, "transparent_background": False},
        }
    for kind, limit in (("word", 40), ("gloss", 20)):
        # Integer tenths avoid cumulative timing drift. Allow for retained voice context.
        i = number = 0
        while i < len(cards):
            number += 1
            elapsed, transcript, ids = 0, [], []
            while i < len(cards) and len(ids) < limit:
                card = cards[i]
                text = card["word"][0].upper() + card["word"][1:] + "." if kind == "word" else card["gloss"]
                duration = 11 if kind == "word" else round(4.5 + 3.05 * len(text.split()))
                if elapsed + duration + 13 > 900:
                    if not ids:
                        raise ValueError(f"Shorten the recording script for {card['id']}")
                    break
                transcript.append(
                    {
                        "text": text,
                        "start": (elapsed + 5) / 10,
                        "end": (elapsed + 5 + duration) / 10,
                    }
                )
                ids.append(card["id"])
                elapsed += duration + 10
                i += 1
            yield {
                "name": f"{kind}-{number:03}",
                "kind": kind,
                "ids": ids,
                "request": {
                    "caption": {"description": VOICE, "language": "en-US"},
                    "seconds": (elapsed + 3) / 10,
                    "transcript": transcript,
                },
            }
