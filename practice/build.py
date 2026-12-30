"""Assemble the private offline practice companion to the three Learn cards."""

import base64
import json
import shutil
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent))
from design.stock import inline_stock

PRIVATE = HERE.parent / ".private"
OUTPUT = PRIVATE / "cards"
VOICE = PRIVATE / "pronounce" / "practice"
MODULES = ("listen", "match", "spell", "meaning", "odd", "relations")


def uri(path):
    mime = {".webp": "image/webp", ".png": "image/png", ".mp3": "audio/mpeg"}[
        path.suffix
    ]
    return "data:" + mime + ";base64," + base64.b64encode(path.read_bytes()).decode()


def build():
    learn = (OUTPUT / "index.html").read_text()
    design = HERE.parent / "design"
    brand = design / "brand"
    palette = (design / "colors.css").read_text()
    compare = (HERE.parent / "learn/compare.html").read_text()
    (OUTPUT / "compare.html").write_text(compare.replace("/* COLORS */", palette))
    head = (brand / "head.html").read_text()
    for pattern in (
        "favicon.ico",
        "favicon-*.png",
        "apple-touch-icon.png",
        "icon-*.png",
        "maskable-*.png",
        "site.webmanifest",
    ):
        for icon in brand.glob(pattern):
            shutil.copyfile(icon, OUTPUT / icon.name)
    if head not in learn:
        learn = learn.replace("</head>", head + "</head>")
        (OUTPUT / "index.html").write_text(learn)
    fonts = learn.split("<style>")[1].split("* {box-sizing")[0]
    licenses = learn[
        learn.index('<template id="font-licenses">') : learn.index("</body>")
    ]
    cards = json.loads(learn.split("const deck=")[1].split(";\nconst el=")[0])
    assert [c["word"] for c in cards] == ["balloon", "flutter", "honey"]
    lines = json.loads((VOICE / "lines.json").read_text())
    for card in cards:
        word = card["word"]
        card["meaning"] = lines[word]
        card["meaningVoice"] = uri(VOICE / (word + ".mp3"))
        for key in ("full", "sentenceStart", "sentence"):
            card.pop(key)
    sounds = {
        key: uri(VOICE / (key + ".mp3"))
        for key in ("hot", "big", "quick", "happy", "odd", "similar", "opposite")
    }
    sounds.update({path.stem: uri(path) for path in (VOICE / "choices").glob("*.mp3")})
    media = dict(
        logo=uri(brand / "reader-256.png"),
        deck=cards,
        sounds=sounds,
        illustrations=uri(PRIVATE / "design/groups.webp"),
        relationArt={
            key: uri(PRIVATE / "design" / (key + ".webp"))
            for key in ("things", "animals")
        },
    )
    arrow = (
        learn.split("const arrow=`")[1]
        .split("`;")[0]
        .replace("<svg ", '<svg class="arrow" ')
    )
    speaker = (design / "speaker.svg").read_text().strip()
    page = (HERE / "view.html").read_text()
    page = page.replace("/* COLORS */", palette)
    css = "\n".join(
        path.read_text()
        for path in (
            design / "paper-card.css",
            HERE / "listen.css",
            HERE / "spell.css",
            HERE / "odd.css",
            HERE / "relations.css",
        )
    )
    page = page.replace("</style>", css + inline_stock() + "</style>", 1)
    page = page.replace("</head>", head + "</head>")
    page = page.replace("/*FONTS*/", fonts).replace("</body>", licenses + "</body>")
    page = page.replace("/*ARROW*/", json.dumps(arrow)).replace(
        "/*SPEAKER*/", json.dumps(speaker)
    )
    page = page.replace(
        "/*ACTIVITIES*/",
        (HERE.parent / "learn/memory.js").read_text()
        + (design / "paper-card.js").read_text()
        + "\n".join((HERE / (n + ".js")).read_text() for n in MODULES),
    )
    page = page.replace("/*SHELL*/", (HERE / "shell.js").read_text())
    page = page.replace("/*MEDIA*/", json.dumps(media).replace("<", r"\u003c"))
    (OUTPUT / "practice.html").write_text(page)


if __name__ == "__main__":
    build()
