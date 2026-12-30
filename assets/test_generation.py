"""Exercise the batch handoff without model calls, real books or production credentials."""

import importlib.util
import shutil
import tempfile
import unittest
import wave
from pathlib import Path
from unittest.mock import patch

from assets.generation.__main__ import (
    batch_path,
    build,
    claim,
    job_state,
    manifest,
    prepare,
    source,
)
from assets.generation.jobs import candidates, read, write
from assets.store import connect

MEDIA = all(importlib.util.find_spec(n) for n in ("numpy", "scipy", "PIL")) and all(
    shutil.which(name) for name in ("ffmpeg", "cwebp")
)


def card(word="fern"):
    return {
        "word": word,
        "wordBreaks": word,
        "pos": "n",
        "ipa": "fɝn",
        "gloss": "A plant with long leaves.",
        "scene": "A fern unfurls in four stages.",
        "poster": 3,
        "action": "grow",
        "alt": "A frond opens.",
    }


class Planning(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.folder = Path(tmp.name) / "example"

    def test_context_is_display_only_and_requires_one_exact_word(self):
        for invalid in ("fern", "a fernery", "a fern fern", "a fer·n", "a <fern>", "a  fern", None):
            with self.subTest(invalid=invalid), self.assertRaisesRegex(ValueError, "contextPhrase"):
                prepare(self.folder, [dict(card(), contextPhrase=invalid)])
        prepare(self.folder, [dict(card(), contextPhrase="a green fern")])
        data = manifest(self.folder)
        self.assertEqual(data["cards"][0]["contextPhrase"], "a green fern")
        self.assertEqual(data["cards"][0]["id"], "fern.n.01")
        voice = next(j for j in data["jobs"] if j["kind"] == "word")
        self.assertEqual(voice["request"]["transcript"][0]["text"], "Fern.")

    def test_inventory_excludes_existing_and_unsupported_spellings(self):
        path = self.folder.with_suffix(".sqlite3")
        db = connect(path)
        self.addCleanup(db.close)
        with db:
            db.executescript("""
              INSERT INTO source VALUES ('t','test','local',printf('%064d',1),'test');
              INSERT INTO word(spelling,grade,method,median_age,sensitivity_grade)
                VALUES ('fern',0,'rating',5.8,0), ('seed',0,'rating',5.8,0),
                       ('tree',0,'rating',5.9,0), ('twig',0,'rating',6,1),
                       ('gaol',0,'rating',5.8,0);
              INSERT INTO evidence VALUES (1,'t',1,'{}'),(2,'t',2,'{}'),(4,'t',4,'{}');
              INSERT INTO sense VALUES ('seed.n.01',2,'n','test','test','en-US','test','pending');
              INSERT INTO batch(id,selection_rule) VALUES ('prior','test');
              INSERT INTO evidence VALUES(5,'t',5,'{}');
              INSERT INTO selection VALUES ('prior','seed.n.01',1);
            """)
        self.assertEqual(candidates(path), ["fern"])

    def test_order_partial_sheet_and_audio_windows(self):
        words = ["fern " + chr(97 + i // 26) + chr(97 + i % 26) for i in range(101)]
        prepare(self.folder, [card(w) for w in words])
        data = manifest(self.folder)
        for kind in ("sheet", "word", "gloss"):
            jobs = [j for j in data["jobs"] if j["kind"] == kind]
            self.assertEqual(
                [sid for j in jobs for sid in j["ids"]], [c["id"] for c in data["cards"]]
            )
            if kind == "sheet":
                self.assertEqual(len(jobs), 26)
                self.assertEqual(len(jobs[-1]["ids"]), 1)
                continue
            for job in jobs:
                script = job["request"]
                self.assertLessEqual(script["seconds"], 90)
                previous = 0
                for line in script["transcript"]:
                    self.assertGreater(line["start"], previous)
                    self.assertLess(line["end"], script["seconds"])
                    previous = line["end"]

    def test_no_duplicate_submissions_or_overwrites(self):
        prepare(self.folder, [card()])
        job = claim(self.folder, "word")
        self.assertEqual(job_state(self.folder, job), "check receipt")
        self.assertIsNone(claim(self.folder, "word"))
        Path(job["save_as"]).touch()
        self.assertEqual(job_state(self.folder, job), "present")
        self.assertIsNone(claim(self.folder, "word"))
        with self.assertRaises(FileExistsError):
            prepare(self.folder, [card()])
        with self.assertRaisesRegex(ValueError, "Missing inputs"):
            build(self.folder)

    def test_printed_breaks_are_required_but_never_spoken(self):
        row = card("sunflower")
        row.pop("wordBreaks")
        with self.assertRaisesRegex(ValueError, "wordBreaks"):
            prepare(self.folder, [row])
        for bad in ("sun·flour", "·sunflower", "sun·flower·", "sun··flower", "sun.flower"):
            with self.assertRaises(ValueError):
                prepare(self.folder, [dict(row, wordBreaks=bad)])
        prepare(self.folder, [dict(row, wordBreaks="sun·flow·er")])
        data = manifest(self.folder)
        self.assertEqual(data["cards"][0]["wordBreaks"], "sun·flow·er")
        word = next(job for job in data["jobs"] if job["kind"] == "word")
        self.assertEqual(word["request"]["transcript"][0]["text"], "Sunflower.")

    def test_grade_words_preserve_case_and_grammar(self):
        rows = [
            dict(card("November"), ipa="noʊˈvɛmbɚ", wordBreaks="No·vem·ber"),
            dict(card("anybody"), pos="pron", wordBreaks="any·body"),
            dict(card("upon"), pos="prep", wordBreaks="up·on"),
            dict(card("poof"), pos="interj"),
            dict(card("TV"), ipa="ˌtiˈvi"),
        ]
        prepare(self.folder, rows)
        batch = manifest(self.folder)
        self.assertEqual(batch["cards"][0]["word"], "November")
        self.assertEqual(batch["cards"][0]["id"], "november.n.01")
        self.assertEqual(batch["cards"][1]["id"], "anybody.pron.01")
        self.assertEqual(batch["cards"][4]["id"], "tv.n.01")
        job = next(j for j in batch["jobs"] if j["kind"] == "word")
        self.assertEqual(job["request"]["transcript"][4]["text"], "TV.")
        with self.assertRaisesRegex(ValueError, "duplicate"):
            prepare(self.folder, [card("May"), card("may")])

    def test_additional_sense_preserves_the_existing_spelling(self):
        for invalid in (0, 1, True, 100, "2"):
            with self.assertRaisesRegex(ValueError, "numbered sense"):
                prepare(self.folder, [dict(card("bat"), senseNumber=invalid)])
        prepare(self.folder, [dict(card("bat"), senseNumber=2)])
        data = manifest(self.folder)
        self.assertEqual(data["cards"][0]["id"], "bat.n.02")
        self.assertEqual(data["cards"][0]["word"], "bat")

    def test_validation(self):
        for bad in ("../tmp", "x/y", "..", ""):
            with self.assertRaises(ValueError):
                batch_path(bad)
        for rows in (
            [card(), card()],
            [card("../out")],
            [dict(card(), poster=4)],
            [dict(card(), action="unknown")],
            [dict(card(), gloss="")],
        ):
            with self.assertRaises(ValueError):
                prepare(self.folder, rows)
        prepare(self.folder, [card()])
        script = self.folder / "audio/word-001.json"
        request = read(script)
        request["transcript"][0]["text"] = "Something else"
        write(script, request)
        with self.assertRaisesRegex(ValueError, "Transcript differs"):
            manifest(self.folder)


@unittest.skipUnless(MEDIA, "Install the generation requirements, ffmpeg and cwebp for media tests")
class Processing(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.folder = Path(tmp.name) / "example"
        prepare(self.folder, [dict(card(), contextPhrase="a green fern"), card("seed")])
        for job in manifest(self.folder)["jobs"]:
            path = source(self.folder, job)
            if job["kind"] == "sheet":
                from PIL import Image, ImageDraw

                im = Image.new("RGB", (1024, 1024), "white")
                draw = ImageDraw.Draw(im)
                for y in (20, 276):
                    for x in range(0, 1024, 256):
                        draw.ellipse((x + 35, y + 15, x + 135, y + 160), fill="green")
                im.save(path)
            else:
                self.make_audio(path, job["request"])

    def make_audio(self, path, request):
        import numpy as np

        rate = 16000
        data = np.zeros(round(request["seconds"] * rate), dtype="<i2")
        for row in request["transcript"]:
            a, b = round(rate * row["start"]), round(rate * row["end"])
            data[a:b] = np.sin(np.arange(b - a) * 0.14) * 7000
        with wave.open(str(path), "wb") as f:
            f.setparams((1, 2, rate, 0, "NONE", ""))
            f.writeframes(data.tobytes())

    def test_first_clip_keeps_early_consonant_and_respects_later_cuts(self):
        from assets.generation.audio import split

        job = next(j for j in manifest(self.folder)["jobs"] if j["kind"] == "gloss")
        request = job["request"]
        self.assertEqual(request["transcript"][0]["start"], 0.5)
        lines = [dict(r) for r in request["transcript"]]
        lines[0]["start"] = 0.02
        audio = self.folder / "audio"
        self.make_audio(audio / (job["name"] + ".wav"), dict(request, transcript=lines))
        out = self.folder / "onsets"
        out.mkdir()
        first, second = split(job, audio, out, {})
        self.assertEqual(first["start"], 0)
        self.assertIn("speech near cut", first["flags"])
        self.assertGreaterEqual(second["start"], lines[1]["start"] - 0.12)
        self.assertLess(first["end"], second["start"])

    def test_shared_pause_keeps_crossing_speech_on_the_correct_side(self):
        from assets.generation.audio import split

        job = next(j for j in manifest(self.folder)["jobs"] if j["kind"] == "gloss")
        request = job["request"]
        left, right = request["transcript"]
        middle = (left["end"] + right["start"]) / 2
        folder = self.folder / "audio"
        for shift in (-0.68, 0.68):
            with self.subTest(shift=shift):
                lines = [dict(left, end=left["end"] + shift), dict(right, start=right["start"] + shift)]
                self.make_audio(folder / (job["name"] + ".wav"), dict(request, transcript=lines))
                out = self.folder / str(shift)
                out.mkdir()
                first, second = split(job, folder, out, {})
                self.assertAlmostEqual(first["end"], lines[0]["end"] + 0.16, delta=0.03)
                self.assertAlmostEqual(second["start"], lines[1]["start"] - 0.1, delta=0.02)
                self.assertLess(first["end"], second["start"])
                self.assertFalse(first["end"] < middle < second["start"])

    def test_shared_pause_does_not_guess_during_continuous_speech(self):
        import numpy as np

        from assets.generation.audio import shared_pause

        left, right = {"start": 0, "end": 1}, {"start": 2, "end": 3}
        sound = np.ones(48000)
        self.assertIsNone(shared_pause(sound, 16000, left, right))
        sound[16000:32000] = 0
        self.assertIsNone(shared_pause(sound, 16000, left, right))

    def test_end_to_end_and_asr_flags(self):
        original = self.folder / "audio/word-001.wav"
        before = original.read_bytes()
        with patch("assets.generation.audio.recognizer", return_value=lambda file: "FERN!"):
            out = build(self.folder, model="test")
        clips = read(out / "clips.json")
        self.assertEqual(len(clips), 4)
        self.assertFalse(clips[0]["flags"])
        self.assertIn("transcript mismatch", clips[1]["flags"])
        self.assertEqual(original.read_bytes(), before)
        self.assertEqual(read(out / "plan.json")["seed.n.01"][5][0], [0, 256, 256, 256])
        self.assertEqual(len(read(out / "metadata.json")["assets"]), 6)
        self.assertEqual(read(out / "metadata.json")["cards"][0]["wordBreaks"], "fern")
        self.assertEqual(read(out / "review.json")[0]["divisionReview"], "pending")
        self.assertEqual(read(out / "review.json")[0]["contextReview"], "pending")
        self.assertEqual(read(out / "metadata.json")["cards"][0]["contextPhrase"], "a green fern")
        self.assertNotIn("contextPhrase", read(out / "metadata.json")["cards"][1])
        self.assertIn('"contextPhrase":"a green fern"', (out / "review.html").read_text())
        self.assertIn("data:audio/mpeg;base64,", (out / "review.html").read_text())
        self.assertTrue(all(c["decision"] == "pending" for c in read(out / "review.json")))

    def test_intentional_silent_gloss_and_recut(self):
        (self.folder / "audio/gloss-001.wav").unlink()
        with self.assertRaisesRegex(ValueError, "gloss-001.wav"):
            build(self.folder)
        silent = ["gloss-001"]
        out = build(self.folder, silent=silent)
        self.assertNotIn("meaningVoice", read(out / "deck.json")["deck"][0])
        write(
            self.folder / "takes.json",
            {"word-001/fern.n.01": {"wav": "word-001.wav", "start": 0.35, "end": 1.34}},
        )
        revised = build(self.folder, silent=silent, audio_only=True)
        cut = read(revised / "clips.json")[0]
        self.assertIn("speech near cut", cut["flags"])
        self.assertGreater(read(out / "clips.json")[0]["end"], cut["end"])
        self.assertFalse((revised / "deck.json").exists())

    def test_silent_segment_leaves_no_partial_review(self):
        import numpy as np

        from .generation.audio import trim

        with self.assertRaisesRegex(ValueError, "Silent"):
            trim(np.zeros(16000), 16000, 0, 1)
        write(
            self.folder / "takes.json",
            {"word-001/fern.n.01": {"wav": "word-001.wav", "start": 0, "end": 0.3}},
        )
        with self.assertRaisesRegex(ValueError, "Silent"):
            build(self.folder)
        self.assertFalse(list(self.folder.glob("review-*")))
