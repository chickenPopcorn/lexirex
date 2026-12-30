"""The file holds private evidence and recordings. Never serve this directory."""

import hashlib
import json
import re
import sqlite3
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
DEFAULT = ROOT / ".private/k/talesaurus.sqlite3"


def existing(path=DEFAULT):
    """Return the library path, or say what to do when the private file is missing."""
    if path.exists():
        return path
    old = path.with_name("lexirex.sqlite3")
    if old.exists():
        raise FileNotFoundError(f"Rename {old.name} to {path.name} in {path.parent}. The app was renamed.")
    raise FileNotFoundError(f"No private library at {path}. See assets/README.md.")


# Same alphabet and length as the cursor and known fields in talesaurus_sync.
SENSE_ID = re.compile(r"[a-z0-9._-]{1,96}")


def first_sense_id(word, pos):
    """Preserve existing IDs. Hash the exact spelling and part of speech only for exceptions."""
    return sense_id(word, pos, 1)


def sense_id(word, pos, number):
    """Number senses before hashing so multiword senses retain distinct IDs."""
    if type(number) is not int or not 1 <= number <= 99:
        raise ValueError("Invalid numbered sense")
    candidate = f"{word}.{pos}.{number:02d}"
    if SENSE_ID.fullmatch(candidate):
        return candidate
    # No dots in this namespace, so it cannot collide with a readable sense ID.
    return "id-" + hashlib.sha256(candidate.encode("utf-8")).hexdigest()


def connect(path=DEFAULT):
    if path.name == DEFAULT.name and path.with_name("lexirex.sqlite3").exists():
        existing(path)  # Never start an empty library beside one under the old name.
    path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    db = sqlite3.connect(path, timeout=10)
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA foreign_keys=ON")
    version = db.execute("PRAGMA user_version").fetchone()[0]
    if version == 0:
        db.executescript((HERE / "schema.sql").read_text())
        version = 1
    if version == 1:
        db.executescript((HERE / "002_review.sql").read_text())
        version = 2
    if version == 2:
        db.executescript((HERE / "003_word_breaks.sql").read_text())
        version = 3
    if version == 3:
        db.executescript((HERE / "004_context.sql").read_text())
    elif version != 4:
        raise ValueError(f"Unsupported schema {version}")
    return db


def put(db, data, mime):
    digest = hashlib.sha256(data).hexdigest()
    db.execute(
        "INSERT INTO media VALUES(?,?,?) ON CONFLICT(sha256) DO NOTHING",
        (digest, mime, data),
    )
    return digest


def master(db, kind, data, mime, generator, prompt, metadata):
    digest = put(db, data, mime)
    db.execute(
        """INSERT INTO asset(kind,media_hash,generator,prompt,metadata,state)
                VALUES(?,?,?,?,?,'draft') ON CONFLICT DO NOTHING""",
        (kind, digest, generator, prompt, json.dumps(metadata)),
    )
    return db.execute(
        "SELECT id FROM asset WHERE kind=? AND media_hash=? AND sense_id IS NULL",
        (kind, digest),
    ).fetchone()[0]


def attach(db, asset_id, data, mime, generator, metadata, parent=None):
    row = db.execute(
        "SELECT state, media_hash FROM asset WHERE id=?", (asset_id,)
    ).fetchone()
    if not row:
        raise ValueError("Unknown asset")
    if row["state"] != "planned":
        if row["media_hash"] == hashlib.sha256(data).hexdigest():
            return
        raise ValueError("Create a new version instead of overwriting an asset")
    digest = put(db, data, mime)
    changed = db.execute(
        """UPDATE asset SET state='draft',media_hash=?,generator=?,metadata=?,parent_id=?
                          WHERE id=? AND state='planned'""",
        (digest, generator, json.dumps(metadata), parent, asset_id),
    )
    if changed.rowcount != 1:
        raise ValueError("Asset was changed by another process")
