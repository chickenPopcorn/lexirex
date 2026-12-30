import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

import audit


class Rules(unittest.TestCase):
    def test_normalization(self):
        for s, expected in [
            ("  ＯＮＥ\tDay ", "one day"),
            ("Don’t", "don't"),
            ("null", "null"),
            ("Straße", "strasse"),
            ("cats", "cats"),
            ("colour/color", "colour/color"),
        ]:
            self.assertEqual(audit.normalize(s), expected)

    def test_priority_and_missing(self):
        self.assertEqual(
            audit.assign([{"floc": "3", "aoa_mean": "10"}, {"floc": "0"}]), (0, "floc")
        )
        self.assertEqual(audit.assign([{"aoa_mean": "5.1"}]), (0, "rating"))
        self.assertEqual(
            audit.assign([{"aoa_mean": "6.1", "aoa_mean_testbased": "10"}]),
            (1, "rating"),
        )
        self.assertEqual(
            audit.assign([{"aoa_mean_testbased": "10"}, {"aoa_mean_testbased": "4"}]),
            (4, "test"),
        )
        self.assertEqual(audit.assign([{"aoa_mean": "NA"}]), (None, "unknown"))

    def test_repeated_meanings(self):
        rows = [{"aoa_mean_rating": "7"}] * 3 + [{"aoa_mean": "9"}]
        self.assertEqual(audit.assign(rows), (1, "rating"))
        self.assertEqual(audit.assign(rows, True), (2, "rating"))

    def test_changed_input_rejected(self):
        with (
            TemporaryDirectory() as directory,
            patch.object(audit, "RAW", Path(directory)),
        ):
            src = audit.SOURCES[0]
            (audit.RAW / src["file"]).write_bytes(b"changed")
            with self.assertRaises(ValueError):
                audit.source_text(src, False)


@unittest.skipUnless(
    all((audit.RAW / s["file"]).exists() for s in audit.SOURCES),
    "Run audit.py --fetch for snapshot checks",
)
class Snapshot(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.result = audit.run()

    def test_replication(self):
        r = self.result
        self.assertEqual(
            (r["total"], r["multi"], r["pairs"], r["null_grade"]),
            (43009, 3209, 43986, 6),
        )
        self.assertEqual(
            [x[4] for x in r["sources"]], [31768, 31123, 6863, 1955, 2809, 956, 874]
        )
        self.assertEqual(
            [x[5] for x in r["sources"]], [31768, 10312, 542, 361, 2, 18, 5]
        )
        self.assertEqual(
            r["grades"],
            [
                2449,
                1639,
                2533,
                2739,
                4015,
                3787,
                5240,
                4019,
                4441,
                2434,
                2307,
                723,
                3030,
                2718,
                934,
            ],
        )
        self.assertEqual(
            r["methods"], {"floc": 1317, "rating": 31104, "test": 9653, "unknown": 934}
        )
        self.assertEqual(sum(map(len, audit.SAMPLES.values())), 260)
        self.assertEqual(r["sample_mismatches"], [])
        self.assertEqual((r["shifted"], r["multi_grade"]), (693, 5262))

    def test_book_screen(self):
        self.assertEqual(
            self.result["books"],
            [
                ["peter", 4, 2, 2, 8, 1, 0],
                ["oz", 15, 13, 12, 40, 27, 17],
                ["rail", 18, 17, 14, 49, 38, 28],
                ["all", 19, 18, 14, 51, 43, 32],
            ],
        )
        self.assertEqual(
            self.result["length_screen"], {10: [33, 24], 15: [43, 32], 20: [46, 41]}
        )
        self.assertEqual(sum(self.result["finished"].values()), 11)

    def test_offsets_and_documented_examples(self):
        anchors = {
            ("rail", 38049): ("II", 923, "wonder"),
            ("rail", 32475): ("II", 795, "wonder"),
            ("rail", 296569): ("XIII", 6996, "train"),
            ("oz", 144904): ("XIV", 3185, "careful"),
            ("oz", 112788): ("XI", 2502, "careful"),
        }
        for src in audit.SOURCES:
            if src["field"]:
                continue
            text = audit.source_text(src, False)
            for chapter, pos, s in audit.sentences(src["id"], text):
                self.assertEqual(text[pos : pos + len(s)], s)
                key = (src["id"], pos)
                if key in anchors:
                    ch, line, word = anchors.pop(key)
                    self.assertEqual(
                        (chapter, text.count("\n", 0, pos) + 1), (ch, line)
                    )
                    self.assertEqual(
                        sum(t[0].casefold() == word for t in audit.TOKEN.finditer(s)), 1
                    )
        self.assertFalse(anchors)
