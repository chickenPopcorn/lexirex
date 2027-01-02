# Choose standalone words before making media

Run this step once across the **whole level**, before splitting it into batches. Use the word list and the intended meanings. Never discard source evidence or existing assets. A word may have more than one sense.

## Screen for everyday US usage

Ask whether the learner is likely to meet this particular meaning in conversation, school or current children’s books. Do this before adding a teaching phrase or commissioning any media.

- Prefer a single familiar US spelling. Teach *jail* instead of *gaol* and *gray* instead of *grey*. Do not create a second card or recording for an alternate spelling.
- Skip archaic grammar such as *didst* or *hath*. Do not add those forms to a base card. Skip a specialist, literary or strongly regional sense if a simpler term already serves the lesson.
- Use `excludeReason` on an individual sense when spelling alone cannot make the decision. For example, the mother sense of *mummy* duplicates *mommy* here. That decision leaves a separate Egyptian mummy sense available. A phrase can clarify a useful secondary meaning such as *a beaten path*.
- Never filter solely by frequency, word length or lack of a frequency score. Keep useful, concrete words such as *daffodil*, *triceratops* and *firefly*. Review unfamiliar cases against the actual gloss and picture.
- Keep the original source and all review holds. Do not silently rename a card or transfer its recording, approval or learner progress to another spelling.

## Group forms

1. Exclude digits, counting words, groups such as *tens* and ordinal numbers such as *first*. Keep nonnumeric meanings such as *ask for seconds*. Keep expressions such as *once*, *twice* and *half* when the lesson is about frequency or fractions.
2. For a verb, teach the base form. Link present, past, participle and progressive forms of the same meaning. For instance, *makes* and *made* belong to *make*. For a noun, teach the singular and link its regular and irregular plurals. Link *mice* to *mouse* and *children* to *child*.
3. Check part of speech, definition and picture together. The noun *saw* is a tool. The past verb *saw* belongs to *see*. Keep independent words such as *glasses* for eyewear, *scissors* and the adjective in *a beaten path*. A noun or adjective made from another word in the list, such as *greeting* beside *greet* or *annoying* beside *annoy*, goes to review. Keep it only when it teaches something else, and say what in `distinctMeaning`. A *building* is a place, and *bored* names a feeling. Otherwise use `excludeReason`.
4. If the right base is missing, draft it for editorial review. Group forms only when the meanings match. For instance, a picture of flying bats needs the animal sense of *bat*. Never assign that picture to sporting equipment. Do not copy a plural or past-tense recording, definition or printed division to a new base word.
5. Review the result before assigning any art or audio. Check the irregular links, ambiguous spellings and retained words with inflection endings. Keep the links as metadata for a future card expansion. Do not add controls or merge learner progress.

## Nouns in the study list

Review the noun in the sense taught. The study list keeps ordinary plurals hidden. It shows the following noun notes independently of whether an alternate form has a source card or a recording.

| Input `nounNumber` | What to show | Example |
| --- | --- | --- |
| `uncountable` | No usual plural for this meaning | homework |
| `unchanged` | The same spelling with one and two | one sheep · two sheep |
| `irregular` | An unexpected form | die → dice |
| `pluralOnly` | Used in the plural | scissors |
| `usuallyPlural` | Commonly used in the plural | groceries |
| `regular` | No note, overriding a default | a paper meaning a newspaper |

Use [the noun rules](../../../../assets/noun_forms.py) for common defaults. Set `nounNumber` on the base sense to correct a default or cover a meaning the rules cannot infer. For `irregular`, supply `pluralForms` as a nonempty array of spellings. For `usuallyPlural`, optionally give the natural plural spelling if the source uses the singular. Leave other nouns unmarked. Check ambiguous cases against a dictionary, including [countability](https://dictionary.cambridge.org/us/grammar/british-grammar/nouns-countable-and-uncountable) and [unchanged plurals](https://dictionary.cambridge.org/us/dictionary/english/sheep). A noun may have a plural for a different meaning or when counting varieties.

The study list and its CSV display these notes. `noun-forms.json` and `noun-forms.csv` contain the full set by sense. `forms.json` remains the record of irregular links with real source IDs. New plural hints do not create study entries, progress IDs or media jobs.

## Run the selection

Prepare a private JSON array with one record per sense. Use the same `word`, `pos` and optional `senseNumber` as the batch planner. Preserve an existing `id` when processing existing records. The optional `inventory` is the original source spelling if it differs. For a deliberate exception, give a short `distinctMeaning` reason. For missing bases and forms the rules cannot infer, supply `baseWord`. Supply `baseId` with it to select a particular sense. Use a separate proposed ID for a different meaning of the same spelling. For example, use separate verb IDs for a frog that sprang into the air and a plant that sprung up. An ID on a draft does not enroll it in a level.

```json
[
  {"word":"make","pos":"v"},
  {"word":"made","pos":"v","baseWord":"make"},
  {"word":"mouse","pos":"n"},
  {"word":"mice","pos":"n"},
  {"word":"woods","pos":"n","distinctMeaning":"A forest rather than a material"},
  {"word":"twenty","pos":"num"},
  {"word":"mummy","pos":"n","excludeReason":"Mommy already covers the mother sense."},
  {"word":"beaten","pos":"adj","needsContext":true,"contextPhrase":"a beaten path","wordBreaks":"beat·en"},
  {"word":"grabbed","pos":"v"},
  {"word":"specialty","pos":"n","usage":"specialist"}
]
```

### Editorial fields

Keep overrides on the individual sense when a decision depends on meaning. The [English rules](../../../../assets/english.py) apply across grades. The [selection pass](../../../../assets/wordlist.py) uses only the current level’s evidence.

| Field | Behavior |
| --- | --- |
| `usage` | Defaults to `everyday`. Mark `archaic`, `obsolete` or `variant` for exclusion. Mark `rare`, `regional` or `specialist` for review. Retain a useful exception with a `distinctMeaning` explanation. |
| `needsContext` | If true, hold until a validated [context phrase](context-phrases.md) is supplied. |
| `contextPhrase`, `wordBreaks` | Optional at selection. If supplied, the planner carries these fields into the brief and rejects conflicting values. Every media job still needs a checked printed spelling. |
| `irregularForm` | Use with a verb’s `baseWord` when the dictionary confirms an irregular change missing from the built-in rules. Choose `present`, `past`, `participle` or `past/participle`. An unrecognized verb link stays in review. |
| `gloss`, `reviewLink` | Optional short definition and relative path to a local HTML card for the offline review. Omit links before media exists. If a selected sense has a gloss, refresh the selection before planning a changed gloss so the previous phrase cannot silently carry over. |
| `baseWord`, `baseId` | Resolve a missing or ambiguous base after inspecting the meaning. A proposed sense can later be added as a separately reviewed input. |

### Build and verify

Use a complete level file. Never run selection on an individual worker’s batch. The commands below apply the rules to Kindergarten and check the saved results without changing them on the second run.

```sh
python3 -m assets.generation wordlist .private/generation/wordlist/inventory.json --level K
python3 -m assets.generation wordlist .private/generation/wordlist/inventory.json --level K --check
```

Use `--level 1` through `--level 12` for other grades. For example, a Grade 2 file produces its own review and selection under `.private/generation/wordlist-grade-2/`. The default is K, under `.private/generation/wordlist/`. Keep an editable inventory and any base notes alongside the generated files. The build validates the new outputs before replacing changed files. The read-only check fails if an expected artifact is missing or differs.

```sh
python3 -m assets.generation wordlist .private/grade-2.json --level 2
python3 -m assets.generation plan grade2a .private/grade-2-briefs.json --level 2
```

Pass the same level to `plan` to require membership and apply the whole-level decisions across batches. Use a fresh batch name. The optional `--check-inventory` checks the original Kindergarten stretch sample only. These commands do not request media, grant access or publish a grade.

### Check the outputs

- Open `index.html` for the searchable review. The CSVs include a full audit, the study list, irregular forms, exclusions, number entries, drafts and any items requiring a decision.
- `selection.json` records the decision for every original entry. Check that the decision counts add up to the original inventory.
- `targets.json` contains standalone targets in source order. Prepare full card briefs only for those targets. Keep ordinary editorial holds in force.
- `forms.json` groups only irregular changes by base sense ID. Use this file for the study list and its exports. Show *begin* with *began, begun*, *make* with *made* and *mouse* with *mice*. Use present, past and past participle order regardless of the input order. List each distinct form once.
- Leave the related forms field empty for predictable changes, including doubled consonants (*begging*), a dropped final e (*making*), y changing to i (*tried*, *babies*) and ordinary plurals (*foxes*). Keep all links in `selection.json` for grouping, duplicate checks and source review. A related form never becomes a standalone card just because it is hidden.
- `excluded.json` lists usage exclusions with reasons, separately from numbers and linked forms. Rebuild after updating the editorial decisions or spelling rules.
- `pending.json` lists unresolved source forms. If more than one existing sense could match, check the definitions and specify the right `baseId` before proceeding.
- `new-bases.json` lists only proposed headwords absent from the current study list.
- `study-matches.json` lists proposed meanings whose headwords already appear on that list, including other parts of speech. Review these alongside the original card.
- `base-drafts.json` groups the missing bases by sense, retaining the source IDs and inflections. These proposals are kept separate from the original inventory and the study list.

## Draft a missing base

Before writing a new base, check the whole current study list. Compare the plain spelling and inventory spelling across all parts of speech. The preprocessor records the matching study sense IDs in `studyIds`. It records occurrences as inflected forms separately in `linkedFormIds`. For instance, *saw* as the past of *see* does not cover cutting wood.

Compare each match with its gloss, picture, phrase and any familiar alternative wording. If the existing card teaches the intended meaning, link the form to that matching sense and rerun selection. For closely related uses such as the fastener *pin* and the verb *pin*, consider a supporting example before making a new card. Keep genuinely different meanings separate, such as an animal and a baseball bat. A spelling match alone never transfers a recording, approval or learner progress.

For each proposed sense, read the original forms, definitions and art. Write a child-friendly gloss for the base and a natural phrase when needed. Save your copy in `base-notes.json` beside `selection.json`, then rerun the selection. For example, two forms can share one verb.

```json
{
  "pin.v.01": {
    "sourceIds": ["pinned.v.01", "pinning.v.01"],
    "contextPhrase": "pin it up",
    "gloss": "To fasten something with a pin."
  }
}
```

Once a comparison is complete, save the exact `studyIds` and `linkedFormIds` from the draft, a `check` of `new`, `related` or `different`, and a short `explanation` in the note. Use `compareId` to point to another useful study sense. Changing the matched IDs sends the comparison back to pending.

Add a `reviewNote` for an uncommon use, possible duplicate or suitability question. A change to the source group requires a fresh check of the copy. Keep any existing review holds. Review grade fit, dictionary spelling, word breaks, voice and art independently before admitting a new base. A form’s source rating does not establish the base sense’s grade. Once an accepted base exists in the level input, rerun the selection to link its forms and retire the proposal.

These rules can suggest related forms but cannot infer a definition from spelling. The full level pass can propose missing regular bases, including doubled consonants and y changes. Inspect ambiguous stems in `review.csv` and supply `baseWord` or `distinctMeaning` as appropriate. Confirm the source sense even when the spelling looks right. Without a level file, a new plan can only check the submitted rows and known irregular forms. The planner records skipped entries in `omitted.json` for a mixed batch and creates no jobs if every entry is filtered. Never edit a prior manifest to change a selection. Its positions determine sheet crops and narration boundaries.
