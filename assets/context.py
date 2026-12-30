"""Short editorial phrases identify a sense without changing the target spelling."""

import re


def validate_phrase(word, phrase):
    if (not isinstance(phrase, str) or len(phrase) > 44
            or not re.fullmatch(r"[A-Za-z]+(?:['’-][A-Za-z]+)*(?: [A-Za-z]+(?:['’-][A-Za-z]+)*){1,7}", phrase)
            or phrase == word
            or len(re.findall(rf"(?<![A-Za-z'’-]){re.escape(word)}(?![A-Za-z'’-])", phrase)) != 1):
        raise ValueError(f"Expected one exact target in contextPhrase for {word}")
    return phrase


def phrases(db):
    """Allow old, read-only editorial snapshots. A changed sense needs fresh review."""
    if not db.execute("SELECT 1 FROM sqlite_master WHERE name='sense_context'").fetchone():
        return {}
    return {sid: validate_phrase(word, phrase) for sid, word, phrase in db.execute("""
        SELECT s.id,w.spelling,c.phrase FROM sense_context c
        JOIN sense s ON c.sense_id=s.id AND c.gloss=s.gloss JOIN word w ON s.word_id=w.id
    """)}


def save_phrases(db, cards):
    """Apply a partial, sense-checked backfill inside the caller's transaction."""
    for card in cards:
        if "contextPhrase" not in card:
            continue
        sid, word, gloss = card["id"], card["spelling"], card["gloss"]
        phrase = validate_phrase(word, card["contextPhrase"])
        if not db.execute("""
            SELECT 1 FROM sense s JOIN word w ON s.word_id=w.id
            WHERE s.id=? AND w.spelling=? AND s.gloss=?
        """, (sid, word, gloss)).fetchone():
            raise ValueError(f"Sense mismatch for {sid}")
        db.execute("""
            INSERT INTO sense_context(sense_id,gloss,phrase) VALUES (?,?,?)
            ON CONFLICT(sense_id) DO UPDATE SET gloss=excluded.gloss,phrase=excluded.phrase
        """, (sid, gloss, phrase))
