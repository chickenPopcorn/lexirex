# Private Kindergarten media

The public Pages build contains the player, drawing code, brand art and UI. The signed-in client reads the catalog and writes progress through Supabase. The private R2 Standard bucket `talesaurus-media` serves the learner illustrations, recordings, practice media and motion sheets through [the media Worker](worker.js).

## Publish a verified export

Use the private relational import folder with its authorized `deck.json` and `metadata.json`, plus the [motion masters](../learn/k100/README.md). The Python commands run from the repository root. Use a Cloudflare account with R2 and Worker permissions. Set `WRANGLER` to the Wrangler executable if needed. Keep the public bucket URL and direct bucket domains disabled.

```sh
python3 -m media.publish "$PRIVATE_EXPORT"
python3 -m media.publish "$PRIVATE_EXPORT" --upload
python3 -m media.publish "$PRIVATE_EXPORT" --verify
```

The default only checks and counts local objects. Upload copies each byte string to its existing content-addressed key under `media/K/`, reads it back, then publishes the motion lookup at `motion/K/v1.json`. Only the selected WebP sheets are included. Do not place account data, book excerpts, recordings of private passages or unrelated media here. All accounts assigned a grade can access its whole prefix, such as `media/K/` or `media/1/`. Keep a compatible index when updating sheets. Use a new index version and coordinated renderer release for incompatible geometry.

## Worker and client

Deploy using `wrangler deploy -c media/wrangler.jsonc --secrets-file "$PRIVATE_CONFIG"` with an ignored, access-restricted JSON file containing the project's `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` and an independent high-entropy `MEDIA_SECRET`. Use `--keep-vars` for code-only updates. Never bundle the signing secret, a service role key or R2 credentials in Pages. Keep the Worker origin pinned in [the client](../src/config.ts). If retiring the Worker, remove the client integration first.

The production site sends the current Supabase access token to the fixed Worker session endpoint. The Worker calls the database catalog function under that user's permissions. The client names the grade, and without one the Worker answers for Kindergarten. A nonempty authorized catalog permits a signed, one-hour media grant for that grade. A link for one grade never opens another. Each grade needs its own sheet index at `motion/<grade>/v1.json`. Protect signed URLs like bearer credentials. The app renews at 45 minutes, or on waking when the grant is older than that. Revocation blocks renewal. Responses are privately cacheable until expiry. Both paths support audio range requests. Anonymous, invalid and unassigned requests must be rejected. Keep the bucket private even when CORS is configured.

If the Worker is unreachable or returns a server error during cutover, the app can request stills and audio through the existing Supabase Storage policies. A denied grant never takes this path. Preserve the previous storage objects and account pack for rollback until retirement is separately confirmed. The private examples policy remains separate.

The [rename cutover](../supabase/MIGRATION.md#rename-cutover) lists the steps that move the earlier buckets and Worker to these names.

Run `npm test` for grants, paths, ranges, client renewal and access controls. Run the [app checks](../web/README.md#checks) for touch, keyboard, playback, swipe, Rex, Undo and practice. Check the deployed reader with an assigned account, verify media loads from the Worker and confirm a failed sheet leaves the original still visible. Do not change learner progress to test the live deployment.

## Adding more words

The second batch used `media.publish --append`, which only fits those 100 words. Later words use [the general publisher](extend.py). It takes any number of final cards with media paths relative to one private folder. Do this in order, so a reader never gets a word before its files.

```sh
python3 -m media.extend prepare "$CARDS" "$RELEASE" --grade 1 --root "$MEDIA_ROOT" --previous "$INDEX" --hold "$HOLD"
python3 -m media.extend upload "$RELEASE"
python3 -m media.extend verify "$RELEASE" --secrets-file "$PRIVATE_CONFIG"
python3 -m media.extend motion "$RELEASE"
```

1. **Prepare** checks IDs, word divisions, text, file types and animation rectangles, and writes `pack.json`. Name the grade, or leave it out for Kindergarten. Download the installed `motion/<grade>/v1.json` first and pass it as `--previous`. A grade without words has none. `--hold` leaves words out, with a reason for each.
2. **Upload** sends each file under its content address. **Verify** reads every file back through the live Worker and compares its hash with its name.
3. **Motion** publishes the plans at `motion/<grade>/plan-v1.json` and then the sheet index. The Worker sends both with the media grant. The first 200 Kindergarten animations stay in [the bundled plan](../learn/k100/plan.json). New plans stay private and out of the public build.
4. Back up the learner tables. In one transaction load [the append function](../supabase/append_words.sql), call `pg_temp.append_words(grade,pack,prior_count,voice_count)`, `talesaurus.apply_word_breaks(cards)` and `talesaurus.apply_context_phrases(cards)`. Check that learner rows, grants and the earlier words are unchanged before committing.

The Worker reads only the start of the catalog answer to confirm access, so the length of the word list does not affect it. The original Supabase Storage snapshot covers the first batch only.
