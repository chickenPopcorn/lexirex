# When a word needs a phrase

For each sense, read the printed word alone before reading the definition. Ask what an early reader is most likely to imagine. If that answer differs from the meaning in the picture, give the word a short, familiar phrase. Do the same for idioms, uncommon or figurative meanings, older usages and potentially upsetting words that depend on a specific context. Keep a clear standalone word on its own.

| Target | Intended clue | contextPhrase |
| --- | --- | --- |
| beaten | A path worn down by footsteps | a beaten path |
| needles | Long green leaves | pine needles |
| spells | Short periods of wet weather | spells of rain |
| dead | A flashlight runs out of power | a dead battery |
| kill | A traveler draws while waiting | kill time |
| drawers | Sliding furniture compartments | dresser drawers |

- Pick the intended dictionary sense first. Check the phrase in a dictionary if the usage is unfamiliar. Prefer everyday wording. If the only plausible phrase sounds unnatural, flag the sense for adult review. Keep separate meanings under separate sense IDs.
- Use the shortest phrase that makes the picture clear, usually two to four words. Keep idioms whole. Check the part of speech and inflection. The phrase, picture, definition and pronunciation must all teach the same sense.
- Supply an optional plain text `contextPhrase` containing the exact, case-sensitive `word` once as a whole word or whole multiword expression. Use ordinary spaces, at most eight words and 44 characters. Apostrophes and internal hyphens are allowed. Keep decorative division dots solely in `wordBreaks`.
- Example input fields are `"word": "beaten", "wordBreaks": "beat·en", "contextPhrase": "a beaten path"`. Learn and Review print *a* **beat·en** *path*. Only the target carries printed divisions and the word playback control. Keep the word audio, IPA, spelling answers, IDs and book spans unchanged. Never present a teaching phrase as a quotation.
- Match the art brief to the phrase. For *a beaten path*, the well-worn track must be visible. Keep the phrase in the heading, outside the painting. Do not rely on narration to disambiguate an image.
- In the batch review ledger, set `contextReview` to pass or revise, recording why a phrase is present or why the bare word is clear. Test phone layout, word playback, card changes and reduced motion. Preserve existing holds and get adult review before release.
- For an existing batch keep job receipts and original recordings intact. Apply a separate editorial revision matched on sense ID, spelling and gloss. Include the phrase in the card revision hash. A change of meaning needs fresh review.
- For a reviewed local import call `assets.context.save_phrases(db, metadata["cards"])` inside the import transaction after inserting the senses. For an authorized Supabase import, check that `talesaurus.word_senses.context_phrase` exists. If not, follow the note on 007 in the [migration guide](../../../../supabase/MIGRATION.md#before-starting). Then call `talesaurus.apply_context_phrases($1::jsonb)` with the same cards array. Verify the count of phrases and read back the assigned catalog. An omitted phrase leaves a previous value unchanged on a partial import.
