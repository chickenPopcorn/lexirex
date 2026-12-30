# When a watercolor should move

**Recommendation for Talesaurus** · Start with *leap*, *flutter* and *wobbly*. If you cover the animation and lose the essential action, animation has a job. Keep a clear still for every sense, including the most informative moment of a moving scene. Give the child one short action, then time to read.

This is a separate, local study. It does not modify Learn, answer choices, remembered words, scoring, artwork masters or the content database. A technical pass says whether a prototype works. Enjoyment and learning still need to be checked with readers.

## What the research changes

| Evidence | Decision for the reader |
| --- | --- |
| A study of 52 preschoolers found better naming of animated verbs. Prepositions showed no corresponding naming benefit, and identification scores were similar between formats. [Schlosser et al., 2012](https://pubmed.ncbi.nlm.nih.gov/22207700/) | Spend the first animation budget on visible changes and actions. Keep the picture choices in Listen & Find still so motion cannot give away an answer. |
| Preschoolers recognized realistic moving depictions of familiar actions most accurately in one study. Participants already knew the words. [Mineo et al., Moving targets](https://pubmed.ncbi.nlm.nih.gov/18465369/) | A hare should load its legs, push off and land. Moving a rigid hare along the same path gives us a useful comparison. This result does not establish learning of new words. |
| A study of 39 children aged four to six found that movement directed visual attention during picture stories. [Takacs & Bus, 2016](https://pubmed.ncbi.nlm.nih.gov/27790183/) | Put the largest movement on the target. In *honey*, a charming bee can steal the child's gaze from the spoon. |
| In a randomized preschool study with 86 participants, motion on illustration details hindered comprehension overall. Effects of plot-related motion varied with difficulty and vocabulary. Story enjoyment did not differ across conditions. [Son et al., 2024](https://onlinelibrary.wiley.com/doi/10.1111/1467-9817.12452) | Keep the rabbit surprise optional. Check whether children request replays and what they notice. Animation alone is no guarantee of delight. |
| A synthesis of 43 studies involving 2,147 children found small average gains in comprehension and expressive vocabulary for technology-enhanced stories. That comparison included features beyond motion. [Takacs, Swart & Bus, 2015](https://pmc.ncbi.nlm.nih.gov/articles/PMC4647204/) | Separate preference, recognition and later recall. Do not extrapolate the study effects to a single flashcard. |

These sources support a direction. The timings, individual poses, card behavior and following judgments are Talesaurus design experiments.

## Six experiments

Open the local study and switch between **Still**, **Simple** and **Story**. Each switch replays the word. The picture and Play again replay the illustration silently. Arrow keys change the word, Escape stops motion and sound. The comparison is exploratory. In particular, the owl uses different painted art between modes.

| Word | Comparison and finding | Decision |
| --- | --- | --- |
| leap | One upright hare on a parabola looks carried. Six poses show the crouch, push, extension and landing. The shadow fades with height. Fast contact changes are visibly stepped. | Strongest first trial. Check that the hind toes leave the ground at takeoff and the forepaws meet it first on return. |
| flutter | The entire painting drifts in Simple. Story registers six poses at the eyes and alternates extended and bent wings. The feather falls later. | Trial the pose sequence. Check that the child notices quick wing movements rather than only saying “fly.” Compare the feather on and off before final art. |
| wobbly | A rigid tower rotates at its foot. The jointed version keeps the base planted while the upper blocks tilt more and later. | Trial. Reuse this pattern for a stack, loose sign or balanced object. Review contact shadows. |
| balloon | The baseline moves the sky and balloon together. Story separates the drift, suspended basket and a peeking rabbit. | Optional delight after recognition. If the rabbit becomes the subject, use the quiet balloon and reserve the reveal for *peek*. |
| leaky | The can rocks in Simple. In Story water comes from a hole in the side and the puddle responds at the contact point. | Trial after checking the stream at phone size. A leak must come from an unintended opening. Compare with an intact can pouring from its spout. |
| honey | In Simple only bees move. Story directs more motion into the descending amber strand. The bees still compete with it. | Keep a still for the noun initially. Use the moving version for *drip* or *sticky* only after checking the intended meaning. |

### How realism was approached

- **Pose sequences.** Two six-pose sheets were created with built-in ImageGen from the existing owl and hare references. The sheets required separate landmarks, contact times and trajectory choices. The browser draws discrete poses with continuous travel. Six drawings are visible as six poses, even on a 60 Hz display. Kinematics research shows different birds use different recovery strokes. The owl is an artistic interpretation, without measured owl biomechanics. [Crandell & Tobalske](https://pubmed.ncbi.nlm.nih.gov/26089528/)
- **Separate moving parts.** The basket has moving rope endpoints. The blocks rotate around successive contacts. The joint angles, swing and lag are authored approximations. Clipping existing paintings works best for parts that already have clean separation. It takes manual masking when one object covers another. For new scenes, request independent parts, complete hidden edges and a clean background in a consistent coordinate system.
- **Flow.** The can and honey use a shared traveling swell, highlight and impact ring. The honey moves slowly along a vertical strand. The water travels along a curve and throws small droplets. Both original paintings already contain a continuous stream. For an actual drop separating, prepare clean art behind the stream and animate neck thinning before breakup. [Fluid filament breakup experiments](https://pmc.ncbi.nlm.nih.gov/articles/PMC4403208/)
- **Delivery.** The prototype draws to Canvas with one seekable timeline and timestamp-based rendering. Static fallback and a motion stop are essential. [MDN on browser animation timing](https://developer.mozilla.org/en-US/docs/Web/API/Window/requestAnimationFrame) · [W3C on motion from interactions](https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions)
- **Generated video remains untested.** The MP4s below encode the authored scenes. They are not evidence that an image-to-video generator can keep a character, paper texture or direction of travel stable. If tested later, compare identity, background stability, continuity and strength of action separately, as in [VBench](https://openaccess.thecvf.com/content/CVPR2024/papers/Huang_VBench_Comprehensive_Benchmark_Suite_for_Video_Generative_Models_CVPR_2024_paper.pdf). Reject extra limbs, moving backgrounds and inconsistent object contact, even if a thumbnail looks good.

## How many words merit animation?

One editorial screening covered a curated 100-entry K set with draft senses and an independent selection of 100 spellings sampled without replacement from the 2,449-entry K pool. One spelling occurred in both. The random set used Python's Random(37).sample on alphabetically sorted K spellings. It includes inflections and ambiguous forms. A spelling alone cannot define an animation.

| Screening result | Curated 100 | Random 100 |
| --- | ---: | ---: |
| Action or change explains meaning | 22 | 10 |
| Optional movement or surprise | 11 | 9 |
| Still illustration sufficient | 55 | 41 |
| Resolve sense, sound, context or suitability first | 12 | 40 |

These are provisional editorial judgments from one pass. The curated sample deliberately includes action verbs. The random set lacks reviewed senses. Neither percentage is a reliable prediction of exact production volume. Only six scenes were built. The original *flutter* card is a design reference outside this K sample.

## Measurements

The same six scenes were rendered as individual silent 768 × 512 H.264 clips at 24 fps, CRF 18, through high-quality JPEG intermediates. The figures compare two delivery choices. The media columns exclude narration. The browser version has a shared renderer and can reuse existing art. A clip would still need an accessible poster.

| Word | Story seconds | Extra visual bytes beyond the available study still | MP4 bytes |
| --- | ---: | ---: | ---: |
| flutter | 2.45 | 147,742 | 362,708 |
| leap | 2.15 | 121,272 | 128,476 |
| balloon | 3.18 | 0 | 353,571 |
| honey | 2.85 | 0 | 140,313 |
| leaky | 2.28 | 0 | 91,001 |
| wobbly | 2.41 | 0 | 103,195 |

The hare reuses a log from a 30,154-byte subject painting. The comparison treats the original subject paintings as already available. The two new sheets together cost 269,014 bytes. All six MP4s together were 1,179,264 bytes. The standalone study embeds its media, fonts, narration and all three modes in about 1.52 MB. Do not preload an entire grade. Load the still first and fetch motion only for the current and next cards.

One Chromium headless desktop run observed 95th-percentile animation-frame callback intervals of 16.7–16.8 ms across the six scenes with no gap over 50 ms. The duration range was 2.17–3.18 s. This only measures this browser run. It cannot establish physical tablet performance, drawing smoothness or educational benefit. H.264 frame similarity against JPEG intermediates ranged from 0.994 to 0.998 SSIM, dominated by the neutral background. It measures encoding fidelity only.

**Cost sensitivity.** At 10 minutes of manual review per approved motion, 100 motions take about 17 hours. Applying that assumption to all 2,449 would mean 408 hours just for review. This is a planning scenario, not a measured rate. Measure drawing, registration, retakes and review separately. Track total labor and generation charges divided by accepted results. No commercial video service was benchmarked.

## Production proposal

1. Start with the reviewed sense, illustration and story sentence. Write one sentence describing the change a learner should see, plus a counterexample. If a still works, stop there.
2. Choose one pose sequence, moving-parts scene or flow effect. Store the source artwork hash, sense ID, named anchors, times, illustration bounds, poster frame and review status together. Changing the artwork invalidates its old coordinates. Do not infer parameters solely from the spelling.
3. Have the illustrator supply poses together for visual consistency. Measure eye, foot, grip and contact points. Use the same paper, scale and palette conventions as Learn, preserving the paintings' own colors.
4. Automatically sample the center and edges, check decoding, compare stills and watch for drift and seams. Hand-check the full sequence and a phone-size playback. Save a static fallback. For one-off complex scenes, consider exporting the approved movement once instead of deploying custom code.
5. In Learn, play the meaningful change once near the spoken word, settle before the next reading task and offer a silent repeat. Keep the current illustration silent in the working product until interaction changes are approved. Practice choices stay still. Never award credit for watching.

## Validate with a reader

First compare *leap*, *flutter* and *wobbly* with an adult. Check whether the movement makes sense without the caption. Then run short, low-pressure sessions with eight to twelve unfamiliar words, matched in pairs by familiarity and difficulty. Randomly assign one from each pair to motion and one to still, with the same pronunciation, sentence and exposure count. Avoid showing both versions of a newly learned word before the recall check.

Use an ordinary, still Listen & Find choice immediately and the next day, with a different picture of the same meaning. Keep the first attempt separate from retries. Record volunteered replays and distraction separately from accuracy. A child choosing the bee rather than the honey is a design signal. No recorded speech is needed. Repeat with fresh matched words and reversed order. This is a family pilot with noisy results, not a statistical efficacy trial.

## Reproduce locally

The public code intentionally omits private media. The local build expects the existing Learn page, original offline recordings, the local K paintings and the approved study exports in the ignored motion-lab directory. Run `python3 research/motion/build.py`, then `TIMING=1 uv run --no-project --with playwright python research/motion/check.py`. Set `CHROMIUM_PATH` when needed. Open the resulting `motion.html` under the private cards directory. The study never writes progress.

The browser check exercises desktop, phone, small phone and landscape layouts, audio decoding, keyboard, touch, cancellation, replay and reduced motion. It samples 101 time points per mode and word, 1,818 in total. The border check looks for dark pixels at the canvas boundary. It cannot detect every defect in pale edges or individual parts. Manual inspection caught a stray bee leg and a line under a block that passed the automated check. Both were corrected and reviewed again, along with the water highlights.
