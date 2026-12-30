import sqlite3
import tempfile
import unittest
from pathlib import Path

from .batch import us_definition_slot
from .store import attach, connect, master


class StoreTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.path = Path(folder.name) / "test.sqlite3"
        self.db = connect(self.path)
        self.addCleanup(self.db.close)
        with self.db as db:
            db.execute(
                "INSERT INTO word(spelling,grade,method) VALUES('bat',0,'fixture')"
            )
            for sense in ("animal", "equipment"):
                db.execute(
                    """INSERT INTO sense(id,word_id,pos,gloss,ipa,locale,image_description)
                           VALUES(?,1,'n',?,'bæt','en-US','test')""",
                    (sense, sense),
                )
            db.execute("""INSERT INTO asset(sense_id,kind,prompt,generator)
                        VALUES('animal','illustration','paint','pending')""")

    def test_duplicate_media_is_idempotent_and_revisions_are_explicit(self):
        with self.db as db:
            for _ in range(2):
                parent = master(
                    db, "sheet", b"master", "image/png", "test", "paint", {}
                )
                attach(db, 1, b"crop", "image/webp", "test", {}, parent)
            with self.assertRaises(ValueError):
                attach(db, 1, b"different", "image/webp", "test", {}, parent)
            self.assertEqual(db.execute("SELECT count(*) FROM media").fetchone()[0], 2)
            self.assertFalse(db.execute("PRAGMA foreign_key_check").fetchall())
        with connect(self.path) as db:
            self.assertEqual(db.execute("PRAGMA user_version").fetchone()[0], 2)
            self.assertEqual(
                db.execute("SELECT state FROM asset WHERE id=1").fetchone()[0], "draft"
            )
        db.close()

    def test_cannot_approve_empty_art_or_attach_one_senses_passage_to_another(self):
        db = self.db
        with self.assertRaises(sqlite3.IntegrityError):
            db.execute("UPDATE asset SET state='approved' WHERE id=1")
        db.execute(
            "INSERT INTO source VALUES('test','Title','file',?,'test')", ("0" * 64,)
        )
        db.execute("""INSERT INTO passage(sense_id,source_id,location,source_start,source_end,
            raw_text,display_text,hit_start,hit_end) VALUES('animal','test','line',0,3,'bat','bat',0,3)""")
        with self.assertRaises(sqlite3.IntegrityError):
            db.execute("""INSERT INTO asset(sense_id,kind,passage_id,prompt,generator)
                      VALUES('equipment','passage_audio',1,'bat','test')""")

    def test_partial_import_rollback(self):
        with self.assertRaises(ValueError), self.db as db:
            attach(db, 1, b"crop", "image/webp", "test", {})
            attach(db, 44, b"bad", "audio/mpeg", "test", {})
        self.assertEqual(self.db.execute("SELECT count(*) FROM media").fetchone()[0], 0)
        self.assertEqual(
            self.db.execute("SELECT state FROM asset").fetchone()[0], "planned"
        )

    def test_us_definition_versions(self):
        with self.db as db:
            original = db.execute("""INSERT INTO asset(sense_id,kind,prompt,generator)
                                  VALUES('animal','gloss_audio','A flying animal.','test')""").lastrowid
            attach(db, original, b"old", "audio/mpeg", "test", {"locale": "en-GB"})
            with self.assertRaises(ValueError):
                us_definition_slot(db, original)
            db.execute("UPDATE asset SET note='British accent' WHERE id=?", (original,))
            replacement = us_definition_slot(db, original)
            attach(db, replacement, b"new", "audio/mpeg", "test", {"locale": "en-US"})
            db.execute("UPDATE asset SET state='rejected' WHERE id=?", (original,))
            self.assertEqual(us_definition_slot(db, original), replacement)
            takes = db.execute(
                "SELECT version,state,content FROM asset JOIN media ON sha256=media_hash ORDER BY version"
            )
            self.assertEqual(
                [tuple(r) for r in takes],
                [(1, "rejected", b"old"), (2, "draft", b"new")],
            )
