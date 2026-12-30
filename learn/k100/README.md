# First 100 · Story review

This branch adds a read-only review deck to the [Kindergarten library](../../assets/README.md). It runs independently of Learn, Practice and remembered words. It preserves all review flags, draft status and recordings. Only the review grid includes checked book examples. The cards use the short definitions so that every word can be reviewed.

[Watercolor and animation pipeline](../../design/watercolor-pipeline.md) · [Brief and proof commands](art.py) · [Per-sense review record](review.md)

## What moves

[The plan](plan.json) keys each sequence to one sense, with a renderer, duration in milliseconds and description. The first batch has 34 short sequences. The other 66 stay still in Story and have individual movements in Lively. Use motion when a change of state, path, contact or physical property is easier to understand over time. For a few nouns the animation illustrates a use or distinguishing detail. In Lively, use a smaller action when the main distinction is a sound or an object’s appearance.

- [Painted poses](poses.js) cover movement, hand actions, and time lapses. The drawings deliberately hold at points of contact. Compare the handoff between feet and hands in *cartwheel* and the strip pulled down the right side in *peel*.
- [Painting details](paint.js) use the original illustrations for water, wind, light, wingbeats and suspended objects. Check the rain at the umbrella tips and the cork at the waterline.
- [Shared scenes](../../research/motion/scenes.js) provide *leap*, *leaky* and *wobbly*. Their source coordinates assume the reviewed square crops. Recheck all anchors when replacing art.
- With reduced motion, keep the original painting visible. For *hopscotch*, show a single still landing so the player appears on the court.

## Local build

Use an isolated copy of the first batch at `.private/k/lexirex.sqlite3`. The original images and audio stay in that store. The builder uses SQLite read-only. Keep the private typefaces, font licenses and pose sheets alongside the local build. The six base sheets in `.private/story/` are named hands, movement, change, play, nature and banana. Each has a PNG master, the built-in ImageGen prompt as TXT and a WebP export. The hare uses the earlier `.private/motion-lab/hare-poses.webp`. Do not commit private input or output files.

Run from the worktree root.

```sh
python3 -m learn.k100.build
uv run --no-project --with playwright python -m learn.k100.check
uv run --no-project --with playwright python -m assets.check_review
```

Use the same Chromium setup and loopback server as [Story Learn](../../README.md#story-animation-preview). The Lively build also needs the private sheets listed in [build.py](build.py) and the studies below. The build writes three standalone files in `.private/cards/`. Keep them together so links work offline. The generated review checklist is in `.private/story/review.csv`. The editorial notes in `.private/story/decisions.csv` are a separate snapshot of this review.

Open [Stories](http://127.0.0.1:52492/k-story.html#peek) or the [review grid](http://127.0.0.1:52492/k-review.html). Select All 100 for the complete set. The word menu is alphabetical, while the page arrows follow batch order. Each animation holds its final frame for three seconds before looping silently. Tap the painting to restart immediately, the word to hear it with its action, or the definition for its recording. Reduced motion keeps a still image. The review parameter `?hold` keeps the first frame still until playback is requested. Swipe or use arrow keys to navigate. Escape stops playback. None of these actions records progress.

## Lively comparison

[The additional 66](http://127.0.0.1:52492/k-lively.html) combine small movements in the original paintings with dedicated new poses and layered scenes. [All 100](http://127.0.0.1:52492/k-lively.html?all=1) interleaves them with the original 34 Story sequences in batch order. The original `k-story.html` still omits the new movements. The two previews share the deck controls and the same audio. Neither records progress.

Each entry in [details.js](details.js) supplies the sense, duration, accessible description and drawing routine. Treat the smaller movements as invitations to look, not as demonstrations of the definition. For example, the toy truck rolls and slows while the grain remains visible on its turning wheels. The sound words retain their existing word and definition recordings, with no new sound effects. Keep the original paintings for reduced motion, as in the Story deck.

The standard build produces both versions. Run `LEXIREX_LIVELY=1 uv run --no-project --with playwright python -m learn.k100.check` to exercise all 100 motions. This checks playback and layout, but judging the relevance of a detail still requires a reader.

### Robin motion study

[Replay the robin](http://127.0.0.1:52492/k-lively.html?all=1#robin) to review the first animal-specific update. The robin uses a 4 × 3 sheet of twelve watercolor poses. A blink and glance lead into a crouch, a short hop with a wing assist, then a lifted breast and two beak movements. Align the standing poses at the toes and animate the shadow independently of the body. Preserve the original painting for reduced motion and fallback.

The additional sheet is embedded only in the Lively preview. Keep the WebP, PNG master and prompt from built-in ImageGen under `.private/story/robin.*`. A new version of the painting needs a fresh check of the toe positions, wing clearance and contact frames. This trial changes only the robin.

### Parrot motion study

[Replay the parrot](http://127.0.0.1:52492/k-lively.html?all=1#parrot). The parrot blinks, turns its head, preens one shoulder, spreads its near wing and opens its beak. The little pauses are intentional. The talons and perch reuse a single section of the first painting. Keep that section below the moving flight feathers.

Keep the 4 × 3 sheet and built-in ImageGen prompt in the private `.private/story/parrot.*` files. Only the Lively build includes these poses. The other versions and reduced motion retain the original painting.

### Beaver motion study

[Replay the beaver](http://127.0.0.1:52492/k-lively.html?all=1#beaver). The seated beaver raises a twig, gnaws it twice and lifts its nose. Register the twelve poses at the haunch and keep the tail and hind feet on the same patch of ground. Keep the nibbling action in the forepaws and jaw.

The 4 × 3 pose sheet, master and built-in ImageGen prompt live under `.private/story/beaver.*`. The Lively preview loads the extra art for the moving beaver. Reduced motion uses the original painting.

### Eagle motion study

[Replay the eagle](http://127.0.0.1:52492/k-lively.html?all=1#eagle). The eagle scans its surroundings and stretches a wing before settling. Keep the claws and rock stationary. The horizontal wing extends into the adjacent cell, so the renderer uses a wider crop for that pose and a narrower one for its neighbor.

The 4 × 3 sheet, master and built-in ImageGen prompt live under `.private/story/eagle.*`. The Lively preview uses the new poses. The original painting remains the reduced-motion fallback.

### Eyelash

[Replay the blink](http://127.0.0.1:52492/k-lively.html?all=1#eyelash). Six painted poses show the upper lashes closing over the eye and returning a little more slowly. The final open pose is identical to the first. Keep the original painting for reduced motion.

The Lively build uses the 3 × 2 sheet, master and built-in ImageGen prompt stored under `.private/story/eyelash.*`.

### Cucumber

[Replay the cucumber](http://127.0.0.1:52492/k-lively.html?all=1#cucumber). Three overlapping slices spread from a stack to reveal the seeds. Keep the whole cucumber in the same position. The moving slices are drawn back to front so the green rims stay distinct. Reduced motion keeps the original painting.

The Lively sheet has one whole cucumber above three separate slices on transparent paper. Its master, WebP export and built-in ImageGen prompt live under `.private/story/cucumber.*`.

### Grumpy

[Replay the bear](http://127.0.0.1:52492/k-lively.html?all=1#grumpy). The bear glances sideways, draws in its brows, crosses its arms and huffs. Hold the final frown so the emotion stays readable. The lower paws share a stationary painted base.

The Lively build uses the 4 × 3 pose sheet. The master, WebP and built-in ImageGen prompt live under `.private/story/grumpy.*`. Reduced motion uses the original crossed-arm bear.

### Wooden

[Replay the truck](http://127.0.0.1:52492/k-lively.html?all=1#wooden). The toy rolls a short distance toward the reader and coasts to a stop. The two wheel faces use the original watercolor as their texture. Turn them by the same angle in their own perspective, preserving the hubs and the wood grain. Reduced motion keeps the original painting.

### Captain

[Replay the helm](http://127.0.0.1:52492/k-lively.html?all=1#captain). The captain makes one small steering correction. Keep the shoulder anchored to the coat. The upper arm pivots at the shoulder while the hand follows the wheel. Join the elbow to the wrist with the striped sleeve, keeping the white cuff snug against the hand through both turns. The fist already holds the top handle, so omit that handle from the wheel layer.

The original portrait remains the reduced-motion fallback. The separate painted layers live under `.private/story/helm-clear.*`. The original separation and transparency cleanup prompts for built-in ImageGen are `.private/story/helm.txt` and `.private/story/helm-clear.txt`.

### Porch

[Replay the rocking chair](http://127.0.0.1:52492/k-lively.html?all=1#porch). The Lively deck plays a sequence of eight complete watercolor chair poses over one fixed porch. Hold the same floor line as the runners roll, then settle into the original viewing angle. The ordinary Story deck and reduced-motion setting retain the original illustration.

The private assets are the empty porch plate, two reference poses and the transparent 4 × 2 chair sheet. Keep the PNG masters, WebP exports and built-in ImageGen prompts under `.private/story/porch*` and `.private/story/rocking.*`. The Lively check verifies that the backrest moves on replay, the surrounding porch stays fixed and the chair returns to rest.

### Float

[Replay the cork](http://127.0.0.1:52492/k-lively.html?all=1#float). The cork rolls slightly after the water rises. Keep its reflection attached, preserve the original painted ripples and blend the moving water into the fixed outer wash. Check the full-size illustration at the highest and lowest points. A hard clip leaves an oval seam, and bright strokes over the reflection can look like cuts.

### Furry

[Replay the kitten](http://127.0.0.1:52492/k-lively.html?all=1#furry). The kitten tilts its head, gives two quick shakes, pauses with fluffed fur, curls its tail and blinks. The coat follows the head, and the near front paw anchors each exposure. End on the starting pose. Reduced motion keeps the original illustration.

Keep the 4 × 3 sheet, WebP and built-in ImageGen prompt under `.private/story/furry.*`.

### Adventure

[Replay the hawk](http://127.0.0.1:52492/k-lively.html?all=1#adventure). Two wingbeats, a glide and one more stroke take the bird over the peak. Keep the head aligned across the ten painted exposures and leave the explorer and mountain stationary. Reduced motion uses the original mountain scene.

Keep the 5 × 2 sheet, 960 × 384 transparent WebP and built-in ImageGen prompt under `.private/story/hawk.*`.

### Accident

[Replay the spill](http://127.0.0.1:52492/k-lively.html?all=1#accident). The child reaches for the mug, tips it by mistake and watches the milk spread. Paint the milk, contact shadows and tabletop together in each frame. Hold the last pose on the spill. Reduced motion uses the original illustration.

Keep the 4 × 3 sheet, WebP and built-in ImageGen prompt under `.private/story/accident.*`.
