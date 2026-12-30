"""Offline check of the selected senses, every stored binary and book spans."""

import hashlib

from .batch import BATCH
from .store import connect


def verify(db):
    if db.execute("PRAGMA integrity_check").fetchone()[0] != "ok" or list(
        db.execute("PRAGMA foreign_key_check")
    ):
        raise ValueError("SQLite integrity error")
    batches = [BATCH]
    if db.execute("SELECT 1 FROM batch WHERE id='k-stretch-02'").fetchone():
        batches.append("k-stretch-02")
    for batch in batches:
        verify_batch(db, batch)
    if db.execute("""SELECT 1 FROM selection JOIN sense ON sense_id=sense.id
                   WHERE batch_id IN ('k-stretch-01','k-stretch-02')
                   GROUP BY word_id HAVING count(*)>1""").fetchone():
        raise ValueError("Duplicated Kindergarten spelling")
    for row in db.execute("SELECT sha256,content FROM media"):
        if hashlib.sha256(row["content"]).hexdigest() != row["sha256"]:
            raise ValueError(f"Changed media {row['sha256']}")
    verify_passages(db)
    print("Integrity, hashes, K eligibility and passage offsets verified.")


def verify_batch(db, batch):
    count = db.execute(
        """SELECT count(DISTINCT spelling) FROM selection b
                        JOIN sense s ON s.id=b.sense_id JOIN word w ON w.id=s.word_id
                        WHERE batch_id=? AND grade=0 AND sensitivity_grade=0
                        AND method='rating' AND median_age BETWEEN 5.6 AND 6
                        AND EXISTS (SELECT 1 FROM evidence WHERE word_id=w.id)""",
        (batch,),
    ).fetchone()[0]
    if count != 100:
        raise ValueError("Expected 100 distinct, evidenced K spellings")
    for kind in ("illustration", "word_audio", "gloss_audio"):
        n = db.execute(
            """SELECT count(DISTINCT sense_id) FROM asset JOIN selection USING(sense_id)
                    WHERE batch_id=? AND kind=? AND state IN ('draft','approved')""",
            (batch, kind),
        ).fetchone()[0]
        expected = 80 if batch == "k-stretch-02" and kind == "gloss_audio" else 100
        print(batch, kind, n)
        if n != expected:
            raise ValueError(f"{expected - n} missing {kind} assets")
    invalid = db.execute(
        """SELECT a.sense_id, a.kind FROM asset a JOIN selection USING(sense_id)
                   WHERE batch_id=? AND kind IN ('gloss_audio','word_audio','passage_audio')
                   AND state IN ('draft','approved')
                   GROUP BY a.sense_id,a.kind
                   HAVING count(*) != 1 OR sum(json_extract(a.metadata,'$.locale') IS NOT 'en-US')>0""",
        (batch,),
    ).fetchall()
    if invalid:
        raise ValueError(f"Check US audio selection for {len(invalid)} items")


def verify_passages(db):
    for row in db.execute("""SELECT p.*,w.spelling FROM passage p JOIN sense s ON s.id=p.sense_id
                           JOIN word w ON w.id=s.word_id"""):
        text = row["display_text"]
        if (
            " ".join(row["raw_text"].split()) != text
            or text[row["hit_start"] : row["hit_end"]].casefold() != row["spelling"]
        ):
            raise ValueError(f"Invalid excerpt offsets for passage {row['id']}")


if __name__ == "__main__":
    with connect() as db:
        verify(db)
