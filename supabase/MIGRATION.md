# Relational v0 migration

## Scope

Migrate the signed-in Kindergarten deck, its media, learner state, conflict versions and retry receipts. Keep the same sense IDs, one Google identity per learner and the existing sync API. Preserve the private deck boundary. SQLite remains the editorial source. Other candidate words, evidence, book passages and local preview records stay off the server. Start with no book examples and no practice history. Record only finished rounds and binary results, never guesses, typed letters or unfinished work. Results do not mark words known.

## Order and checks

1. Verify the project and owner, compare the deployed sync function with migration 001, and capture the private deck and progress in restricted local storage. Check that each cursor and remembered sense belongs to the deck. Abort on unexpected accounts or unknown fields.
2. Rehearse migrations 004 and 005 with a disposable database. Compare all fields, versions, receipts, card order, artwork and recordings. Test account isolation, stale edits, retries, practice deduplication and rollback.
3. Stage private media using content hashes, checking readback before granting access. Apply 004, import the verified deck and grant only its owner access. Under a short write lock, apply 005 to copy the latest rows and switch the sync function atomically. Abort the transaction on mismatch. Keep the previous table, policies and private pack for rollback.
4. Verify the authenticated catalog and sync endpoint, read restrictions, and insert a synthetic practice result only in a transaction that rolls back. Deploy the client after verification. Check the live signed-in deck, media, practice controls and saved progress.
5. If checks fail, roll back before committing. After cutover, use the rollback procedure below to restore the latest state rather than overwriting later edits with the original snapshot. Retain new tables and media for investigation.

## Running the migration

Use a privileged connection for the designated Talesaurus project. Keep service credentials off the client. Deployments with migrations 001–003 already applied start at 004. The two new migrations are ordered, one-time scripts. The migration runner must own the transaction.

- Pass the authorized deck to `supabase.catalog.unpack`. It returns a metadata dictionary and a map from private object path to bytes. Retain both in memory or ignored storage. Never import the raw editorial database. Check the target user is the verified owner of that pack.
- Upload the blobs to the existing private `lexirex` bucket at their exact map keys, with the listed MIME types and overwrite disabled. Check each object against its original bytes. A matching object can be reused. Abort on any difference.
- Begin a transaction. Run `004_library.sql` and execute `select lexirex.import_k($1::uuid,$2::jsonb)` with the verified account UUID and metadata as parameters. Check the word counts, ordinal order, slots and object sizes. The import expects a fresh library. A grant in `lexirex.deck_access` permits the entire K deck and its media. Never grant a draft level to a general audience.
- Run `005_cutover.sql` in that transaction. It locks the old table briefly and requires exact state and receipt equality. Use a savepoint for verification writes. Test the owner, a different account and anonymous access. Roll back the verification writes. Use ROLLBACK for the first run. Repeat the same steps and COMMIT only after a successful rehearsal.
- Verify live data via `public.lexirex_catalog()` and `public.lexirex_sync` under the signed-in account. The prior table rejects new writes. The old account pack is available to assigned users for compatibility. Revoking the grade grant prevents new reads of the pack and new media signatures. Previously issued URLs expire within an hour.

## Data boundaries

The private `lexirex` schema has no direct browser access. Tables have row-level security enabled. Narrow functions in `public` check the authenticated ID. `words` holds unique spellings. `word_senses` carries stable IDs, pronunciations, definitions and image descriptions. `grades` and `grade_words` define level membership and order. `assets` maps media slots to private Storage paths and checksums. `book_examples` is reserved for separately authorized material.

`learners` holds grade, position, edit versions and up to 256 retry receipts. `learner_word_progress` has one row per edited sense. Absence means still practicing. `practice_sessions` and `practice_attempts` store a finished activity and ordered binary outcomes. Word prompts can reference a sense. Wrong pairings and bonus games do not include guessed IDs. A completion UUID deduplicates retries. Pending completed rounds have a separate local queue scoped to the account. Unfinished attempts are discarded on leaving. A known-word decision never comes from practice.

## Rollback

Pause writes if possible. In one short transaction run `supabase/rollback.sql` followed by `supabase/migrations/001_progress.sql`. Check the restored document and receipts match the latest relational state, then commit. The old sync function resumes and the catalog function returns null so the client reads the preserved account pack. Roll back the client release too if required. Keep the relational tables for reconciliation, including completed practice. Do not rerun 004 or 005 over existing tables. This rollback is for v0 while the original pack and legacy limits remain compatible.

## Local verification

Run `npm test` for isolated SQL and browser-client unit tests. The cutover test uses synthetic data by default. An ignored rehearsal directory can supply `metadata.json` and a one-row `progress.json` export using `LEXIREX_REHEARSAL`. The test substitutes local identities, checks visibility and retries, then verifies rollback retains a later edit. Never check private fixtures or logs into Git.
