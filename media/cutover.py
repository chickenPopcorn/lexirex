"""Copy private media into the renamed buckets, then read back every object. Never changes the old ones."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import tempfile
from concurrent.futures import ThreadPoolExecutor
from urllib.error import HTTPError
from urllib.parse import quote
from urllib.request import Request, urlopen

from media.publish import BUCKET, MOTION

HASHED = re.compile(r"media/K/([a-f0-9]{64})\.(?:webp|mp3)")
MIME = {"webp": "image/webp", "mp3": "audio/mpeg", "json": "application/json"}


class Storage:
    """Supabase Storage. The secret key stays in the environment."""

    source, target = "lexirex", "talesaurus"

    def __init__(self):
        self.root = os.environ["SUPABASE_URL"].rstrip("/") + "/storage/v1/object/"
        key = os.environ["SUPABASE_SECRET_KEY"]
        self.headers = {"apikey": key, "User-Agent": "media-cutover"}
        if not key.startswith("sb_"):
            self.headers["Authorization"] = "Bearer " + key

    def send(self, path, body=None):
        headers = dict(self.headers, **({"Content-Type": "application/json"} if body else {}))
        data = json.dumps(body).encode() if body else None
        with urlopen(Request(self.root + path, data=data, headers=headers), timeout=60) as reply:
            return reply.read()

    def read(self, bucket, key):
        return self.send(f"authenticated/{bucket}/{quote(key)}")

    def write(self, key, _data):
        # A server-side copy keeps the type and cache settings.
        try:
            self.send("copy", {"bucketId": self.source, "sourceKey": key,
                               "destinationBucket": self.target, "destinationKey": key})
        except HTTPError as error:
            # An earlier run may have copied it. The readback decides.
            if error.code not in (400, 409):
                raise


class R2:
    source, target = "lexirex-media", BUCKET

    def run(self, action, bucket, key, path, *options):
        binary = os.environ.get("WRANGLER", "wrangler")
        subprocess.run([binary, "r2", "object", action, f"{bucket}/{key}", "--remote",
                        "--file", str(path), *options], check=True, stdout=subprocess.DEVNULL)

    def read(self, bucket, key):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "object"
            self.run("get", bucket, key, path)
            return path.read_bytes()

    def write(self, key, data):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "object"
            path.write_bytes(data)
            self.run("put", self.target, key, path, "--content-type", MIME[key.split(".")[-1]])


def transfer(store, key, copy):
    """Return the size after comparing both copies byte for byte."""
    data = store.read(store.source, key)
    name = HASHED.fullmatch(key)
    if name and hashlib.sha256(data).hexdigest() != name[1]:
        raise ValueError(f"The old copy does not match its hash: {key}")
    if copy:
        store.write(key, data)
    if store.read(store.target, key) != data:
        raise ValueError(f"The new copy differs: {key}")
    return len(data)


def cutover(store, keys, copy, motion=False):
    if not keys or len(set(keys)) != len(keys):
        raise ValueError("Expected a list of distinct object names")
    if motion:
        keys = sorted({*keys, *json.loads(store.read(store.source, MOTION)).values()})
        if not all(HASHED.fullmatch(key) for key in keys):
            raise ValueError("Only hashed K media belongs in R2")
    with ThreadPoolExecutor(max_workers=4) as pool:
        sizes = list(pool.map(lambda key: transfer(store, key, copy), keys))
    if motion:
        # The index becomes visible only when all its objects have passed.
        sizes.append(transfer(store, MOTION, copy))
    return len(sizes), sum(sizes)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("store", choices=("storage", "r2"))
    parser.add_argument("names", type=Path, help="Private text file with one object name per line")
    parser.add_argument("--copy", action="store_true", help="Copy first. The default only compares both buckets")
    args = parser.parse_args()
    keys = [line.strip() for line in args.names.read_text().splitlines() if line.strip()]
    r2 = args.store == "r2"
    count, size = cutover(R2() if r2 else Storage(), keys, args.copy, motion=r2)
    print(count, "objects,", size, "bytes match")


if __name__ == "__main__":
    main()
