# Muhammad Ali's engineering portfolio

Personal portfolio of a UMD mechanical engineering student (class of 2029). Its job is to land a
summer 2027 mechanical engineering internship, ideally motorsport or F1. Judge every change by
whether it makes him easier for a recruiter to evaluate.

- Live: https://aliworks-umd.pages.dev (Cloudflare Pages; rebuilds about a minute after a push to `main`)
- Stack: Astro 7, content collections, Decap CMS at `/admin/` (GitHub login), admin to do list at `/admin/dashboard/`
- Work directly on `main` unless told otherwise. Commit and push when a change is done and verified.

## Start of every session

1. `npm install` (the container is fresh)
2. `npm run build` must finish with "Complete!"
3. Graphify (code graph, used per the graphify section below): `uv tool install graphifyy==0.9.129`, then
   `graphify update .` (about 10 seconds, no AI calls; `graphify-out/` is gitignored). Its hooks in
   `.claude/settings.json` skip quietly when it is not installed.
   Ponytail (simplest working change, MIT, github.com/DietrichGebert/ponytail) is enabled as a project plugin in
   `.claude/settings.json`; its webhook stays empty so nothing leaves the machine. `npm run build` also fails if any
   `PLACEHOLDER` text reaches a public page.
4. Ask what is due in the next 48 hours (his standing preference), then get to work.

## Rules (all settled with him; do not relitigate)

1. **Never invent** facts, numbers, results, skills or dates. If text needs a guess, mark it `[check]`
   and ask him before publishing. He corrects drafts line by line ("correct", or a fix).
2. **Site text** is plain, simple wording in his voice: no em dashes, no hyphenated words, and avoid
   colons and semicolons in sentences. (Resumes are exempt.)
3. **Privacy**: no street address or phone number anywhere in the repo or on the site. Strip EXIF/GPS
   from photos and crop out other people before publishing. The repo may be public.
4. **Credit**: the robotic arm follows the CADelics 6 axis robotic arm tutorial; Sierra Stamper made the
   OTV CAD (she approved being named), except the index, which he designed. Keep both.
5. **Placeholders**: write `PLACEHOLDER: ...` for anything waiting on him. `src/lib/hide-placeholders.mjs`
   cuts these from every page at build time; the admin dashboard lists them.
6. **Verify before pushing**: build, then check changed pages with Playwright at 1440 and 390 px wide
   (no console errors, no horizontal scroll, look at screenshots). Chromium is preinstalled.
   `astro preview` tends to exit; serving `dist/` with `python3 -m http.server 4321` is reliable.
   For WebGL (model-viewer) launch Chromium with `--use-gl=swiftshader --enable-unsafe-swiftshader`.
7. **Look**: published theme is Warm Workshop (cream, brown, orange; `src/data/site-theme.json`).
   Every 3D and interactive viewer uses the dark workspace style (`src/styles/workspace.css`).
   He rejected the Raven theme; it exists only as a Studio option.
8. **LinkedIn**: his LinkedIn is connected through the Composio CLI (read: name, headline, photo only). Never post,
   comment or share anything on it. If a post ever seems useful, ask him first and show the exact text; he
   has said he does not want announcements going out.

## Where things live

| What | Where |
|---|---|
| Projects (case study fields: overview, role, contributions, challenges, learned, links, hotspots, hotspotsImage, stages, screens, snippets, charts, gallery) | `src/content/projects/<id>/index.md`, schema in `src/content.config.ts` |
| CAD library, notebook | `src/content/cad/*.md`, `src/content/notebook/*.md` |
| Site data (name, links, resumes, about, education, experience, skills, home sections) | `src/data/*.json`, validated in `src/lib/data.ts` |
| Which viewer a project gets, and its data | `src/lib/viewers.ts` |
| Viewers (assembly, annotated photo, stages, software, data) | `src/components/viewers/` |
| Page pieces | `ProjectHero.astro`, `ProjectExplore.astro`, `CaseStudy.astro`, `ModelViewer.astro`, `AsciiPond.astro` (home cover mosaic) |
| Home page | `src/pages/index.astro` (only the 3D arm, `ArmStage.astro`); projects are on `src/pages/work/index.astro` |
| CMS fields | `public/admin/config.yml` (add a field here and in the schema) |
| 3D models | `public/models/*.glb`; arm part positions `src/data/model-parts/robotic-arm-assembly.json` |
| Photos, resumes | `public/uploads/`, `public/files/` (after adding a JPG, run `python3 tools/images/make-webp.py`; `src/lib/responsive.ts` serves the WebP copies) |
| Moving figures (Anatomy kit, MIT) | builds in `tools/anatomy/figures/*.mjs` write `src/figures/<name>.html`; placed by `figures: [name]` on a project or notebook entry; `IsoFigure.astro` embeds them |
| Arm joints for Pose and Build log | `src/data/model-joints/robotic-arm-assembly.json`, made by `tools/arm-joints/` (see its README) |

## Model tools (`tools/`)

Uncolored sources are in `tools/source/` (the original SolidWorks export, the assembly, each part,
both egg holders). Always paint from these, never from `public/models/`.

- `node tools/build-assembly.cjs` rebuilds the assembly and the part positions file from the export.
- `node tools/paint-arm.mjs <in> <out> [PartName]` paints the arm face by face (`tools/arm-faces.mjs`
  splits each mesh into its CAD faces so colors follow real edges). Colors are `FIN`, rules are `RECIPE`.
  Part files need the part name: `grip`, `Gripper Actuator`, `Wrist Modul`, `Rotary Yoke Joint`,
  `Shoulder Drive Unit`, `Upper Arm Link`, `Lower Arm Link`, `Base`.
  Materials are named `<part>|<finish>`; the assembly viewer selects by the part before the `|`.
  Do not let dedup merge materials (it breaks part selection).
- `node tools/paint-eggs.mjs <in> <out> quail|robin|chicken`, then `node tools/jpeg-textures.mjs <files>`.
- Arm pictures: `node tools/render-parts.cjs [outDir]` (steps at its top) draws them from the live 3D code, already cropped, into
  `src/content/projects/robotic-arm/`. It also draws the vehicle's picture for the CAD library. `public/og.jpg` is a picture of the front page.
- `tools/stl2glb.py` converts a SolidWorks STL to GLB.
- Resume: `tools/resume/make_resume.py [web]` + `pdf.cjs`. The web copy (no phone) goes to
  `public/files/muhammad-ali-resume-mechanical.pdf`. Pass the phone only via the `PHONE` env var.

## Current state (update this when things change)

- MA-001 Autonomous Over Terrain Vehicle: complete, on its own page in the new look. 3D model, three real clips, photos with 7 callouts, motor check, and the
  "Steering by speed" figure (front wheel drive, two driven ShareGoo wheels, two free mecanum wheels at the back; facts from the
  Team Builders MS9 report and mission code).
- MA-002 CVT Case Redesign: research stage, no images yet, not featured on home. Has the "How a CVT changes ratio" principle figure.
- MA-003 Egg Payload Holder: on its own page in the new look (live since Dec 24 2026). Four versions in muted egg colors
  (he wants relaxed, not vibrant): Rev A lightweight (quail), Rev B full (robin), Rev C tall cage (chicken, 166.4 mm tall, 61.4 cm³), and the newest
  ("Egg Holder5", chicken, same height, 139.4 cm³, no rev letter from him yet). He first said 4 eggs, foam, 4 more eggs = 8 in a carrier, then asked for the most that fit with foam between the layers = 12 in a carrier, 24 in two. The rod hole
  is missing in his CAD. `tools/source/egg-5.glb` has that hole added by me at Rev C's 12.7 mm. When he sends the fixed STL, replace it: `tools/stl2glb.py`, `paint-eggs.mjs ... chicken`, `jpeg-textures.mjs`.
- MA-004 Desktop Robotic Arm: clickable 3D assembly (parts list, explode, isolate, Pose with joint limits from the CAD,
  Build log replay), industrial orange colorway, every part described (the teeth pressure figure is only in the notebook). Home cover is the arm render.
- Home has an At a glance section for recruiters; SEO, link previews, sitemap and robots.txt are done.
- Both resumes are on the site (mechanical is primary).

## Open threads (carry into new sessions)

- Redesign status (Dec 24 2026): lives on branch `claude/elegant-clarke-cixaha`, preview https://claude-elegant-clarke-cixaha.aliworks-umd.pages.dev.
  Everything on it so far is on `main` (Dec 24 2026). Show him and ask before every new push, and merge to `main` only when he says so.
  Leave the old GitHub `redesign` branch alone (3 commits exist only there). Done on the new `Site.astro` layout, approved and live: front page, Work with the blueprint, About, the robotic arm project page.
  Look he picked: warm gray page (white was too bright, he tried light blue on Dec 24 2026 and kept the gray), the arm in one orange gradient (light gripper, dark base), and the scroll section
  as a real blueprint (blue sheet, grid, zones, title block, scale bar). Titles in Big Shoulders Display 800 (his pick, it was Cooper Hewitt before). It is narrow, so small text in it uses `--t-label`. The drawings paint it by name in `arm-bench.ts`, `work-mat.ts` and `part.ts`. Tokens are in `src/styles/site.css`.
  Words, page by page (started Dec 24 2026): he says each text in his own words, it goes in close to how he said it, he approves each page. Order: front page, About, vehicle, arm, egg holder, CAD library, Notebook, Toolbox, CVT.
  Front page text is one sentence plus the internship line. He took off what he is working on now, the See my work button and the top bar (front page only, every other page keeps it), do not bring them back. Work and About are in the links at the bottom of the front page instead. For the arm page he said some of the parts are 3D printed and he is learning the electronics and code, so "Not built or motorized yet" there is out of date.
  Front page layout (his picks, Dec 26 2026): everything but the arm is pixel art. His name on one line across the top, his words on the left, the arm in the middle, the menu on the right as four small diamonds on a big one. Phone: name, then the arm with the
  four diamonds in a column on its right, then the words, all on one screen. The pixel drawings are code in `src/lib/pixels.ts` (no picture files, a new letter in his name or on a button has to be drawn there first). Keep whole pixel dots (`--dot`, `--d`, `--step` in `ArmStage.astro`).
  The arm stays smooth, in pixels it turned to mush. Before this his name was on two lines with the words on the right. He tried 3D block letters and took them off. When the cursor is too far to bite, the gripper comes apart and the jaws fly out
  to it (`reachable`, `APART`, `tether` in `arm-stage.ts`).
  The front page opens on the blueprint (his ask, Dec 24 2026, it used to be a scroll section, do not bring that back): the parts lie in a row, build the arm, and the sheet slides off his name. `OPENING` is 1.8 s, he agreed to under two.
  Drag the arm until it faces away and it looks to one side, turns half back, looks again, tries the other side with its gripper tipped, then turns back (`LOST`, `search` in `arm-stage.ts`, he asked for a smidge more confused on Dec 26 2026). He had a cartoon version with question marks, stretching and eating, and turned it down: subtle and realistic, nothing cartoony.
  A click on a button (his pick, Dec 26 2026, `TRIP`, `LAND`, `INKED`, `FORMED`, `serve` in `arm-stage.ts`, 1.8 s like the opening (his ask, Dec 29 2026, it was 3.3 s, `RUSH`), a second click skips it, reduced motion opens right away): its picture floats onto a blueprint in one curve, turns into lines,
  and the vehicle unfolds out of those same lines (`src/scripts/form.ts`, `dress` in `arm-model.ts`), and it leaves under its own power (`src/scripts/moves.ts`): the car does a burnout and leaves rubber, the drone lifts off and pitches forward, the jet's engines light, the rocket launches off its smoke. The vehicles stand straight like the views of a real drawing (his ask, `drawn` in `toys.ts`): car and drone from the side, jet from above, rocket upright. It all stays white blueprint lines to the end, smoke and fire in the same white (his ask, he turned down a version that got its colors).
  The blueprint stays until the vehicle is off the screen (his ask), only then it slides away. He found the first version too jumpy: nothing may pop up, every step starts before the last one ends. Effects have to look real, nothing cartoony.
  Work: the gear is the back wheel and a Red Bull RB20 (2024) grows out of it. CAD: the pencil draws an FPV racing drone. Resume: the page folds into a paper plane that opens into an SR71. About: the badge flips to a mission patch and the little rocket on it turns into NASA's SLS.
  The vehicles are built in code in `src/scripts/toys.ts`, not his CAD, no logos. The SR71 is measured from the Air Force's public domain three view drawing, the SLS from its published sizes and a launch photo, the car and the drone from photos (he picked them from photo boards).
  They used to float around the arm as the buttons, now they only show after a click, which also made the page a third lighter. Without 3D the buttons are plain links. Check with `node tools/check-front-page.cjs`.
  It plays every time the page opens (he tried once per visit first), a click, key or scroll skips it, and it gives up after 2.5 s on a slow connection. Never use `VSMShadowMap` for the shadow on the page: his graphics card showed a woven pattern this container does not (`shadow.bias` 0.0004 brings it back here). The CADelics credit is on the sheet and at the bottom of the front page.
  Front page is only the arm: Selected work and About live in their own tabs, no description text over the drawing. 3D scene:
  `src/components/ArmStage.astro` and `src/scripts/arm-stage.ts` (the arm hunts the cursor like a crocodile, his idea: lurk, coil, strike, death roll or miss, see `MOODS`; springs, the base part never moves, the arm turns its body to face the cursor first so the right side mirrors the left, it stops the moment the cursor touches a part, and it must stay right on a moving cursor, he hates it trailing behind (`LEAD`, about 0.07 s),
  anything that moves per frame uses transforms only, no garbage, resize only right before a draw). No ring or circle around the arm, he hates it.
  His references: animejs.com engine, rikoutaku.work, Badge Factory (project pages: parts assemble step by step), ishirgupta.com
  (more pictures, fewer words), daoho.dev (calm first screen), jatin4224.info (clear tabs, © footer), teki.gg (leads the design).
  Robotic arm page (`src/pages/work/robotic-arm.astro`, `ArmBench.astro`, `src/scripts/arm-bench.ts`): the parts lie on a blueprint and the arm
  builds itself (his ask, it used to need scrolling, do not bring that back). Clicking a part stops there and shows its line (`step` in the content file), the bar at the bottom is the material used so far, one scroll down sliders move the arm inside the CAD
  limits. Pictures first, long notes closed. He had the material chart and the jaw teeth figure removed, do not bring them back. `src/scripts/arm-model.ts` loads and paints the arm for both pages.
  Work page (`WorkMat.astro`, `src/scripts/work-mat.ts`, his idea): the featured projects stand on one giant blueprint at their real size, seen from the
  same angle as the mock he sent (measured from it, keep `pol`), spread with even gaps inside the frame (he asked), and clicking one flies the camera to it like a drone.
  They fall for real (his ask): `src/scripts/drop.ts` works out gravity, a crooked landing, bounce and friction before anything moves, then plays it back. `LET_GO` in `work-mat.ts`
  sets how crooked and how bouncy each project is. Check it with `node tools/check-drop.mjs`. He had the credit line taken off the sheet, the credit stays on the project card and page. He also had the picture strips and On the bench now removed, so the Work page is only the blueprint. The CVT is not on it until it is featured. Send models to the graphics card before anything moves, a part that first shows mid animation freezes it.
  A new project needs a spot in both sheets. Cards on phones must not span the full width, Chromium then clips the canvas behind them.
  `src/scripts/blueprint.ts` is the sheet and camera both pages share.
  Vehicle page (`src/pages/work/enes100-otv.astro`, `DriveStage.astro`, `src/scripts/drive.ts`): same format as the arm page (his ask). One animation, laid out like his real run in the clip
  (pylon left, start box right, starts turned away, turns, drives left, holds the pylon). Then it stands still and a drag turns it around. A tap on the sheet moves the pylon (`src/scripts/steer.ts`, simplified, not the mission code).
  He had Real run and Ghost laps removed, do not bring them back. Same for photo numbers, speed bars and the 1 to 5 print boxes: descriptions sit together, dots stay small and plain. He fixed the drift himself, so it says "I". 46.5 cm/s is 6 tiles in 4 s from another video, the course clip is only about 0.23 m/s, so never put 46.5 on it.
  Check with `node tools/check-steer.mjs` and `node tools/check-otv-page.cjs`. `public/models/otv.glb` is split so the wheels turn, run `tools/split-otv.cjs` on any new export.
  The live host ignores range requests and iPhones need them for video, so clips are fetched whole (`src/scripts/clip.ts`). Use it for every new clip.
  Check the others with `node tools/check-arm-page.cjs` and `node tools/check-work-page.cjs`. `src/styles/site.css` turns the moving figures into blueprints on new pages.
  Egg holder page (`src/pages/work/egg-holder.astro`, `LoadStage.astro`, `src/scripts/load.ts`): his idea, the carrier loads itself. Three layers of four with foam on each (`LAYERS`), the most that fit: `python3 tools/egg-layers.py` works out the heights. A loose pile of 30 without foam also fits, he does not want that.
  Everything is a function of the time `t`. The front wall goes see through
  (`seeIn`), because a normal wall hides the eggs. Eggs are set down gently, not dropped. A large egg (57 x 44 mm) only clears the bottom ring blunt end down. Foam, eggs, rod and rod hole are drawn to fit and the page says so.
  Check with `node tools/check-egg-page.cjs`, redraw its pictures with `node tools/render-eggs.cjs`. The Work page shows the last model in the project's `models` list, so add the newest version at the end.
  CAD library (`src/pages/cad/`, `CadTile.astro`, `PartStage.astro`, `src/scripts/part.ts`, he asked for it to match the site): every part on its own small blueprint, grouped by project. On its page the part falls onto
  its own drawing with two real dimensions measured from the model, then a drag turns it. A part of the arm is taken out of the whole arm (`only` in `loadArm`), so it keeps its color. `modelOrientation` in a CAD entry lays a part
  flat, give one to any part that would tip over. The pictures are the ones in the project folders. Check with `node tools/check-cad-page.cjs`, it also compares every drawing with the size in the content file.
  `src/assets/cad/` is not used by anything anymore, he can delete it.
  Notebook and Toolbox (`src/pages/notebook/`, `src/pages/toolbox.astro`, `Sheet.astro` is the small blueprint they share with the CAD library): each note can have a picture (`cover`), a note's moving drawing sits beside its words,
  dates show the month only because some days are approximate. A tool with a project picture shows it, the rest are short lists. Write dollars as `\$` in entries, `$...$` is math. Check with `node tools/check-notes-page.cjs`.
  After changing a markdown plugin build with `npx astro build --force`, Astro keeps the old rendered text.
  Next: CVT page in the same pattern (it still uses `[slug].astro`) and the 404 page, wire the CMS edit mode (the edit buttons only work on the old layout), then delete `Base.astro` with the old home parts (AsciiPond, ProfileCard, hero fields in `home.json`).
- Portfolio PDF for applications (first used for Figure AI): `public/files/muhammad-ali-portfolio.pdf`, unlinked on the site.
  Rebuild: `python3 tools/portfolio-pdf/prep.py`, then `node tools/portfolio-pdf/build.cjs` (warns if a page overflows).
  He still has to confirm: contact email ali.mcrofton@gmail.com, "four years as an assistant mechanic, about 20 vehicles a week",
  and the egg holder date order (Rev C Nov 19 vs Rev A/B Nov 24).
- LinkedIn rebuild, 10 steps, middle ground (only what is needed): 1 to 3 done, 4 About and top skills in progress
  (the OTV drift fix is "I", he confirmed; needs his "done" and whether he is still Dunkin' shift manager), then
  5 Featured, 6 Experience (Terps Racing, Terps Rockets, Sunoco mechanic, Dunkin', Reddix), 7 Education (courses and clubs line),
  8 Projects (OTV, egg, arm), 9 Skills tied to real work, 10 Certifications (Excel and Tableau, Global Career Accelerator).
- Terps Rockets subteams are Liquids and air brakes, two subteams (he confirmed Dec 28 2026, the resume still says only Liquids). Facts still to confirm for LinkedIn and resume: University Senate
  start date, OTV end month.
- Graphify and Ponytail setup script on the "portfolio" environment is unproven until a fresh session; check both load. For his
  other projects he must paste the same script into the Default environment himself (a session can only edit its own).
- Front end redesign (asked Dec 2026, to be done in its own session): he wants the whole front end redone, home page and
  every design aspect, consistent and not "vibe coded". This overrides rule 7's look for that work only; rules 1 to 6 and 8,
  the credits, the content and the 3D viewers' function stay. Work on a `redesign` branch, not `main`, so the live site stays
  intact while he applies (Cloudflare Pages builds a preview URL for the branch). Start by agreeing one design system
  (type, color, spacing, components) with him before changing pages; merge to `main` only when he approves the preview.
- Physics 2: induction is on the final; he asked to skip quizzes while studying, offer drills only if he asks.

## Waiting on him

- OTV: did the crane lift the puck on the official run, and what material and thickness is the index? From the report: the red arms are the Index, which he designed and laser cut
  (Sierra made the rest of the OTV CAD); the yellow piece is the 3D printed Index Connection Piece, the battery is a 12 V Kastar NiMH pack.
- Egg holder: rod size, foam thickness and what keeps the top four eggs from sliding, rev letter and date of the newest one, is it printed, who made the CAD he started from,
  print weights and drop test results, which version flies, the new STL with the rod hole.
- CVT: first CAD and the latch decision.
- Arm: what drives the shoulder joint.
- ENME202 MATLAB and Python work on GitHub, then show it with the software viewer.
- Maybe: a Data Analysis project from his UNIV305 Tableau work; a more detailed OTV assembly he remodels himself.

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

Rules:
- When graphify-out/graph.json exists, use the graph before your first grep, search or source-file read for a codebase question, and put this rule in every subagent prompt that explores code. For a precise structural lookup, run a terse `file:line` command — `graphify def NAME`, `graphify callers NAME` / `graphify callees NAME` (add `--depth 3` for callers of callers), `graphify chain FROM TO`, `graphify importers FILE`, `graphify tests NAME`, or `graphify outline FILE`; `callers` already cross-checks with rg, so do not grep again to confirm. Use `graphify query "<question>"` for a broad question about how a feature spans files. Read raw files only for the lines these commands point to. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. When the answer is under a Markdown heading, `graphify section "<heading>"` prints that section's text, so the .md need not be opened. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).
- A committed graphify-out/graph.json is rewritten whole on every build, so a large diff to it in a pull request is expected. Do not flag it as churn or suggest skipping the graph rebuild or its hooks.
