"""Publish only the approved deck owner's media and the active animation sheets."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import subprocess
import tempfile
from concurrent.futures import ThreadPoolExecutor

from assets.store import ROOT
from supabase.catalog import unpack
from learn.k100.build import sheet_files

BUCKET = "talesaurus-media"
PRIVATE = ROOT / ".private"
MOTION = "motion/K/v1.json"


def assets(folder, *, append=False):
    # Compare with the manifest from the relational import before touching storage.
    meta, blobs = unpack(json.loads((folder / "deck.json").read_text()), allow_text_only=append)
    if meta != json.loads((folder / "metadata.json").read_text()):
        raise ValueError("The deck and authorized database manifest differ")
    plan = json.loads((ROOT / "learn/k100/plan.json").read_text())
    ids = {row["id"] for row in meta["cards"]}
    if append:
        if len(ids) != 100 or ids != {key for key, item in plan.items() if len(item) > 3}:
            raise ValueError("Expected the complete second batch")
    elif set(plan) != ids and ids != {key for key, item in plan.items() if len(item) == 3}:
        raise ValueError("Mismatched animation plan")
    sheets = json.loads((folder / "previous-index.json").read_text()) if append else {}
    if append and set(sheets) != {k for k in sheet_files() if not k.startswith("k2-")}:
        raise ValueError("Unexpected installed motion index")
    for name, path in sheet_files().items():
        if append and name in sheets:
            if sheets[name] != "media/K/" + hashlib.sha256(path.read_bytes()).hexdigest() + ".webp":
                raise ValueError("Existing sheet differs from local build")
            continue
        data = path.read_bytes()
        if data[:4] != b"RIFF" or data[8:12] != b"WEBP":
            raise ValueError(f"Expected WebP for {name}")
        key = "media/K/" + hashlib.sha256(data).hexdigest() + ".webp"
        sheets[name] = key
        blobs[key] = data
    return blobs, json.dumps(sheets, sort_keys=True).encode()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path, help="Private relational export directory")
    parser.add_argument("--append", action="store_true", help="Append the second K batch to a verified index")
    parser.add_argument("--upload", action="store_true", help="Write and read back each object")
    parser.add_argument("--verify", action="store_true", help="Read back existing objects only")
    args = parser.parse_args()
    if args.upload and args.verify:
        parser.error("Choose upload or verification")
    blobs, index = assets(args.source, append=args.append)
    print(len(blobs), "objects,", sum(map(len, blobs.values())), "bytes", flush=True)
    if not (args.upload or args.verify):
        return
    binary = os.environ.get("WRANGLER", "wrangler")

    def transfer(key):
        data = index if key == MOTION else blobs[key]
        mime = {"webp": "image/webp", "mp3": "audio/mpeg", "json": "application/json"}[key.split(".")[-1]]
        with tempfile.TemporaryDirectory() as d:
            path = Path(d) / "object"
            def run(action, *options):
                subprocess.run([binary, "r2", "object", action, f"{BUCKET}/{key}", "--remote",
                                "--file", str(path), *options], check=True, stdout=subprocess.DEVNULL)
            if args.upload:
                path.write_bytes(data)
                run("put", "--content-type", mime)
                path.unlink()
            run("get")
            if path.read_bytes() != data:
                raise ValueError(f"R2 readback failed for {key}")

    with ThreadPoolExecutor(max_workers=4) as pool:
        for count, _ in enumerate(pool.map(transfer, blobs), 1):
            if count % 25 == 0:
                print(count, "verified", flush=True)
    # The index becomes visible only when all its objects have passed readback.
    transfer(MOTION)
    print("Verified all objects and motion index")


if __name__ == "__main__":
    main()
