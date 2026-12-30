"""Build a public application shell or an isolated local prototype."""

import argparse
import base64
import json
import os
import re
import shutil
import sqlite3
from pathlib import Path

from assets.context import phrases
from assets.division import divisions
from assets.store import SENSE_ID
from assets.wordlist import load_selection

WEB = Path(__file__).resolve().parent
ROOT = WEB.parent
DESIGN = ROOT / "design"
PRIVATE = ROOT / ".private"
PREVIEW = PRIVATE / "v0"
PRACTICE = ROOT / "practice"
LEARN = ROOT / "learn"
MODULES = ["listen", "match", "spell", "meaning", "odd", "relations"]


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
    db = sqlite3.connect(
        (PRIVATE / "k/lexirex.sqlite3").as_uri() + "?mode=ro", uri=True
    )
    db.row_factory = sqlite3.Row
    try:
        deck = words(db, preview)
    finally:
        db.close()
    if preview and len(deck) not in (100, 200):
        raise ValueError("Check the Kindergarten preview library")
    selection = load_selection(PRIVATE / "generation/wordlist/selection.json")
    deck = [card for card in deck if selection.get(card["id"], {}).get("status", "keep") == "keep"]
    if not preview:
        if not deck:
            raise ValueError("No cleared words. No release catalog generated.")
        return {"deck": deck}
    audio = PRIVATE / "pronounce/practice"
    names = ["hot", "big", "quick", "happy", "odd", "similar", "opposite"]
    paths = [audio / (k + ".mp3") for k in names] + list(
        (audio / "choices").glob("*.mp3")
    )
    sounds = {p.stem: uri(p.read_bytes(), "audio/mpeg") for p in paths if p.exists()}

    def art(k):
        p = PRIVATE / "design" / (k + ".webp")
        return uri(p.read_bytes(), "image/webp") if p.exists() else None

    return {
        "deck": deck,
        "sounds": sounds,
        "illustrations": art("groups"),
        "relationArt": {k: art(k) for k in ("things", "animals")},
    }


def settings(preview):
    if preview:
        return {"preview": True}
    env = {}
    local = ROOT / ".env.local"
    if local.exists():
        for line in local.read_text().splitlines():
            k, _, v = line.partition("=")
            env[k.strip()] = v.strip().strip("\"'")

    def value(name):
        return os.getenv(name, env.get(name, ""))

    url = value("LEXIREX_SUPABASE_URL").rstrip("/")
    key = value("LEXIREX_SUPABASE_PUBLISHABLE_KEY")
    if (url or key) and (
        not re.fullmatch(r"https://[a-z0-9.-]+", url)
        or not key.startswith("sb_publishable_")
    ):
        raise ValueError(
            "Set the Talesaurus HTTPS URL and a publishable key. Secret keys are never bundled."
        )
    return {"preview": False, "url": url, "key": key}


def build(preview=False):
    config = settings(preview)
    out = PREVIEW if preview else ROOT / "dist"
    out.mkdir(parents=True, exist_ok=True)
    # Explicit file list. No recursive copying of the repository or private folders.
    brand = DESIGN / "brand"
    head = (brand / "head.html").read_text()
    for pattern in (
        "favicon*",
        "apple-touch-icon.png",
        "icon-*.png",
        "maskable-*.png",
        "site.webmanifest",
        "reader-256.png",
        "talesaurus-512.png",
    ):
        for file in brand.glob(pattern):
            shutil.copyfile(file, out / file.name)
    for file in (DESIGN / "fonts").iterdir():
        if file.suffix in (".ttf", ".txt"):
            shutil.copyfile(file, out / file.name)
    shutil.copyfile(DESIGN / "watercolor-paper.webp", out / "watercolor-paper.webp")
    vendor = ROOT / "node_modules/@supabase/supabase-js/dist/umd/supabase.js"
    shutil.copyfile(vendor, out / "supabase.js")
    shutil.copyfile(vendor.parents[2] / "LICENSE", out / "supabase.LICENSE.txt")
    for name in ("app", "sync", "session", "reader", "games", "ui", "library"):
        shutil.copyfile(WEB / f"{name}.js", out / f"{name}.js")
    # Renderer code and timings are public. All card art comes from the authorized library.
    motion = LEARN / "k100"
    painters = "\n".join([
        "const plan = " + (motion / "plan.json").read_text() + ";",
        (ROOT / "research/motion/scenes.js").read_text(),
        *[(motion / name).read_text() for name in ("poses.js", "paint.js", "details.js", "sequence.js")],
    ])
    (out / "motion.js").write_text((WEB / "motion.js").read_text().replace("/* PAINTERS */", painters))
    style = (
        (PRACTICE / "view.html").read_text().split("<style>")[1].split("</style>")[0]
    )
    style = style.replace("/* COLORS */", (DESIGN / "colors.css").read_text())
    style += "\n" + "\n".join(
        (PRACTICE / f"{n}.css").read_text()
        for n in ("listen", "spell", "relations", "odd")
    )
    effects = (LEARN / "remember.css").read_text()
    style += (
        "\n"
        + effects[
            effects.index(".stage>article{") : effects.index("@media(min-width:1100px)")
        ]
    )
    style += "\n" + "\n".join(
        f.read_text()
        for f in (DESIGN / "paper-card.css", DESIGN / "stock.css", WEB / "app.css", DESIGN / "word-breaks.css")
    )
    (out / "app.css").write_text(style)
    arrow = (
        (LEARN / "cards.html")
        .read_text()
        .split("const arrow=`")[1]
        .split("`;")[0]
        .replace("<svg ", '<svg class="arrow" ')
    )
    widgets = "\n".join(
        f.read_text()
        for f in [
            DESIGN / "paper-card.js",
            DESIGN / "word-breaks.js",
            LEARN / "effects.js",
            LEARN / "swipe.js",
            *[PRACTICE / f"{n}.js" for n in MODULES],
        ]
    )
    widgets += "\nexport {printHeadword,paperCard,departure,bindSwipe,bindCardArrows," + ",".join(MODULES) + "};\n"
    widgets += (
        "export const arrow="
        + json.dumps(arrow)
        + ",speaker="
        + json.dumps((DESIGN / "speaker.svg").read_text().strip())
        + ";"
    )
    (out / "widgets.js").write_text(widgets)
    (out / "config.js").write_text("export default " + json.dumps(config) + ";")
    (out / "index.html").write_text(
        (WEB / "index.html").read_text().replace("<!-- BRAND -->", head)
    )
    if preview:
        from learn.k100.build import sheet_files

        private = catalog(True)
        private["sheets"] = {name: uri(path.read_bytes(), "image/webp")
                             for name, path in sheet_files().items() if path.is_file()}
        (PRIVATE / "v0-catalog.json").write_text(json.dumps(private))
    print(
        "Built", out.name, "·", "local preview" if preview else "application shell only"
    )


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    group = p.add_mutually_exclusive_group()
    group.add_argument("--preview", action="store_true")
    group.add_argument("--release-catalog", action="store_true")
    args = p.parse_args()
    if args.release_catalog:
        target = PRIVATE / "release/catalog.json"
        target.parent.mkdir(parents=True, exist_ok=True)
        target.unlink(missing_ok=True)
        target.write_text(json.dumps(catalog(False)))
    else:
        build(args.preview)
