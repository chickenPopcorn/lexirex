# Talesaurus app

The app lives in [src](../src). This folder keeps the private deck export and its tests. [PRODUCT.md](../PRODUCT.md#the-flow) describes the flow and the word states. [DESIGN.md](../DESIGN.md#the-open-book) describes the book.

## Code

| Part | Files |
| --- | --- |
| Word states, today's words, rounds | `src/words.ts` |
| Saved choices, finished rounds | `src/progress.ts`, `src/practice.ts` |
| Sign-in, private media | `src/session.ts`, `src/library.ts` |
| One learner's data for the pages | `src/learner.ts` |
| Pages | `src/Sort.tsx`, `src/Games.tsx`, `src/pages.tsx` |
| Print and painted buttons that follow the curved page | `src/bend.ts` |
| Stickers, and where to cut them out of a painting | `src/Sticker.tsx`, `src/cut.ts` |
| Rex eating a card, the stack taking one | `src/bite.ts`, `src/pile.ts`, shared entrance in `src/visitor.ts` |
| Match cords | `src/Rope.tsx` |
| Page turn, addresses, sound, animated paintings | `src/turn.ts`, `src/route.ts`, `src/sound.ts`, `src/Painting.tsx` |
| Build steps and the preview's stand-in for Supabase | `build/` |

`build/painters.ts` joins the reviewed drawing code in [learn/k100](../learn/k100/README.md) and its motion plan into one module, so the app and the review deck always play the same animation. Any problem with an animation leaves the still painting.

## Local preview

Use Node 22 or later, Python 3.11 or later, and `npm ci`. Run `npm start` from the repository root, then open [the preview](http://127.0.0.1:52508/). Set `TALESAURUS_PORT` if that port is busy. The command first exports the [private K library](../assets/README.md) to ignored `.private/v0-catalog.json`. Another grade joins the preview once `.private/v0-catalog-1.json`, or the file for its own number, exists in the same format. Its saved progress lives in ignored `.private/preview/`. The preview has two test identities and no access control, so it answers on loopback only. Never deploy it.

For Google sign-in and cloud progress with the private library on this computer, run `npm run start:google` and open [the signed-in app](http://127.0.0.1:52510/). The local server checks the signed-in user with the configured Supabase project. Only the verified user whose UUID matches `TALESAURUS_LOCAL_REVIEWER_ID` in the ignored `.env.local` receives the draft library. Other accounts follow the normal cloud lookup.

## Live setup

1. Use a dedicated Supabase project with [every migration the client needs](../supabase/MIGRATION.md), through 010. Apply a migration before deploying a client that needs it. Keep the private bucket closed to anonymous visitors.
2. Enable [Google sign-in](https://supabase.com/docs/guides/auth/social-login/auth-google) in Supabase. Allow the exact site and local callback paths. Register the client secret only with the provider service.
3. Set the two public variables from [the example](../.env.example) in the environment or an ignored `.env.local`. Run `npm run build` for the standalone shell in `dist/`. A secret key stops the build.
4. After editorial and distribution clearance, `python3 -m web.build --release-catalog` exports only approved senses with approved images and US audio to `.private/release/catalog.json`. An empty release or missing media fails the export.
5. Private passages never enter the general pack. A trusted administrator may grant an account its own `examples/<account UUID>.json` in the private bucket, keyed by sense ID. Each entry requires `text`, `title`, `location`, zero-based `start` and exclusive `end` for the exact word, and a `voice` MP3 data URI. Without it each card reads its definition.

Media links last one hour. They renew while the app is open and as soon as a sleeping tablet wakes. A picture or sound that was asked for with an old link tries again with the new one. The browser downloads pictures and sound on use.

## Saving

Each choice and each finished round waits in that account's browser storage until the server has it. Choices carry the ID of the value they replace. The server keeps the last 256 operation IDs, so a repeated delivery changes nothing. When two devices disagree about a word, the confirmed value stays visible until a grown-up picks one under Grown-ups.

A finished round carries the learner's own calendar day. A round finished offline can arrive later and still counts for its own day. The same grouping rules run in the database, the preview and the browser, and one test compares all three. A round the server can never accept is dated by the server or dropped, so it cannot hold back later ones.

Sense IDs must match `^[a-z0-9._-]{1,96}$`. The exporter and the app reject other catalogs.

## Checks

- `npm test` runs the word states, saving and media access, and the real SQL in embedded Postgres.
- `npm run test:e2e` builds the app and drives it in Chromium with an invented deck and a pretend Supabase. It covers sign-in, choosing a grade, swipes, the Rex bite, the stack, the match cords, every game and its automatic page turn, the full word list, offline use, conflicts, sign-out, reduced motion and six window sizes. Set `CHROMIUM_PATH` to use an installed Chrome.
- `npm run lint` and `npm run format:check`.
- `python3 -m unittest discover -s web/tests -v` checks release filtering on synthetic content.

These do not verify live credentials or provider settings. After a release, sign in on the site and check cards, sound, animation and saved progress.

## GitHub Pages

[The workflow](../.github/workflows/pages.yml) checks every pull request and publishes only the static `dist/` from a clean checkout of `main`. Select **GitHub Actions** as the Pages source. Set `TALESAURUS_SUPABASE_URL` and `TALESAURUS_SUPABASE_PUBLISHABLE_KEY` as public repository variables. Keep the reviewer ID, secret keys and vocabulary files out of Pages.

The canonical site and Supabase sign-in return URL are `https://vocab.pollos.us/`. To redeploy after changing repository variables, run **Deploy Talesaurus to GitHub Pages** on `main` in Actions.
