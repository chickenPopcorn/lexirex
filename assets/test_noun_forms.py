import csv
import tempfile
import unittest
from pathlib import Path

from assets.generation.jobs import read
from assets.generation.level import wordlist
from assets.noun_forms import noun_forms
from assets.wordlist import process, study_forms


class NounFormTests(unittest.TestCase):
    def test_notes_without_extra_cards_or_regular_plurals(self):
        nouns = [
            "child",
            "children",
            "mouse",
            "sheep",
            "deer",
            "goldfish",
            "homework",
            "water",
            "scissors",
            "die",
            "pocketknife",
            "dog",
            "dogs",
            "fox",
            "baby",
            "potato",
        ]
        raw = [{"word": w, "pos": "n"} for w in nouns]
        with tempfile.TemporaryDirectory() as folder:
            out = Path(folder)
            wordlist(raw, out)
            notes = read(out / "noun-forms.json")
            self.assertEqual(len(read(out / "targets.json")), len(nouns) - 2)
            self.assertEqual(set(read(out / "forms.json")), {"child.n.01"})
            for w in ["dog", "dogs", "fox", "baby", "potato", "children"]:
                self.assertNotIn(w + ".n.01", notes)
            for w in ["homework", "water"]:
                self.assertEqual(notes[w + ".n.01"]["kind"], "uncountable")
            for w in ["sheep", "deer", "goldfish"]:
                self.assertEqual(notes[w + ".n.01"]["forms"], [w])
            for w, form in [
                ("child", "children"),
                ("mouse", "mice"),
                ("die", "dice"),
                ("pocketknife", "pocketknives"),
            ]:
                self.assertEqual(notes[w + ".n.01"]["forms"], [form])
            self.assertEqual(notes["scissors.n.01"]["kind"], "pluralOnly")
            with (out / "noun-forms.csv").open(encoding="utf-8-sig") as stream:
                exported = {
                    row["id"]: row["nounNote"] for row in csv.DictReader(stream)
                }
            self.assertEqual(exported, {k: r["label"] for k, r in notes.items()})

    def test_sense_overrides_and_no_verb_notes(self):
        raw = [
            {"word": "paper", "pos": "n", "nounNumber": "uncountable"},
            {"word": "paper", "pos": "n", "senseNumber": 2, "nounNumber": "regular"},
            {"word": "water", "pos": "v"},
            {"word": "person", "pos": "n", "excludeReason": "test"},
            {"word": "quiz", "pos": "n", "usage": "rare"},
            {
                "word": "dwarf",
                "pos": "n",
                "nounNumber": "irregular",
                "pluralForms": ["dwarves"],
            },
        ]
        entries = process(raw)["entries"]
        notes = noun_forms(entries, study_forms(entries))
        self.assertEqual(set(notes), {"paper.n.01", "dwarf.n.01"})
        self.assertEqual(notes["dwarf.n.01"]["forms"], ["dwarves"])

    def test_invalid_rules(self):
        for row in [
            {"nounNumber": "typo"},
            {"nounNumber": "uncountable", "pos": "v"},
            {"nounNumber": "regular", "pluralForms": ["mice"]},
            {"nounNumber": "irregular", "pluralForms": ["mice", "Mice"]},
            {"nounNumber": "irregular", "pluralForms": ["mouse"]},
            {"nounNumber": "irregular"},
            {"nounNumber": "unchanged", "baseWord": "rodent"},
        ]:
            with self.subTest(row=row), self.assertRaises(ValueError):
                process([{"word": "mouse", "pos": "n", **row}])
