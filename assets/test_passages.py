"""Small invented fixtures. No private books, network or production DB needed."""

import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from assets.passages import _pdf_blocks, _spans, _text_blocks, add_passages
from assets.store import connect


class PassageTests(unittest.TestCase):
    def test_offsets_include_front_matter_and_crlf(self):
        data = "Front matter\r\n\r\n“Look at my\r\nnew kite!”\r\n\r\nIndex"
        [item] = _text_blocks(data, 3, 4)
        pos, raw, display, tokens, location = item
        self.assertEqual(location, "Line 3")
        self.assertEqual(data[pos : pos + len(raw)], raw)
        self.assertIn("\r\n", raw)
        self.assertEqual(display, "“Look at my new kite!”")
        self.assertEqual(display[slice(*tokens[-1].span())], "kite")

    def test_exclude_fragments_and_unsafe_text(self):
        data = "Short fragment\n\nTwo of my soldiers died. Another partial text"
        self.assertFalse(list(_spans(data, 0, len(data))))
        with self.assertRaises(ValueError):
            list(_pdf_blocks("An unaudited edition"))

    def test_limit_reimport_and_token_boundaries(self):
        data = (
            "My cat loves a boat. The cat jumped over me. We have a cat. "
            "Is the cat nice? Look at that cat-like face. I saw a caterpillar. "
            "Where is the cat’s hat? Cat is our new neighbor."
        )
        source = ("book", "Test", "local", "a" * 64, "Fixture")

        def books(_):
            yield source, ((*record, "Line 1") for record in _spans(data, 0, len(data)))

        with (
            tempfile.TemporaryDirectory() as tmp,
            patch("assets.passages._editions", books),
        ):
            db = connect(Path(tmp) / "test.sqlite")
            self.addCleanup(db.close)
            with db:
                db.execute(
                    "INSERT INTO word(spelling,grade,method) VALUES ('cat',0,'test')"
                )
                db.execute("""INSERT INTO sense(id,word_id,pos,gloss,ipa,locale,image_description)
                            VALUES ('cat.n',1,'n','animal','kæt','en','cat')""")
                self.assertEqual(add_passages(db, None), 3)
                db.execute("UPDATE passage SET review='rejected' WHERE id=1")
                self.assertEqual(add_passages(db, None), 0)
            for row in db.execute("SELECT * FROM passage ORDER BY id"):
                self.assertEqual(
                    row["review"], "rejected" if row["id"] == 1 else "candidate"
                )
                self.assertEqual(
                    data[row["source_start"] : row["source_end"]], row["raw_text"]
                )
                self.assertEqual(
                    row["display_text"][row["hit_start"] : row["hit_end"]], "cat"
                )
                self.assertNotRegex(row["display_text"], r"cat[-’e]")
            self.assertFalse(list(db.execute("PRAGMA foreign_key_check")))
