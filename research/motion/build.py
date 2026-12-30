"""Build the private, standalone Talesaurus motion study without changing Learn."""
from pathlib import Path
from base64 import b64encode
import json

HERE = Path(__file__).resolve().parent
root = HERE.parents[1]
local = root / ".private"
lab = local / "motion-lab"
design = local / "design"
cards = local / "cards"
media = {}


def embed(name, file):
    kind = {".webp": "image/webp", ".mp3": "audio/mpeg"}[file.suffix]
    media[name] = f"data:{kind};base64," + b64encode(file.read_bytes()).decode()


for key in ("honey", "balloon", "flight"):
    embed(key, design / (key + ".webp"))
for key in ("owl-poses", "hare-poses", "can", "blocks", "log"):
    embed(key, lab / (key + ".webp"))
for key in ("honey", "balloon", "flutter", "leap", "leaky", "wobbly"):
    location = design if key in ("honey", "balloon", "flutter") else local / "k/speech"
    embed(key + "Voice", location / (key + ".mp3"))

learn = (cards / "index.html").read_text()
parts = {
    "fonts": learn.split("<style>")[1].split("* {box-sizing")[0],
    "palette": (root / "design/colors.css").read_text(),
    "arrow": learn.split("const arrow=`")[1].split("`;")[0],
    "speaker": (root / "design/speaker.svg").read_text(),
    "licenses": learn[learn.index('<template id="font-licenses">'):learn.index("</body>")],
    "media": json.dumps(media),
    "scenes": (HERE / "scenes.js").read_text(),
    "player": (HERE / "player.js").read_text()
}
html = (HERE / "study.html").read_text()
for key, value in parts.items():
    html = html.replace("{{"+key+"}}", value)
(cards / "motion.html").write_text(html)
print("Standalone bytes", (cards / "motion.html").stat().st_size)
