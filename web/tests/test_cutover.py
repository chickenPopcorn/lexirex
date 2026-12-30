"""The bucket copy, using an in-memory store. No network or credentials."""

import hashlib
import io
import json
import unittest
from unittest.mock import patch
from urllib.error import HTTPError

from media.cutover import MOTION, Storage, cutover


def name(data, kind="webp"):
    return "media/K/" + hashlib.sha256(data).hexdigest() + "." + kind


class Memory:
    source, target = "old", "new"

    def __init__(self, objects):
        self.buckets = {"old": dict(objects), "new": {}}
        self.writes = []

    def read(self, bucket, key):
        return self.buckets[bucket][key]

    def write(self, key, data):
        self.writes.append(key)
        self.buckets["new"].setdefault(key, data)


class CutoverTests(unittest.TestCase):
    def setUp(self):
        self.card, self.sheet = name(b"card"), name(b"sheet")
        self.store = Memory({self.card: b"card", self.sheet: b"sheet",
                             MOTION: json.dumps({"hands": self.sheet}).encode(), "decks/a.json": b"{}"})

    def test_copy_reads_back_everything_and_publishes_the_index_last(self):
        old = dict(self.store.buckets["old"])
        count, _ = cutover(self.store, [self.card], True, motion=True)
        self.assertEqual((count, self.store.writes[-1]), (3, MOTION))
        self.assertEqual(self.store.buckets["old"], old)
        cutover(self.store, [self.card], False, motion=True)
        self.assertEqual(len(self.store.writes), 3)

    def test_a_missing_changed_or_misnamed_object_stops_the_copy(self):
        with self.assertRaises(KeyError):
            cutover(self.store, ["decks/a.json"], False)
        self.store.buckets["new"]["decks/a.json"] = b"[]"
        with self.assertRaisesRegex(ValueError, "new copy differs"):
            cutover(self.store, ["decks/a.json"], True)
        with self.assertRaisesRegex(ValueError, "Only hashed"):
            cutover(self.store, ["decks/a.json"], True, motion=True)
        self.store.buckets["old"][self.card] = b"damaged"
        with self.assertRaisesRegex(ValueError, "does not match its hash"):
            cutover(self.store, [self.card], True)
        for keys in ([], ["x", "x"]):
            with self.assertRaisesRegex(ValueError, "distinct"):
                cutover(self.store, keys, True)

    def test_storage_uses_a_server_copy_and_accepts_a_repeat(self):
        env = {"SUPABASE_URL": "https://test.invalid", "SUPABASE_SECRET_KEY": "sb_fixture"}
        sent = []

        def reply(request, timeout):
            sent.append(request)
            if request.data:
                raise HTTPError(request.full_url, 409, "Duplicate", {}, None)
            return io.BytesIO(b"card")

        with patch.dict("os.environ", env), patch("media.cutover.urlopen", reply):
            self.assertEqual(cutover(Storage(), [self.card], True), (1, 4))
        root = "https://test.invalid/storage/v1/object/"
        self.assertEqual([r.full_url for r in sent], [root + "authenticated/lexirex/" + self.card,
                                                     root + "copy", root + "authenticated/talesaurus/" + self.card])
        self.assertEqual(json.loads(sent[1].data), {
            "bucketId": "lexirex", "sourceKey": self.card,
            "destinationBucket": "talesaurus", "destinationKey": self.card})
        self.assertTrue(all(r.get_header("Apikey") == "sb_fixture" for r in sent))
        self.assertFalse(any(r.has_header("Authorization") for r in sent))


if __name__ == "__main__":
    unittest.main()
