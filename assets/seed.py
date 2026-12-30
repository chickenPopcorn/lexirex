"""Recreate the audit's private K pool offline, including the actual rating evidence."""

import csv
import io
import json
import statistics
from collections import defaultdict

from research.audit import SOURCES, assign, normalize, source_text

from .store import connect


def seed(db):
    index = defaultdict(list)
    for src in SOURCES:
        if not src["field"]:
            continue
        data = source_text(src, False)
        db.execute(
            "INSERT INTO source VALUES(?,?,?,?,?) ON CONFLICT(id) DO NOTHING",
            (
                src["id"],
                src["title"],
                src["url"],
                src["sha256"],
                src["terms"] + " " + src["scope"],
            ),
        )
        if (
            db.execute("SELECT sha256 FROM source WHERE id=?", (src["id"],)).fetchone()[
                0
            ]
            != src["sha256"]
        ):
            raise ValueError("Source changed. Review before importing.")
        for n, row in enumerate(csv.DictReader(io.StringIO(data)), 2):
            index[normalize(row[src["field"]])].append((src["id"], n, row))
    count = 0
    for w, entries in index.items():
        rows = [e[2] for e in entries]
        grade, method = assign(rows)
        if w == "null" or grade != 0:
            continue
        count += 1
        ages = [
            float(r[f])
            for r in rows
            for f in ("aoa_mean_rating", "aoa_mean")
            if r.get(f, "NA") not in ("", "NA")
        ]
        freq = next(
            (
                float(r["frequency_pm"])
                for r in rows
                if r.get("frequency_pm", "NA") not in ("", "NA")
            ),
            None,
        )
        db.execute(
            """INSERT INTO word(spelling,grade,method,median_age,frequency_pm,sensitivity_grade)
                    VALUES(?,?,?,?,?,?) ON CONFLICT(spelling) DO NOTHING""",
            (
                w,
                grade,
                method,
                statistics.median(ages) if ages else None,
                freq,
                assign(rows, True)[0],
            ),
        )
        key = db.execute("SELECT id FROM word WHERE spelling=?", (w,)).fetchone()[0]
        db.executemany(
            "INSERT INTO evidence VALUES(?,?,?,?) ON CONFLICT DO NOTHING",
            [(key, s, n, json.dumps(r, ensure_ascii=False)) for s, n, r in entries],
        )
    if count != 2449:
        raise ValueError(f"Audit drift. Found {count} K entries.")


if __name__ == "__main__":
    with connect() as db:
        seed(db)
