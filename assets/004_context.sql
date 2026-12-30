BEGIN IMMEDIATE;
CREATE TABLE sense_context (
  sense_id TEXT PRIMARY KEY NOT NULL REFERENCES sense(id),
  gloss TEXT NOT NULL,
  phrase TEXT NOT NULL CHECK(length(phrase) BETWEEN 3 AND 44)
);
PRAGMA user_version=4;
COMMIT;
