# From a word sense to a moving watercolor

Use this for vocabulary illustrations, new animation sequences and revisions. Start with one card. The final test is whether a child can see the intended meaning on a phone, even with the sound off. A beautiful painting can still teach the wrong sense.

| If you are… | Start here |
| --- | --- |
| Painting a new word | [Write the brief](#1-write-the-brief), then [paint and inspect](#2-paint-and-inspect-the-still) |
| Adding life to a still | [Choose what moves](#3-choose-what-moves), then [plan the frames](#4-plan-the-frames) |
| Fixing a shot that looks wrong | [Diagnose it](#5-find-the-cause-of-a-bad-frame), then [capture and review](#6-capture-and-review) |

The [approved artwork prompts](illustration-prompts.md) set the visual standard. [DESIGN.md](../DESIGN.md) governs the surrounding card. [Motion research](../research/motion/README.md) explains the learning rationale. The smoothness standard is a requirement. Other timings below are production examples, adjustable for the action.

For a batch with multiple word senses, follow the [generation skill](../.agents/skills/talesaurus-word-generation/SKILL.md). Its sheet layout uses one row per sense and one pose per column. Those four poses are the key poses of a word, not its finished animation. Every word then gets a film that meets [the smoothness standard](#the-smoothness-standard). The nine-picture draft layout below is for independent stills.

## 1. Write the brief

Use the stable sense ID, part of speech and definition. Write one sentence for what the viewer sees and one for what they might mistake it for. Choose the most revealing instant for the still. A picture of a cup illustrates *cup*. A surprised child reaching too late as the cup tips and milk escapes shows *accident*. For *furry*, preserve the edge of the coat so a kitten communicates a texture as well as an animal.

Run from the repository root. The [art tool](../learn/k100/art.py) creates a fresh ignored folder under `.private/art-review/` for each run. It prepares text and review materials locally. **Generation is a separate step** using built-in ImageGen. There are no model calls, uploads, approvals or writes to the content database in these commands.

```sh
# Existing sense. Requires the local SQLite library.
python3 -m learn.k100.art brief robin.n.01

# New visual idea. Works without a database or private files.
python3 -m learn.k100.art brief sprout.n.01 --subject \
  "A bean seed split open with one curved green shoot and two tiny leaves, seed coat still attached."
```

Read `manifest.json` for the existing sense, art notes, version, digest, crop and original generation prompt when available. Check that the painting is suitable before reusing it. A draft remains a draft. Inspect the exported reference image before attaching it. `prompt.txt` is a **proposed** new prompt. Refine it and save the exact text actually sent separately. For a new ID, confirm its sense with the inventory before integrating it.

## 2. Paint and inspect the still

- **One idea.** Center a naturalistic, recognizable subject on pure white unprinted paper. Leave enough room for movement. Add one playful clue only if it clarifies the meaning. A small patch of setting can establish contact or context. A scene word such as *porch* needs enough architecture to read as a place.
- **Paint for the subject.** Use transparent washes, uneven dry brush, natural light and pigment, soft edges and believable proportions. Preserve a few crisp details where the eye should land. Keep Moss & Linen on the interface. No palette filter, hard contour, digital glow, text, frame, branding or baked-in buttons. Keep the image independent of the book quotation.
- **When letters carry the meaning**, add them in the renderer on the visible faces of the painted objects. For *spelling*, show C, then CA, then CAT on the upright tiles. Check the complete word at phone size in the final pose and the reduced-motion still.
- **Choose the output.** For a full Learn painting request 1536 × 1024, landscape 3:2. For batch drafts pass nine distinct sense IDs to `brief` in production order. Generate one square, invisible 3 × 3 sheet with clear margins in every cell. Each picture is independent. The first K batch used eleven such sheets plus one single. The K card renderer also supports square crops. Preserve proportions when fitting a new asset.
- **Check the crop.** View the whole sheet, then every cell alone at phone size. Trace wings, whiskers, wheels and trailing washes to their ends. Check all four edges for neighbors. Correct each rectangle in source pixels when necessary. Never stretch the subject into a standard box. Inspect again against the actual warm paper.
- **Keep the master.** Retain the PNG, actual prompt, generator, reference version and crop. Export a high-quality WebP. The [K importer](../assets/README.md) stores the parent sheet and versioned children, using quality 92. Follow its batch order and correction format only for that batch. Preserve existing review decisions and replace a failed crop with a new version. The animation worktree can run from a database snapshot without the original import folders.

**Still review.** Hide the word and definition. Ask what is happening and which clue gives it away. For a confusing answer, change the pose, viewpoint or decisive detail first. Check readable silhouette, correct anatomy, intended sense, scale, consistent light and a clean edge before investing in motion. Keep Practice answer options still and equally informative.

## 3. Choose what moves

Describe **what starts the action, what moves, what stays fixed, and where it ends**. Give the eye one main event. Try a meaningful motion for every card. Use an action that teaches the meaning when possible. For an object or a sound word a small characteristic movement may be enough. Keep a useful still for reduced motion, loading failures and any draft whose movement is distracting.

| Situation | Production method | Evidence to inspect |
| --- | --- | --- |
| Anatomy, expression, complex overlap or changing material | Ask ImageGen for complete sequential watercolor poses. Use the original as the identity and camera reference. | Robin hop, grumpy bear, blinking eye, milk spreading on wood |
| Motion inside a detailed still scene | Paint a clean background without the moving subject. Generate isolated poses at the original angle with real alpha in the openings. | Eight chair poses on one fixed porch. Railings remain visible through the slats. |
| Rigid objects with separate parts | Preserve painted pieces, local pivots and depth order. Couple motion to geometry. | Truck wheel travel, three cucumber slices, hand gripping the helm |
| A continuous surface changes | Keep connected reflections, light and shading together. Feather the transition within existing brushwork. Repaint whole frames if joins remain visible. | Cork, reflected cork and waterline |
| A distant figure adds life | Keep it small and use purposeful poses and travel at the scene's scale. | The hawk alternates between wingbeats and gliding above a steady mountain. |

A generic zoom, whole-body bob or pasted-on highlight is a weak substitute for an observable event. If a support, limb or liquid needs to change shape, choose painted poses. For living things, start with a species-specific behavior and a moment of rest. A robin crouches before it hops. A parrot preens while gripping its branch. A beaver brings a twig to its mouth and gnaws. A kitten's fur follows its head by a beat.

## 4. Plan the frames

### The smoothness standard

Every new or repainted animation must meet this. Four poses change about twice a second, which looks jumpy, so four poses alone are never a finished animation.

| Measure | Required |
| --- | --- |
| Painted drawings | At least 16 of one continuous movement |
| Frames on screen | At least 46, or 48 in a loop: two computed frames between each pair of neighboring drawings |
| Speed | About 18 frames a second. Never below 12. Paint more drawings for a longer action instead of slowing it down. |
| Steps | Small and even. Look again when one step is about twice as big as the usual one. Only a real hit, snap or splash may be sudden. |
| Parts that stand still | Same place, size and color in every frame. No sliding, breathing or flicker. |
| Subject | Same identity, viewpoint, anatomy and number of objects from first drawing to last |

Two other kinds of motion also meet the standard: parts that a script moves in every screen frame, and the hand-built cards of the first hundred Kindergarten words. Older cards with four poses stay until their film is ready. Keep the four poses when a film is wrong, and say which words still have them.

### Paint a film

1. **Start from four approved key poses.** Put them in one reference image in the order they play. Check that each pose shows the meaning before painting more.
2. **Ask for one square sheet of sixteen drawings**, four rows by four columns, in reading order. Key poses 1 to 4 become drawings 1, 6, 11 and 16. Describe the movement once, name what stays fixed, and ask for small, even steps and clear white space around every drawing. One sheet holds one word.
3. **Send each sheet once.** After an error, a block or doubt, keep the key poses and report it. Never reword a picture to get past a safety block.
4. **Cut and line up.** Find the real gaps between the drawings, because the painted grid is rarely exact. Line up every drawing by the parts that stand still, then use one crop for all of them.
5. **Compute two frames between neighbors** with optical flow. This works only because neighboring drawings are close. It fails between key poses, so it never replaces painted drawings.
6. **Write the plan entry** with the action `film`, or `loop` when the last drawing leads back into the first, and one box: columns, drawings, width and height. The still picture is one of the drawings.
7. **Look at every film** as a strip of its drawings and in motion, against the standard. A large batch gets the same check, word by word.

The scripts for steps 2 to 7 are private for now. Look for `kf/film.py` and `kf/finish/RUNBOOK.md` under `.private/generation/` in the checkout that made the last batch.

**Let a script move what must be exact.** A rolling ball, a sliding sock, a train behind a tunnel wall or a lamp that lights up keeps its shape only when a script moves one painted piece. Words, dates and ruler marks are also set by a script, because a painting cannot spell.

**Specify identity and camera once.** Record the exact silhouette, markings, gaze, hand and foot counts, prop orientation, size, light and camera angle. Supply the original painting as the primary visual reference. State which extra references demonstrate mechanics only. A sequence crosses row boundaries in reading order unless the sheet explicitly contains independent rows.

```sh
python3 -m learn.k100.art brief eyelash.n.01 --poses 3 2 \
  --identity "Close view of a brown eye with fine upper lashes, seen from the side." \
  --anchor "Same right-facing eye, inner and outer corners, eyebrow, scale and light." \
  --beats "Fully open" "Upper lid starts down" "Lashes follow the half-closed lid" \
          "Only a third of the iris visible" "A sliver of iris" "Lids meet, no white visible"
```

Compare the stored description with the actual reference. In this example the initial art brief specified a closed eye. Use `--identity` to keep the reference and describe features shared by every pose without prescribing a closed eye throughout. Use the output prompt with the inspected reference. For isolated foreground poses add `--transparent`, name only the moving subject and request transparent output from ImageGen. For a clean background, ask to remove only the moving object and its shadow, reconstructing the surfaces behind it. Compare to the original before compositing. Check alpha over both dark and warm backgrounds. A white or grey rectangle between spokes is a failed cutout.

**Measure each pose of a hand-built card.** The first hundred Kindergarten cards use their own painters, with a 4 × 3 sheet of twelve poses for many animals, six poses played down and back for a blink, and eight angles for a rocker. New cards use a film instead. Inspect the actual sheet size and measure the source rectangles. Align each pose at its contact point, then compare adjacent frames. Save coordinates and timing in the renderer. Recheck them on every change of master. The eagle needed one wider cell to keep the wingtip.

**Set the rhythm.** Start clearly, anticipate, act, then settle. Spend fewer milliseconds on quick contacts and more on readable states. A blink closes quickly and opens more slowly. Hold the spilled milk and the bear's frown. Return a rocking chair to rest. For an irreversible event, start again from the first pose after the hold. In the Kindergarten decks the player holds the final frame for three seconds, then repeats silently. Keep that pause outside the renderer duration. No separate replay button. Review at normal speed before studying frames.

**Integrate privately.** Save versioned masters, sent prompts and WebPs outside Git. For the current K build the selected motion assets use `.private/story/<name>.{png,txt,webp}`. Preserve the prior version before switching. For example, use `cwebp -q 91 input.png -o output.webp` for a motion sheet. Verify dimensions and alpha after export.

- The [shared plan](../learn/k100/plan.json) maps all 200 sense IDs to a renderer, duration in ms and accessible description. [poses.js](../learn/k100/poses.js) and [paint.js](../learn/k100/paint.js) provide sequences and effects.
- Register individual painters in [details.js](../learn/k100/details.js) with `detail(id, paint)`. Each receives normalized time and the duration from the shared plan. Set the corresponding `sheetOf` entry when needed, embed its WebP in [build.py](../learn/k100/build.py) and preload any companion art in [deck.js](../learn/k100/deck.js). Keep one entry per sense. The builder validates a first-batch snapshot or both complete batches. For the second batch each row of four poses shares a subject. [sequence.js](../learn/k100/sequence.js) maps timing and exact cell rectangles from the plan. Check the ground, moving prop and contact frame in addition to the silhouette.
- Keep painting and timing in source. Build the offline pages again after changes. Never patch a generated page. The preview is separate from Learn, Practice, audio generation and mastery state.

## 5. Find the cause of a bad frame

| Symptom | First correction | Inspect again |
| --- | --- | --- |
| A bird looks like a moving sticker | Draw distinct wing, head and leg poses. Give flight a downstroke, recovery and glide. | Feet and perch stay together. A landing has weight. A distant bird keeps its scale. |
| An animal swims across the page or changes size | Register feet, haunch, claws or front paw. Reuse the stationary patch where appropriate. | Flick between neighboring frames and compare the ground and shadow. |
| The chair changes style or faces the wrong way | Reuse the painted angle and pigment. Repaint the chair in several positions over a clean plate. | Both runners contact the same floor. The backrest moves. The porch stays still. |
| A hand floats away from its arm | Trace shoulder → elbow → cuff → wrist → grip. Anchor the fist to the handle, pivot the upper sleeve and connect the elbow to the wrist. | Check both turn limits and the middle. Preserve cuff width, one handle and natural overlap. |
| Wheels slide or slices look pasted on | Connect wheel rotation to projected distance. Keep the axle and shadow with the truck. For slices, paint separate rims and draw back to front. | Check the contact patch, perspective, overlap and deceleration. |
| A line cuts the water or an oval covers the table | Keep the reflection attached and soften the outer wash. For a spill, paint the cup, liquid, contact shadows and table together through the whole sequence. | Check peak displacement, the first splash and the final pool. Keep the milk inside the table. |
| A frame flashes or slivers appear | Check cell rectangles, neighboring ink, alpha, drawing order and the switch to the still. | Examine the first and last frames, replay and interrupted playback. |
| The movement looks jumpy | Count the painted drawings. With fewer than sixteen, paint a film. With sixteen, find the one big step and paint that sheet again with smaller steps. | Compare the size of every step. No step is about twice the usual one, except a real hit or splash. |
| The whole picture jumps or slides between drawings | Line the drawings up again by a part that stands still. Search further when the painted grid is uneven. | Flick between the two drawings. Ground, furniture and background stay in place. |
| Ghosts or double edges between two drawings | The two drawings are too far apart for computed frames. Paint closer drawings. | Stop on the computed frames. Edges stay single and clean. |
| A brown rectangle follows taps or arrow keys | Inspect keyboard focus styles before changing the painting. | Keep a visible keyboard cue on the definition or replay action without boxing the artwork. |

See the [individual studies](../learn/k100/README.md#robin-motion-study) for actual anchors, timings and source names.

### Worked example · captain

**Issue.** At the far turn the hand still gripped the handle, but the sleeve appeared to separate at the elbow. The wheel and forearm shared a pivot at the axle while the coat stayed still.

**Revision.** Preserve the face, wheel angle, painted cuff and wooden grip. Move the hand along the handle’s arc. Turn the upper sleeve at the shoulder. Draw the striped sleeve between the elbow and the wrist, changing its apparent length along the forearm while keeping its width. Use only one top handle.

**Acceptance evidence.** Compare 0, 710, 1230, 2340 and 2630 ms in the command below. The white cuff must touch the hand and the fold at the elbow must overlap the upper sleeve through both changes of direction. Compare the phone view after replay. The frame sample and visual check address the joint. A reader’s understanding of *captain* remains a separate question.

## 6. Capture and review

Build with the private inputs described in the [deck guide](../learn/k100/README.md#local-build). Use Chromium via Playwright, setting `CHROMIUM_PATH` if needed. Add `--video` for a silent 30 fps MP4 when ffmpeg with libx264 is available. Omit `--at` for evenly spaced samples. Specify times around a blink, splash, contact or reversal to see missed transitions. The tool includes both endpoints.

```sh
python3 -m learn.k100.build
uv run --no-project --with playwright python -m learn.k100.art proof captain.n.01 \
  --video --at 340 710 1020 1230 1530 1790 2100 2340
uv run --no-project --with playwright python -m learn.k100.art proof accident.n.01 \
  --at 335 535 685 785 860 953 1080 1240 1440 1680 1960
```

1. Open the printed private folder. Compare `poster.png` with `strip.png` and the actual card. `desktop.png` and `phone.png` show the final pose. `reduced.png` shows the static fallback. The deck digest, renderer, duration and sample times are in `manifest.json`. The MP4 renders the timeline deterministically. Check real playback separately for stutter and audio timing.
2. Watch once without labels, once with narration, then frame by frame around contact. Check phone, tablet and desktop. The transition into and out of the animation should be quiet. Keep a stable final image. Watch the loop boundary in the live deck. Test the three-second pause, silent replay, word audio, definition audio, Escape, swipe and fast card switching. With reduced motion, show a meaningful still immediately. For hopscotch the still includes the one-foot landing.
3. Check [the smoothness standard](#the-smoothness-standard) line by line: drawings, frames, speed, steps, still parts and subject. An animation that misses one line is a draft. Then fill in [review.md](../learn/k100/review.md) in the packet. Name a precise defect and time, change one cause, then recapture and compare the same frames. Revise a misleading sense, disconnected anatomy, broken contact, clipped illustration, conspicuous seam or playback fault before recommending it. Keep reader observations separate. Passing automation cannot determine charm, comprehension or recall.
4. Run the applicable checks below. Keep the previous packet. Show one card at a time for review with a direct preview link and a short clip. Keep the original still available until the revision is accepted. No review command approves content.

```sh
python3 -m unittest learn.k100.test_art
node --check learn/k100/proof.js
# After changes to deck artwork or animation, rebuild first and test the deck.
uv run --no-project --with playwright python -m learn.k100.check
```

The deck check samples each moving card 65 times and exercises the player. Use `node --check` on each changed renderer. For library changes run the [asset checks](../assets/README.md) too. Keep images, book material, recordings, prompts derived from private inputs and review evidence in ignored local storage. Only serve the generated cards folder on loopback.
