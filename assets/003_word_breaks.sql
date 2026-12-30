BEGIN IMMEDIATE;
-- A missing row means unreviewed. A plain spelling means intentionally undivided.
CREATE TABLE word_division (
  sense_id TEXT PRIMARY KEY NOT NULL REFERENCES sense(id),
  printed TEXT NOT NULL CHECK(length(printed)>0 AND printed NOT LIKE '·%'
    AND printed NOT LIKE '%·' AND printed NOT LIKE '%··%')
);
PRAGMA user_version=3;
COMMIT;
