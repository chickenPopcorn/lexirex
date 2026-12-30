"""Export a read-only, self-contained parent review from SQLite. Never publish this HTML."""

import base64
import csv
import html
import json

from design.stock import inline_stock

from .batch import BATCH
from .context import phrases
from .division import divisions
from .store import DEFAULT, HERE, ROOT, connect


def uri(mime, blob):
    return f"data:{mime};base64," + base64.b64encode(blob).decode()


def typography():
    font_dir = ROOT / ".private/design"
    fonts = ""
    for alias, file in [
        ("Book", "EB+Garamond:wght@400"),
        ("Text", "Source+Serif+4:wght@400"),
        ("Phon", "Gentium+Plus"),
    ]:
        data = uri("font/ttf", (font_dir / (file + ".ttf")).read_bytes())
        fonts += f'@font-face{{font-family:{alias};src:url({data}) format("truetype")}}'
    licenses = "\n".join(f.read_text() for f in sorted(font_dir.glob("*.LICENSE.txt")))
    if licenses.count("SIL OPEN FONT LICENSE") < 3:
        raise ValueError("Missing font license")
    return fonts, html.escape(licenses)


def export(db, out, *, story_ids=None):
    records = []
    printed = divisions(db)
    contexts = phrases(db)
    for row in db.execute(
        "SELECT * FROM review_queue WHERE batch_id IN (?,?) ORDER BY batch_id,position", (BATCH, "k-stretch-02")
    ):
        card = dict(row)
        card["wordBreaks"] = printed.get(row["sense_id"])
        if row["sense_id"] in contexts:
            card["contextPhrase"] = contexts[row["sense_id"]]
        card["position"] = len(records) + 1
        for item in db.execute(
            """SELECT a.kind,a.note,m.mime,m.content FROM asset a JOIN media m
              ON a.media_hash=m.sha256 WHERE sense_id=? AND state IN ('draft','approved')
              AND (kind='illustration' OR json_extract(a.metadata,'$.locale')='en-US')
              ORDER BY a.version""",
            (row["sense_id"],),
        ):
            card[item["kind"]] = uri(item["mime"], item["content"])
            if item["kind"] == "illustration":
                card["flag"] = item["note"]
            if item["kind"] == "gloss_audio":
                card["voice_note"] = item["note"]
        example = db.execute(
            """SELECT display_text,title,location,hit_start,hit_end FROM passage p
           JOIN source s ON p.source_id=s.id WHERE sense_id=? AND review IN ('checked','approved')
           ORDER BY review,p.id LIMIT 1""",
            (row["sense_id"],),
        ).fetchone()
        if example:
            card["example"] = dict(example)
        if story_ids is not None:
            card["story"] = row["sense_id"] in story_ids
        records.append(card)
    if not records:
        raise ValueError("No batch selected")
    design = ROOT / "design"
    fonts, licenses = typography()
    page = (
        (HERE / "review.html")
        .read_text()
        .replace("/* COLORS */", (design / "colors.css").read_text())
    )
    page = page.replace("/* WORD BREAKS */", (design / "word-breaks.js").read_text())
    page = page.replace("/* FONTS */", fonts + (design / "word-breaks.css").read_text()).replace(
        "<!-- LICENSES -->", licenses
    )
    page = page.replace("</style>",inline_stock()+"</style>")
    page = page.replace("<!-- SPEAKER -->", (design / "speaker.svg").read_text())
    page = page.replace("/* RECORDS */", json.dumps(records).replace("<", r"\u003c"))
    (out / "review.html").write_text(page)
    columns = [
        "position",
        "spelling",
        "wordBreaks",
        "contextPhrase",
        "ipa",
        "pos",
        "gloss",
        "median_age",
        "frequency_pm",
        "example_status",
        "media_types",
        "flag",
        "voice_note",
    ]
    with (out / "words.csv").open("w", encoding="utf-8-sig", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=columns, extrasaction="ignore")
        writer.writeheader()
        writer.writerows(records)
    return records


if __name__ == "__main__":
    with connect() as db:
        export(db, DEFAULT.parent)
