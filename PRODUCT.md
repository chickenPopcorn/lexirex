# Product

<!-- impeccable:product-schema 1 -->

## Platform

Web. A private family learning experience on phone, tablet and desktop.

The public app shell targets `https://vocab.pollos.us/` on GitHub Pages. Cloudflare manages the DNS-only CNAME from `vocab` to `chickenpopcorn.github.io`. Keep the private review build on loopback.

## Stack

The web app uses React 19, strict TypeScript and Vite, with Supabase for Google sign-in, the relational library and progress. Private art, audio and animation sheets come from [the media Worker](media/README.md). An offline SQLite library stays the editorial source. The local preview answers for Supabase itself, with two test accounts. See [the app guide](web/README.md).

## Kindergarten v0

One Google account represents one learner. Any Google account may sign in. On the first visit a grown-up picks the grade and the daily practice size. A grade includes every available word, and it can open once it has words. Kindergarten came first. Sync the grade, the practice size and each sorted word between devices. Ignore any earlier manual selections. Save only completed rounds with their day and correct/incorrect outcomes. Discard unfinished rounds on leaving. Do not store guesses or keystrokes.

Use spoken US definitions until both a checked sentence and its audio are available to that account. Never expose family excerpts to general accounts. A general release requires separate content review.

### The flow

1. **Sign in** with Google, then **set up the book** once.
2. **Home** offers two separate activities, Sort cards and Practice.
3. **Sort cards** has no limit. He sorts as many or as few as he likes. Swipe the picture left to feed Rex a word he knows, or right to drop it on the stack of words to learn. The page then turns to the next word by itself. Rex and the stack show only while a card moves toward them. There are no answer buttons in view after the first two cards, and no back button. The left and right arrow keys do the same as a swipe. A grown-up can move a known word back later.
4. **Practice** takes 10 words a day from the words to learn, or 5 or 15 when a grown-up changes it. Words in progress come first and the longest wait leads. Groups of two or three words go through Listen, Match and Spell. A right answer plays the word and the page then turns by itself, so there is no Next button. A wrong answer stays on the page.
5. **Good night** shows the leaves earned that day. Practice then rests until tomorrow. Sorting stays open.
6. **My words** shows each group of words. Looking at a word never changes it.
7. **Grown-ups** shows progress, the words that need help, the daily size, a way to change the grade, a way to move a known word back, and the account. A tap on a stack lists the words in it. Another button lists every word from A to Z with its state. Looking at these lists never changes a word.

The chosen grade decides which cards Sort cards, Practice, My words and the lists use. Answers belong to the word, so each grade keeps its progress while another one is open. The new cards load before the choice is saved, so a lost connection changes nothing. A grade chosen on another device opens at Home or Grown-ups, never in the middle of an activity.

### Word states

| State | Meaning | Next |
| --- | --- | --- |
| New | Not sorted yet | Know or To learn, by a swipe |
| To learn | Waiting for a turn | Learning, on its first day of practice |
| Learning | In daily practice, with zero to two leaves | Learned, with the third leaf |
| Learned | Three leaves. Final | |
| Know | He already knew it. Final | To learn, only when a grown-up moves it |

A word earns one leaf on a day when every answer in Listen and Match was right the first time. The three days need not be consecutive. A slip means no leaf that day and never removes one. Spelling is practice and does not affect leaves. The state always follows from saved answers in [words.ts](src/words.ts) and is never stored by itself. No streaks, penalties or timers.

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

Show one word on each spread of the open book, with the picture on the left page and the word, sound button, IPA pronunciation and meaning on the right. Use the exact book sentence with the word highlighted when it is available. Cite the book and chapter or location. The picture illustrates the meaning and is distinct from the source passage. Avoid fabricated quotations. Keep private reading material and learner records out of public assets. Favor large readable text, large targets and reduced motion.

## Brand Commitments

Talesaurus is a friendly dinosaur companion for learning vocabulary. Use [Moss & Linen](DESIGN.md#moss--linen) across the interface. Vocabulary paintings keep their natural colors. Keep the child experience playful and short, without a worksheet or test atmosphere.

## Evidence on Hand

The web pilot scope is in SCOPE.md. The research inventory and editorial method are in research/FINDINGS.md. Private book analyses remain local. K–12 estimates guide discovery. They do not measure a child’s mastery.

## Practice

The app uses Listen & Find, Match the Pairs and Spell the Word in its daily practice. In the app, Listen & Find shows pictures alone and names each one after it is tapped, so reading cannot give the answer away. Words that sound the same or share a definition are never offered together. The other three activities stay in the offline review build. All six reuse a shared vocabulary library.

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
