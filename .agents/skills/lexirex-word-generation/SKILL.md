---
name: lexirex-word-generation
description: Produce or review LexiRex vocabulary batches. Use for selecting new Kindergarten senses, preparing ImageGen watercolor pose sheets, coordinating Sound narration, splitting and checking pronunciation and definition clips, or assembling a private animated review deck.
---

# LexiRex word generation

Work from the LexiRex repository root. Read [the batch commands](references/batch.md) for inputs, filenames and a runnable pilot. Use the public Python modules in `assets/generation`. Keep masters, generated requests, model state, audio and review artifacts under ignored `.private/`. A clean clone can plan from supplied records. Existing learner content, voice references and the editorial SQLite inventory are private inputs.

## Plan and produce

1. Honor the requested scope. For “the next K words”, use `python3 -m assets.generation candidates` and curate the requested number of unused, evidenced spellings. Favor varied, depictable meanings. Check the sense, US IPA, short original definition and visual distinction. Follow [dictionary word breaks](references/word-breaks.md) and supply the separate, always-visible `wordBreaks` spelling even for undivided words. For supplied words or a synthetic pilot, work directly from the brief.
2. For a single illustration or an existing card correction, follow [the watercolor pipeline](../../../design/watercolor-pipeline.md). For a new batch, run `plan` once. Check `manifest.json` for ordered sense IDs and pending work with `status`. Report the batch size and model job counts for a large run. When generation is requested, reserve each job with `claim` immediately before submitting its request. Use the returned `save_as` path. A planning-only request stops before claiming jobs.
3. Use the built-in ImageGen tool for each requested sheet. Send the corresponding `paint/*.txt` prompt with an opaque white background. Inspect all occupied rows, including the maximum extension. Save the original PNG alongside the exact prompt. Preserve contact points and leave transparent foreground layers or custom joint mechanics to the individual card workflow.
4. For recordings, use the Sound skill and its speech and delivery guidance. Continue an available established narrator with the matching signed state or use a selected voice. Pass the timed script and caption from each `audio/*.json` file, accounting for retained context. Keep the matching WAV and continuation file together. Keep all credentials and signed links out of requests saved on disk. Never treat a missing file alone as permission to repeat a submission. Resolve pending or blocked jobs according to the provider's instructions.
5. Run `split` for audio review alone, or `build` for all media. Compare each decoded clip with the IPA and intended sense. Listen for wrong stress, proper endings, US accent, bleed and extra words. Use local ASR to identify possible mismatches. A spelling match cannot verify pronunciation. Preserve originals and use a reviewed replacement take for corrections. Use a text-only exception only when the user has authorized silent definitions.
6. Inspect `review.html` at phone and desktop sizes. Check the printed headword against the correct dictionary sense and record `divisionReview` separately from pronunciation. Watch contact, timing, registration, the three-second hold and silent loop. Check reduced motion. Record evidence in the revision’s `review.json` using [the review criteria](../../../learn/k100/review.md). Keep unresolved items pending. Report counts, flagged takes, skipped audio and the private preview path.

## Release boundary

The batch tool stages drafts. It never changes the active plan, editorial database, R2, learner progress or live catalog. A publishing request needs the reviewed assets, a matching motion plan and the target environment. Consult [media deployment](../../../media/README.md) and check the current release constraints before integration. The existing `--append` uploader and SQL helper target the second batch. Do not replay them for later batches.
