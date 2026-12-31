# Talesaurus

Talesaurus is a vocabulary web app prototype for early readers. The goal is to help kids learn new words, recognize them in stories, and use them in their own sentences.

[Product decisions](PRODUCT.md) · [Design guide](DESIGN.md) · [Agent guide](AGENTS.md)

[Web app scope and pilot plan](SCOPE.md) · [Source investigation](research/FINDINGS.md)

## Kindergarten v0

[Setup, sync and verification](web/README.md) · [Local asset library](assets/README.md)

An open picture book in the browser. Swipe a card left to feed Rex a word you know, or right to plant one to learn. A few of those words come back each day to hear, match and spell. Three good days make a word yours.

Use Node 22+, Python 3.11+ and `npm ci`. Run `npm start` for the local preview with the private assets installed. `npm run build` produces the web shell without the private library.

## Original example activity

**Peek** means to take a quick look.

> A little dinosaur peeked out from behind a fern.

Can you show how the dinosaur peeked? What do you think it saw?

## Prototype

The local review build covers Learn and [six practice activities](PRODUCT.md#practice). [Build notes](AGENTS.md#practice-review-build) list the required private inputs. The generated prototype and private reading material are excluded from this public repository.

[Moss & Linen palette](DESIGN.md#moss--linen) · [Web logo kit](design/brand/README.md) · [Illustration prompts](design/illustration-prompts.md)

## Story animation preview

The animation branch adds one short watercolor movement to the three Learn cards. Tap the word or speaker to replay with pronunciation. The sentence control still plays the sentence alone. Escape restores the original painting. The Practice activities stay still and the [six-scene study](research/motion/README.md) remains available for comparison.

With the private Learn builder, source edition and motion study media in place, run these commands from this worktree.

```sh
python3 learn/build_story.py "$BOOK_PDF"
python3 -m http.server 52492 --bind 127.0.0.1 --directory .private/cards
```

Open [Learn](http://127.0.0.1:52492/), [Learn with motion off](http://127.0.0.1:52492/?motion=still) or [the six-scene study](http://127.0.0.1:52492/motion.html). The browser stores remembered words separately for each port. Reduced motion uses the original illustrations automatically.

Run `uv run --no-project --with playwright python learn/check_story.py` to compare the integrated frames with the study. For the existing navigation and gesture checks, set `TALESAURUS_URL=http://127.0.0.1:52492` before running `learn/check.py`. The [local build notes](AGENTS.md#practice-review-build) cover Chromium setup.

### Kindergarten word cards

Start with [word list preprocessing](.agents/skills/talesaurus-word-generation/references/word-list.md). Run `python3 -m assets.generation wordlist INPUT.json --level K` on the complete inventory, open the private review, then repeat with `--check` to verify a reproducible rebuild. Grades 1–12 use separate output folders.

Use [$talesaurus-word-generation](.agents/skills/talesaurus-word-generation/SKILL.md) in Codex or follow the [batch commands](.agents/skills/talesaurus-word-generation/references/batch.md). A clean checkout can prepare image prompts and timed narration scripts from your own words. Supply the generated PNG and WAV masters to build a local, animated review deck. The workflow keeps all media outside Git.

[Generate and evaluate a watercolor or animation](design/watercolor-pipeline.md) · [Review checklist](learn/k100/review.md)

[Browse all 200 animated words](http://127.0.0.1:52492/k-lively.html) · [Review grid](http://127.0.0.1:52492/k-review.html) · [Build and test](learn/k100/README.md)

These drafts are separate from Learn. Each card uses the existing pronunciation, definition and artwork for its sense. The animation loops silently after a three-second pause.
