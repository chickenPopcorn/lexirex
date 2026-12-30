# Local Kindergarten library

The SQLite file lives at `.private/k/talesaurus.sqlite3`. It contains restricted research data, book excerpts and recordings. Do not commit, publish or serve the database. The public code contains the schema, importer, empty review template and synthetic tests. Running the importer requires local inputs. A fresh public clone intentionally lacks them.

The [whole-level word list](../.agents/skills/talesaurus-word-generation/references/word-list.md) selects teaching targets before media planning. Raw inventory counts, source evidence and historical assets remain available for audits. The local web catalog applies the private selection by sense ID.

Use `python3 -m assets.generation wordlist INPUT.json --level K` for Kindergarten and `--level 1` through `--level 12` for additional grade lists. Add `--check` for a read-only comparison. The same command builds JSON, CSV and an offline review page. Give `plan` the matching level so separate workers share one selection. The local SQLite inventory and web preview still serve Kindergarten.

## What the rows mean

- `source` pins an edition or dataset by its digest and terms. `word` records the audited spelling and K estimate. `evidence` keeps the contributing records and their source row numbers.
- `word_division` stores the [printed headword](../.agents/skills/talesaurus-word-generation/references/word-breaks.md) by sense. A missing row still needs review. An undivided spelling is an explicit decision.
- `sense_context` stores a [short teaching phrase](../.agents/skills/talesaurus-word-generation/references/context-phrases.md) for a specific sense and gloss. A changed gloss requires a new review before reusing a phrase.
- `sense` identifies one meaning with its part of speech, US IPA, original definition and visual brief. One spelling can have several senses. Keep IDs stable when editing descriptions.
- `batch` and `selection` record an editorial choice and its production order. The first 100 come from the upper end of the K acquisition estimates, 5.60 to 6.00 years with both grade calculations yielding K. This is a difficulty proxy. Order groups paintings for production, not instruction.
- `passage` retains the exact source span, display text and highlighted token. See [the extractor](passages.py) for offset conventions. A checked sentence passed an initial meaning screen and still needs parent review. Missing or unsuitable examples remain pending. Preserve the exact text and its location. Only make sentence recordings for suitable examples with appropriate rights.
- `media` stores original binary data and a SHA-256 digest. `asset` links an illustration or recording to its sense, generator, version, state and optional source asset. Follow `parent_id` for the original full sheet or recording and the actual generation prompt. The child carries the crop rectangle or timing. The `passage_audio` kind also requires a passage belonging to that sense.
- `review_queue` provides one row per selection, with a count of available media types and the example status. The review page is read-only. It shows drafts and checked or approved sentences and never records mastery or approves content.

## Run from the repository root

Use Python 3.11 or later, cwebp and pdftotext. These commands use local files and make no generation or network requests.

```sh
umask 077
python3 -m assets.batch init --pdf "$BOOK_PDF"
python3 -m assets.batch images
python3 -m assets.batch audio
python3 -m assets.batch gloss
python3 -m assets.batch editorial
python3 -m assets.batch status
python3 -m assets.verify
python3 -m assets.review
python3 -m unittest discover -s assets -t . -v
```

`init` uses the pinned snapshots in `.private/research`, plus `content.psv` (spelling, part of speech, IPA, definition, visual brief) and `groups.txt` in the batch folder. Omitting the PDF skips passage import for that run. Use the supplied edition on a later run to enable the six-book search. Repeating the import preserves existing reviews. The current importer targets the first batch only.

Under `.private/k/`, `paint/` contains paired two-digit PNG and prompt TXT files in production order. The first eleven originals are 3-by-3 sheets. The last is a single painting. These are economical illustration drafts, with smaller cells than full-size Learn masters. `crops.json` maps words to corrected x, y, width and height in pixels. `speech/` and `gloss/` each contain a manifest JSON array of word, file, master, start, end and timed prompt. Both importers retain masters and clips. `editorial.json` identifies individual excerpts by edition, offset and sense. `flags.json` holds review notes by word. Use a new asset version for replacements.

The verification command checks the whole batch, including coverage of illustrations and both spoken word and definition audio. The database alone suffices for exporting the review with the local licensed fonts, shared colors and speaker mark. Open `.private/k/review.html` locally and use the filters to inspect drafts. `.private/k/words.csv` is a private summary.

After export, run `uv run --no-project --with playwright python -m assets.check_review` with Chromium installed. This checks that all 100 illustrations and 200 audio clips decode, and exercises filtering and playback. Set `CHROMIUM_PATH` if needed. To review over the existing loopback demo, copy the generated review HTML alone to `.private/cards/k-review.html`. The learner deck never links to this page.

### US English audio

The `gloss` command also imports replacement definitions from `gloss-us/manifest.json` when present. The first pass stays in SQLite as version 1. A replacement can supersede only a flagged draft and keeps its own recording, prompt and timing. The review export includes only active US English takes. The verification command checks locale metadata and duplicates. An audible accent check is still needed before importing new clips.
