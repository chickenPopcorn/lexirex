# Private batch commands

Run from the repository root on Python 3.11 or newer. If your default Python is older, replace `python3` with `uv run --no-project --python 3.12 python`. The CLI uses the standard library for planning. For processing, install `ffmpeg` with libmp3lame and `cwebp`, and use [the Python requirements](../../../../assets/generation/requirements.txt). The examples use `uv` to isolate dependencies.

For a level, [select standalone targets and group inflections](word-list.md) before splitting the work. Review `excluded.json` for everyday US usage and check the counts and any omitted rows before claiming a job.

For production use `wordlist INPUT.json --level K` then `plan BATCH BRIEFS.json --level K` with the same grade. Use a number from 1 to 12 for later grades. Use `wordlist INPUT.json --level K --check` to verify saved outputs. Keep one-card studies and frozen receipts separate.

## One-card planning example

```sh
mkdir -p .private
cat > .private/pilot.json <<'JSON'
[
  {
    "word": "sprout",
    "wordBreaks": "sprout",
    "pos": "n",
    "ipa": "spraʊt",
    "gloss": "A tiny plant just starting to grow.",
    "scene": "A brown bean on a little patch of soil. The seed splits, a root emerges, a green shoot rises, then two leaves open. Hold the soil and bean fixed.",
    "poster": 3,
    "action": "grow",
    "alt": "Two green leaves open above a split bean."
  }
]
JSON
python3 -m assets.generation plan pilot .private/pilot.json
python3 -m assets.generation status pilot
```

Use a fresh batch name for each new selection. The ordered JSON array has one record per spelling. Include [dictionary word breaks](word-breaks.md) for each sense. For example, `"word": "sunflower"` pairs with `"wordBreaks": "sun·flow·er"`. The narrator sees only `word`. Keep conventional capitalization for proper names and initialisms such as TV. Sense IDs use lowercase. The first sense defaults to .01. For a distinct meaning of an existing spelling and part of speech, check the inventory and reserved IDs first, then supply an unused integer `senseNumber` from 2 to 99. Plan each sense of the same spelling in a separate batch. Keep the original inventory key in the review ledger. Supported labels include `n`, `v`, `adj`, `adv`, `pron`, `prep`, `conj`, `det`, `interj`, `aux` and `num`. Use US IPA without slashes. `poster` is the zero-based still column from 0 through 3. Choose the action from [the player's timing patterns](../../../../learn/k100/sequence.js) in use by [the motion plan](../../../../learn/k100/plan.json). Examples include `grow`, `blink`, `hit`, `hop` and `turn`. Specify four successive poses and an anchor in `scene`. Describe the visible action in `alt`. Confirm that any subject-specific mechanics suit the new subject.

Check [sense context](context-phrases.md) on each row. Add `contextPhrase` whenever the word needs a phrase to identify this meaning. Keep `word` and `wordBreaks` limited to the target. Record the context decision in `contextReview` after checking the rendered card.

For a real stretch batch, run `python3 -m assets.generation candidates` against `.private/k/talesaurus.sqlite3` and add `--check-inventory` to `plan`. That check uses the original 5.60–6.00 rating band, K sensitivity and source evidence, and excludes every previously selected spelling.

## Model handoff and recovery

Each batch has a private folder such as `.private/generation/pilot/`. The planner writes the ordered jobs with their IDs, prompt or timed transcript and expected output stems. The CLI itself makes no model calls. When authorized to generate, use `python3 -m assets.generation claim pilot sheet`, substituting `word` or `gloss` for audio. Read one job at a time. Pass its `request` to the appropriate tool and save to `save_as`. Repeat for remaining jobs of that kind until the command prints `null`. For planning alone use `status` without claiming anything.

A claim creates a private `.claimed` receipt exclusively. A second agent skips reserved jobs. If interrupted, check existing receipts and the provider status before resuming. A receipt records the intended submission, not proof that it finished. Only clear a reservation if you verify the request was never submitted. Keep blocked jobs reserved.

Use Codex's generation tools or supply matching existing masters. Keep a private job receipt for each submission. `status` reports file presence and outstanding claims.

| Job | Request | Save the response |
| --- | --- | --- |
| ImageGen | `paint/sheet-001.txt` | `paint/sheet-001.png` |
| Sound word list | `audio/word-001.json` | `audio/word-001.wav` and matching `.dat` |
| Sound definitions | `audio/gloss-001.json` | `audio/gloss-001.wav` and matching `.dat` |

One sheet holds four subjects, each with four key poses. Keep all four rows even on the final partial sheet. The commands here stop at the key poses. Each word then needs [its own film](../../../../design/watercolor-pipeline.md#paint-a-film), so plan one more ImageGen job for every word. The planner groups up to 40 words or 20 definitions per WAV, capped at 90 seconds of new audio. Check the Sound skill’s duration limit including the reference. Use the request JSON as the timed portion of the tool input. Supply the chosen voice or continuation separately. Only the new audio belongs in the WAV. Keep the exact delivered caption and timings. Changing prompts is supported. An edited transcript must still match the planned lines in order. Use 16-bit PCM WAV. Do not commit model state or downloaded media.

## Split, review and correct

```sh
uv run --no-project --python 3.12 --with-requirements assets/generation/requirements.txt python -m assets.generation split pilot
uv run --no-project --python 3.12 --with-requirements assets/generation/requirements.txt python -m assets.generation build pilot
```

For local transcript comparison supply an installed Faster Whisper model directory. No recording is uploaded. No weights are fetched by the command.

```sh
uv run --no-project --python 3.12 --with-requirements assets/generation/requirements.txt --with faster-whisper \
  python -m assets.generation build pilot --asr "$WHISPER_MODEL_DIR"
```

The printed revision folder contains MP3 clips, a listening WAV per master, `clips.json` with cut times and reel offsets, and `report.json` with checksums. A full build adds measured sheet rectangles in `plan.json`, WebPs, a pending review ledger, `deck.json`, `metadata.json` and standalone `review.html`. Open locally. Batch previews use system fallback fonts. Compare the integrated result with the licensed typefaces when the private library is available.

Listen to every row, even when the report is clear. The splitter checks the entire opening for cues at or before 0.5 seconds. For one-second script gaps with speech crossing the cut, it looks for a nearby sustained pause. Verify both adjoining entries in the actual MP3s. Check for opening fragments, a missing first consonant, syllables crossing a boundary, and unintended changes of speaker or US accent. Record any remaining doubt separately from the transcript check. Missing speech, malformed timings and decode failures stop the build. Inspect flagged cut boundaries and compare possible recognition errors by ear. To recut a word or use an alternate approved recording, create `takes.json` at the batch root. Keys combine the job name and sense ID. Supply seconds from the replacement WAV in `audio/`, at the original sample rate. Keep its exact prompt and provenance alongside it.

```json
{"word-001/sprout.n.01": {"wav":"take-two.wav","start":0.2,"end":1.6}}
```

Run the same command to create another revision. Compare flags and record the chosen take. When authorized, `--text-only gloss-002` skips that entire definition job. Word jobs always require recordings. Review every affected definition. No release takes place.


## Check a fresh checkout

Run `uv run --no-project --python 3.12 --with-requirements assets/generation/requirements.txt python -m unittest assets.test_generation -v`. Install ffmpeg and cwebp first so the media tests run. These tests use synthetic audio and sheets in a temporary directory. The optional ASR test uses a stub. No provider account or database snapshot is required.
