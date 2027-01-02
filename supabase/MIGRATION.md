# Database migrations

Migrations 001 to 007 and `rollback.sql` keep the names they were applied with. [008](migrations/008_talesaurus.sql) renames the schema, saved-progress table, API and Storage bucket from `lexirex` to `talesaurus`. A fresh project applies 001 to 008 in order, then 010. The current client needs 010.

- [Relational v0 migration](#relational-v0-migration), already applied to the live project
- [Rename cutover](#rename-cutover)
- [Daily practice](#daily-practice)

## Relational v0 migration

The commands in this section run before 008, so they use the old names.

### Scope

Migrate the signed-in Kindergarten deck, its media, learner state, conflict versions and retry receipts. Keep the same sense IDs, one Google identity per learner and the existing sync API. Preserve the private deck boundary. SQLite remains the editorial source. Other candidate words, evidence, book passages and local preview records stay off the server. Start with no book examples and no practice history. Record only finished rounds and binary results, never guesses, typed letters or unfinished work. Results do not mark words known.

### Order and checks

1. Verify the project and owner, compare the deployed sync function with migration 001, and capture the private deck and progress in restricted local storage. Check that each cursor and remembered sense belongs to the deck. Abort on unexpected accounts or unknown fields.
2. Rehearse migrations 004 and 005 with a disposable database. Compare all fields, versions, receipts, card order, artwork and recordings. Test account isolation, stale edits, retries, practice deduplication and rollback.
3. Stage private media using content hashes, checking readback before granting access. Apply 004, import the verified deck and grant only its owner access. Under a short write lock, apply 005 to copy the latest rows and switch the sync function atomically. Abort the transaction on mismatch. Keep the previous table, policies and private pack for rollback.
4. Verify the authenticated catalog and sync endpoint, read restrictions, and insert a synthetic practice result only in a transaction that rolls back. Deploy the client after verification. Check the live signed-in deck, media, practice controls and saved progress.
5. If checks fail, roll back before committing. After cutover, use the [v0 rollback](#rollback-to-the-original-document) to restore the latest state rather than overwriting later edits with the original snapshot. Retain new tables and media for investigation.

### Running the migration

Use a privileged connection for the designated Talesaurus project. Keep service credentials off the client. Deployments with migrations 001–003 already applied start at 004. The two new migrations are ordered, one-time scripts. The migration runner must own the transaction.

- Pass the authorized deck to `supabase.catalog.unpack`. It returns a metadata dictionary and a map from private object path to bytes. Retain both in memory or ignored storage. Never import the raw editorial database. Check the target user is the verified owner of that pack.
- Upload the blobs to the existing private `lexirex` bucket at their exact map keys, with the listed MIME types and overwrite disabled. Check each object against its original bytes. A matching object can be reused. Abort on any difference.
- Begin a transaction. Run `004_library.sql` and execute `select lexirex.import_k($1::uuid,$2::jsonb)` with the verified account UUID and metadata as parameters. Check the word counts, ordinal order, slots and object sizes. The import expects a fresh library. A grant in `lexirex.deck_access` permits the entire K deck and its media. Never grant a draft level to a general audience.
- Run `005_cutover.sql` in that transaction. It locks the old table briefly and requires exact state and receipt equality. Use a savepoint for verification writes. Test the owner, a different account and anonymous access. Roll back the verification writes. Use ROLLBACK for the first run. Repeat the same steps and COMMIT only after a successful rehearsal.
- Verify live data via `public.lexirex_catalog()` and `public.lexirex_sync` under the signed-in account. The prior table rejects new writes. The old account pack is available to assigned users for compatibility. Revoking the grade grant prevents new reads of the pack and new media signatures. Previously issued URLs expire within an hour.

## Data boundaries

The private `talesaurus` schema has no direct browser access. Tables have row-level security enabled. Narrow functions in `public` check the authenticated ID. `words` holds unique spellings. `word_senses` carries stable IDs, pronunciations, definitions and image descriptions. `grades` and `grade_words` define level membership and order. `assets` maps media slots to private Storage paths and checksums. `book_examples` is reserved for separately authorized material.

`learners` holds grade, position, edit versions and up to 256 retry receipts. `learner_word_progress` has one row per edited sense. Absence means still practicing. `practice_sessions` and `practice_attempts` store a finished activity and ordered binary outcomes. Word prompts can reference a sense. Wrong pairings and bonus games do not include guessed IDs. A completion UUID deduplicates retries. Pending completed rounds have a separate local queue scoped to the account. Unfinished attempts are discarded on leaving. A known-word decision never comes from practice.

## Rollback to the original document

After 008, run [its rollback](#roll-back-the-rename) first. Pause writes if possible. In one short transaction run `supabase/rollback.sql` followed by `supabase/migrations/001_progress.sql`. Check the restored document and receipts match the latest relational state, then commit. The old sync function resumes and the catalog function returns null so the client reads the preserved account pack. Roll back the client release too if required. Keep the relational tables for reconciliation, including completed practice. Do not rerun 004 or 005 over existing tables. This rollback is for v0 while the original pack and legacy limits remain compatible.

## Local verification

Run `npm test` for isolated SQL and browser-client unit tests. The cutover test uses synthetic data by default. An ignored rehearsal directory can supply `metadata.json` and a one-row `progress.json` export using `TALESAURUS_REHEARSAL`. The test substitutes local identities, checks visibility and retries, then verifies rollback retains a later edit. Never check private fixtures or logs into Git.

The same file applies 008 to synthetic data with and without 007. It compares every row, grant, policy and function with the state before, exercises both API names, damages the state on purpose to prove the abort, and runs the rollback before and after 009. One embedded connection cannot show how waiting requests behave under the locks.

## Rename cutover

This moves the live names to `talesaurus` and the site from `lexirex.pollos.us` to `vocab.pollos.us`. Nothing here deletes a row, table, bucket or stored object. Keep exports and name lists in an ignored folder such as `.private/cutover/`, with credentials in the environment only.

**Do not merge this change to `main` before step 9.** A push to `main` deploys the client at once.

### Before starting

- Open the old site on every device that uses it, while online, and check that Account shows no unsent changes. The new address starts with empty browser storage and cannot read edits left in the old one.
- Decide on 007. If `lexirex.word_senses.context_phrase` is missing, 007 has not run. 008 is correct either way. 007 as written cannot run after 008. To add phrases later, run the renamed text in one transaction: `sed 's/lexirex/talesaurus/g' supabase/migrations/007_context_phrases.sql`.

### Steps

**1. Back up.** Save a dump of the `lexirex` and `public` schemas, the definitions of the four Storage policies, and the result of these queries.

```sql
select 'assets' as name, count(*) from lexirex.assets
union all select 'word_senses', count(*) from lexirex.word_senses
union all select 'learners', count(*) from lexirex.learners
union all select 'learner_word_progress', count(*) from lexirex.learner_word_progress
union all select 'practice_attempts', count(*) from lexirex.practice_attempts;
select account, lexirex.snapshot(account), receipts from lexirex.learners;
select policyname, qual from pg_policies where schemaname='storage' and tablename='objects';
```

If delayed: nothing breaks. Repeat the backup right before step 2 so it holds the latest edits.

**2. Apply 008.** Run the file in one transaction that you open and close. Run it once and ROLLBACK, then again and COMMIT. With psql use `-v ON_ERROR_STOP=1`. The script compares rows, learner documents, owners, grants, row security, triggers and function bodies before and after, and aborts on any difference. If a lock is not free within five seconds it also aborts, with nothing changed. Before COMMIT, repeat the queries from step 1 with `talesaurus` in place of `lexirex` and compare. After COMMIT, run this as a check. The first two columns must be true and the last two false.

```sql
select has_function_privilege('authenticated','public.talesaurus_catalog()','execute') as new_api,
       has_function_privilege('authenticated','public.lexirex_catalog()','execute') as old_api,
       has_function_privilege('anon','public.talesaurus_catalog()','execute') as anon_new,
       has_function_privilege('anon','public.lexirex_catalog()','execute') as anon_old;
```

Then reload the old site and check the deck and saved words. A request caught behind the locks fails once and the client retries within 15 seconds. If the next step is delayed: nothing breaks. The old site and Worker use the old function names, which now call the new ones, and read the old bucket.

**3. Copy the Storage objects.** Save the output of `select name from storage.objects where bucket_id='lexirex' order by 1`, one name per line. Set `SUPABASE_URL` and `SUPABASE_SECRET_KEY` for this command only.

```sh
python3 -m media.cutover storage .private/cutover/storage.txt --copy
```

It copies on the server, checks each media name against its SHA-256 and compares both copies byte for byte. It is safe to repeat. Then compare the sizes. The two rows must match.

```sql
select bucket_id, count(*), sum((metadata->>'size')::bigint) from storage.objects
where bucket_id in ('lexirex','talesaurus') group by 1;
```

If delayed: nothing breaks while the old client is live. The new client would miss the private example packs and the Storage fallback. Copy again if anything is added to the old bucket.

**4. Copy the R2 media.** Create the private bucket with `wrangler r2 bucket create talesaurus-media`. Leave its public URL off. Save the output of `select distinct path from talesaurus.assets order by 1`, one path per line.

```sh
python3 -m media.cutover r2 .private/cutover/media.txt --copy
python3 -m media.cutover r2 .private/cutover/media.txt
```

The script adds the motion sheets named by the old index and writes the index last. The second command compares both buckets without writing. If delayed: nothing breaks. The new Worker answers 503 until the index exists.

**5. Deploy the new Worker.** Use the [Worker instructions](../media/README.md#worker-and-client) with a new `MEDIA_SECRET`. The new name creates a second Worker, so the old one keeps running. Without a token, `POST /session` must return 401 with `Origin: https://vocab.pollos.us` and 403 with `Origin: https://lexirex.pollos.us`. If delayed: nothing breaks. If the client ships first, its pictures and sound come from Storage, which holds the first batch only, so the 200-word deck fails to load.

**6. Set the GitHub variables** `TALESAURUS_SUPABASE_URL` and `TALESAURUS_SUPABASE_PUBLISHABLE_KEY`. Keep the `LEXIREX_*` pair for rollback. Rename the same keys in each local `.env.local`, and rename `.private/k/lexirex.sqlite3` to `talesaurus.sqlite3` when that checkout moves to this code. If delayed: the deploy in step 9 stops with an error and the published site stays as it was.

**7. Add DNS and the sign-in return URL.** Add `https://vocab.pollos.us/` to the allowed redirect URLs in Supabase Auth and keep the old one. The Google callback belongs to the Supabase project and stays the same. Then add a DNS-only CNAME from `vocab` to `chickenpopcorn.github.io`. If delayed: the old site still works, but `vocab.pollos.us` shows a GitHub 404. Continue soon, because an unclaimed name pointing at GitHub Pages could be claimed by another repository.

**8. Switch the Pages domain** to `vocab.pollos.us`. **The outage starts here.** The old address stops serving the app. The old client at the new address cannot use either Worker and its deck fails to load. Saved progress is unaffected. Go straight to step 9. Turn on Enforce HTTPS when the certificate is ready. Until then the site may not open over HTTPS and sign-in will not return to it.

**9. Deploy the client** by merging to `main`, and wait for the Pages workflow. Then change the Supabase Site URL to `https://vocab.pollos.us/`. The outage ends when the deployment and certificate are both ready. Everyone signs in again once.

**10. Verify while signed in.** Check that:

- the deck has 200 words in order, and the saved words and position match the backup
- pictures, sound and motion load from `talesaurus-media`, and no request goes to a `lexirex` name
- a second account sees no deck
- a reload keeps the same state, with no unsent changes under Account
- a write works, using a synthetic edit as the owner inside a transaction that ends in ROLLBACK

If delayed: nothing breaks, but keep every old resource.

**11. Apply 009** in one transaction, after every device has opened the new site. It removes the three old functions and the four old bucket policies. It refuses to run until each old Storage object has a copy of the same size. The old Worker then rejects every request. If delayed: nothing breaks, and the old names stay callable by signed-in accounts.

The old buckets, Worker, GitHub variables, redirect URL and DNS record remain. Remove them later by separate decision. Remove the old DNS record first, since it points at Pages with no site behind it.

### Roll back the rename

- **Steps 2 to 7:** the old site still runs, so stop there. If 008 itself is at fault, run the database rollback below.
- **Steps 8 to 10:** set the Pages domain back to `lexirex.pollos.us` and re-run all jobs of the last successful Pages run from before the merge. This needs the `LEXIREX_*` variables. Then revert the merge so the next push does not redeploy the new client. No database change is needed, because the old functions still work and save to the same rows.
- **After step 11:** run the database rollback, then restore the old client as above. The old functions and policies return with it.

**Database rollback.** The new client and Worker stop working once this commits. In one transaction run [rollback_008.sql](rollback_008.sql), repeat the step 1 queries, then COMMIT. It renames the same tables back, so edits made after 008 are kept, and it aborts on any difference. It leaves the `talesaurus` bucket and its objects in place with no client access. 008 can then be applied again.

## Daily practice

[010](migrations/010_daily_practice.sql) lets a word become Learned after three good days, and lets the daily practice size follow the learner. It needs 008. 007 and 009 can be applied or not. It changes:

- `practice_sessions.day`, the learner's own calendar day for a finished round. Older rounds get the UTC date of their upload.
- `talesaurus_finish` takes an optional `day`. Without one it uses the current UTC date. A day more than 60 days back or more than one day ahead fails with code `22008`. Retrying cannot fix that, so the client must not leave such a round blocking its queue.
- `talesaurus_practice` returns `[day, right, finished]` for each word and day, from Listen and Match only.
- `learners.practice` and its version hold a size of 5, 10 or 15. It syncs as the field `practice`, with the same conflict rules as `grade`.

Apply it before the new client ships. Old clients keep working, because their four-argument calls and the `lexirex_*` wrappers reach the new function and the sync reply gains a field only once a size is chosen. The new client needs 010.

**Apply.** Save a backup first. Run the file once with ROLLBACK, then again with COMMIT, using a privileged connection.

```sh
psql -v ON_ERROR_STOP=1 -c 'begin' -f supabase/migrations/010_daily_practice.sql -c 'rollback'
psql -v ON_ERROR_STOP=1 -c 'begin' -f supabase/migrations/010_daily_practice.sql -c 'commit'
```

If a lock is not free within five seconds it aborts with nothing changed. A round caught behind the locks may fail once, and the client sends it again.

**Verify.** The first two columns must be true and the third false. The counts must match the same counts taken before.

```sql
select to_regprocedure('public.talesaurus_finish(uuid,uuid,text,jsonb)') is null as one_finish,
       has_function_privilege('authenticated','public.talesaurus_finish(uuid,uuid,text,jsonb,date)','execute')
         and has_function_privilege('authenticated','public.talesaurus_practice(uuid)','execute') as signed_in,
       has_function_privilege('anon','public.talesaurus_finish(uuid,uuid,text,jsonb,date)','execute')
         or has_function_privilege('anon','public.talesaurus_practice(uuid)','execute') as anon,
       (select count(*) from talesaurus.learners) as learners,
       (select count(*) from talesaurus.learner_word_progress) as words,
       (select count(*) from talesaurus.practice_sessions) as rounds,
       (select count(*) from talesaurus.practice_attempts) as attempts;
```

**Roll back.** Redeploy the old client, then run [rollback_010.sql](rollback_010.sql) the same way, once with ROLLBACK and once with COMMIT. It restores the functions and columns 008 left and keeps every round, attempt and known word. It drops the day of each round and the practice size, so save those columns first if they matter. Applying 010 again fills each day from the upload time. It stops if a later migration added a column to the learner or practice tables. Run it before `rollback_008.sql`, which refuses to run while 010 is in place.

## Grades

[011](migrations/011_grades.sql) lets a grown-up choose the grade. It needs 010, and 007 can be applied or not. It changes:

- `talesaurus_grades()` is new. It lists the grades the account may read in school order, each with its number of words.
- `talesaurus_catalog` takes an optional `level`. Without one it answers for Kindergarten, so the earlier client and Worker keep working.
- `talesaurus_sync` accepts any grade the account may read, and a known word or a position from any of them. `talesaurus_finish` and `talesaurus_practice` follow the same rule.
- Grade 1 joins `grades`, and every account with Kindergarten may read it. The app shows a grade without words as closed. A later grade needs one row in `grades`, its rows in `deck_access`, and its words.

Progress belongs to the word and not to the grade, so no learner row changes. The functions are rewritten from their live definitions. The script stops if a line it replaces is not where 010 left it.

Apply it before the new client ships, the same way as 010: save a backup, run the file once with ROLLBACK, then again with COMMIT. The new client needs it. The Worker can be deployed before or after, and must be in place before a second grade gets words.

**Verify.** The first column must be true and the second false. The other counts must match the same counts taken before.

```sql
select has_function_privilege('authenticated','public.talesaurus_grades()','execute')
         and has_function_privilege('authenticated','public.talesaurus_catalog(text)','execute') as signed_in,
       has_function_privilege('anon','public.talesaurus_grades()','execute')
         or has_function_privilege('anon','public.talesaurus_catalog(text)','execute') as anon,
       (select count(*) from talesaurus.grade_words) as words,
       (select count(*) from talesaurus.learner_word_progress) as known,
       (select count(*) from talesaurus.practice_attempts) as attempts;
```

**Roll back.** Redeploy the old client, then run [rollback_011.sql](rollback_011.sql) the same way. It restores the functions 010 left and returns every learner to Kindergarten. Known words and rounds stay. It refuses to run while another grade has words. Run it before `rollback_010.sql`.

### Context phrases and Grade 1 words

The live project went from 006 to 008, so it has no context phrases. [012](migrations/012_context_phrases.sql) adds the column, its apply function and one line of the catalog. It changes nothing where 007 was applied. Older clients ignore the new field, so it needs no rollback and can run before the new client ships.

Then add the words with [append_words.sql](append_words.sql), as the [media guide](../media/README.md#adding-more-words) describes. A spelling may already teach another meaning in Kindergarten. Each sense belongs to one grade, so its progress never depends on the grade that is open.
