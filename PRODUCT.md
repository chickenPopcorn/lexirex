# Product

<!-- impeccable:product-schema 1 -->

## Platform

Web. A private family learning experience on phone, tablet and desktop.

The public app shell targets `https://lexirex.pollos.us/` on GitHub Pages. Cloudflare manages the DNS-only CNAME from `lexirex` to `chickenpopcorn.github.io`. Keep the private review build on loopback.

## Stack

The v0 web app uses JavaScript modules, an offline SQLite editorial library and Supabase for Google sign-in, the relational library, private media and progress. The local preview uses the original sync API in embedded Postgres with two test accounts.

## Kindergarten v0

One Google account represents one learner. Any Google account may sign in. The learner chooses a level once. Kindergarten is the only level in v0. Open the first card immediately and include every available word for that level. Returning learners can continue or practice from My words. Sync the level, remembered words and the current card between devices. Ignore any earlier manual selections. Discard unfinished exercises on leaving. On the hosted private deck, save only completed rounds and correct/incorrect outcomes. Do not store guesses or keystrokes.

Use spoken US definitions until both a checked sentence and its audio are available to that account. Never expose family excerpts to general accounts. The 100-word draft deck is available locally and to the designated Google account through private Supabase Storage. Its cloud copy uses definitions and contains no book excerpts. A general release requires separate content review.

## Users

A multilingual early reader beginning around age five and a parent who can read aloud. A child's English vocabulary can differ from their school grade in either direction.

## Product Purpose

Help a child hear and understand a word in a real story, then recognize and use its meaning later. Reading confidence and recall matter more than session length.

## Operating Context

Short child-led or shared sessions on a family device. Allow listening and tapping before independent reading. A parent can later review progress, evidence and source context.

## Capabilities and Constraints

Prefer everyday US English for Kindergarten. Teach *jail* and omit *gaol*. Keep useful new words even when they are challenging. Use one study target per base meaning. Omit number entries and ordinary verb inflections and plurals as standalone cards. Preserve distinct meanings, including plural-only words. Show only irregular forms beside study words, with the past tense before the past participle. Show noun notes for uncountable senses, unchanged plurals, unusual plurals and words used only or mostly in the plural. Keep regular forms in the audit and leave the v0 card layout unchanged.

Keep dictionary word breaks visible on the headword at all times, for example *sun·flow·er*. Keep spoken pronunciation, IPA, sentences, and spelling practice independent of those printed dots.

When the standalone word suggests a different meaning, show a short phrase in the heading. In “a beat·en path”, the larger target plays its own pronunciation. The surrounding words are reading support. Practice still uses “beaten”.

Show one large word card at a time with previous and next controls. A card combines a word, sound button, IPA pronunciation, relevant picture and exact book sentence with the word highlighted. Cite the book and chapter or location. The picture illustrates the meaning and is distinct from the source passage. Avoid fabricated quotations. Keep private reading material and learner records out of public assets. Favor large readable text, large targets and reduced motion.

## Known words

Every available word in the chosen level starts in Learn and Practice. Swipe left, tap the left arrow or press the left arrow key to feed Rex a familiar word. Mark that sense as known, advance, and remove it from regular learning and practice. Swipe right, tap the right arrow or press the right arrow key to keep a word in practice and advance. In voluntary Review, both arrows browse without changing progress. Show the remaining practice count on the card screen. Known is a learner choice and carries no score.

Offer Undo immediately or Restore later under My words → Known words. The choice follows the signed-in account. The older standalone cards still use browser-only memory. The two extra games use their own examples and skip rounds that include a known word, including as a wrong answer. With only one active word, offer spelling and replay. With all words known, allow voluntary review without resetting progress.

## Brand Commitments

Talesaurus is a friendly dinosaur companion for learning vocabulary. Use [Moss & Linen](DESIGN.md#moss--linen) across the interface. Vocabulary paintings keep their natural colors. Keep the child experience playful and short, without a worksheet or test atmosphere.

## Evidence on Hand

The web pilot scope is in SCOPE.md. The research inventory and editorial method are in research/FINDINGS.md. Private book analyses remain local. K–12 estimates guide discovery. They do not measure a child’s mastery.

## Practice

Six activities reuse a shared vocabulary library. These are the approved activity types. Review their individual designs one by one.

1. **Listen & Find.** Hear the word and select a card showing its illustration and spelling together. Replay freely. This combines the picture, word and listening variants.
2. **Match the Pairs.** Match pictures to written words, starting with three pairs. Tap or drag in either direction. Move the whole card at its original size during a drag. A loose thread follows the pointer. Leave a colored cord between the two matched cards after a correct tap or drop.
3. **Spell the Word.** Drag a printed letter card into any matching position, or tap or type to fill the next open slot. Preserve repeated letters. Keep the area below the letter bank clear for feedback and advancement.
4. **Match the Meanings.** Match three words to three shuffled child-friendly definitions in a single round. Let the learner tap or drag in either direction and listen to any word or definition independently. Show one cord per match and count the completed pairs.
5. **Which Doesn’t Belong?** Pick the odd item among labeled pictures. Explain the shared property in a sentence.
6. **Synonyms & Antonyms.** One activity asks for a similar or opposite meaning. State which relationship is being tested and use unambiguous choices.

No separate listen-and-read mode, oral repetition, spoken picture naming or sentence creation. No audio capture. Correct responses after hints and first-try answers are different evidence. Spelling and comprehension are separate skills.

## Product decisions

The near-term goal is an individually reviewable pilot, with a full K–12 discovery pool behind it. Keep authentic book examples, original watercolor art, local pronunciation and sentence playback. [DESIGN.md](DESIGN.md) records the approved visual system. Grade, instructional priority, exam evidence and mastery stay separate. Report each grade independently as well as cumulative results, using the full inventory rather than selected examples.

Select books for genuine learner interest and useful words added beyond the current collection. Private books can be considered within their permitted uses. Favor clear, memorable examples with familiar surrounding words, withhold the target from the difficulty estimate, and reject unsafe or wrong-sense passages before ranking. The initial proposed weights are 35% familiarity, 25% clarity, 15% syntax, 20% interest and 5% traceability. These are unvalidated. Revisit unfamiliar meanings in other contexts before assuming transfer.

Future personalized review and a parent view should show evidence per meaning, explain ranking and sources, and support corrections and export. These are plans. No release, learner trial or bulk-generation budget has been approved by a design review.

## First Kindergarten batch

The first content batch targets 100 more challenging Kindergarten spellings from the local audit. The difficulty estimate guides selection and does not measure a child's mastery. Keep the inventory, senses, book evidence and generated materials in a private local SQLite database for now. Review draft assets separately from the learner's deck.

## Spoken English

Use natural US English for every word, definition, question and book sentence. Match the existing American narrator and rhotic pronunciation. Listen to each batch for accent drift before making it available for review. Keep rejected takes out of playback.
