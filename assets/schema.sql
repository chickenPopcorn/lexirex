-- Private local store. Offsets are half-open Unicode code point ranges.
BEGIN IMMEDIATE;
CREATE TABLE source (
 id TEXT PRIMARY KEY NOT NULL, title TEXT NOT NULL, locator TEXT NOT NULL,
 sha256 TEXT UNIQUE NOT NULL CHECK(length(sha256)=64), terms TEXT NOT NULL
);
CREATE TABLE word (
 id INTEGER PRIMARY KEY, spelling TEXT UNIQUE NOT NULL,
 grade INTEGER NOT NULL CHECK(grade BETWEEN 0 AND 13),
 method TEXT NOT NULL, median_age REAL, frequency_pm REAL, sensitivity_grade INTEGER
);
CREATE TABLE evidence (
 word_id INTEGER NOT NULL REFERENCES word, source_id TEXT NOT NULL REFERENCES source,
 record_no INTEGER NOT NULL, fields_json TEXT NOT NULL CHECK(json_valid(fields_json)),
 PRIMARY KEY(source_id,record_no)
);
CREATE INDEX evidence_word ON evidence(word_id);
CREATE TABLE sense (
 id TEXT PRIMARY KEY NOT NULL, word_id INTEGER NOT NULL REFERENCES word,
 pos TEXT NOT NULL, gloss TEXT NOT NULL, ipa TEXT NOT NULL, locale TEXT NOT NULL,
 image_description TEXT NOT NULL, review TEXT NOT NULL DEFAULT 'pending'
 CHECK(review IN ('pending','approved','rejected'))
);
CREATE TABLE batch (
 id TEXT PRIMARY KEY NOT NULL, selection_rule TEXT NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE selection (
 batch_id TEXT NOT NULL REFERENCES batch, sense_id TEXT NOT NULL REFERENCES sense,
 position INTEGER NOT NULL CHECK(position>0), PRIMARY KEY(batch_id,sense_id), UNIQUE(batch_id,position)
);
CREATE TABLE passage (
 id INTEGER PRIMARY KEY, sense_id TEXT NOT NULL REFERENCES sense,
 source_id TEXT NOT NULL REFERENCES source, location TEXT NOT NULL,
 source_start INTEGER NOT NULL CHECK(source_start>=0), source_end INTEGER NOT NULL,
 raw_text TEXT NOT NULL, display_text TEXT NOT NULL, hit_start INTEGER NOT NULL,
 hit_end INTEGER NOT NULL, review TEXT NOT NULL DEFAULT 'candidate'
 CHECK(review IN ('candidate','checked','approved','rejected')),
 CHECK(source_end-source_start=length(raw_text)),
 CHECK(hit_start>=0 AND hit_start<hit_end AND hit_end<=length(display_text)),
 UNIQUE(sense_id,source_id,source_start,source_end),
 UNIQUE(sense_id,id)
);
CREATE TABLE media (
 sha256 TEXT PRIMARY KEY NOT NULL CHECK(length(sha256)=64),
 mime TEXT NOT NULL, content BLOB NOT NULL CHECK(length(content)>0)
);
CREATE TABLE asset (
 id INTEGER PRIMARY KEY, sense_id TEXT REFERENCES sense,
 kind TEXT NOT NULL CHECK(kind IN ('illustration','word_audio','gloss_audio','passage_audio','sheet','recording')),
 version INTEGER NOT NULL DEFAULT 1 CHECK(version>0), passage_id INTEGER,
 prompt TEXT NOT NULL CHECK(length(trim(prompt))>0), generator TEXT NOT NULL,
 metadata TEXT NOT NULL DEFAULT '{}' CHECK(json_valid(metadata)),
 media_hash TEXT REFERENCES media(sha256), parent_id INTEGER REFERENCES asset,
 state TEXT NOT NULL DEFAULT 'planned' CHECK(state IN ('planned','draft','approved','rejected')),
 created_at TEXT DEFAULT CURRENT_TIMESTAMP,
 CHECK((state='planned')=(media_hash IS NULL)),
 CHECK((kind IN ('sheet','recording'))=(sense_id IS NULL)),
 CHECK((kind='passage_audio')=(passage_id IS NOT NULL)),
 FOREIGN KEY(sense_id,passage_id) REFERENCES passage(sense_id,id)
);
CREATE UNIQUE INDEX asset_versions ON asset(sense_id,kind,coalesce(passage_id,0),version) WHERE sense_id IS NOT NULL;
CREATE UNIQUE INDEX masters ON asset(kind,media_hash) WHERE sense_id IS NULL;
CREATE VIEW progress AS
SELECT b.batch_id,b.position,s.id sense_id,w.spelling,w.grade,w.median_age,w.frequency_pm,
 s.pos,s.ipa,s.gloss,s.review,
 (SELECT count(*) FROM passage p WHERE p.sense_id=s.id AND review IN ('checked','approved')) checked_examples,
 (SELECT count(*) FROM passage p WHERE p.sense_id=s.id AND review='candidate') candidates,
 (SELECT count(DISTINCT kind) FROM asset a WHERE a.sense_id=s.id AND state IN ('draft','approved')) media_types
FROM selection b JOIN sense s ON s.id=b.sense_id JOIN word w ON w.id=s.word_id;
PRAGMA user_version=1;
COMMIT;
