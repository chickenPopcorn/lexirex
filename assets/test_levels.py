"""The same rules must work on a new, synthetic grade without private files."""

import csv
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from assets.generation.__main__ import manifest, prepare
from assets.generation.jobs import read
from assets.generation.level import level_directory, wordlist
from assets.store import first_sense_id
from assets.test_generation import card
from assets.wordlist import base_drafts, process, study_forms


class LevelTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.out = level_directory(self.root, "2")

    def test_phrase_cannot_cross_a_changed_gloss(self):
        row = dict(
            card("bat"), gloss="An animal that flies.", contextPhrase="a flying bat"
        )
        wordlist([row], self.out, level="2")
        with self.assertRaisesRegex(ValueError, "Stale level"):
            prepare(
                self.root / "changed",
                [dict(card("bat"), gloss="A stick for hitting a ball.")],
                level="2",
            )
        self.assertFalse((self.root / "changed").exists())

    def test_check_inventory_uses_only_the_selected_source_key(self):
        row = dict(card("ice cream"), inventory="icecream")
        wordlist([row], self.root / "wordlist")
        with patch("assets.generation.__main__.candidates", return_value=["icecream"]):
            prepare(self.root / "original", [card("ice cream")], check_inventory=True)
            with self.assertRaisesRegex(ValueError, "Ineligible"):
                prepare(
                    self.root / "unselected",
                    [dict(card("tree"), inventory="icecream")],
                    check_inventory=True,
                )

    def test_numbered_multiword_id_is_stable_across_planning(self):
        for number in (1, 2):
            row = dict(card("pick up"), pos="v")
            if number == 2:
                row["senseNumber"] = number
            sid = process([row])["entries"][0]["id"]
            self.assertEqual(sid == first_sense_id("pick up", "v"), number == 1)
            folder = self.root / str(number)
            prepare(folder, [row])
            self.assertEqual(manifest(folder)["cards"][0]["id"], sid)

    def test_inferred_bases_are_screened_before_drafting(self):
        result = process(
            [{"word": word, "pos": "n"} for word in ("twos", "hundreds", "colours")]
        )
        self.assertEqual(result["counts"], {"number": 2, "excluded": 1})
        self.assertEqual(base_drafts(result["entries"]), [])

    def test_reviewed_irregular_links_preserve_ids_and_deduplicate(self):
        rows = [
            {
                "word": "dwarf",
                "pos": "n",
                "nounNumber": "irregular",
                "pluralForms": ["dwarves"],
            },
            {"word": "dwarves", "pos": "n", "baseWord": "dwarf"},
            {"word": "run", "pos": "v"},
            {"word": "ran", "pos": "v"},
            {"word": "ran", "pos": "v", "senseNumber": 2},
            {"word": "wind", "pos": "v"},
            {
                "word": "wound",
                "pos": "v",
                "baseWord": "wind",
                "irregularForm": "past/participle",
            },
        ]
        result = process(rows)
        self.assertEqual(result["counts"]["linked"], 4)
        wordlist(rows, self.out, level="2")
        with (self.out / "linked.csv").open(encoding="utf-8-sig") as f:
            self.assertEqual(len(list(csv.DictReader(f))), 3)
        forms = study_forms(result["entries"])
        self.assertEqual(len(forms["run.v.01"]), 1)
        self.assertEqual(forms["wind.v.01"][0]["word"], "wound")
        self.assertEqual(forms["dwarf.n.01"][0]["id"], "dwarves.n.01")
        del rows[-1]["irregularForm"]
        self.assertEqual(process(rows)["entries"][-1]["status"], "review")

    def test_missing_regular_bases_without_manual_stems(self):
        records = [
            {"word": "grabbed", "pos": "v"},
            {"word": "pinning", "pos": "v"},
            {"word": "berries", "pos": "n"},
            {"word": "turtles", "pos": "n"},
            {"word": "parking", "pos": "v"},
            {"word": "park", "pos": "n"},
            {"word": "baking", "pos": "v"},
            {"word": "sing", "pos": "v"},
            {"word": "need", "pos": "v"},
            {"word": "bus", "pos": "n"},
        ]
        wordlist(records, self.out, level="2")
        drafts = read(self.out / "new-bases.json")
        self.assertEqual(
            [r["word"] for r in drafts], ["grab", "pin", "berry", "turtle"]
        )
        self.assertEqual(
            read(self.out / "study-matches.json")[0]["studyIds"], ["park.n.01"]
        )
        review = [r for r in read(self.out / "pending.json") if r["status"] == "review"]
        self.assertEqual(review[0]["candidates"], ["bak", "bake"])
        self.assertEqual(
            [r["word"] for r in read(self.out / "targets.json")],
            ["park", "sing", "need", "bus"],
        )

    def test_grade_isolation_and_context_handoff(self):
        k = level_directory(self.root, "K")
        wordlist([{"word": "fern", "pos": "n", "excludeReason": "defer"}], k)
        before = (k / "selection.json").read_bytes()
        wordlist(
            [
                {
                    "word": "fern",
                    "pos": "n",
                    "wordBreaks": "fern",
                    "contextPhrase": "green fern",
                },
                {"word": "ferns", "pos": "n"},
            ],
            self.out,
            level="2",
        )
        brief = card()
        del brief["wordBreaks"]
        prepare(self.root / "two", [brief, card("ferns")], level="2")
        job = manifest(self.root / "two")
        self.assertEqual([r["word"] for r in job["cards"]], ["fern"])
        self.assertEqual(job["cards"][0]["contextPhrase"], "green fern")
        self.assertEqual(job["cards"][0]["wordBreaks"], "fern")
        self.assertEqual((k / "selection.json").read_bytes(), before)
        with self.assertRaisesRegex(ValueError, "No standalone"):
            prepare(self.root / "one", [card()], level="K")
        with self.assertRaisesRegex(ValueError, "outside level"):
            prepare(self.root / "outside", [card("tree")], level="2")
        with self.assertRaisesRegex(ValueError, "contextPhrase"):
            prepare(
                self.root / "conflict",
                [dict(card(), contextPhrase="a tall fern")],
                level="2",
            )
        with self.assertRaises(ValueError):
            level_directory(self.root, "../K")

    def test_usage_review_and_display_data(self):
        records = [
            {"word": "old", "pos": "adj", "usage": "everyday"},
            {"word": "yonder", "pos": "adv", "usage": "archaic"},
            {"word": "pitch", "pos": "n", "usage": "specialist"},
            {"word": "field", "pos": "n", "needsContext": True},
            {
                "word": "charge",
                "pos": "n",
                "needsContext": True,
                "contextPhrase": "a small charge",
            },
        ]
        self.assertEqual(
            wordlist(records, self.out, level="2"),
            {"keep": 2, "review": 2, "excluded": 1},
        )
        with (self.out / "review.csv").open(encoding="utf-8-sig") as f:
            self.assertEqual([r["word"] for r in csv.DictReader(f)], ["pitch", "field"])
        self.assertIn("Grade 2 words", (self.out / "index.html").read_text())
        with self.assertRaisesRegex(ValueError, "contextPhrase"):
            process([{"word": "run", "pos": "v", "contextPhrase": "running fast"}])

    def test_fresh_check_never_replaces_prior_outputs(self):
        rows = [{"word": "kitten", "pos": "n", "gloss": "A cat. </script>"}]
        wordlist(rows, self.out, level="2")
        wordlist(rows, self.out, level="2", check=True)
        original = (self.out / "index.html").read_bytes()
        self.assertNotIn(b"A cat. </script>", original)
        with self.assertRaisesRegex(ValueError, "differs"):
            wordlist([{"word": "tree", "pos": "n"}], self.out, level="2", check=True)
        with self.assertRaisesRegex(ValueError, "local review link"):
            wordlist(
                [dict(rows[0], reviewLink="https://example.org")], self.out, level="2"
            )
        self.assertEqual(original, (self.out / "index.html").read_bytes())
        self.assertEqual(read(self.out / "targets.json")[0]["word"], "kitten")

    def test_meaning_comparisons_expire_when_the_list_changes(self):
        raw = [
            {"word": "park", "pos": "n"},
            {"word": "parked", "pos": "v", "baseWord": "park"},
        ]
        notes = {
            "park.v.01": {
                "gloss": "To leave a car in a space.",
                "sourceIds": ["parked.v.01"],
                "studyIds": ["park.n.01"],
                "check": "different",
                "explanation": "The noun is a place to play.",
            }
        }
        self.assertEqual(
            base_drafts(process(raw)["entries"], notes)[0]["check"], "different"
        )
        self.assertEqual(
            base_drafts(process(raw[1:])["entries"], notes)[0]["check"], "pending"
        )
