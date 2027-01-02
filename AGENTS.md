# Working on Talesaurus

Read [PRODUCT.md](PRODUCT.md) for the current decisions and [DESIGN.md](DESIGN.md) for the approved card, typography, spacing, imagery and interaction rules. The design guide includes machine-readable YAML. Keep it aligned with the UI when an approved change lands. [SCOPE.md](SCOPE.md) describes the pilot plan. [Research findings](research/FINDINGS.md) explain the inventory and its limits. Later user decisions take priority over early proposals.

## Kindergarten v0

Follow [the flow and word states](PRODUCT.md#the-flow) and [the open book design](DESIGN.md#the-open-book). Sorting has no limit. Practice takes a few words a day from the words to learn. Do not show a word picker. Keep the editorial review library separate.

The signed-in app is React and strict TypeScript in `src/`, built by Vite. Follow [the app guide](web/README.md). Check the existing loopback preview at port 52508 before starting a server. `npm start` serves the private Kindergarten preview on loopback only. Decide a word's state only in `src/words.ts`. Keep the learner database separate from editorial SQLite. Use a separate Talesaurus Supabase configuration. No publication or live schema changes without a request.

Use [the shared stock](design/stock.css) for Learn, practice cards and spelling tiles. Use the fine grain and 2px edge of A with the warmer ivory face of B. Preserve artwork colors. The older three-card demo is still available for regression checks.

Production uses [private R2 storage and the media Worker](media/README.md) for learner art, audio and animation sheets. Keep Supabase auth, catalog grants and progress intact. Keep the live player and offline preview on the same motion plan. Test the animated canvas in the Rex bite and preserve the still fallback.

## Generating or reviewing word art

Use the repository skill [$talesaurus-word-generation](.agents/skills/talesaurus-word-generation/SKILL.md) for word batches, watercolor sheets, timed narration and pronunciation checks. The [batch commands](.agents/skills/talesaurus-word-generation/references/batch.md) work from the repository root. Check for existing receipts before submitting jobs. Keep draft output in `.private/generation/` and require human review before release.

Run [word list selection](.agents/skills/talesaurus-word-generation/references/word-list.md) across the complete level before generation. Prefer everyday US English. Filter out obsolete words, redundant variants and obscure senses before creating jobs. Keep exclusion reasons in the private selection. Exclude numbers. Link verb forms and plurals to the matching base sense. Show only irregular changes in the study list. Note nouns with no usual plural, unchanged plurals and plural-only or usually plural usage by sense. Keep all links for editorial checks. Check every proposed base against the complete study list and linked forms before drafting. Preserve distinct meanings and prepare a review draft for each missing base sense with its source forms. Keep inflection metadata separate from learner progress and the current card layout.

Use `python3 -m assets.generation wordlist INPUT.json --level K` or the relevant numeric grade before planning. Recheck with `--check` and use the same `--level` on new production plans. Keep grade-specific judgments in private input rows and base notes. Build the review from the repository command.

Every new word requires [dictionary division review](.agents/skills/talesaurus-word-generation/references/word-breaks.md). Keep printed dots in the separate `wordBreaks` display field, with plain spelling for all exercises and speech.

Check [sense context](.agents/skills/talesaurus-word-generation/references/context-phrases.md) before generating art. Give rare, ambiguous and idiomatic meanings a short `contextPhrase` such as “a beaten path”. Keep the target spelling, audio, IPA and practice answers separate.

Start with the [watercolor and animation pipeline](design/watercolor-pipeline.md) for any new word picture, animation or visual correction. Use the [approved examples](design/illustration-prompts.md) and inspect the current painting before generating a revision. Keep the subject's natural pigments independent of the app palette.

1. Prepare one sense with `python3 -m learn.k100.art brief <sense-id>`. Describe the intended clue, action, fixed anchor and outcome. Keep the reference, sent ImageGen prompt, master, crop, version and review notes private.
2. Choose complete painted poses for changing anatomy or material, and connected parts for rigid motion. Every new or repainted animation must meet [the smoothness standard](design/watercolor-pipeline.md#the-smoothness-standard): at least sixteen painted drawings of one movement, about 18 frames a second, small even steps and still parts that stay still. Four poses are key poses for a film, never the finished animation. Check the silhouette, physical contact, perspective and edges at both extremes. See the [diagnosis table](design/watercolor-pipeline.md#5-find-the-cause-of-a-bad-frame) before adding effects.
3. For the K animation deck, rebuild with `python3 -m learn.k100.build`. Run `uv run --no-project --with playwright python -m learn.k100.art proof <sense-id> --video` for a private review packet. Omit `--video` without ffmpeg. Review the filmstrip, live playback, phone and reduced-motion versions. Fill in the packet's [review record](learn/k100/review.md), run the [deck checks](design/watercolor-pipeline.md#6-capture-and-review), and present one card at a time. Automated results never promote a draft.

## What is here

- Independent vocabulary web app for an early multilingual reader. Keep activities short, playful and easy to use on a family tablet. The parent reviews one activity at a time.
- The approved local Learn demo contains three cards. The working local template is `learn/cards.html`, its builder is `.private/design/render.py`, and its generated standalone page is `.private/cards/index.html`. Edit the source and rebuild. Never hand-edit the generated file.
- Serve only the generated demo folder on loopback. For an existing local build use `python3 -m http.server 52491 --bind 127.0.0.1 --directory .private/cards`. Check for an already running preview before starting another server.
- The local builder needs Python, Poppler, FFmpeg, private assets and the user-supplied edition as its first argument. A fresh clone will lack these files. Keep a public-safe fixture path for shared work. Never paste a private path into committed files.
- Practice modules live under `practice/`. Preserve Learn when editing Practice. Use shared controls, feedback, audio and word data. Stop audio and remove listeners on transitions. Avoid duplicate IDs and unscoped activity CSS. Distinguish isolated code, browser-tested behavior, user approval and deployment.
- Keep the demo usable without a service or network calls. Updates to `main` publish only the static `dist/` shell from `npm run build` through [GitHub Pages](web/README.md#github-pages). Keep the reviewer ID, secret keys, preview build and vocabulary files out of it. Bulk generation and review scheduling remain open. Do not assume a framework.

## Non-negotiable content boundaries

- Public repository, private family use. No child identifiers, learning records, full texts, restricted data, private excerpts, audio reading those excerpts, screenshots containing them, credentials or personal file paths in Git. Keep them under ignored `.private/` or outside the repo. Check staged diffs and ignored paths before publishing. Serve neither the repository root nor the research folder.
- Use exact, edition-verified text and highlight its actual span. Preserve punctuation, location, edition and rights. Original exercises are separate. If a suitable passage is missing, mark it pending. A purchase alone does not establish redistribution rights.
- Keep one inventory with separate senses, evidence, suitability, book occurrences and learner outcomes. The discovery pool includes unsuitable terms. Never auto-publish raw lists to a child. Names and inflections need context. Infer neither independent reading nor mastery from coverage percentages.
- Practice is tap, drag or type only. No microphone, voice recognition, automatic speaking assessment or required parent grading. Do not restore rejected modes. Keep pronunciation and sentence playback independent and offline. No client secrets.

## Verification and handoff

- Run `python3 -m unittest discover -s research -v` for the audit. Tests needing local snapshots may skip on a clean checkout. Check [source terms](research/sources.json) before fetching anything. Keep grade counts and book-token coverage distinct.
- For the app, run `npm run lint`, `npm run format:check`, `npm test` and `npm run test:e2e`. Set `CHROMIUM_PATH` to use an installed Chrome. Look at the real cards in the preview after a visual change.
- Check changed JavaScript in the review decks with `node --check`. Exercise correct and incorrect answers, retries, completion, replay, keyboard controls, duplicate letters, phone layout, card switching and no overlapping sound.
- Use the exact approved prompts in [design/illustration-prompts.md](design/illustration-prompts.md) as a quality reference. Avoid regenerating assets just to explore a layout. Do not launch large paid jobs or publish changes without a user request.
- Update the relevant guide when the user changes a decision. Do not put conversation transcripts, private notes or tentative proposals into the project rules.

## Approved printed cards

Use the [Moss & Linen guide](DESIGN.md#moss--linen) and [shared CSS variables](design/colors.css) for the app interface. Run `python3 design/palette.py` to check consistency and text contrast without the private assets. Preserve the original colors of vocabulary illustrations and keep palette choices out of their generation prompts.

The six activities of the offline review build use the shared paper cards. For new answer choices, start from [the shared paper styles](design/paper-card.css) and [the button helper](design/paper-card.js). Listen & Find is the approved reference. Use its rim, four-layer shadow and steady hit target for new physical pieces. Keep the Learn page and existing activities unchanged unless requested. The [design guide](DESIGN.md) documents compact layouts, success and retry feedback, and reduced motion. Rebuild and check Practice after changing shared styles.

## Practice review build

After rebuilding Learn, run `python3 practice/build.py` to assemble the offline preview with app icons. The builder needs the local three-card HTML, the watercolor sheets `groups.webp`, `things.webp` and `animals.webp` under `.private/design/`, and the recordings and definition text under `.private/pronounce/practice/`. Serve the output using the command above. From the word cards, choose Practice. The menu links to the six activities with hashes `#listen`, `#match`, `#spell`, `#meaning`, `#odd` and `#relations` on `practice.html`.

Run `uv run --no-project --with playwright python practice/check.py` with Chromium installed. Set `CHROMIUM_PATH` to a local Chromium executable when needed. Also run `uv run --no-project --with playwright python practice/check_spelling.py` for mouse and touch drops, cancellation, repeated letters and reduced motion. The checks open offline pages and write screenshots under ignored `.private/practice-check/`. Practice rounds use the bundled demo items and reset on leaving. There is no learner database or scoring history in the preview. When expanding beyond the demo, replace the three-card assumptions with reviewed, compatible choice sets.

## Remembered words

Keep stable vocabulary sense IDs across Learn and Practice. The local flag in `learn/memory.js` records a learner's own choice separately from exercise results. The animation comparison at `compare.html` is for review only and must leave stored progress untouched. Run `uv run --no-project --with playwright python learn/check.py` against the local preview to check both animations, touch gestures, reduction of motion, filtering and recovery.

## Kindergarten content store

Use [the local asset pipeline](assets/README.md) for the first two 100-word K batches. The SQLite database and private inputs live under ignored `.private/k/`. Reuse the audited spelling inventory. Preserve sense IDs, source evidence, exact book spans, media versions, generation prompts and review status. Keep the parent review export separate from the learner deck. Do not publish the raw data or automatically promote drafts. Run `python3 -m unittest discover -s assets -t . -v` and verify the local data with `python3 -m assets.verify`.

## Animation worktree

Use the [Story build](README.md#story-animation-preview) for this branch. It assembles Learn, Practice and the separate motion study. The standard Learn renderer alone produces a static deck. Use the local Story port when testing to avoid running checks against a different worktree. Keep image masters and pose sheets out of Git. Map motion to a reviewed sense and preserve the still illustration as the fallback.
