import sqlite3
import tempfile
import unittest
from pathlib import Path

from .batch import read_selection, us_definition_slot
from .context import phrases, save_phrases
from .division import divisions, save_divisions
from .store import DEFAULT, attach, connect, existing, first_sense_id, master


class SenseIdTests(unittest.TestCase):
    def test_stable_sync_ids(self):
        self.assertEqual(first_sense_id("bat", "n"), "bat.n.01")
        spellings = ["ice cream", "ice-cream", "ice_cream", "bat (club)", "a" * 100]
        ids = [first_sense_id(w, "n") for w in spellings]
        self.assertEqual(len(set(ids)), len(ids))
        for name, sid in zip(spellings, ids):
            self.assertRegex(sid, r"^[a-z0-9._-]{1,96}$")
            self.assertEqual(sid, first_sense_id(name, "n"))
            self.assertNotEqual(sid, first_sense_id(name, "v"))

    def test_group_order_uses_record_boundaries(self):
        words = ["ice cream", "bat (club)"] + [f"item{i}" for i in range(98)]
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)
            (folder / "content.psv").write_text("\n".join(words))
            groups = [" ".join(words[i : i + 9]) for i in range(0, 100, 9)]
            (folder / "groups.txt").write_text("\n".join(groups))
            self.assertEqual([row[0] for row in read_selection(folder)], words)
            (folder / "groups.txt").write_text("\n".join(reversed(groups)))
            with self.assertRaises(ValueError):
                read_selection(folder)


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

    def test_a_missing_library_is_named_and_never_replaced(self):
        path = self.path.with_name(DEFAULT.name)
        with self.assertRaisesRegex(FileNotFoundError, "No private library"):
            existing(path)
        path.with_name("lexirex.sqlite3").touch()
        for read in (existing, connect):
            with self.assertRaisesRegex(FileNotFoundError, "Rename lexirex.sqlite3 to talesaurus.sqlite3"):
                read(path)
        self.assertFalse(path.exists())
        path.symlink_to(self.path)
        self.assertEqual(existing(path), path)
        connect(path).close()

    def test_phrases_are_specific_to_the_sense_and_gloss(self):
        row = dict(id="equipment", spelling="bat", gloss="equipment", contextPhrase="a baseball bat")
        with self.db as db:
            save_phrases(db, [row])
            self.assertEqual(phrases(db), {"equipment": "a baseball bat"})
        with self.assertRaisesRegex(ValueError, "mismatch"), self.db as db:
            save_phrases(db, [dict(row, id="animal")])
        with self.db as db:
            db.execute("UPDATE sense SET gloss='new meaning' WHERE id='equipment'")
            self.assertEqual(phrases(db), {})

    def test_printed_breaks_belong_to_the_sense_and_preserve_spelling(self):
        rows = [{"id": "animal", "spelling": "bat", "wordBreaks": "bat"}]
        with self.db as db:
            save_divisions(db, rows)
            self.assertEqual(divisions(db), {"animal": "bat"})
        with self.assertRaisesRegex(ValueError, "mismatch"), self.db as db:
            save_divisions(db, [dict(rows[0], spelling="bee", wordBreaks="bee")])
        with self.assertRaisesRegex(ValueError, "Invalid printed"), self.db as db:
            save_divisions(db, [dict(rows[0], wordBreaks="ba·tt")])
        self.assertEqual(divisions(self.db), {"animal": "bat"})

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
            self.assertEqual(db.execute("PRAGMA user_version").fetchone()[0], 4)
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
