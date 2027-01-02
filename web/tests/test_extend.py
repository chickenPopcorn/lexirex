import json
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from media import extend


def card(word, **changes):
    row = {
        "key": word + ".n.01", "spelling": word, "wordBreaks": word, "ipa": word, "gloss": "A " + word,
        "poster": word + ".webp", "sheet": "sheet.webp", "voice": word + ".mp3", "definition": None,
        "plan": ["k9-" + word, 1200, "A painted " + word, "k9-sheet-001", "turn", [[0, 0, 4, 4]] * 4],
    }
    return {**row, **changes}


class ExtendTest(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        for name in ("ant.webp", "bee.webp", "sheet.webp"):
            (self.root / name).write_bytes(b"RIFF0000WEBP" + name.encode())
        for name in ("ant.mp3", "bee.mp3", "bee-line.mp3"):
            (self.root / name).write_bytes(b"ID3" + name.encode())

    def prepare(self, *cards, index=None, held=(), **options):
        return extend.prepare(cards, self.root, index or {}, held, **options)

    def test_words_keep_their_order_and_share_a_sheet(self):
        pack, files, index, plan = self.prepare(
            card("ant"), card("bee", definition="bee-line.mp3"), index={"old": "media/K/x.webp"})
        self.assertEqual([(c["spelling"], c["ordinal"]) for c in pack["cards"]], [("ant", 1), ("bee", 2)])
        self.assertEqual([a["slot"] for a in pack["assets"]],
                         ["src", "voice", "src", "voice", "meaningVoice"])
        self.assertEqual(len(files), 6)
        self.assertEqual(set(index), {"old", "k9-sheet-001"})
        self.assertIn(index["k9-sheet-001"], files)
        self.assertEqual(set(plan), {"ant.n.01", "bee.n.01"})

    def test_held_words_leave_no_trace(self):
        pack, files, _, plan = self.prepare(card("ant"), card("bee"), held={"ant.n.01": "why"})
        self.assertEqual([c["ordinal"] for c in pack["cards"]], [1])
        self.assertEqual(set(plan), {"bee.n.01"})
        self.assertFalse(any(path.endswith(("ant.webp", "ant.mp3")) for path in files.values()))

    def test_bad_input_stops_the_batch(self):
        bad = [
            [card("ant"), card("ant")],
            [card("ant", wordBreaks="a·unt")],
            [card("ant", gloss=" ")],
            [card("ant", voice="ant.webp")],
            [card("ant", poster="../outside.webp")],
            [card("ant", plan=card("ant")["plan"][:5] + [[]])],
            [card("ant", plan=card("ant")["plan"][:4] + ["film", [[8, 46, 4, 4]] * 2])],
            [card("ant", plan=card("ant")["plan"][:4] + ["loop", [[0, 46, 4, 4]]])],
            [card("ant", contextPhrase="an old thing")],
            [],
        ]
        for cards in bad:
            with self.subTest(cards=json.dumps(cards)[:60]), self.assertRaises((ValueError, OSError)):
                self.prepare(*cards)
        with self.assertRaisesRegex(ValueError, "Two different sheets"):
            self.prepare(card("ant"), index={"k9-sheet-001": "media/K/other.webp"})

    def test_a_dropped_connection_is_retried_and_a_second_run_continues(self):
        keys = [f"media/K/{n}.webp" for n in range(5)]
        (self.root / "files.json").write_text(json.dumps({key: "x" for key in keys}))
        parts, drops = [], [True, False, False] + 6 * [True]

        def send(*args):
            parts.append([row["key"] for row in json.loads(Path(args[4]).read_text())])
            if drops and drops.pop(0):
                raise subprocess.CalledProcessError(1, "wrangler")

        with patch.object(extend, "wrangler", send), patch.object(extend.time, "sleep"), \
                patch("builtins.print"):
            with self.assertRaises(subprocess.CalledProcessError):
                extend.upload(self.root, size=2)
            self.assertEqual(parts[:3], [keys[:2], keys[:2], keys[2:4]])
            parts.clear()
            extend.upload(self.root, size=2)
        self.assertEqual(parts, [keys[4:]])

    def test_another_grade_gets_its_own_files_and_phrases(self):
        film = card("ant")["plan"][:4] + ["film", [[8, 46, 336, 336]]]
        pack, files, index, _ = self.prepare(
            card("ant", contextPhrase="an ant hill", plan=film), card("bee", sheet="ant.webp",
                 plan=["k9-bee", 1200, "A bee", "k9-sheet-002", "turn", [[0, 0, 4, 4]] * 4]), grade="1")
        self.assertEqual([c.get("contextPhrase") for c in pack["cards"]], ["an ant hill", None])
        self.assertTrue(all(path.startswith("media/1/") for path in [*files, *index.values()]))
        self.assertNotEqual(extend.grant("key", grade="1"), extend.grant("key"))

    def test_plans_are_published_before_the_index(self):
        calls = []
        (self.root / "pack.json").write_text('{"grade": "1"}')
        with patch.object(extend, "wrangler", lambda *args: calls.append(args[2])), \
                patch("sys.argv", ["extend", "motion", str(self.root)]):
            extend.main()
        self.assertEqual([c.split("/", 1)[1] for c in calls],
                         ["motion/1/plan-v1.json", "motion/1/v1.json"])


if __name__ == "__main__":
    unittest.main()
