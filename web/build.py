"""Export the private Kindergarten deck for the local preview, or the approved cards for release."""

import argparse
import base64
import json
import sqlite3
from pathlib import Path

from assets.context import phrases
from assets.division import divisions
from assets.store import SENSE_ID, existing
from assets.wordlist import load_selection

PRIVATE = Path(__file__).resolve().parent.parent / ".private"


def uri(data, mime):
    return f"data:{mime};base64," + base64.b64encode(data).decode()


def words(db, preview=False):
    """Allowlist only learner fields. Private passages and research evidence never enter this file."""
    result = []
    printed = divisions(db)
    contexts = phrases(db)
    allowed = ("approved", "draft") if preview else ("approved",)
    for sense in db.execute("""SELECT s.*,w.spelling,b.batch_id FROM selection b JOIN sense s ON b.sense_id=s.id
        JOIN word w ON w.id=s.word_id WHERE b.batch_id IN ('k-stretch-01','k-stretch-02') AND w.grade=0
        ORDER BY b.batch_id,b.position"""):
        if sense["review"] == "rejected" or (
            not preview and sense["review"] != "approved"
        ):
            continue
        if not SENSE_ID.fullmatch(sense["id"]):
            raise ValueError("Invalid sense ID in catalog")
        item = {
            "id": sense["id"],
            "word": sense["spelling"],
            "ipa": sense["ipa"],
            "meaning": sense["gloss"],
            "alt": sense["image_description"],
        }
        if sense["id"] in contexts:
            item["contextPhrase"] = contexts[sense["id"]]
        if sense["id"] in printed:
            item["wordBreaks"] = printed[sense["id"]]
        fields = {
            "illustration": ("src", "image/webp"),
            "word_audio": ("voice", "audio/mpeg"),
            "gloss_audio": ("meaningVoice", "audio/mpeg"),
        }
        for a in db.execute(
            """SELECT kind,state,metadata,content,mime FROM asset
          JOIN media ON media_hash=sha256 WHERE sense_id=? AND kind IN ('illustration','word_audio','gloss_audio')
          ORDER BY version""",
            (sense["id"],),
        ):
            if a["state"] not in allowed:
                continue
            key, mime = fields[a["kind"]]
            if a["mime"] != mime or (
                key != "src" and json.loads(a["metadata"]).get("locale") != "en-US"
            ):
                raise ValueError(f"Invalid media for {sense['id']}")
            item[key] = uri(a["content"], mime)
        if all(
            item.get(k)
            for k in ("id", "word", "ipa", "src", "meaning", "voice", "meaningVoice")
            if not (preview and k == "meaningVoice" and sense["batch_id"] == "k-stretch-02")
        ):
            result.append(item)
        elif not preview:
            raise ValueError(f"Missing approved media for {sense['id']}")
    return result


def catalog(preview=False):
    db = sqlite3.connect(existing().as_uri() + "?mode=ro", uri=True)
    db.row_factory = sqlite3.Row
    try:
        deck = words(db, preview)
    finally:
        db.close()
    if preview and len(deck) not in (100, 200):
        raise ValueError("Check the Kindergarten preview library")
    selection = load_selection(PRIVATE / "generation/wordlist/selection.json")
    deck = [card for card in deck if selection.get(card["id"], {}).get("status", "keep") == "keep"]
    if not deck:
        raise ValueError("No cleared words. No catalog generated.")
    return {"deck": deck}


def preview():
    """The offline preview also gets the painted pose sheets."""
    from learn.k100.build import sheet_files

    sheets = {name: uri(path.read_bytes(), "image/webp") for name, path in sheet_files().items() if path.is_file()}
    return {**catalog(True), "sheets": sheets}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--release-catalog", action="store_true")
    release = parser.parse_args().release_catalog
    target = PRIVATE / ("release/catalog.json" if release else "v0-catalog.json")
    target.parent.mkdir(parents=True, exist_ok=True)
    # A failed release export must not leave an older pack behind.
    if release:
        target.unlink(missing_ok=True)
    data = catalog(False) if release else preview()
    target.write_text(json.dumps(data))
    print(len(data["deck"]), "words in", target.relative_to(PRIVATE.parent))
