"""Dictionary headword divisions are display metadata, independent of speech."""

import re


def validate_breaks(word, printed):
    if (
        not isinstance(printed, str)
        or not printed
        or printed.replace("·", "") != word
        or re.search(r"(?<![A-Za-z])·|·(?![A-Za-z])", printed)
    ):
        raise ValueError(f"Invalid printed word breaks for {word}")
    return printed


def divisions(db):
    # Read-only previews can still open a legacy editorial snapshot.
    if not db.execute("SELECT 1 FROM sqlite_master WHERE name='word_division'").fetchone():
        return {}
    return {
        sid: validate_breaks(word, printed)
        for sid, word, printed in db.execute("""
            SELECT d.sense_id,w.spelling,d.printed FROM word_division d
            JOIN sense s ON d.sense_id=s.id JOIN word w ON s.word_id=w.id""")
    }


def save_divisions(db, cards):
    """Apply reviewed catalog rows inside the caller's transaction."""
    for card in cards:
        sid, word = card["id"], card["spelling"]
        printed = validate_breaks(word, card["wordBreaks"])
        row = db.execute(
            "SELECT spelling FROM sense JOIN word ON word.id=sense.word_id WHERE sense.id=?",
            (sid,),
        ).fetchone()
        if not row or row[0] != word:
            raise ValueError(f"Sense and spelling mismatch for {sid}")
        db.execute(
            """INSERT INTO word_division VALUES (?,?) ON CONFLICT(sense_id)
               DO UPDATE SET printed=excluded.printed""",
            (sid, printed),
        )
