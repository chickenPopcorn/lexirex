"""Public build and private catalog boundaries, using synthetic content only."""

import json
import sqlite3
import unittest
from unittest.mock import patch

from assets.store import HERE
from web.build import settings, words


class ExportTests(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.addCleanup(self.db.close)
        self.db.row_factory = sqlite3.Row
        self.db.executescript((HERE / "schema.sql").read_text())
        self.db.executescript((HERE / "002_review.sql").read_text())
        self.db.executescript("""
            insert into word(spelling,grade,method) values ('cat',0,'fixture');
            insert into sense values ('cat.n.01',1,'n','A pet.','kæt','en-US','A cat.','pending');
            insert into batch(id,selection_rule) values ('k-stretch-01','fixture');
            insert into selection values ('k-stretch-01','cat.n.01',1);
            insert into source values ('test','Private','Private',printf('%064d',1),'Private');
            insert into passage(sense_id,source_id,location,source_start,source_end,raw_text,display_text,hit_start,hit_end,review)
              values ('cat.n.01','test','private',0,7,'The cat','The cat',4,7,'approved');
        """)
        for ix, kind in enumerate(("illustration", "word_audio", "gloss_audio")):
            digest = str(ix) * 64
            mime = "image/webp" if ix == 0 else "audio/mpeg"
            self.db.execute(
                "insert into media values (?,?,?)", (digest, mime, b"fixture")
            )
            self.db.execute(
                """insert into asset(sense_id,kind,prompt,generator,metadata,media_hash,state)
                values('cat.n.01',?,'prompt','test',?,?,'draft')""",
                (kind, json.dumps({"locale": "en-US"}), digest),
            )

    def test_drafts_are_local(self):
        self.assertEqual(words(self.db), [])
        self.assertEqual(len(words(self.db, preview=True)), 1)
        self.db.execute("update sense set review='approved'")
        with self.assertRaisesRegex(ValueError, "Missing approved media"):
            words(self.db)
        self.db.execute("update asset set state='approved'")
        data = words(self.db)
        self.assertEqual(len(data), 1)
        self.assertNotIn("The cat", json.dumps(data))
        self.assertNotIn("source_id", json.dumps(data))
        self.db.execute(
            """update asset set metadata='{"locale":"en-GB"}' where kind='gloss_audio'"""
        )
        with self.assertRaises(ValueError):
            words(self.db)

    def test_invalid_sense_id_stops_export(self):
        self.db.executescript("""
            insert into sense values ('cat (pet).n.01',1,'n','A pet.','kæt','en-US','A cat.','approved');
            insert into selection values ('k-stretch-01','cat (pet).n.01',2);
        """)
        for preview in (True, False):
            with self.assertRaisesRegex(ValueError, "Invalid sense ID"):
                words(self.db, preview)

    def test_secret_keys_are_refused(self):
        with patch.dict(
            "os.environ",
            {
                "TALESAURUS_SUPABASE_URL": "https://example.com",
                "TALESAURUS_SUPABASE_PUBLISHABLE_KEY": "sb_secret_TEST",
            },
        ):
            with self.assertRaises(ValueError):
                settings(False)
            self.assertEqual(settings(True), {"preview": True})
