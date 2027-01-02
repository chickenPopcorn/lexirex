---
name: Talesaurus
description: Moss & Linen interface for watercolor reading pages and printed practice cards
colors:
  ground: "#ece9e0"
  paper: "#fffcf1"
  line: "#ded8c9"
  ink: "#342f2a"
  secondary: "#665d50"
  action: "#486044"
  active: "#984525"
  underline: "#ae7647"
  spoken: "#f5e7c7"
  success: "#3e603e"
  seal: "#607851"
  success-line: "#859571"
  retry: "#914223"
  slot: "#e6e2d7"
  slot-edge: "#b4aa94"
typography:
  choice:
    fontFamily: "EB Garamond, Georgia, serif"
    fontSize: "clamp(27px, 4.5cqw, 38px)"
    fontWeight: 400
    lineHeight: 1.15
    letterSpacing: "0.012em"
  word:
    fontFamily: "EB Garamond, Georgia, serif"
    fontWeight: 400
    fontSize: "clamp(55px, 8.4svh, 88px)"
    lineHeight: 1.02
    letterSpacing: "0.025em"
  pronunciation:
    fontFamily: "Gentium Plus, serif"
    fontSize: "clamp(21px, 2.85svh, 27px)"
    lineHeight: 1
    fontWeight: 400
  sentence:
    fontFamily: "Source Serif 4, Georgia, serif"
    fontSize: "clamp(22px, 3.22svh, 32px)"
    fontWeight: 400
    lineHeight: 1.35
    letterSpacing: "0.001em"
  citation:
    fontFamily: "EB Garamond, Georgia, serif"
    fontSize: "clamp(17px, 2.3svh, 22px)"
    fontWeight: 400
    lineHeight: 1.25
  location:
    fontFamily: "EB Garamond, Georgia, serif"
    fontSize: "clamp(14px, 1.8svh, 17px)"
    fontWeight: 400
    lineHeight: 1.4
    letterSpacing: "0.065em"
  counter:
    fontFamily: "EB Garamond, Georgia, serif"
    fontSize: "19px"
    fontWeight: 400
    letterSpacing: "0.11em"
spacing:
  choice-gap: "clamp(13px, 2.9cqw, 26px)"
  choice-gap-compact: "15px"
  choice-art-gap: "14px"
  page-gutter: "12px"
  card-inline: "clamp(20px, 5vw, 56px)"
  card-block: "clamp(22px, 4svh, 42px)"
  art-before: "clamp(9px, 1.5svh, 20px)"
  art-after: "clamp(15px, 2.7svh, 28px)"
  citation-before: "clamp(13px, 2.4svh, 24px)"
  location-before: "4px"
rounded:
  card: "15px"
  choice: "14px"
components:
  reading-page:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.card}"
  activity-heading:
    textColor: "{colors.action}"
  pronunciation:
    textColor: "{colors.secondary}"
    typography: "{typography.pronunciation}"
  speaker:
    textColor: "{colors.action}"
  speaker-playing:
    textColor: "{colors.active}"
  paper-card:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    typography: "{typography.choice}"
    rounded: "{rounded.choice}"
    padding: "28px 13px 25px"
  paper-card-compact:
    padding: "11px 6%"
  paper-card-correct:
    textColor: "{colors.success}"
---
# Talesaurus

## Overview

The signed-in app is [one open picture book](#the-open-book). The word paintings are the heroes and very little else is on the page. One word, one watercolor and a spoken meaning or a verified book sentence. The parent approved the quiet, naturalistic card with leaf-tipped arrows outside the paper. Its reference is the breathing room, botanical watercolor and typography in the [publisher’s preview of Our Little Adventures](https://bluestarpress.com/products/our-little-adventures). Draw original scenes. The humor comes from a small discovery such as rabbit ears peeking over a balloon basket. Keep the dinosaur identity peripheral.

The approved references are the Learn page and the individual **Listen & Find** cards. Use the YAML above for their type, color, geometry and spacing. The [shared paper styles](design/paper-card.css) define the exact shadows and motion. Other activities are being reviewed individually.

## Colors

### Moss & Linen

**Moss & Linen is the approved interface palette** for Learn, Practice and new activities. Let the warm linen background and ivory paper occupy most of the screen. Keep the headword in dark brown ink and use moss for controls. Reserve terracotta for moments of interaction.

![Moss & Linen swatches with CSS names and hex values](design/moss-and-linen.svg)

| Element | CSS variables | How to use them |
| --- | --- | --- |
| Surfaces | `--ground`, `--paper`, `--line` | Linen behind the deck, ivory on sheets and tiles, a soft line for dividers and the paper edge. |
| Reading | `--ink`, `--secondary` | Dark ink for words, sentences and choices. Warm brown for IPA, instructions, citations and counters. |
| Controls | `--action`, `--active` | Moss for activity headings, arrows, links and speakers. Terracotta for hover, focus outlines and the speaker during playback. |
| Story sentence | `--underline`, `--spoken` | Underline the exact word in ochre at 1.5px with a 0.15em offset. Add a pale wash behind it while the sentence plays. |
| Correct answer | `--success`, `--seal`, `--success-line` | Dark green text, a sage seal with an ivory check, and a muted underline. |
| Try again | `--retry` | Pair rust text with a retry symbol or short instruction. |
| Spelling | `--slot`, `--slot-edge` | Recessed empty slots and dashed edges. Use `--underline` for the current slot and `--action` for the drop target. |

**Artwork stays independent.** Let the subject determine its colors. Keep the original watercolor files, generation prompts and blending on ivory stock. Never tint illustrations to match the interface. Matching cords retain their separate sage, ochre and slate blue colors.

Use [colors.css](design/colors.css) as the source of truth. Keep text contrast at least 4.5 to 1 on both reading surfaces. Preserve visible keyboard focus, symbols and written feedback. Run `python3 design/palette.py` to check the swatches, frontmatter and contrast. After an approved palette edit, run `python3 design/palette.py --write` and rebuild Learn and Practice.

## Typography

Use the named faces in the frontmatter. The prototype aliases them as Book, Phon and Text. Set the title of the source in true EB Garamond Italic. Use upright, lowercase headwords where spelling permits. Disable ligatures on the word so children can see each letter. Center the IPA with a 24px speaker and an 11px gap. Check stress, schwa and short vowels, for example /ˈflʌtər/. Use lining tabular numerals for progress. Keep text selectable in the source data and render the words as real type. Bundle fonts and their licenses for offline use.

## Layout

The card rules in this list describe the offline review decks. The app follows [the open book](#the-open-book).

- Center a single card. At normal heights its width is the smaller of available space and `clamp(490px, 68svh, 655px)`. Leave room on both sides for navigation.
- Show dictionary divisions permanently on the Learn and Review headword using [the shared renderer](design/word-breaks.js) and [moss middle dots](design/word-breaks.css). Set the dots in the same book face, with no extra spaces. Use the undivided spelling for accessible names, audio, example text and practice. The heading stays still during speech.
- For a sense that needs context, place the short phrase on the same baseline as the target. Use secondary ink at about two thirds of the target size for the surrounding words. Let the phrase wrap between words while keeping the target intact. Only the target plays its pronunciation.
- From top to bottom show the word, pronunciation, picture, sentence, italic book title and location. Reserve 4.05em for up to three balanced lines of sentence text at 28ch. Let longer text expand. Avoid moving controls between turns.
- Fit the entire illustration inside a `clamp(173px, 32svh, 324px)` area and use multiply over the paper. Preserve the edges of wings, ears and small objects. In short landscape layouts the picture sits left and the text sits right.
- At widths up to 525px use 12px page gutters, 22px horizontal card padding, a 49–70px word, 20–25px sentence and 17px source. Let the illustration use the smaller of 30svh and 54vw.
- Center each navigation arrow just outside its side edge when there is room. Keep the card count below. On narrow screens place arrows and count together underneath. Allow 80 × 64px side targets, 80 × 56px below. Check 375 × 667, 390 × 844, 768 × 1024, 844 × 390 and desktop.

### The open book

The app is designed for a web browser first. Every page is a spread of the same painted book on linen, in [style.css](src/style.css).

- **Book.** [One painting](design/ui/book.webp) carries the green cloth cover, the thick stack of page edges and the curved pages. The sheet lies on its page area, inset 4.42% top, 5.30% right, 12.08% bottom and 5.15% left. The spread is at most 1210px wide and 760px high.
- **Header.** The painted wordmark, one leaf for each of today's words during practice, and Home, My words and Grown-ups.
- **Pages.** One idea on each side. The painting usually sits left and the words right. Keep empty space empty.
- **Page turn.** Every change of page turns a real leaf about the spine in 640ms. Its front is the page being left and its back is the page arriving. The cover stays still. Going back turns the other way. In practice the page turns by itself 0.9 seconds after the word of a right answer has been heard. Hearing the word again starts that wait again.
- **Sorting.** The picture is a loose card on the left page. The page corners stay empty. Do not park Rex or a seedling there. Dragging left brings Rex in from the edge and opens his jaw with the distance. On release he plays [the full bite](#shapes): tooth marks, torn paper, “Chomp!”, a chew and the last mouthful. The page starts to turn under that mouthful, about one second after the release. Dragging right slides in the stack of words to learn from the other edge. It is thicker when more words wait, and the newest word is on top. On release the card lifts, drops flat on the stack with “Plop!”, the sheets jump and are tapped straight, and the stack is carried off as the page turns. Both sides take about 1.2 seconds. Keep the bite and the stack equally rich. A simpler exit is not a substitute. The first two cards name the two directions in words. After that the words show only for keyboard focus and screen readers.
- **Matching.** Cards are tied with [the twisted cotton cords](src/Rope.tsx) described under Match the Pairs, 6.8px thick and up to 1.6 times that on a wide board. The whole card follows the hand above the others, on a loose cord from its empty place. Do not replace the cords with plain lines.
- **Icons.** One painted set in dark eucalyptus green: bird to listen, twig to go on or back outside the games, book, key, burrow, sprout, leaf and moon. Do not mix in line icons.
- **Depth.** Every large card, tile, letter and sign he can tap is a raised piece of paper with a visible edge, because it is an object that lies on the book. Plain text is never raised. Progress in Grown-ups is five stacks of cards with one stripe for each card. A tap on a stack lists its words.
- **Stickers.** A small word is its painting, cut out like a sticker, with the word printed below it. Use them in My words, Grown-ups, the piles after sorting, the end of the day and the full list. Never put a small word in a box. [The cut](src/cut.ts) runs in the browser on the finished painting, 3% outside the paint, so a new word needs no extra file. Each sticker has a white rim, a contact line, a short shadow for its thickness and a soft cast shadow, and it is turned by up to 2.5 degrees, always the same way for the same word. Holes in a picture stay white, and parts that lie close share one sticker. My words is the album: a word that waits in To learn is an empty place with a dashed pencil outline and a pale hint of the picture, and its sticker fills the place once he starts to learn it. If a picture cannot be cut, the plain painting shows on the page.
- **Leaves.** A leaf he has not earned yet is [drawn in pencil](design/ui/icon-leaf-pencil.webp). It is painted green when he earns it. Do not show it as a faded green leaf.
- **Painted buttons.** A button that is only words or a number is paint on the page, never a box with a straight edge and a shadow. A straight box looks false on a bent page. Words sit on [one sage brush stroke](design/ui/stroke-sage.webp) at 78% strength, and signing out uses a thinner stroke at 42%. Numbers and grades sit on [a round wash](design/ui/wash-sage.webp): pale at rest, deep when chosen and almost gone for a grade without words. Two strokes in a row are mirrored so they never match, and the paint never touches its neighbor. Keep the words at 4.5:1 or more against the darkest paint.
- **Curve.** Headings, notes, painted buttons and the stacks in Grown-ups, Choose a grade, the first visit and sign-in tilt with the page they are on. [The curve](src/bend.ts) is measured from the painting of the book, so measure it again if that painting changes. Print follows 62% of it. A phone shows one flat sheet, and nothing tilts there.
- **Full list.** Set like the index of a book: two columns of nine words on each page, from A to Z, with a small sticker, the word and the mark of its state. The marks are the pictures on the stacks. A new word has no mark. The list of one state leaves its mark out. Long lists turn page by page.
- **Smaller windows.** Below 800px of height everything tightens. Below 900px of width the book becomes one sheet of the same paper and pages change without a turn. Check 1440 × 900, 1180 × 700, 1003 × 822, 768 × 1024, 390 × 844 and 320 × 640.
- **Reduced motion.** Cards, pages and paintings change without movement.

## Elevation & Depth

**Approved stock for every card.** Use finish A, fine watercolor paper, with the warm ivory tint from B (`#fffcf1`). The reading sheet has a 15px radius. Use the same fine grain on vocabulary choices, practice cards and letter tiles. The [paper texture](design/watercolor-paper.webp) sits underneath the content at 51% opacity with a 440px repeat. Keep the light 2px edge, soft contact shading and warm shadow. The [stock styles](design/stock.css) keep the texture on the paper and preserve the watercolor artwork. The [texture prompt](design/watercolor-paper-prompt.txt) documents the original ImageGen material.

**Printed choice cards.** Leave linen visible between loose ivory cards. The resting card has no outline. The depth comes from four shadows in order: a fine contact line, a solid 2px edge of paper, soft contact shading and a wider warm shadow. Keep the same four layers in every state so depth changes smoothly. Use these CSS variables from [paper-card.css](design/paper-card.css) instead of copying the shadow values into each activity.

| State | Shadow variable | Paper edge | Cast shadow |
| --- | --- | --- | --- |
| Rest | `--paper-shadow-rest` | `0 2px 0 #ded4bc` | `0 12px 21px -9px #5947243a` |
| Correct | `--paper-shadow-correct` | `0 2px 0 #cdd1bb` | `0 16px 30px -12px #45422e46` |
| Retry | `--paper-shadow-retry` | `0 2px 0 #dfd4bf` | `0 9px 15px -10px #5947242b` |

Keep the illustration flat on the paper. Give the card itself the shadow. Leave enough space outside the card for the check, keyboard focus and lift.

## Shapes

Keep the face of a learning card clear of a remembered button. Swiping left, the left arrow and K all feed Rex a word and mark it known. Show the active practice count next to Practice and a small Rex in the swipe hint below the card. As the learner drags left, reveal Rex and open his jaw in proportion to the distance. Reversing the drag brings him back. Release past the threshold to bite from the current pose. Short drags and cancellations send him away without recording a choice. At jaw contact leave uneven tooth marks with one deeper upper cut. Rex squints as three torn pieces fan out between his teeth. Scatter a few lighter paper fragments from the bite, then pause briefly before Rex takes the rest. Keep the full gesture at 1.21 seconds with an immediate swap under reduced motion. Swiping right, the right arrow and P all keep the word in practice and advance. Let a short or canceled drag settle back into place. In Learn, both the visible arrows and keyboard arrows trigger the complete swipe action, including the animation. Keep both available for the last word. In Review they only browse. Confirm with the word, Known and Undo outside the card. Offer Restore under My words → Known words. With reduced motion, replace the card immediately and keep the same confirmation.

Use the [shared speaker](design/speaker.svg) for every listening control. Its flared cone uses translucent moss washes and two tapered sound waves. Set the width to 24px or 22px beside a definition or matching word. Keep at least 44px of touch space and give the button an accessible name. The speaker turns terracotta on hover and during playback. Keep it unboxed and let the adjacent text or illustration breathe.

Use soft page corners and tapered ink arrows with two small moss-green leaves. Keep the arrows unboxed. Give interactive elements generous invisible hit areas and a 2px focus outline with 2px offset. Motion is optional and short, around 160ms. Respect reduced motion.

## Components

### Printed practice card · approved in Listen & Find

Use [paperCard](design/paper-card.js) for labeled picture choices. Put a `.paper-deck` inside a `.paper-table` width container. Append `paperCard(button('', 'choice', onPick), {word, src})` for each choice. The native button owns focus and the hit area. Its inner `.paper-face` moves independently. The activity owns the answer and spoken feedback. See [Listen & Find](practice/listen.js) for the working example.

- **Wide.** Three equal columns. Center one complete watercolor above a lowercase EB Garamond label. Use a minimum height of `clamp(204px, 38cqw, 324px)` and an image area of `clamp(112px, 22cqw, 184px)`. Use contain and multiply. Keep the prompt and speaker directly on the linen background.
- **Compact.** At a container width of 535px or less, stack the cards with 15px gaps. Picture left at 39% width and `clamp(66px, 22cqw, 91px)` high, then 7% space before the word. Keep the response symbol inside the right edge.
- **Touch and pointer.** On hover lift the face 4px. Press returns it to the surface. Interpolate the shadow over 150ms and the lift over 170ms. Keep neighboring cards and hit targets still. For draggable items preserve the physical size and grab point throughout the drag.
- **Correct.** Add `.correct` to the button. Lift once, tilt gently, then settle 5px above the table over 550ms. The sage seal lands after 160ms and the check draws after 300ms. Keep the underline, check and short confirmation visible. Reveal Next without automatically changing the question.
- **Retry.** Call `retryPaperCard(choice)`. The paper rocks once over 420ms and shows a rust retry symbol. Allow another attempt immediately. Clear the old retry state on the next choice.
- **Reduced motion.** Skip displacement, rotation and drawing. Show the settled symbols, text and actions immediately. Color alone never conveys the answer.

**Match the Pairs.** Pass `'picture'` or `'word'` as the third argument to `paperCard` to separate the faces. Keep two columns even on phones. The picture and word share the same paper, edge and corner radius. Use the seal and cord as confirmation. Keep the connected cards anchored so the rope endpoints stay centered. Draw gently sagging cotton cords in sage, ochre and slate blue. Use rounded twists, small brass eyelets and a soft contact shadow at crossings. Keep the yarn color consistent as the learner drags and drops in either direction.

**Which Doesn’t Belong?** Show four printed cards on the linen background. Use a single row above 640px of container width and a two-by-two grid below. Keep the watercolor above the label at both sizes. Use the same seal, retry symbol and shadows as Listen & Find. The speaker replays the question without choosing an answer.

**Spell the Word.** Each letter is an individual printed card. Keep identical dimensions in the bank, during the drag and in the answer row. Highlight the nearest open slot and snap a correct letter into it. Return incorrect or canceled drops to their original positions. Allow out-of-order placement and either copy of a repeated letter. Tapping or typing fills the first open slot. Backspace returns the last placement before completion. Omit the extra toolbar below the letters. Respect reduced motion with instant placement.

**Match the Meanings.** Use the shared matching board with compact word cards on the left and wider Source Serif 4 definition cards on the right. Reserve the gap for cords. Put independent speaker controls at the outer edges or below the text on narrow screens. Keep all three pairs in view and show progress as pairs completed.

**Synonyms & Antonyms.** Pair the target word with one watercolor above three illustrated answer cards. Give each answer its own painting. Show different examples of the same concept so the learner must connect the meanings. Put each speaker outside its answer button, below the card on wide screens or to the right of each stacked card on a phone. Listening leaves the answer unselected. Use the shared seal, lift and retry motion.

Reuse the paper material for new manipulable pieces. A letter tile can use the same edge and shadow with its own dimensions. Do not turn every button or the entire exercise panel into a raised card.

### Reading and practice behavior

**Learn.** In v0 use the recorded US definition whenever a permitted, checked book sentence and its matching recording are unavailable. In that case omit the citation, play the definition after the word and let a tap on the definition replay it. Tap the large word or IPA speaker for pronunciation alone. Tap the sentence for that sentence alone. The illustration is silent. On card change stop all audio, then play the new word, a 250ms pause and sentence. One audio player at a time. Keep the arrows, swipes and left/right keys. Escape stops sound. The first visit may need a tap. Never add a separate Read aloud row.

**Practice.** Reuse the typography, color, original media and quiet spacing. Each round has one question and a clear answer action. Practice audio must not give away an answer. Let the learner retry and advance deliberately. See [the six exercises](PRODUCT.md#practice).

**Watercolor production and review.** Use the [picture and animation pipeline](design/watercolor-pipeline.md) for generation, poses, contact points, compositing and visual acceptance. Motion must look smooth: at least sixteen painted drawings, about 18 frames a second and small, even steps, as set in [the smoothness standard](design/watercolor-pipeline.md#the-smoothness-standard). In the Kindergarten decks, hold the final frame for three seconds, then loop silently. Draw the still picture at the size it has when it moves. Omit a separate replay button. Respect reduced motion. UI transition durations apply to controls. In the K preview, use an underline for keyboard focus on definitions and mark illustration focus with a short underline. Keep the painting free of focus rectangles.

**Image generation.** Use the built-in image generator for artwork alone. The following is a reusable starting prompt. Replace both brackets with details of the intended meaning.

> An original, naturalistic watercolor spot illustration for a young child's first picture book. [One concrete subject and the action that makes the word clear.] [One playful detail.] A small field study, lightly painted with transparent wet-on-wet washes, irregular dry brush accents and gentle natural pigments. Warm browns, muted greens, soft greys or faded blue as the subject calls for. Realistic proportions and a readable silhouette. One isolated composition centered on pure white unprinted paper, 3:2 landscape, with a little white margin around the entire subject. No typography, border, labels, backdrop, cartoon outlines, glossy 3D or shadows.

Generate at 1536 × 1024 for a single card. Save the master, prompt and generation provenance. Use a high-quality WebP for display. Compare against the [three exact approved artwork prompts](design/illustration-prompts.md). Check the intended sense without the word visible. Only use extra details when they do not make the answer ambiguous.

## Do's and Don'ts

- Preserve space around the art, the quiet reading order and the original book wording.
- Use the same design for a real child and a reviewing adult. A prompt can be short and still offer a meaningful challenge.
- Avoid busy backgrounds, oversized branding, toy-like 3D scenes, heavy bubble lettering, worksheets, timers and competing reward graphics.
- Do not bake text or controls into artwork or present an original painting as an illustration from the cited book.

### Rex mark

Use [reading Rex](design/brand/reader.png) on the Practice menu. The open terracotta book, round glasses and small copper lightning scar should read clearly at 68–100px. Use the simpler green profile from the [web logo kit](design/brand/README.md) for browser and home screen icons. Keep the one-tooth smile, rounded snout and quiet wash of eucalyptus green. Use the wide lockup for space that can accommodate the EB Garamond wordmark. Leave the mark off the individual word cards. [Reproduction prompt](design/brand/prompt.txt).
