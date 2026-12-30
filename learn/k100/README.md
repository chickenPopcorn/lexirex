# First 100 · Story review

This branch adds a read-only review deck to the [Kindergarten library](../../assets/README.md). It runs independently of Learn, Practice and remembered words. It preserves all review flags, draft status and recordings. Only the review grid includes checked book examples. The cards use the short definitions so that every word can be reviewed.

## What moves

[The plan](plan.json) keys each sequence to one sense, with a renderer, duration in milliseconds and description. The first batch has 34 short sequences. The other 66 keep their existing paintings. Use motion when a change of state, path, contact or physical property is easier to understand over time. For a few nouns the animation illustrates a use or distinguishing detail. Keep the rest still, especially when movement would draw attention away from the word or the key distinction is a sound.

- [Painted poses](poses.js) cover movement, hand actions, and time lapses. The drawings deliberately hold at points of contact. Compare the handoff between feet and hands in *cartwheel* and the strip pulled down the right side in *peel*.
- [Painting details](paint.js) use the original illustrations for water, wind, light, wingbeats and suspended objects. Check the rain at the umbrella tips and the cork at the waterline.
- [Shared scenes](../../research/motion/scenes.js) provide *leap*, *leaky* and *wobbly*. Their source coordinates assume the reviewed square crops. Recheck all anchors when replacing art.
- With reduced motion, keep the original painting visible. For *hopscotch*, show a single still landing so the player appears on the court.

## Local build

Use an isolated copy of the first batch at `.private/k/lexirex.sqlite3`. The original images and audio stay in that store. The builder uses SQLite read-only. Keep the private typefaces, font licenses and pose sheets alongside the local build. The six new sheets in `.private/story/` are named hands, movement, change, play, nature and banana. Each has a PNG master, the built-in ImageGen prompt as TXT and a WebP export. The hare uses the earlier `.private/motion-lab/hare-poses.webp`. Do not commit private input or output files.

Run from the worktree root.

```sh
python3 -m learn.k100.build
uv run --no-project --with playwright python -m learn.k100.check
uv run --no-project --with playwright python -m assets.check_review
```

Use the same Chromium setup and loopback server as [Story Learn](../../README.md#story-animation-preview). The build writes two standalone files in `.private/cards/`. Keep them together so links work offline. The generated review checklist is in `.private/story/review.csv`. The editorial notes in `.private/story/decisions.csv` are a separate snapshot of this review.

Open [Stories](http://127.0.0.1:52492/k-story.html#peek) or the [review grid](http://127.0.0.1:52492/k-review.html). Select All 100 for the complete set. The word menu is alphabetical, while the page arrows follow batch order. Tap a word to hear it with its action, tap the painting to replay silently, or tap the definition for its recording. Swipe or use arrow keys to navigate. Escape stops playback. None of these actions records progress.
