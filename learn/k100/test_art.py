"""Synthetic checks for the private watercolor workflow. No artwork or browser required."""
import tempfile
import unittest
from pathlib import Path

from assets.store import attach, connect, master
from .art import prompt, reference


class ArtworkTests(unittest.TestCase):
    def test_single_and_batch_are_distinct(self):
        self.assertIn("3:2", prompt(["A new shoot"]))
        subjects = [f"plant {i}" for i in range(9)]
        self.assertIn("Row 2: plant 3 / plant 4 / plant 5", prompt(subjects))
        with self.assertRaises(ValueError):
            prompt(subjects[:-1])

    def test_poses_require_anchor_and_complete_action(self):
        beats = ["open", "closing", "closed", "opening"]
        for invalid in (dict(anchor=None, beats=beats), dict(anchor="eye", beats=beats[:-1])):
            with self.assertRaises(ValueError):
                prompt(["blink"], (2, 2), **invalid)
        text = prompt(["blink"], (2, 2), beats, "eye corner", True)
        self.assertIn("Row 2, column 1: closed", text)
        self.assertIn("eye corner", text)
        self.assertIn("Clear alpha", text)

    def test_reference_uses_correct_sense_and_original_prompt(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)
            path = folder / "library.sqlite3"
            db = connect(path)
            with db:
                db.execute("INSERT INTO word(spelling,grade,method) VALUES('bat',0,'fixture')")
                for sid in ("bat.n.01", "bat.n.02"):
                    db.execute("""INSERT INTO sense(id,word_id,pos,gloss,ipa,locale,image_description)
                                  VALUES(?,1,'n',?,'bæt','en-US',?)""", (sid, sid, sid))
                db.execute("""INSERT INTO asset(sense_id,kind,prompt,generator)
                              VALUES('bat.n.01','illustration','crop','pending')""")
                parent = master(db, "sheet", b"sheet", "image/png", "test", "sent prompt", {})
                attach(db, 1, b"painting", "image/webp", "test", {"crop_xywh": [0,0,8,8]}, parent)
            db.close()
            before = path.read_bytes()
            row = reference("bat.n.01", folder, path)
            self.assertEqual(row["original_prompt"], "sent prompt")
            self.assertEqual(row["metadata"]["crop_xywh"], [0,0,8,8])
            self.assertEqual((folder / "bat.n.01.webp").read_bytes(), b"painting")
            self.assertIsNone(reference("bat.n.02", folder, path)["media_hash"])
            with self.assertRaises(ValueError):
                reference("bat.n.03", folder, path)
            self.assertEqual(path.read_bytes(), before)
