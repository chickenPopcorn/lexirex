"""Build an isolated, offline Learn deck with the watercolor study's Story scenes."""
from base64 import b64encode
from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
PRIVATE = ROOT / ".private"
STUDY = ROOT / "research/motion"


def build(book):
    cards = PRIVATE / "cards"
    cards.mkdir(parents=True, exist_ok=True)
    owl = (PRIVATE / "motion-lab/owl-poses.webp").read_bytes()
    script = (ROOT / "learn/story.js").read_text()
    script = script.replace("/* SCENES */", (STUDY / "scenes.js").read_text())
    script = script.replace("{{OWL}}", b64encode(owl).decode("ascii"))
    subprocess.run([sys.executable, PRIVATE / "design/render.py", book], check=True)
    subprocess.run([sys.executable, ROOT / "practice/build.py"], check=True)
    path = cards / "index.html"
    html = path.read_text()
    if html.count("/* STORY */") != 1:
        raise ValueError("Expected one Story insertion point in the Learn template")
    path.write_text(html.replace("/* STORY */", script))
    subprocess.run([sys.executable, STUDY / "build.py"], check=True)


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit('Usage: python3 learn/build_story.py "$BOOK_PDF"')
    build(sys.argv[1])
