"""Project an authorized v0 media pack into relational rows and private Storage objects."""

import base64
import hashlib
import re

from assets.context import validate_phrase
from assets.division import validate_breaks
from assets.store import SENSE_ID


def unpack(pack, *, allow_text_only=False):
    """Only return card fields and game media. Never include passages or editorial records."""
    items, assets, blobs = [], [], {}
    seen = set()

    def media(sense, slot, uri, audio=False):
        mime = "audio/mpeg" if audio else "image/webp"
        suffix = "mp3" if audio else "webp"
        prefix = f"data:{mime};base64,"
        if not uri.startswith(prefix):
            raise ValueError("Unexpected media format")
        blob = base64.b64decode(uri[len(prefix) :], validate=True)
        if not blob:
            raise ValueError("Empty asset")
        digest = hashlib.sha256(blob).hexdigest()
        path = f"media/K/{digest}.{suffix}"
        blobs[path] = blob
        assets.append(
            {
                "sense_id": sense,
                "slot": slot,
                "path": path,
                "mime": mime,
                "sha256": digest,
                "bytes": len(blob),
            }
        )

    for n, card in enumerate(pack["deck"], 1):
        sid = card["id"]
        if not SENSE_ID.fullmatch(sid) or sid in seen:
            raise ValueError("Invalid or duplicate sense")
        seen.add(sid)
        items.append(
            {
                "id": sid,
                "spelling": card["word"],
                "ipa": card["ipa"],
                "gloss": card["meaning"],
                "alt": card["alt"],
                "ordinal": n,
            }
        )
        if "contextPhrase" in card:
            items[-1]["contextPhrase"] = validate_phrase(card["word"], card["contextPhrase"])
        if "wordBreaks" in card:
            items[-1]["wordBreaks"] = validate_breaks(card["word"], card["wordBreaks"])
        for key in ("src", "voice", "meaningVoice"):
            if allow_text_only and key == "meaningVoice" and key not in card:
                continue
            media(sid, key, card[key], key != "src")
    if not items:
        raise ValueError("Empty library")
    if pack.get("illustrations"):
        media(None, "illustrations", pack["illustrations"])
    for group in ("sounds", "relationArt"):
        for key, uri in pack.get(group, {}).items():
            if not re.fullmatch("[a-z]+", key):
                raise ValueError("Unexpected game media label")
            media(None, group + "." + key, uri, group == "sounds")
    return {"cards": items, "assets": assets}, blobs
