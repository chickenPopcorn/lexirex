# Private Kindergarten media

The public Pages build contains the player, drawing code, brand art and UI. The signed-in client reads the catalog and writes progress through Supabase. The private R2 Standard bucket `talesaurus-media` serves the learner illustrations, recordings, practice media and motion sheets through [the media Worker](worker.js).

## Publish a verified export

Use the private relational import folder with its authorized `deck.json` and `metadata.json`, plus the [motion masters](../learn/k100/README.md). The Python commands run from the repository root. Use a Cloudflare account with R2 and Worker permissions. Set `WRANGLER` to the Wrangler executable if needed. Keep the public bucket URL and direct bucket domains disabled.

```sh
python3 -m media.publish "$PRIVATE_EXPORT"
python3 -m media.publish "$PRIVATE_EXPORT" --upload
python3 -m media.publish "$PRIVATE_EXPORT" --verify
```

The default only checks and counts local objects. Upload copies each byte string to its existing content-addressed key under `media/K/`, reads it back, then publishes the motion lookup at `motion/K/v1.json`. Only the selected WebP sheets are included. Do not place account data, book excerpts, recordings of private passages or unrelated media here. All accounts assigned K can access the whole K prefix. Keep a compatible index when updating sheets. Use a new index version and coordinated renderer release for incompatible geometry.

## Worker and client

Deploy using `wrangler deploy -c media/wrangler.jsonc --secrets-file "$PRIVATE_CONFIG"` with an ignored, access-restricted JSON file containing the project's `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` and an independent high-entropy `MEDIA_SECRET`. Use `--keep-vars` for code-only updates. Never bundle the signing secret, a service role key or R2 credentials in Pages. Keep the Worker origin pinned in [the client](../web/library.js). If retiring the Worker, remove the client integration first.

The production site sends the current Supabase access token to the fixed Worker session endpoint. The Worker calls the database catalog function under that user's permissions. A nonempty authorized catalog permits a signed, one-hour K media grant. Protect signed URLs like bearer credentials. The app renews at 45 minutes. Revocation blocks renewal. Responses are privately cacheable until expiry. Both paths support audio range requests. Anonymous, invalid and unassigned requests must be rejected. Keep the bucket private even when CORS is configured.

If the Worker is unreachable or returns a server error during cutover, the app can request stills and audio through the existing Supabase Storage policies. A denied grant never takes this path. Preserve the previous storage objects and account pack for rollback until retirement is separately confirmed. The private examples policy remains separate.

The [rename cutover](../supabase/MIGRATION.md#rename-cutover) lists the steps that move the earlier buckets and Worker to these names.

Run `npm test` for grants, paths, ranges, client renewal and access controls. Run the [app checks](../web/README.md#checks) for touch, keyboard, playback, swipe, Rex, Undo and practice. Check the deployed reader with an assigned account, verify media loads from the Worker and confirm a failed sheet leaves the original still visible. Do not change learner progress to test the live deployment.

## Adding the second batch

Build the signed-in shell with [the complete motion plan](../learn/k100/plan.json) and optional definition playback before adding records. Keep the 100-card extension and its metadata in a separate private folder. Copy the existing remote motion index into that folder as `previous-index.json`. Run `python3 -m media.publish "$BATCH" --append --upload` to verify the original sheet references, upload the new media and publish the combined index last. For the second release this adds 100 stills, 25 sheets, 100 pronunciations and 80 definition clips. Do not publish a track for an unavailable definition.

Compare the current database with the first catalog. In one transaction load [the temporary append function](../supabase/append_k.sql) and call `pg_temp.append_k(pack,100,80)` with the reviewed metadata as a JSONB parameter. It expects ordinals 1–100 within the extension and assigns them to 101–200. Keep the original grants and learner tables untouched. Check membership, order, counts, hashes and the signed-in view before marking the batch complete. R2 contains the additional media. The original Supabase Storage snapshot covers the first batch only.
