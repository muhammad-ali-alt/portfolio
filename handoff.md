# Handoff, Dec 27 2026

Read `CLAUDE.md` first, it has the standing rules. This file only says where the work stopped. Everything here was confirmed in the last session unless it is marked as a guess or not checked.

## 1. Goal

Redo the whole front end of the portfolio so it is consistent, interactive and has few words, and helps him land a summer 2027 mechanical engineering internship, ideally motorsport or F1. Now we are rewriting the words page by page: he talks, his words go in, he approves each page.

## 2. Where we are right now

Live: https://aliworks-umd.pages.dev. All site work is on `main` at `dccd2e2`.

**Working and live, he approved each one**
- Front page: pixel name on one line, his words left, the 3D arm in the middle, four pixel buttons right. A click draws a vehicle in white blueprint lines, it leaves (burnout, liftoff, engines, launch), then the page opens after 3.3 s. A second click skips it. On the live site all four buttons opened the right page at 1280 and 390 wide with no errors.
- Work, robotic arm, vehicle, egg holder, CAD library, Notebook, Toolbox and About are all in the new look.

**Not working or not done**
- The CVT page and the 404 page still use the old layout (`Base.astro`).
- Only the front page has his own words so far. About is next.
- The arm page still says "Not built or motorized yet". That is out of date: he said some parts are 3D printed and he is learning the electronics and code.
- The data resume PDF still has the word track. Only the PDF is here, he has to send the original.
- Smoothness was never tested on his real laptop or phone, the test machine has no graphics card. Guess: the smoke in the burnout and the launch is the heaviest part.
- The CMS edit buttons only work on the old layout (from `CLAUDE.md`, not checked again).

## 3. Files we're working in

| File | What it does |
|---|---|
| `src/components/ArmStage.astro` | Front page: name, words, buttons, blueprint sheet and their styles |
| `src/scripts/arm-stage.ts` | Front page 3D: the opening, the arm hunting the cursor, the confused look (`LOST`), and the click trip (`TRIP`, `LAND`, `INKED`, `FORMED`, `serve`) |
| `src/scripts/moves.ts` | How each vehicle leaves: burnout, liftoff, afterburners, launch, with the smoke and fire. Timing is `WAKE`, `LEAVE`, `GONE` |
| `src/scripts/toys.ts` | The four vehicles built in code (RB20, FPV drone, SR71, SLS) and the angle they are drawn at (`drawn`) |
| `src/scripts/form.ts` | Makes a vehicle unfold out of the button's picture |
| `src/scripts/arm-model.ts` | Loads, paints and outlines 3D models for every scene |
| `src/lib/pixels.ts` | The pixel letters, icons and buttons, drawn in code |
| `src/pages/about.astro`, `src/data/about.json`, `src/data/experience.json` | About page and its words. This is the next job |
| `src/data/home.json`, `src/data/site.json` | Front page words, name and links |
| `src/content/projects/<id>/index.md` | Words, numbers and pictures of each project |
| `src/pages/work/*.astro` | Work, arm, vehicle and egg holder pages. `[slug].astro` is the old look, only the CVT uses it |
| `src/components/WorkMat.astro`, `src/scripts/work-mat.ts`, `src/scripts/drop.ts` | Work page blueprint and the real falling physics |
| `src/components/ArmBench.astro`, `src/scripts/arm-bench.ts` | Arm page: builds itself, then sliders |
| `src/components/DriveStage.astro`, `src/scripts/drive.ts`, `src/scripts/steer.ts` | Vehicle page: one run, then a drag turns it |
| `src/components/LoadStage.astro`, `src/scripts/load.ts`, `tools/egg-layers.py` | Egg holder page: the carrier loads 24 eggs, and the math for the layers |
| `src/components/PartStage.astro`, `src/scripts/part.ts`, `src/components/Sheet.astro` | CAD library parts and the small blueprint that Notebook and Toolbox share |
| `src/layouts/Site.astro`, `src/styles/site.css` | Layout, colors, type and spacing of the new look |
| `src/layouts/Base.astro`, `src/pages/404.astro` | Old layout, and the 404 page that still uses it |
| `tools/check-*.cjs`, `tools/check-*.mjs` | One check per page, prints ok or FAIL. Build first, then serve `dist` on port 4321 |

## 4. What changed

- Work page: real falling physics, only the blueprint is left, newest egg carrier on it.
- Arm page builds itself with no scrolling. Vehicle page has one run laid out like his real one.
- New egg holder page (24 eggs with foam), CAD library, Notebook and Toolbox in the new look.
- Titles in Big Shoulders. He tried a light blue page and kept the warm gray.
- Front page rebuilt: his own words, no top bar, opening plays every time, more confused arm, pixel name and buttons, vehicle drive offs.
- Took the word track off About and the mechanical resume. Terps Rockets subteam confirmed as Liquids.

## 5. What we tried that failed

**He turned these down, do not bring them back**
- Front page: what he is working on now, the See my work button, the top bar, his name on two lines, 3D block letters, the opening only once per visit.
- Cartoony arm (question marks, stretching, eating the buttons). He wants subtle and realistic.
- 3D vehicles floating around the arm as the buttons. He wanted 2D buttons that match the words.
- Trip versions: pictures that pop up (too jumpy), the blueprint leaving before the vehicle is gone, vehicles in full color with orange fire (he wants white lines to the end), vehicles drawn at an angle (he wants them straight).
- Work page: the credit line on the sheet, the picture strips, On the bench now.
- Arm page: the material chart and the jaw teeth figure.
- Vehicle page: three runs, numbers on photos, big buttons, speed bars, the 1 to 5 boxes.
- Egg holder: a loose pile of 30 eggs without foam.

**Broke or looked wrong**
- `VSMShadowMap` drew a woven pattern behind the arm on his graphics card. The test machine does not show it.
- The arm in pixels turned to mush, so it stays smooth.
- Letting loose pieces of line fly into place looked messy. Whole shapes unfold instead.
- The camera stood to the side of the sheet, so straight vehicles still looked twisted. `slide` in `arm-stage.ts` puts it right in front.
- Separate puffs for the jet's trail looked like a row of dots, and dust under the drone looked like cotton balls. The jet has one long trail now, the drone has none.
- `check-front-page.cjs` turns drawing off to be fast, so a test that looks at the picture must turn on `paint` first.

Older lessons, from before this session: `git show a3b73a8:handoff.md`, section 5.

## 6. What comes next

**Next step:** the words of the About page. Ask him this and turn his spoken answer into the text: "If a recruiter asked you in person why you got into engineering, what would you say?" My suggestion was to open with the story that is already further down the page: taking toys apart, and his dad was a mechanical engineer. He has not answered yet.

**After that**
1. Words of the vehicle page, then the arm page (fix the out of date line, ask which parts are printed and what electronics he uses), then egg holder, CAD library, Notebook, Toolbox, CVT.
2. CVT page and 404 page in the new look, then delete `Base.astro`.
3. Swap in his new egg holder STL with the rod hole when he sends it.

**Rules for pushing:** show him first and ask before every push. Leave the old GitHub `redesign` branch alone.

**Waiting on him**
- Is the front page smooth on his laptop and phone, mostly the burnout?
- Is he in the major yet? Then take "Get into the mechanical engineering major" off About.
- About page: is "air brakes" right next to Liquids?
- Vehicle: did the crane lift the puck on the official run, and what material and thickness is the index?
- Egg holder: rod size, foam, rev letter and date, printed or not, who made the CAD he started from.
- Offered, not answered: finding three real summer 2027 internships, motorsport first.
