# Handoff, Dec 24 2026

Read `CLAUDE.md` first, it has the standing rules. This file is only where the redesign stands.

## 1. Goal

Redo the whole front end of the portfolio so it is consistent and not "vibe coded", and helps land a summer 2027 mechanical engineering internship, ideally motorsport or F1. More showing, fewer words, everything interactive.

## 2. Where we are right now

`main` and the preview branch `claude/elegant-clarke-cixaha` had the same site at commit `cdcb9c1`. Live: https://aliworks-umd.pages.dev

**Working, live and approved**
- Front page: only the 3D arm, which hunts the cursor like a crocodile, and a short blueprint opening that plays every time it opens. His name is one line of pixel letters across the top, his words are on the left and the pixel buttons on the right. A click draws a vehicle on a blueprint in white lines, and it drives or flies off before the page opens. When the cursor is too far the gripper comes apart and the jaws fly out to it.
- Work: vehicle, arm and egg holder stand on one giant blueprint. Clicking one flies the camera to it like a drone. The picture strips and On the bench now are gone, he asked.
- Robotic arm page: the arm builds itself part by part (he asked, no scrolling), a click on a part shows its words, then one scroll down sliders move each joint inside the CAD limits.
- Vehicle page: live since Dec 24 with three runs. He then asked for one animation like the arm page, laid out like his real run, that ends still so you can turn it around.
- Egg holder page: live since Dec 24. The newest carrier fills by itself with three layers of four eggs and foam on each, a second full one stacks on (24 eggs, the most that fit with foam, he asked), the rod goes through, then a drag turns it around.
- CAD library: live in the new look since Dec 24, he said yes. Every part sits on its own small blueprint, then falls onto a drawing with its real size and turns with a drag. Check with `node tools/check-cad-page.cjs`.
- Rewriting the words page by page with him, he talks and his words go in. Front page is live, he said yes on Dec 24. About is next. He said take off the word track: done and live on About and the mechanical resume. He gets into the major in a few weeks (said Dec 24), take that goal off About when he confirms. The data resume still says it, there is only a PDF of it here.
- Notebook and Toolbox: live in the new look since Dec 24, he said yes. Check with `node tools/check-notes-page.cjs`.
- About. Tested on the live site at desktop and phone size with no errors on Work and the arm page.

**Not working or not done**
- The CVT page and the 404 page still have the old brown look. Do not send the site to recruiters until the project pages are done.
- Speed is not confirmed on his own laptop and phone. The test machine has no graphics card.
- Once, on the preview, the front page arm did not show up on a phone sized test within a minute. The next 11 loads worked. Cause unknown.
- No Photos tab, he has not sent photos.

## 3. Files we're working in

| File | What it does |
|---|---|
| `src/layouts/Site.astro` | Layout of every new page: menu, footer, © line |
| `src/styles/site.css` | Colors, type, spacing for the new look. Also turns the moving figures into blueprints |
| `src/scripts/arm-model.ts` | Loads, paints and outlines the 3D models. Shared by all three scenes |
| `src/components/ArmStage.astro`, `src/scripts/arm-stage.ts` | Front page arm |
| `src/scripts/blueprint.ts` | The blueprint sheet and the camera, shared by Work and the arm page |
| `src/components/WorkMat.astro`, `src/scripts/work-mat.ts` | Blueprint with the projects on the Work page. Spots are in `WIDE` (desktop) and `TALL` (phone) |
| `src/components/ArmBench.astro`, `src/scripts/arm-bench.ts` | Arm page: the arm builds itself, then sliders |
| `src/components/DriveStage.astro`, `src/scripts/drive.ts`, `src/scripts/steer.ts` | Vehicle page: the run, turning it around, and the driving math |
| `src/components/LoadStage.astro`, `src/scripts/load.ts` | Egg holder page: the carrier fills by itself, then turning it around |
| `tools/egg-layers.py` | Works out how high each layer of eggs sits and how much foam is left between them |
| `src/scripts/clip.ts` | Loads a clip whole, because the host does not send pieces of a file and iPhones need that |
| `src/pages/work/index.astro`, `src/pages/work/robotic-arm.astro`, `src/pages/work/enes100-otv.astro`, `src/pages/work/egg-holder.astro` | The Work, arm, vehicle and egg holder pages |
| `src/pages/work/[slug].astro` | Old look, still used by the CVT. Skips the three projects that have their own page |
| `src/layouts/Base.astro` | Old layout. Delete it once no page uses it |
| `src/content/projects/<id>/index.md` | Words, numbers and pictures of each project |
| `tools/check-work-page.cjs`, `tools/check-arm-page.cjs`, `tools/check-otv-page.cjs`, `tools/check-egg-page.cjs` | Use every control and print ok or FAIL. Build first, serve `dist` on port 4321 |
| `tools/render-parts.cjs`, `tools/render-eggs.cjs` | Draw the arm and egg holder pictures from the live 3D code |

## 4. What changed

- New front page, Work and About on the new layout. Titles in Big Shoulders (he picked it, live since Dec 24). Warm gray page, he tried light blue and kept the gray. Arm in one orange gradient.
- New robotic arm page and new arm pictures. Volume corrected from 578 to 580 cm³ on the site, because 578 counted only one jaw. The resume still says 578 for eight separate parts.
- New blueprint on the Work page, seen from the same angle as the mock he sent. Vehicle on its wheels, even gaps, smooth drop.
- New link preview picture (`public/og.jpg`) and two check scripts.

## 5. What we tried that failed

**He rejected**
- A ring or circle around the arm.
- A bright white page, and the orange and black arm paint.
- Description text over the drawing, and Selected work and About on the front page.

- Three runs on the vehicle page (Real run, Ghost laps, Your turn). He kept only the last one.
- The material chart and the jaw teeth figure on the arm page. He said they were not necessary. The teeth figure stays in the notebook.
- Numbers on the vehicle photo, big number buttons, the speed bars and the 1 to 5 boxes. He wants the descriptions together in one block, with small plain dots.

**Broke or looked wrong**
- Arm bending backward to reach the right side looked deformed. It has to turn its body to face the cursor first.
- Arm winding up a bite while the cursor moved ran 0.30 s behind. It now aims ahead and only chases while the cursor moves.
- Copying the spots from his mock exactly crowded the right side of the mat, because his mock had text on the left.
- An A0 sheet on desktop made the models about 17% too small. Arch E1 fits.
- Hiding each model until its turn to drop froze the page three times, because it reached the graphics card mid fall. Load everything first.
- A fall that ends at full speed, and a spring fall, both moved too far between frames. A smooth S curve over 1.2 s worked, but he then asked for real physics, so `src/scripts/drop.ts` replaced it.
- Cards as wide as the phone screen made Chromium clip the 3D picture behind them. Keep a margin on both sides.
- Clicking only on the exact model missed gaps, like between the index arms. The box around each model counts now.
- Turning every line orange on hover washed out the vehicle. Only the outline changes now.
- On phones the drawing was measured before the words above it existed, so they covered it. Reserve their space first.
- Recording at 30 frames a second made smooth motion look choppy. Record at 60.
- A solid full width strip over the bottom of a 3D picture made Chromium clip the same height off the top. On the egg holder page the strip fades at its edge, which stops it.

## 6. What comes next

**Next step:** swap in his new STL with the rod hole. The Work page shows the newest carrier instead of Rev A (live, he said yes).

**After that**
1. CVT page, in the same look.
2. The 404 page on `Site.astro`. `src/assets/cad/` holds the old pictures, nothing uses them, he can delete it.
3. Reconnect the CMS edit mode, then delete `Base.astro` and the old home parts.

**Rules for pushing:** show him first and ask before every push, preview or `main`. Leave the old GitHub `redesign` branch alone, 3 commits exist only there.

**Still waiting on him**
- Vehicle: did the crane lift the puck on the official run, and what material and thickness is the index?
- Egg holder: rod size, foam, rev letter and date, printed or not, who made the CAD he started from.
- Photos for a Photos tab, first CVT CAD.
- Is the drop smooth on his laptop and phone, and how long does it take to load on cell data?
- This live line on the arm page is in his voice, but he never confirmed it: "The lower arm link carries the weight of everything above it, so it is the biggest part. If I built it again, I would cut material out of it first."
- May the old GitHub `redesign` branch be replaced?
