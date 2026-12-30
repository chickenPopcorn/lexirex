# Talesaurus v0

## Production media

The live reader uses [private R2 media](../media/README.md) and Supabase for sign-in, catalog access, progress and practice results. Learn and Review use the shared watercolor painters. Each animation rests for three seconds between silent loops. Escape stops the animation and reduced motion keeps the still. In Learn, the left gesture feeds Rex and the right gesture keeps practicing. Review only browses.

## Local prototype

Use Node 22 or later, Python 3.11 or later, and `npm ci`. Run `npm start` from the repository root, then open [the local preview](http://127.0.0.1:52508/). Set `TALESAURUS_PORT` if that port is busy. The command requires the [private K library](../assets/README.md) and the local practice sheets and audio described in [AGENTS.md](../AGENTS.md). The preview intentionally stays on loopback.

Choose **Open local preview**. Pick Kindergarten to open the first word immediately. The grade determines the whole deck. The second preview account starts independently. A second browser using the same test account can check sync. These test identities provide no access control. The preview database lives in ignored `.private/v0-progress/`. Never deploy the preview server or any of its generated files.

Use **My words** to continue, practice or restore words under **Known words**. In Learn, the arrows on the card and keyboard match the swipes. Left or K feeds Rex and marks the word known. Right or P keeps it in practice and advances. Undo returns a known word to practice. In Review the arrows only browse. Tap the word or speaker to hear the word alone and the definition to hear it again. The four level activities use all words that have not been marked known. The two extra games skip any round containing a known word. A short spelling or listening round has up to five targets.

## Web shell and live setup

The public shell has no vocabulary data, mock accounts or private database access enabled. The local server and its Postgres emulator are separate from the deployed code. With no project configuration the Google button is disabled and the app shows a setup message.

1. Use a dedicated Supabase project. The client needs [every migration through 008](../supabase/MIGRATION.md), in order. After authorization, start with [progress](../supabase/migrations/001_progress.sql) then [storage](../supabase/migrations/002_content.sql) and [private decks](../supabase/migrations/003_private_decks.sql). Keep the private bucket inaccessible to anonymous visitors and disable any broader read policies. The progress table has no direct browser grants. The RPC verifies the current account before reading or writing.
2. Enable [Google sign-in](https://supabase.com/docs/guides/auth/social-login/auth-google) in Supabase. Set the Google application's allowed callback to the one provided by that project. Allow the exact Talesaurus site and local callback paths in Supabase. Register the client secret only with the provider service. Never borrow another app's credentials.
3. Configure the two public variables in [the example](../.env.example) through the environment or a local ignored `.env.local` file. Run `npm run build` for the standalone shell in `dist/`. Serve that folder only, on HTTPS or loopback. Verify sign-in and session restoration with separate real accounts before releasing.
4. After editorial and distribution clearance, `python3 -m web.build --release-catalog` exports only approved K senses with approved images and US audio to `.private/release/catalog.json`. An empty release or missing required media fails the export. Upload only the reviewed release pack as `catalog.json` inside the private `talesaurus` storage bucket. If no pack is ready, the account sees the empty library state. The release exporter omits the extra games by default. They require independently cleared artwork and audio, matching the `sounds`, `illustrations` and `relationArt` fields in the preview catalog.
5. Private passages never enter the general pack. A trusted administrator may grant a permitted account a separate `examples/<account UUID>.json` pack keyed by sense ID. Each entry requires `text`, `title`, `location`, zero-based `start` and exclusive `end` for the exact word, and a `voice` MP3 data URI. Omit unavailable examples. Revoke access by removing that account's pack. No excerpt or audio appears when a pack is missing or denied.

## Private v0 deck

The hosted app uses the [relational library and migration procedure](../supabase/MIGRATION.md). Apply 004 and 005 after the original three migrations as documented there. The assigned account loads text and media locations through the catalog function. Private URLs last one hour and renew while the app is active. The browser downloads pictures and sound on use. The original private pack remains available to assigned accounts for rollback. Never put a private pack into the shared catalog.

Only a hosted learner with an assigned deck saves completed practice. Selecting Finish queues the activity and ordered binary results for that account. Leaving before Finish sends nothing. No guesses, typed text or raw answers are stored. The loopback prototype is independent and uses the original sync contract with embedded Postgres.

## Sync behavior

Each device sends changes to the grade, remembered status and reading position. Older saved word selections and their pending edits no longer affect the deck. Database writes run under an account row lock. Per-field edit IDs detect stale changes, and the last 256 operation IDs deduplicate repeat deliveries. Stale cursor edits are dropped. Conflicting choices about a single word keep the last confirmed value visible until a parent resolves them under Account. Each pending decision has a separate storage key per account and sense. Tabs share those decisions. Older conflict maps migrate on load. Changes pending upload stay in that account's browser queue. The client refreshes on sign-in, focus, return to the page and reconnection. Sign-out warns about unsent changes, clears the visible deck, and signs out this browser only. A fresh load still requires connecting to the account service.

Sense IDs must match `^[a-z0-9._-]{1,96}$` for both cursor and known-word edits. The importer preserves existing compatible IDs and generates a deterministic ID for other spellings. The exporter and app reject incompatible catalogs. On replay, unsupported fields are dropped individually so valid edits in the same operation retain their original IDs and order.

## Checks

- `npm test` exercises the real progress and migration SQL in an isolated PGlite instance, with simulated authenticated and anonymous roles.
- `python3 -m unittest discover -s web/tests -v` tests release filtering on synthetic content. No private snapshots required.
- `npm run build` then `uv run --no-project --with playwright python web/check_auth.py` tests the actual Supabase browser client with an intercepted test provider. This does not verify live credentials or provider settings.
- `python3 -m web.build --preview` then `uv run --no-project --with playwright python web/check.py` runs a disposable local server and two browser contexts. This uses the private demo assets without touching the regular preview accounts. Set `CHROMIUM_PATH` to a local Chromium if necessary.

### Google sign-in with the private library on this Mac

Use `npm run start:google` for the [signed-in local app](http://127.0.0.1:52510/). It uses the dedicated Talesaurus Google sign-in and cloud progress. The app itself binds only to loopback. The local server looks up the signed-in user through the configured Supabase project. Only the verified user whose UUID matches `TALESAURUS_LOCAL_REVIEWER_ID` in the ignored `.env.local` receives the draft library. Other accounts follow the normal cloud lookup. A static deployment never receives this local option, reviewer ID, or draft content. The earlier `npm start` test-account demo is independent.

## GitHub Pages

[The Pages workflow](../.github/workflows/pages.yml) tests updates to `main` and publishes only the static `dist/` from a clean checkout. Select **GitHub Actions** as the Pages source. Set `TALESAURUS_SUPABASE_URL` and `TALESAURUS_SUPABASE_PUBLISHABLE_KEY` as public repository variables. Keep the reviewer ID, secret keys, preview build and vocabulary files out of Pages.

The canonical site and Supabase sign-in return URL are `https://vocab.pollos.us/`. Keep the local return URLs for development. Enforce HTTPS in Pages once the certificate is ready. To redeploy after changing repository variables, run **Deploy Talesaurus to GitHub Pages** on `main` in Actions.
