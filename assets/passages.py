"""Find candidates, never automatically approve a sentence or its meaning.

Source offsets are zero-based Unicode code points in the entire decoded edition
(utf-8-sig, CRLF retained), or the entire pdftotext -layout output including
front matter, page headers and form feeds. Display offsets follow whitespace
collapse. Only candidate excerpts, not complete books, are written to SQLite.
"""

import hashlib
import re
import subprocess
from bisect import bisect_right
from collections import defaultdict
from pathlib import Path

from research.audit import RAW, TOKEN, normalize

# The exact body line ranges and editions from the six-book coverage audit.
BOOKS = [
    (
        30017,
        "My Father’s Dragon",
        "Ruth Stiles Gannett",
        106,
        1034,
        "a1db77b746f36bdce321d6d3894dd1014122416cf5571556b086999812b18774",
    ),
    (
        67098,
        "Winnie-the-Pooh",
        "A. A. Milne",
        229,
        3674,
        "fc6ab88d4e0345276308a3774c74ea9a0a28a756774dfec69bf1cd7b21f7fb8e",
    ),
    (
        11,
        "Alice’s Adventures in Wonderland",
        "Lewis Carroll",
        58,
        3407,
        "01b38ea4c710a84bc18d0bd41271a5a1a92b94e97b2812f4dece97d4a694725e",
    ),
    (
        55,
        "The Wonderful Wizard of Oz",
        "L. Frank Baum",
        106,
        4782,
        "969bffab7740d4d8a0bac332d78bd0152ad4a40a2efc52f06c74a9bb6120be75",
    ),
    (
        2441,
        "The Burgess Animal Book for Children",
        "Thornton W. Burgess",
        263,
        8254,
        "81edee6e3acfff502c80ce93ba45e2eb20487919707ae469db76ac97cbc3c5c7",
    ),
]
PDF_HASH = "4e666d6705d88ed1e9edb9b35fb237cb8473635d301e80febf438721270ee447"
BREAK = re.compile(
    r'(?<!Mr\.)(?<!Mrs\.)(?<!Dr\.)(?<!St\.)(?<!Ms\.)(?<=[.!?])["”’]*(?=\s+["“‘(]*[A-Z]|\s*$)'
    r"|\r?\n[ \t]*\r?\n"
)
UNSAFE = re.compile(
    r"\b(?:blood\w*|kill\w*|murder\w*|die[ds]?|dead|dying|death|hang[ei]\w*|"
    r"terror\w*|hate\w*|fright\w*|scream\w*|stupid|idiot\w*|ugly|fat|"
    r"gun\w*|poison\w*|shoot\w*|shot|drown\w*|attack\w*|fight\w*|sword\w*|"
    r"slay\w*|slain|knife|knives|axe|ax|hurt\w*|pain\w*|cut|whip\w*|"
    r"drunk\w*|damn\w*|hell|curse\w*|savage\w*|slav\w*|bite|bitten|"
    r"beat\w*|tobacco|naked|war|chok\w*|steal\w*|horr\w*)\b",
    re.IGNORECASE,
)


def _spans(text, lo, hi, skip_first=False):
    """Split only inside a story block. Keep source quotes and punctuation."""
    start = lo
    for stop in BREAK.finditer(text, lo, hi):
        block = text[start : stop.end()]
        offset = start + len(block) - len(block.lstrip())
        start = stop.end()
        if skip_first:
            skip_first = False
            continue
        raw = block.strip()
        # A single sentence inside longer dialogue may share delimiters with
        # adjacent sentences. Take only its contiguous interior when necessary.
        if (
            raw.startswith(("“", '"'))
            and raw.count("“") + raw.count('"') == 1
            and "”" not in raw
        ):
            raw = raw[1:]
            offset += 1
        if (
            raw.endswith(("”", '"'))
            and raw.count("”") + raw.count('"') == 1
            and "“" not in raw
        ):
            raw = raw[:-1]
        line = " ".join(raw.split())
        if not (re.match(r'["“]?[A-Z]', line) and re.search(r'[.!?]["”]?$', line)):
            continue
        if (
            line.count("“") != line.count("”")
            or line.count('"') % 2
            or re.search(r"[_\[\]()*…;:—]|--|\.\.|-\s|[A-Z]{3,}", line)
            or UNSAFE.search(line)
        ):
            continue
        tokens = list(TOKEN.finditer(line))
        if 4 <= len(tokens) <= 18 and len(line) <= 115:
            yield offset, raw, line, tokens


def _text_blocks(text, first, last):
    starts = [0] + [m.end() for m in re.finditer("\n", text)]
    for pos, raw, display, tokens in _spans(text, starts[first - 1], starts[last]):
        yield pos, raw, display, tokens, f"Line {bisect_right(starts, pos)}"


def _pdf_blocks(text):
    pages = text.split("\f")
    if len(pages) != 328:
        raise ValueError("Unexpected PDF length")
    starts = list(map(int, re.findall(r"· (\d+)", pages[8] + pages[9])))
    if len(starts) != 17 or starts[0] != 1 or starts != sorted(starts):
        raise ValueError("Unexpected table of contents")
    base = sum(len(page) + 1 for page in pages[:12])
    for page_no, page in enumerate(pages[12:321], 1):
        lines = list(re.finditer(r"(?m)^[ \t]*\S[^\n]*", page))
        if not re.fullmatch(rf"\s*\x91?\s*{page_no}\s*\x91?\s*", lines[-1][0]):
            raise ValueError(f"Unexpected page number on printed page {page_no}")
        if page_no in starts:
            if not lines[0][0].strip().startswith("CHAPTER "):
                raise ValueError(f"Unexpected chapter start on printed page {page_no}")
            header = {31: 3, 88: 4, 228: 3, 262: 3, 288: 3}.get(page_no, 2)
        else:
            header = (
                2
                if lines[0][0].strip()
                in {
                    "THE LETTERS",
                    "THE JOURNEY FROM PLATFORM",
                    "THE MAN",
                    "NORBERT THE",
                }
                else 1
            )
        lo = base + lines[header].start()
        hi = base + lines[-2].end()
        location = f"Chapter {bisect_right(starts, page_no)} · Page {page_no}"
        # Skip a possible continuation or split decorative capital. Never splice pages.
        for item in _spans(text, lo, hi, skip_first=True):
            yield (*item, location)
        base += len(page) + 1


def _editions(pdf_path):
    for number, title, author, first, last, digest in BOOKS:
        data = (
            RAW / ("oz.txt" if number == 55 else f"pilot-{number}.txt")
        ).read_bytes()
        if hashlib.sha256(data).hexdigest() != digest:
            raise ValueError(f"Unrecognized edition for {title}")
        yield (
            (
                f"pg-{number}",
                title,
                f"https://www.gutenberg.org/ebooks/{number}",
                digest,
                (
                    f"{author}. Project Gutenberg. US public domain, private pilot. "
                    "Check local rights and Gutenberg terms before distribution."
                ),
            ),
            _text_blocks(data.decode("utf-8-sig"), first, last),
        )
    if pdf_path is not None:
        path = Path(pdf_path).resolve(strict=True)
        if hashlib.sha256(path.read_bytes()).hexdigest() != PDF_HASH:
            raise ValueError("Private PDF differs from the audited edition")
        text = subprocess.check_output(
            ["pdftotext", "-layout", str(path), "-"]
        ).decode()
        yield (
            (
                "hp1-private",
                "Harry Potter and the Sorcerer’s Stone",
                "Private PDF, pdftotext -layout, printed pages 1–309",
                PDF_HASH,
                "J. K. Rowling. Copyrighted. Private reference only. No redistribution.",
            ),
            _pdf_blocks(text),
        )


def add_passages(db, pdf_path):
    """Add up to three candidates per sense, preserving existing reviews.

    Call inside a transaction. Passing None explicitly limits search to the five
    local Gutenberg texts. Missing passages remain pending (zero rows).
    """
    senses = defaultdict(list)
    for sense, word in db.execute(
        "SELECT s.id, w.spelling FROM sense s JOIN word w ON w.id=s.word_id"
    ):
        senses[word].append(sense)
    known = {r[0] for r in db.execute("SELECT spelling FROM word WHERE grade=0")}
    ranked = defaultdict(list)
    for source, blocks in _editions(pdf_path):
        db.execute(
            "INSERT INTO source VALUES(?,?,?,?,?) ON CONFLICT(id) DO NOTHING", source
        )
        pinned = db.execute(
            "SELECT sha256 FROM source WHERE id=?", (source[0],)
        ).fetchone()
        if pinned[0] != source[3]:
            raise ValueError(f"Edition changed for {source[0]}")
        for offset, raw, display, tokens, location in blocks:
            words = [normalize(t[0]) for t in tokens]
            for i, word in enumerate(words):
                if word not in senses or words.count(word) != 1:
                    continue
                token = tokens[i]
                if token[0][0].isupper():
                    # Burgess also capitalizes animal species after a determiner.
                    species = (
                        source[0] == "pg-2441"
                        and i > 0
                        and words[i - 1] in {"a", "an", "the"}
                        and not (i + 1 < len(tokens) and tokens[i + 1][0][0].isupper())
                    )
                    if not species:
                        continue
                unknown = sum(w not in known for w in words if w != word)
                score = (
                    3 * unknown
                    + abs(len(words) - 9)
                    + display.count(",")
                    + 3 * (len(words) > 15)
                )
                ranked[word].append(
                    (
                        score,
                        source[0],
                        location,
                        offset,
                        offset + len(raw),
                        raw,
                        display,
                        token.start(),
                        token.end(),
                    )
                )
    inserted = 0
    for word, ids in senses.items():
        for sense in ids:
            existing = db.execute(
                "SELECT display_text FROM passage WHERE sense_id=?", (sense,)
            ).fetchall()
            remaining = 3 - len(existing)
            seen = {row[0] for row in existing}
            for _, *candidate in sorted(ranked[word]):
                if remaining <= 0:
                    break
                display_text = candidate[5]
                if display_text in seen:
                    continue
                db.execute(
                    """INSERT INTO passage(sense_id,source_id,location,source_start,
                    source_end,raw_text,display_text,hit_start,hit_end) VALUES(?,?,?,?,?,?,?,?,?)""",
                    (sense, *candidate),
                )
                seen.add(display_text)
                remaining -= 1
                inserted += 1
    return inserted
