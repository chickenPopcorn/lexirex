"""Build one private animation deck and its review grid from a read-only batch snapshot."""
import csv
import json
import re
import sqlite3
from pathlib import Path
from assets.review import export, typography, uri
from assets.store import DEFAULT, ROOT, existing

HERE = Path(__file__).resolve().parent
PRIVATE = ROOT / ".private"
ART = PRIVATE / "story"
OUT = PRIVATE / "cards"
SOURCE = ROOT / "research/motion"


def sheet_files():
    names = ("movement", "change", "hands", "play", "nature", "banana",
             "robin", "parrot", "beaver", "eagle", "eyelash", "cucumber", "grumpy", "furry",
             "helm-clear", "porch", "rocking", "hawk", "accident")
    extra = {f"k2-{n:02d}": PRIVATE / "k2/poses" / f"{n:02d}.webp" for n in range(1, 26)}
    return {**extra, **{name: ART / (name + ".webp") for name in names},
            "hare-poses": PRIVATE / "motion-lab/hare-poses.webp"}


def render(items, plan, assets, fonts="", licenses="", *, sequences_only=False):
    """Render a private review deck, optionally from a standalone batch of four-pose rows."""
    page = (HERE / "deck.html").read_text()
    styles = fonts + (ROOT / "design/colors.css").read_text()
    styles += (ROOT / "design/word-breaks.css").read_text()
    details = "" if sequences_only else (HERE/"details.js").read_text()

    def encode(value):
        return json.dumps(value, separators=(',', ':')).replace("<", r"\u003c")
    for key, value in {
        "STYLES": styles,
        "LICENSES": '<template id="licenses">'+licenses+'</template>',
        "SPEAKER": (ROOT / "design/speaker.svg").read_text(),
        "ARROW": (ROOT / "learn/cards.html").read_text().split("const arrow=`")[1].split("`;")[0],
        "SCENES": (SOURCE/"scenes.js").read_text(),
        "PAINT": (HERE/"paint.js").read_text(),
        "POSES": (HERE/"poses.js").read_text(),
        "DETAILS": details + "\n" + (HERE/"sequence.js").read_text(),
        "DECK": (ROOT / "design/word-breaks.js").read_text() + "\n" + (HERE/"deck.js").read_text(),
        "CARDS": encode(items), "PLAN": encode(plan), "MEDIA": encode(assets),
    }.items():
        page = page.replace("{{"+key+"}}",value)
    if re.search(r"\{\{[A-Z]+\}\}",page):
        raise ValueError("Unfilled template")
    return page


def build():
    OUT.mkdir(parents=True, exist_ok=True)
    plan = json.loads((HERE / "plan.json").read_text())
    db = sqlite3.connect(existing().resolve().as_uri() + "?mode=ro", uri=True)
    db.row_factory = sqlite3.Row
    try:
        records = export(db, DEFAULT.parent, story_ids=set(plan))
    finally:
        db.close()
    ids = {r["sense_id"] for r in records}
    if len(ids) == 100:
        plan = {k: v for k, v in plan.items() if len(v) == 3}
    if len(ids) not in (100, 200) or len(records) != len(ids) or set(plan) != ids:
        raise ValueError("Expected complete Kindergarten batches and a matching motion plan")
    if len(set(v[0] for v in plan.values())) != len(plan):
        raise ValueError("Duplicate animation name")
    assets = {key: uri("image/webp", path.read_bytes()) for key, path in sheet_files().items()
              if len(ids) == 200 or not key.startswith("k2-")}
    review = (DEFAULT.parent / "review.html").read_text()
    fonts, licenses = typography()
    fields = ("sense_id", "spelling", "ipa", "gloss", "illustration", "word_audio", "gloss_audio")
    items = [{field: r.get(field) for field in (*fields, "wordBreaks", "contextPhrase")} for r in records]
    if not all(all(row[f] for f in fields if f != "gloss_audio") for row in items):
        raise ValueError("Missing draft word, definition or media")
    page = render(items, plan, assets, fonts, licenses)
    (OUT / "k-lively.html").write_text(page)
    # Existing bookmarks should land on the same word in the single deck.
    (OUT / "k-story.html").write_text(
        '<!doctype html><meta charset="utf-8"><title>Talesaurus</title>'
        '<script>location.replace("k-lively.html"+location.search+location.hash)</script>'
        '<a href="k-lively.html">Open the word cards</a>'
    )
    (OUT / "k-review.html").write_text(review)
    with (ART / "review.csv").open('w',newline='') as f:
        writer=csv.writer(f)
        writer.writerow(["position","word","sense","mode","duration_ms","direction","existing_art_note"])
        for r in records:
            sid=r["sense_id"]
            _,ms,cue=plan[sid][:3]
            writer.writerow([r['position'],r['spelling'],sid,"Animated",ms,cue,r.get('flag')])
    print(f"{len(records)} animated cards · one deck")


if __name__ == '__main__':
    build()
