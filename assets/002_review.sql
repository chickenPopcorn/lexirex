BEGIN IMMEDIATE;
ALTER TABLE passage ADD COLUMN note TEXT;
ALTER TABLE asset ADD COLUMN note TEXT;
CREATE VIEW review_queue AS
SELECT p.*,
 CASE WHEN p.checked_examples>0 THEN 'checked'
      WHEN p.candidates>0 THEN 'needs review'
      ELSE 'needs passage' END AS example_status
FROM progress p;
PRAGMA user_version=2;
COMMIT;
