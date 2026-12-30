"""Initialize one editorial selection or add local media to existing planned slots."""

import argparse
import csv
import json
import struct
import subprocess
from pathlib import Path

from .passages import add_passages
from .seed import seed
from .store import DEFAULT, attach, connect, first_sense_id, master

BATCH = "k-stretch-01"
RULE = (
    "Editorial selection of 100 distinct spellings from the 2,449 K audit pool. "
    "Require rating method, median age 5.60–6.00 inclusive, sensitivity grade K. "
    "Favor useful, depictable meanings and varied parts of speech. Order is production order."
)
ART = (
    "Original naturalistic watercolor spot illustration for an early reader. "
    "Transparent washes, irregular dry brush accents, natural pigments, centered on white. "
    "No lettering, border, scenery, or cartoon outlines. "
)


def read_selection(folder):
    with (folder / "content.psv").open(encoding="utf8") as f:
        records = list(csv.reader(f, delimiter="|"))
    words = [r[0] for r in records]
    groups = [line.split() for line in (folder / "groups.txt").read_text().splitlines()]
    # The PSV provides word boundaries, including spellings containing spaces.
    expected = [" ".join(words[i : i + 9]).split() for i in range(0, len(words), 9)]
    if len(words) != 100 or len(set(words)) != 100 or groups != expected:
        raise ValueError(
            "Expected 100 unique records in the same order as the illustration groups"
        )
    return records


def select(db, folder):
    db.execute(
        "INSERT INTO batch(id,selection_rule) VALUES(?,?) ON CONFLICT DO NOTHING",
        (BATCH, RULE),
    )
    for i, (word, pos, ipa, gloss, scene) in enumerate(read_selection(folder), 1):
        item = db.execute(
            """SELECT id FROM word WHERE spelling=? AND grade=0 AND method='rating'
          AND sensitivity_grade=0 AND median_age BETWEEN 5.6 AND 6""",
            (word,),
        ).fetchone()
        if not item or not all((ipa, gloss, scene)) or pos not in {"n", "v", "adj"}:
            raise ValueError(f"Ineligible or incomplete entry: {word}")
        sid = first_sense_id(word, pos)
        values = (sid, item[0], pos, gloss, ipa, "en-US", scene)
        db.execute(
            """INSERT INTO sense(id,word_id,pos,gloss,ipa,locale,image_description)
                      VALUES(?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING""",
            values,
        )
        saved = db.execute(
            "SELECT id,word_id,pos,gloss,ipa,locale,image_description FROM sense WHERE id=?",
            (sid,),
        ).fetchone()
        if tuple(saved) != values:
            raise ValueError(f"Existing sense differs: {sid}. Review before revising.")
        db.execute(
            """INSERT INTO selection VALUES(?,?,?) ON CONFLICT(batch_id,sense_id) DO NOTHING""",
            (BATCH, sid, i),
        )
        if (
            db.execute(
                "SELECT position FROM selection WHERE batch_id=? AND sense_id=?",
                (BATCH, sid),
            ).fetchone()[0]
            != i
        ):
            raise ValueError("Existing production order differs")
        for kind, prompt in [
            ("illustration", ART + scene),
            ("word_audio", word),
            ("gloss_audio", gloss),
        ]:
            db.execute(
                """INSERT INTO asset(sense_id,kind,prompt,generator)
                          VALUES(?,?,?,'pending') ON CONFLICT DO NOTHING""",
                (sid, kind, prompt),
            )


def slots(db, kind):
    return {
        r[0]: r[1]
        for r in db.execute(
            """SELECT spelling,a.id FROM progress p JOIN asset a
           ON p.sense_id=a.sense_id WHERE batch_id=? AND kind=? AND version=1
           ORDER BY p.position""",
            (BATCH, kind),
        )
    }


def crop(db, file, original, width, height, key, rect):
    x, y, w, h = rect
    if min(x, y) < 0 or min(w, h) <= 0 or x + w > width or y + h > height:
        raise ValueError(f"Invalid crop for asset {key}")
    webp = subprocess.run(
        [
            "cwebp",
            "-quiet",
            "-q",
            "92",
            "-crop",
            *map(str, rect),
            str(file),
            "-o",
            "-",
        ],
        check=True,
        capture_output=True,
    ).stdout
    attach(
        db,
        key,
        webp,
        "image/webp",
        "ImageGen + cwebp",
        {"crop_xywh": rect, "quality": 92},
        original,
    )


def images(db, folder):
    targets = slots(db, "illustration")
    words = list(targets)
    revisions = folder / "crops.json"
    crops = json.loads(revisions.read_text()) if revisions.exists() else {}
    for number in range(1, 13):
        file = folder / "paint" / f"{number:02}.png"
        if not file.exists():
            continue
        png = file.read_bytes()
        if not png.startswith(b"\x89PNG\r\n\x1a\n"):
            raise ValueError(f"Expected PNG: {file.name}")
        width, height = struct.unpack(">II", png[16:24])
        side = 1 if number == 12 else 3
        if side == 3 and width != height:
            raise ValueError(f"Check sheet shape: {file.name} {width}x{height}")
        group = words[(number - 1) * 9 : number * 9]
        prompt = file.with_suffix(".txt").read_text().strip()
        original = master(
            db,
            "sheet",
            png,
            "image/png",
            "ImageGen",
            prompt,
            {"width": width, "height": height, "order": group, "grid": side},
        )
        for index, word in enumerate(group):
            row, col = divmod(index, side)
            x, y = round(width * col / side), round(height * row / side)
            box = [
                x,
                y,
                round(width * (col + 1) / side) - x,
                round(height * (row + 1) / side) - y,
            ]
            asset_id = targets[word]

            crop(db, file, original, width, height, asset_id, box)
            if word in crops:
                db.execute(
                    """INSERT INTO asset(sense_id,kind,version,prompt,generator)
                    SELECT sense_id,kind,2,prompt,'pending' FROM asset WHERE id=?
                    ON CONFLICT DO NOTHING""",
                    (asset_id,),
                )
                revised = db.execute(
                    """SELECT b.id FROM asset a JOIN asset b USING(sense_id,kind)
                                      WHERE a.id=? AND b.version=2""",
                    (asset_id,),
                ).fetchone()[0]
                crop(db, file, original, width, height, revised, crops[word])
                db.execute(
                    """UPDATE asset SET state='rejected',note='Revised crop in v2'
                            WHERE id=? AND state='draft'""",
                    (asset_id,),
                )


def editorial(db, folder):
    for r in json.loads((folder / "editorial.json").read_text()):
        db.execute(
            """UPDATE passage SET review=:review,note=:note WHERE sense_id=:sense_id
          AND source_id=:source_id AND source_start=:source_start AND review='candidate'""",
            r,
        )
    for word, note in json.loads((folder / "flags.json").read_text()).items():
        db.execute(
            """UPDATE asset SET note=? WHERE kind='illustration' AND state='draft'
             AND note IS NULL AND sense_id=(SELECT sense_id FROM progress WHERE batch_id=? AND spelling=?)""",
            (note, BATCH, word),
        )


def us_definition_slot(db, original):
    """Version the flagged take without deleting its media or approving a replacement."""
    old = db.execute("SELECT * FROM asset WHERE id=?", (original,)).fetchone()
    if (
        old is None
        or old["kind"] != "gloss_audio"
        or old["version"] != 1
        or old["state"] not in ("draft", "rejected")
        or "British accent" not in (old["note"] or "")
    ):
        raise ValueError("Expected a flagged definition recording")
    db.execute(
        """INSERT INTO asset(sense_id,kind,version,prompt,generator)
              VALUES(?,'gloss_audio',2,?,'pending') ON CONFLICT DO NOTHING""",
        (old["sense_id"], old["prompt"]),
    )
    new = db.execute(
        """SELECT id FROM asset WHERE sense_id=? AND kind='gloss_audio'
                  AND version=2 AND state!='rejected'""",
        (old["sense_id"],),
    ).fetchone()
    if not new:
        raise ValueError("Replacement was rejected. Create a new version.")
    return new[0]


def audio(db, folder, kind="word_audio", *, us_replacement=False):
    targets = slots(db, kind)
    path = folder / ("speech" if kind == "word_audio" else "gloss") / "manifest.json"
    if us_replacement:
        if kind != "gloss_audio":
            raise ValueError("Only definitions have replacement takes")
        path = folder / "gloss-us" / "manifest.json"
    recordings = {}
    seen = set()
    for row in json.loads(path.read_text()):
        word = row["word"]
        if word in seen or row["file"] != word + ".mp3":
            raise ValueError(f"Duplicate word or unexpected clip name: {word}")
        seen.add(word)
        original = targets[word]
        if us_replacement:
            if row.get("review_note"):
                raise ValueError(f"Unresolved audio issue for {word}")
            target = us_definition_slot(db, original)
        else:
            target = original
            if (
                db.execute("SELECT state FROM asset WHERE id=?", (target,)).fetchone()[
                    0
                ]
                == "rejected"
            ):
                continue
        expected = db.execute(
            "SELECT prompt FROM asset WHERE id=?", (targets[word],)
        ).fetchone()[0]
        script = json.loads(row["prompt"])["transcript"]
        segment = [
            line["text"]
            for line in script
            if row["start"] <= (line["start"] + line["end"]) / 2 <= row["end"]
        ]
        if len(segment) != 1 or segment[0].casefold().rstrip(
            "."
        ) != expected.casefold().rstrip("."):
            raise ValueError(f"Clip timing or transcript mismatch: {word}")
        name = row["master"]
        if name != Path(name).name:
            raise ValueError("Unexpected recording name")
        if name not in recordings:
            data = (path.parent / name).read_bytes()
            if not data.startswith(b"RIFF"):
                raise ValueError("Expected WAV")
            recordings[name] = master(
                db, "recording", data, "audio/wav", "Sound", row["prompt"], {}
            )
        clip = (path.parent / row["file"]).read_bytes()
        if not 0 <= row["start"] < row["end"]:
            raise ValueError("Bad timing")
        attach(
            db,
            target,
            clip,
            "audio/mpeg",
            "Sound + ffmpeg",
            {
                "start": row["start"],
                "end": row["end"],
                "locale": "en-GB"
                if "British accent" in row.get("review_note", "")
                else "en-US",
            },
            recordings[name],
        )
        if us_replacement:
            db.execute(
                "UPDATE asset SET state='rejected' WHERE id=? AND state='draft'",
                (original,),
            )
        if row.get("review_note"):
            db.execute(
                """UPDATE asset SET note=? WHERE id=? AND state='draft' AND note IS NULL""",
                (row["review_note"], targets[word]),
            )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "action", choices=["init", "images", "audio", "gloss", "editorial", "status"]
    )
    parser.add_argument("--pdf", type=Path)
    parser.add_argument("--folder", type=Path, default=DEFAULT.parent)
    args = parser.parse_args()
    with connect(args.folder / DEFAULT.name) as db:
        if args.action == "init":
            seed(db)
            select(db, args.folder)
            if args.pdf:
                add_passages(db, args.pdf)
        elif args.action == "images":
            images(db, args.folder)
        elif args.action == "editorial":
            editorial(db, args.folder)
        elif args.action == "audio":
            audio(db, args.folder)
        elif args.action == "gloss":
            audio(db, args.folder, "gloss_audio")
            if (args.folder / "gloss-us" / "manifest.json").is_file():
                audio(db, args.folder, "gloss_audio", us_replacement=True)
        print("Selected:", db.execute("SELECT count(*) FROM progress").fetchone()[0])
        for r in db.execute(
            "SELECT kind,state,count(*) FROM asset GROUP BY kind,state"
        ):
            print(*r)


if __name__ == "__main__":
    main()
