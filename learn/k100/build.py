"""Build two self-contained private review pages from a read-only batch snapshot."""
import csv
import json
import re
import sqlite3
from pathlib import Path
from assets.review import export, typography, uri
from assets.store import DEFAULT, ROOT

HERE = Path(__file__).resolve().parent
PRIVATE = ROOT / ".private"
ART = PRIVATE / "story"
OUT = PRIVATE / "cards"
SOURCE = ROOT / "research/motion"


def build():
    OUT.mkdir(parents=True, exist_ok=True)
    plan = json.loads((HERE / "plan.json").read_text())
    db = sqlite3.connect(DEFAULT.resolve().as_uri() + "?mode=ro", uri=True)
    db.row_factory = sqlite3.Row
    try:
        records = export(db, DEFAULT.parent, story_ids=set(plan))
    finally:
        db.close()
    ids = {r["sense_id"] for r in records}
    if len(ids) != 100 or len(records) != 100 or not plan.keys() <= ids:
        raise ValueError("Expected the first 100 senses and a matching motion plan")
    if len(set(v[0] for v in plan.values())) != len(plan):
        raise ValueError("Duplicate animation name")
    assets = {key: uri("image/webp", (ART / (key+".webp")).read_bytes())
              for key in ("movement", "change", "hands", "play", "nature", "banana")}
    assets["hare-poses"] = uri("image/webp", (PRIVATE/"motion-lab/hare-poses.webp").read_bytes())
    page = (HERE / "deck.html").read_text()
    review = (DEFAULT.parent / "review.html").read_text()
    fonts, licenses = typography()
    styles = fonts + (ROOT / "design/colors.css").read_text()
    fields = ("sense_id", "spelling", "ipa", "gloss", "illustration", "word_audio", "gloss_audio")
    items = [{field: r[field] for field in fields} for r in records]
    if not all(all(row.values()) for row in items):
        raise ValueError("Missing draft word, definition or media")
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
        "DECK": (HERE/"deck.js").read_text(),
        "CARDS": encode(items), "PLAN": encode(plan), "MEDIA": encode(assets),
    }.items():
        page = page.replace("{{"+key+"}}",value)
    details = (HERE / "details.js").read_text()
    extra = re.findall(r"^detail\('([^']+)'", details, re.M)
    if len(extra)!=len(ids)-len(plan) or set(extra)!=ids-set(plan):
        raise ValueError("Each remaining sense must have exactly one detail")
    # Additional painted poses live only in the Lively build. Leave the
    # original deck and its reduced-motion posters available offline.
    poses = {
        name: uri("image/webp", (ART / (name + ".webp")).read_bytes())
        for name in ("robin", "parrot", "beaver", "eagle", "eyelash", "cucumber", "grumpy", "helm-clear",
                     "porch", "porch-back", "porch-front")
    }
    details = (HERE / "porch.js").read_text() + details
    lively = page.replace("{{DETAILS}}", "Object.assign(media,"+encode(poses)+");\n"+details)
    page = page.replace("{{DETAILS}}","")
    if re.search(r"\{\{[A-Z]+\}\}",page):
        raise ValueError("Unfilled template")
    (OUT / "k-lively.html").write_text(lively)
    (OUT / "k-story.html").write_text(page)
    (OUT / "k-review.html").write_text(review)
    with (ART / "review.csv").open('w',newline='') as f:
        writer=csv.writer(f)
        writer.writerow(["position","word","sense","mode","duration_ms","direction","existing_art_note"])
        for r in records:
            sid=r["sense_id"]
            _,ms,cue=plan.get(sid,("",0,"Still"))
            writer.writerow([r['position'],r['spelling'],sid,"Story" if ms else "Still",ms,cue,r.get('flag')])
    print(f"{len(records)} drafts · {len(plan)} stories · {len(extra)} optional details")


if __name__ == '__main__':
    build()
