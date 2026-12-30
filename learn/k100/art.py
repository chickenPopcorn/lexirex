"""Prepare private watercolor prompts and review a built animated card, without generating art."""
import argparse
import base64
import hashlib
import json
import os
import re
import sqlite3
import subprocess
import tempfile
from contextlib import closing
from pathlib import Path

from assets.store import DEFAULT, ROOT, existing

HERE = Path(__file__).resolve().parent
PRIVATE = ROOT / ".private"
STYLE = (
    "Original naturalistic watercolor for an early reader's picture book. "
    "Transparent washes, irregular dry brush accents, soft lost edges, natural pigments "
    "and believable proportions. Keep a clear silhouette at small size. "
    "No lettering, borders, grid lines, arrows, motion trails, heavy outlines or glossy 3D."
)


def reference(sid, folder, database=DEFAULT):
    """Export only the selected illustration, its provenance and visual brief."""
    with closing(sqlite3.connect(existing(database).resolve().as_uri() + "?mode=ro", uri=True)) as db:
        db.row_factory = sqlite3.Row
        row = db.execute("""
            SELECT s.id, s.pos, s.gloss, s.image_description, a.version, a.state, a.note, a.metadata,
                   a.generator, parent.generator AS sheet_generator,
                   a.media_hash, m.mime, m.content, parent.media_hash AS sheet_hash,
                   coalesce(parent.prompt, a.prompt) AS original_prompt
            FROM sense s LEFT JOIN asset a ON a.sense_id=s.id AND a.kind='illustration'
              AND a.state IN ('draft','approved')
            LEFT JOIN media m ON a.media_hash=m.sha256
            LEFT JOIN asset parent ON a.parent_id=parent.id
            WHERE s.id=? ORDER BY a.version DESC LIMIT 1
        """, (sid,)).fetchone()
    if not row:
        raise ValueError(f"Unknown sense {sid}. Use a stable ID or supply --subject for a new brief.")
    data = dict(row)
    image = data.pop("content")
    if image:
        if hashlib.sha256(image).hexdigest() != data["media_hash"]:
            raise ValueError("Reference digest mismatch")
        suffix = {"image/webp": "webp", "image/png": "png", "image/jpeg": "jpg"}[data["mime"]]
        (folder / f"{sid}.{suffix}").write_bytes(image)
        data["metadata"] = json.loads(data["metadata"])
    return data


def prompt(subjects, poses=None, beats=None, anchor=None, transparent=False):
    if any(not item.strip() for item in subjects):
        raise ValueError("Provide a visual subject for each sense.")
    if poses:
        cols, rows = poses
        if (len(subjects) != 1 or min(poses) < 1 or not (anchor or "").strip()
                or len(beats or []) != cols * rows or any(not beat.strip() for beat in beats)):
            raise ValueError("Use one subject, a fixed anchor and one quoted beat per pose.")
        paper = ("Isolated foreground only. Clear alpha outside and through every opening."
                 if transparent else "Pure white unprinted paper.")
        layout = (f"One continuous action in {cols} columns by {rows} rows of equal square cells. "
                  f"Canvas aspect ratio {cols}:{rows}. Read across, then down. {paper} "
                  "Match the reference identity, proportions, pigment, light, scale, camera and angle "
                  "in every cell. Leave clear margins even at maximum extension. "
                  "Keep the subject wholly inside each cell. Never draw the instructions or numbers.\n"
                  f"Subject: {subjects[0]}\nFixed throughout: {anchor}\n")
        return STYLE + "\n" + layout + "\n".join(
            f"Row {i // cols + 1}, column {i % cols + 1}: {beat}" for i, beat in enumerate(beats))
    if anchor or beats or transparent:
        raise ValueError("Pose options require --poses COLS ROWS.")
    if len(subjects) == 1:
        return (STYLE + "\n" + subjects[0] + "\nOne centered 3:2 landscape spot on pure white "
                "unprinted paper. Keep a little clear space on all sides. No backdrop or cast shadow.")
    if len(subjects) != 9:
        raise ValueError("Supply one sense or exactly nine in production order.")
    return (STYLE + "\nSquare white sheet of nine independent pictures. Invisible 3 by 3 grid. "
            "Center each subject with 12% clear margins on every side of its cell. "
            "No shared scene, cast shadows or cropping. Left to right.\n" +
            "\n".join(f"Row {i//3+1}: " + " / ".join(subjects[i:i+3]) for i in range(0, 9, 3)))


def movie(page, folder, duration):
    """Render the same timeline at 30 fps, independently of capture speed."""
    command = [
        "ffmpeg", "-v", "error", "-framerate", "30", "-f", "image2pipe", "-i", "-",
        "-c:v", "libx264", "-crf", "16", "-pix_fmt", "yuv420p", "-movflags", "+faststart",
        str(folder / "motion.mp4"),
    ]
    with subprocess.Popen(command, stdin=subprocess.PIPE) as encoder:
        for frame in range((duration * 30 + 999) // 1000 + 1):
            data = page.evaluate("""t => {
              paintScene(stories[plan[card.sense_id][0]], t, 'story');
              return canvas.toDataURL().split(',')[1];
            }""", min(1, frame * 1000 / (30 * duration)))
            encoder.stdin.write(base64.b64decode(data))
    if encoder.returncode:
        raise subprocess.CalledProcessError(encoder.returncode, command)


def proof(folder, sid, times, video):
    from playwright.sync_api import sync_playwright

    deck = PRIVATE / "cards/k-lively.html"
    errors = []
    with sync_playwright() as api:
        browser = api.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
        page = browser.new_page(viewport={"width": 1000, "height": 800}, reduced_motion="no-preference")
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.set_default_timeout(6000)
        page.goto(deck.as_uri() + "?hold")
        page.evaluate("""id => {
          const selected = words.find(w => w.sense_id === id);
          if (!selected) throw Error('Sense missing from this deck: '+id);
          choose(selected,false,false);
        }""", sid)
        page.wait_for_function("!canvas.hidden && !el('error').textContent")
        page.evaluate("document.fonts.ready")
        result = page.evaluate((HERE / "proof.js").read_text(), times)
        for name in ("strip", "poster"):
            image = base64.b64decode(result.pop(name).split(",", 1)[1])
            (folder / (name + ".png")).write_bytes(image)
        if video:
            movie(page, folder, result["duration_ms"])
        page.locator("article").screenshot(path=folder / "desktop.png")
        page.set_viewport_size({"width": 390, "height": 844})
        page.locator("article").screenshot(path=folder / "phone.png")
        page.locator("#picture").click()
        page.wait_for_function("clock && clock.currentTime>0 && !activeClip")
        page.keyboard.press("Escape")
        page.wait_for_function("!clock && !poster.hidden && canvas.hidden")
        page.emulate_media(reduced_motion="reduce")
        page.evaluate("present(false,false)")
        page.wait_for_function("reduced.matches && !clock && loopTimer===null && el('picture').disabled")
        page.wait_for_function("card.sense_id === 'hopscotch.n.01' ? !canvas.hidden : !poster.hidden")
        page.evaluate("poster.decode()")
        page.locator("article").screenshot(path=folder / "reduced.png")
        if errors:
            raise ValueError(errors)
        browser.close()
    result["deck_sha256"] = hashlib.sha256(deck.read_bytes()).hexdigest()
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    brief = commands.add_parser("brief", help="Prepare a single still, nine-up draft, or pose sheet")
    brief.add_argument("senses", nargs="+")
    brief.add_argument("--subject", help="One new visual brief, without a database lookup")
    brief.add_argument("--identity", help="Replace a still-specific description while retaining the library reference")
    brief.add_argument("--poses", nargs=2, type=int, metavar=("COLS", "ROWS"))
    brief.add_argument("--beats", nargs="+", help="One quoted description per cell in reading order")
    brief.add_argument("--anchor", help="What must stay fixed across the sequence")
    brief.add_argument("--transparent", action="store_true", help="Isolated foreground poses")
    capture = commands.add_parser("proof", help="Review a sense from the current offline deck")
    capture.add_argument("senses", nargs=1)
    capture.add_argument("--video", action="store_true", help="Render a silent MP4 using ffmpeg")
    capture.add_argument("--at", nargs="+", type=int, help="Specific sample times in ms, including contact")
    args = parser.parse_args()
    ids = args.senses
    if len(set(ids)) != len(ids) or any(not re.fullmatch(r"[\w-]+(?:\.[\w-]+)*", sid) for sid in ids):
        parser.error("Use distinct sense IDs without path separators.")
    if args.command == "brief":
        if args.identity is not None and (args.subject is not None or len(ids) != 1):
            parser.error("--identity is for one existing reference.")
        if args.subject is not None and len(ids) != 1:
            parser.error("--subject is for one new sense.")
    root = PRIVATE / "art-review"
    root.mkdir(parents=True, exist_ok=True, mode=0o700)
    folder = Path(tempfile.mkdtemp(prefix=f"{ids[0]}-{args.command}-", dir=root))
    if args.command == "brief":
        items = ([{"id": ids[0], "image_description": args.subject}] if args.subject is not None else
                 [reference(sid, folder) for sid in ids])
        subjects = [args.identity] if args.identity is not None else [item["image_description"] for item in items]
        text = prompt(subjects, args.poses, args.beats, args.anchor, args.transparent)
        (folder / "prompt.txt").write_text(text + "\n")
        report = {"sources": items, "poses": args.poses, "transparent_background": args.transparent}
    else:
        report = proof(folder, ids[0], args.at, args.video)
    (folder / "manifest.json").write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n")
    (folder / "review.md").write_text((HERE / "review.md").read_text().replace("{{SENSES}}", ", ".join(ids)))
    print(folder)


if __name__ == "__main__":
    try:
        main()
    except (ValueError, FileNotFoundError, sqlite3.OperationalError) as error:
        raise SystemExit(str(error)) from error
