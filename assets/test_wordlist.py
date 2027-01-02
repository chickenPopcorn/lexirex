import tempfile
import unittest
from pathlib import Path

from assets.generation.__main__ import manifest, prepare, wordlist
from assets.generation.jobs import read
from assets.test_generation import card
from assets.wordlist import base_drafts, families, process


def rows(pos, words):
    return [{"word": w, "pos": pos} for w in words.split()]


class WordListTests(unittest.TestCase):
    def test_missing_forms_become_reviewable_bases_outside_the_study_list(self):
        raw = [
            {"word": "pinned", "pos": "v", "baseWord": "pin"},
            {"word": "pinning", "pos": "v", "baseWord": "pin"},
            {"word": "bat", "pos": "n"},
            {"word": "bats", "pos": "n", "baseWord": "bat", "baseId": "bat.n.02"},
        ]
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp)
            wordlist(raw, out)
            pin, bat = read(out / "base-drafts.json")
            self.assertEqual(read(out / "new-bases.json"), [pin])
            self.assertEqual(read(out / "study-matches.json"), [bat])
            self.assertEqual(bat["studyIds"], ["bat.n.01"])
            self.assertEqual([r["word"] for r in pin["sources"]], ["pinned", "pinning"])
            self.assertEqual(bat["id"], "bat.n.02")
            self.assertEqual(bat["status"], "draft")
            self.assertEqual(
                [c["id"] for c in read(out / "targets.json")], ["bat.n.01"]
            )
            self.assertEqual(read(out / "forms.json"), {})
            self.assertEqual(len(read(out / "pending.json")), 3)

    def test_a_noun_or_adjective_that_repeats_a_listed_word_needs_a_reason(self):
        raw = [
            *rows("v", "greet annoy build worry run"),
            *rows("adj", "lonely big annoying lonelier loneliest bigger worried clever red"),
            *rows("n", "greeting king string"),
            {"word": "building", "pos": "n", "distinctMeaning": "A place with walls"},
            {"word": "running", "pos": "v"},
        ]
        entries = {item["word"]: item for item in process(raw)["entries"]}
        close = {word: item["closeTo"] for word, item in entries.items() if "closeTo" in item}
        self.assertEqual(close, {
            "greeting": "greet", "annoying": "annoy", "lonelier": "lonely", "loneliest": "lonely",
            "bigger": "big", "worried": "worry",
        })
        self.assertEqual({entries[word]["status"] for word in close}, {"review"})
        for word in ("king", "string", "clever", "red", "building"):
            self.assertEqual(entries[word]["status"], "keep", word)
        # A verb form still links to its base without a question.
        self.assertEqual(entries["running"]["status"], "linked")

    def test_study_check_uses_kept_spellings_across_parts_of_speech(self):
        raw = [
            {"word": "Pin", "pos": "n"},
            {"word": "spin", "pos": "v"},
            {"word": "pinned", "pos": "v", "baseWord": "pin"},
            {"word": "saw", "pos": "v"},
            {"word": "see", "pos": "v"},
            {"word": "sawn", "pos": "v", "baseWord": "saw", "baseId": "saw.v.02"},
            {"word": "grab", "pos": "n", "excludeReason": "Out of scope."},
            {"word": "grabbed", "pos": "v", "baseWord": "grab"},
        ]
        pin, saw, grab = base_drafts(process(raw)["entries"])
        self.assertEqual(pin["studyIds"], ["pin.n.01"])
        self.assertEqual(saw["studyIds"], [])
        self.assertEqual(saw["linkedFormIds"], ["saw.v.01"])
        self.assertEqual(grab["studyIds"], [])
        # Recompute against the entire list even when the base comes last.
        raw.append({"word": "pin", "pos": "v"})
        self.assertEqual(base_drafts(process(raw)["entries"]), [saw, grab])

    def test_base_copy_is_tied_to_exact_source_senses(self):
        raw = [{"word": "grabbed", "pos": "v", "baseWord": "grab"}]
        source = process(raw)["entries"]
        note = {
            "sourceIds": ["grabbed.v.01"],
            "gloss": "To take hold quickly.",
            "contextPhrase": "grab a hat",
            "status": "approved",
        }
        (draft,) = base_drafts(source, {"grab.v.01": note})
        self.assertEqual(draft["contextPhrase"], "grab a hat")
        self.assertEqual(draft["status"], "draft")
        with self.assertRaisesRegex(ValueError, "changed source"):
            base_drafts(source, {"grab.v.01": dict(note, sourceIds=["other.v.01"])})
        with self.assertRaisesRegex(ValueError, "contextPhrase"):
            base_drafts(
                source, {"grab.v.01": dict(note, contextPhrase="grabbed a hat")}
            )
        resolved = process(raw + rows("v", "grab"))["entries"]
        self.assertEqual(base_drafts(resolved), [])
        self.assertEqual(resolved[0]["baseId"], "grab.v.01")

    def test_missing_senses_split_and_existing_ids_cannot_be_reused(self):
        raw = rows("v", "sprang sprung")
        raw[1].update(baseWord="spring", baseId="spring.v.02")
        drafts = base_drafts(process(raw)["entries"])
        self.assertEqual([r["id"] for r in drafts], ["spring.v.01", "spring.v.02"])
        raw[1]["baseId"] = "sprang.v.01"
        with self.assertRaisesRegex(ValueError, "already exists"):
            base_drafts(process(raw)["entries"])

    def test_us_usage_filters_before_media_and_form_linking(self):
        raw = rows("n", "gaol jail bantling leaf leaves daffodil")
        raw += rows("v", "do did didst doth")
        raw += rows("adj", "grey gray")
        report = process(raw)
        removed = {
            row["word"] for row in report["entries"] if row["status"] == "excluded"
        }
        self.assertEqual(removed, {"gaol", "bantling", "didst", "doth", "grey"})
        self.assertEqual(report["counts"], {"keep": 5, "linked": 2, "excluded": 5})
        self.assertEqual(
            [r["word"] for r in families(report["entries"])["do.v.01"]], ["did"]
        )
        self.assertIn("jail", report["entries"][0]["reason"])

    def test_exclusion_is_specific_to_the_sense_and_persists_across_batches(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            wordlist(
                [
                    {
                        "word": "mummy",
                        "pos": "n",
                        "excludeReason": "Already taught as mommy.",
                    },
                    {"word": "mummy", "pos": "n", "senseNumber": 2},
                ],
                root / "wordlist",
            )
            excluded = read(root / "wordlist/excluded.json")
            self.assertEqual([item["id"] for item in excluded], ["mummy.n.01"])
            prepare(root / "batch", [card("mummy"), card("gaol"), card("jail")])
            self.assertEqual(
                [c["word"] for c in manifest(root / "batch")["cards"]], ["jail"]
            )
            self.assertEqual(len(read(root / "batch/omitted.json")), 2)
            prepare(root / "other", [dict(card("mummy"), senseNumber=2)])
            self.assertEqual(manifest(root / "other")["cards"][0]["id"], "mummy.n.02")
            with self.assertRaisesRegex(ValueError, "No standalone"):
                prepare(root / "empty", [card("gaol")])
            self.assertFalse((root / "empty").exists())
            with self.assertRaisesRegex(ValueError, "excludeReason"):
                process([dict(card(), excludeReason=" ")])

    def test_numbers_and_unrelated_expressions(self):
        raw = rows("n", "1 2nd 1,000 zero twenty-one hundred fifth tens number numbers")
        raw += [
            {"word": "one hundred and two", "pos": "num"},
            {"word": "one day", "pos": "adv"},
            {"word": "second", "pos": "n", "distinctMeaning": "unit of time"},
        ]
        report = process(raw)
        self.assertEqual(report["counts"], {"number": 9, "keep": 3, "linked": 1})
        self.assertEqual(
            [r["word"] for r in report["entries"] if r["status"] == "keep"],
            ["number", "one day", "second"],
        )

    def test_order_independent_inflections_and_metadata(self):
        raw = rows(
            "v", "made makes making make try tries tried run running ran go went gone"
        )
        raw += rows(
            "n", "puppies puppy foxes fox children child mice mouse geese goose"
        )
        result = process(raw)
        groups = families(result["entries"])
        self.assertEqual(result["counts"], {"linked": 14, "keep": 9})
        self.assertEqual(
            [v["word"] for v in groups["make.v.01"]], ["made", "makes", "making"]
        )
        self.assertEqual(
            [v["irregular"] for v in groups["make.v.01"]], [True, False, False]
        )
        self.assertEqual(groups["child.n.01"][0]["word"], "children")
        self.assertEqual(groups["mouse.n.01"][0]["form"], "plural")
        self.assertEqual(process(raw[::-1])["counts"], result["counts"])

    def test_study_list_only_shows_irregular_forms_in_grammatical_order(self):
        raw = rows("v", "beg begging begged begs begin begun began beginning")
        raw += rows(
            "v", "make making makes made go going goes gone went show showed shown"
        )
        raw += rows(
            "n", "fox foxes baby babies potato potatoes child children mouse mice"
        )
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp)
            for entries in (raw, raw[::-1]):
                wordlist(entries, out)
                displayed = read(out / "forms.json")
                self.assertEqual(
                    {
                        sid: [f["word"] for f in forms]
                        for sid, forms in displayed.items()
                    },
                    {
                        "begin.v.01": ["began", "begun"],
                        "make.v.01": ["made"],
                        "go.v.01": ["went", "gone"],
                        "show.v.01": ["shown"],
                        "child.n.01": ["children"],
                        "mouse.n.01": ["mice"],
                    },
                )
                audit = read(out / "selection.json")["entries"]
                self.assertEqual(len(families(audit)["beg.v.01"]), 3)
                self.assertEqual(len(read(out / "targets.json")), 10)

    def test_homographs_and_lexical_plurals(self):
        raw = rows("v", "see saw beat") + rows(
            "n", "saw glass glasses scissors bus news"
        )
        raw += rows("adj", "beaten") + rows("n", "wood")
        raw += [{"word": "woods", "pos": "n", "distinctMeaning": "a forest"}]
        result = process(raw)
        self.assertEqual(
            [r["id"] for r in result["entries"] if r["status"] != "keep"], ["saw.v.01"]
        )

    def test_missing_or_ambiguous_sense_is_never_guessed(self):
        raw = rows("n", "bat bats") + [{"word": "bat", "pos": "n", "senseNumber": 2}]
        raw += [{"word": "ponies", "pos": "n", "baseWord": "pony"}]
        raw += rows("v", "went")
        self.assertEqual(
            process(raw)["counts"], {"keep": 2, "review": 1, "needsBase": 2}
        )
        raw[1].update(baseWord="bat", baseId="bat.n.02")
        self.assertEqual(process(raw)["entries"][1]["baseId"], "bat.n.02")
        raw[1]["baseId"] = "bat.n.03"
        self.assertEqual(process(raw)["entries"][1]["status"], "needsBase")

    def test_filter_before_jobs_without_changing_previous_receipts(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            prepare(root / "old", [card("cats")])
            before = manifest(root / "old")
            wordlist(rows("n", "cat cats"), root / "wordlist")
            self.assertEqual(manifest(root / "old"), before)
            prepare(
                root / "new", [card("cats"), card("2"), card("three"), card("fern")]
            )
            self.assertEqual(len(read(root / "new/omitted.json")), 3)
            self.assertTrue(
                all(j["ids"] == ["fern.n.01"] for j in manifest(root / "new")["jobs"])
            )
            with self.assertRaisesRegex(ValueError, "No standalone"):
                prepare(root / "empty", [card("cats")])
            self.assertFalse((root / "empty").exists())
