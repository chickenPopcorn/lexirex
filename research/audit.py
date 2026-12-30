"""Re-run the Talesaurus scope investigation. No dependencies beyond Python 3.11+."""

import argparse
import csv
import hashlib
import io
import json
import math
import re
import statistics
import subprocess
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path

HERE = Path(__file__).resolve().parent
RAW = HERE.parent / ".private" / "research"
SOURCES = json.loads((HERE / "sources.json").read_text())["sources"]
SAMPLES = json.loads((HERE / "samples.json").read_text())
EARLY = [word for g in ("K", "1", "2") for word in SAMPLES[g]]
TOKEN = re.compile(r"[A-Za-z]+(?:['’\-][A-Za-z]+)*")
GRADES = ["K", *map(str, range(1, 13)), "Beyond 12", "Unclassified"]


def normalize(s):
    return " ".join(
        unicodedata.normalize("NFKC", s)
        .casefold()
        .replace("’", "'")
        .replace("‘", "'")
        .split()
    )


def source_text(src, fetch):
    path = RAW / src["file"]
    if not path.exists() and fetch:
        data = subprocess.check_output(
            ["curl", "-fsSL", "--retry", "2", "--max-time", "60", src["url"]]
        )
    else:
        data = path.read_bytes()
    if hashlib.sha256(data).hexdigest() != src["sha256"]:
        raise ValueError(
            f"Changed snapshot for {src['id']}. Review version, rights and counts before repinning."
        )
    if not path.exists():
        path.write_bytes(data)
    return data.decode("utf-8-sig")


def assign(rows, balanced=False):
    def values(field):
        return [float(r[field]) for r in rows if r.get(field, "NA") not in ("", "NA")]

    if g := values("floc"):
        return int(min(g)), "floc"
    ratings = values("aoa_mean_rating") + values("aoa_mean")
    if ratings:
        # In the sensitivity run, repeated identical values within each column count once.
        if balanced:
            ratings = list(set(values("aoa_mean_rating"))) + list(
                set(values("aoa_mean"))
            )
        return max(0, math.ceil(statistics.median(ratings) - 6)), "rating"
    if tests := values("aoa_mean_testbased"):
        return int(min(tests)), "test"
    return None, "unknown"


def inventory(texts):
    index = defaultdict(list)
    by_source = {}
    summary = []
    seen = set()
    for s in SOURCES:
        if not s["field"]:
            continue
        rows = list(csv.DictReader(io.StringIO(texts[s["id"]])))
        keys = set()
        for row in rows:
            word = normalize(row[s["field"]])
            if not word:
                raise ValueError("Empty headword")
            keys.add(word)
            index[word].append(row)
        by_source[s["id"]] = keys
        if s["id"] == "BB":
            pairs = len({(r["word_english"], r["meaning"]) for r in rows})
        summary.append(
            [
                s["id"],
                len(rows),
                len(keys),
                len(keys - seen),
                len(keys - {"null"}),
                len(keys - seen - {"null"}),
            ]
        )
        seen |= keys
    legacy = {w: assign(r) for w, r in index.items() if w != "null"}
    sensitivity = {w: assign(index[w], True)[0] for w in legacy}
    counts = Counter(g for g, _ in legacy.values())
    balanced = Counter(sensitivity.values())
    grades = {w: g for w, (g, _) in legacy.items()}

    def series(c):
        return [c[i] for i in range(13)] + [
            sum(n for k, n in c.items() if k and k > 12),
            c[None],
        ]

    return {
        "sources": summary,
        "pairs": pairs,
        "total": len(index),
        "multi": sum(" " in w for w in index),
        "null_grade": assign(index["null"])[0],
        "methods": dict(Counter(m for _, m in legacy.values())),
        "grades": series(counts),
        "sensitivity": series(balanced),
        "shifted": sum(sensitivity[w] != g for w, g in grades.items()),
        "sample_shifted": {
            w: [grades[w], sensitivity[w]]
            for w in EARLY
            if sensitivity.get(w) != grades.get(w)
        },
        "sample_mismatches": [
            (w, g, grades.get(w))
            for g, label in enumerate(GRADES[:13])
            for w in SAMPLES[label]
            if grades.get(w) != g
        ],
        "multi_grade": sum(
            len({r["aoa_mean_testbased"] for r in rows if "aoa_mean_testbased" in r})
            > 1
            for rows in index.values()
        ),
        "overlap": [
            [s, *[len(keys & other) for other in by_source.values()]]
            for s, keys in by_source.items()
        ],
    }


def chapters(book, text):
    end = text.index("*** END OF")
    if book == "peter":
        yield "Story", text.index("Once upon a time"), text.index("THE END")
        return
    pattern = (
        r"^Chapter ([IVX]+)\r?\n[^\n]+\n"
        if book == "oz"
        else r"^Chapter ([IVX]+)\.[^\n]+\n"
    )
    headings = list(re.finditer(pattern, text, re.MULTILINE))
    if len(headings) != {"oz": 24, "rail": 14}[book]:
        raise ValueError("Unexpected chapter layout")
    for i, h in enumerate(headings):
        yield h[1], h.end(), headings[i + 1].start() if i + 1 < len(headings) else end


def sentences(book, text):
    # Rough screen only. Keep source offsets intact. Avoid splitting common titles
    # and dialogue before a lower-case attribution. Never auto-approve these spans.
    stop = re.compile(
        r"""(?<!Mr\.)(?<!Mrs\.)(?<!Dr\.)(?<!St\.)(?<=[.!?])["'”’]*(?=\s+["“'_‘(]*[A-Z]|\s*$)|\r?\n\s*\r?\n"""
    )
    for chapter, lo, hi in chapters(book, text):
        chunk = text[lo:hi]
        start = 0
        for match in stop.finditer(chunk):
            end = match.end()
            passage = chunk[start:end]
            s = passage.strip()
            if s and s != "[Illustration]":
                offset = lo + start + len(passage) - len(passage.lstrip())
                yield chapter, offset, s
            start = end


def coverage(texts):
    names = ["peter", "oz", "rail"]
    rows = []
    hits = defaultdict(Counter)
    short = defaultdict(Counter)
    finished = Counter()
    lengths = defaultdict(Counter)
    for name in names:
        text = texts[name]
        for chapter, pos, s in sentences(name, text):
            tokens = list(TOKEN.finditer(s))
            types = {normalize(t[0]) for t in tokens}
            finished[name] += int("finished" in types)
            for word in types.intersection(EARLY):
                for maximum in (10, 15, 20):
                    if 5 <= len(tokens) <= maximum:
                        lengths[maximum][word] += 1
                hits[name][word] += 1
                hits["all"][word] += 1
                if 5 <= len(tokens) <= 15:
                    short[name][word] += 1
                    short["all"][word] += 1
                    rows.append(
                        (
                            word,
                            name,
                            chapter,
                            text.count("\n", 0, pos) + 1,
                            pos,
                            len(tokens),
                            " ".join(s.split()),
                        )
                    )
    with (RAW / "screen.tsv").open("w") as f:
        writer = csv.writer(f, delimiter="\t")
        writer.writerow(
            [
                "word",
                "edition",
                "chapter",
                "line",
                "start",
                "tokens",
                "display text (whitespace collapsed)",
            ]
        )
        writer.writerows(sorted(rows))
    return {
        "finished": dict(finished),
        "length_screen": {
            n: [len(c), sum(v >= 2 for v in c.values())] for n, c in lengths.items()
        },
        "books": [
            [
                name,
                *[len(set(SAMPLES[g]) & hits[name].keys()) for g in ("K", "1", "2")],
                len(hits[name]),
                len(short[name]),
                sum(n >= 2 for n in short[name].values()),
            ]
            for name in names + ["all"]
        ],
        "words": [
            [w, *[hits[name][w] for name in names], short["all"][w]] for w in EARLY
        ],
        "missing": sorted(set(EARLY) - hits["all"].keys()),
        "outside_window": sorted(hits["all"].keys() - short["all"].keys()),
    }


def run(fetch=False):
    RAW.mkdir(exist_ok=True, parents=True)
    texts = {s["id"]: source_text(s, fetch) for s in SOURCES}
    return {**inventory(texts), **coverage(texts)}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--fetch",
        action="store_true",
        help="Download missing files for private noncommercial research only",
    )
    result = run(parser.parse_args().fetch)
    (RAW / "summary.json").write_text(json.dumps(result, indent=2) + "\n")
    for key, value in result.items():
        if key != "words":
            print(key, value)
