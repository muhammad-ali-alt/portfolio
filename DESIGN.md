---
name: Ali Works
description: A workshop service manual for one engineer's projects.
colors:
  steel: "#cbd8df"
  plate: "#e6edf1"
  ink: "#0f2230"
  quiet: "#3d5362"
  blue: "#0b4da2"
  blue-pressed: "#083b7e"
  bay: "#10181f"
  sky: "#9cc3ea"
  white: "#ffffff"
typography:
  cover:
    fontFamily: "Ali Works Title, sans-serif"
    fontSize: "clamp(4.4rem, 12vw, 11.5rem)"
    fontWeight: 400
    lineHeight: 0.9
  page:
    fontFamily: "Ali Works Title, sans-serif"
    fontSize: "clamp(3.4rem, 7.4vw, 6.75rem)"
    fontWeight: 400
    lineHeight: 0.9
  section:
    fontFamily: "Ali Works Title, sans-serif"
    fontSize: "clamp(2.6rem, 4.4vw, 3.75rem)"
    fontWeight: 400
    lineHeight: 0.9
  item:
    fontFamily: "Ali Works Title, sans-serif"
    fontSize: "clamp(2rem, 2.8vw, 2.5rem)"
    fontWeight: 400
    lineHeight: 0.9
  lead:
    fontFamily: "Work Sans, system-ui, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 400
    lineHeight: 1.45
  body:
    fontFamily: "Work Sans, system-ui, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 400
    lineHeight: 1.55
  small:
    fontFamily: "Work Sans, system-ui, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.35
rounded:
  base: "4px"
spacing:
  s1: "8px"
  s2: "16px"
  s3: "24px"
  s4: "48px"
  s5: "96px"
components:
  button-primary:
    backgroundColor: "{colors.blue}"
    textColor: "{colors.white}"
    rounded: "{rounded.base}"
    padding: "0 24px"
    height: "48px"
  button-primary-hover:
    backgroundColor: "{colors.blue-pressed}"
  button-plain:
    textColor: "{colors.ink}"
    rounded: "{rounded.base}"
    padding: "0 24px"
    height: "48px"
  button-plain-hover:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.white}"
  tab:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.white}"
    width: "56px"
  tab-current:
    backgroundColor: "{colors.blue}"
  picture:
    backgroundColor: "{colors.plate}"
    rounded: "{rounded.base}"
  viewer:
    backgroundColor: "{colors.bay}"
    textColor: "{colors.plate}"
    rounded: "{rounded.base}"
  viewer-button-on:
    backgroundColor: "{colors.sky}"
    textColor: "{colors.ink}"
    height: "44px"
---

<!-- Agreed direction, not built yet. The live site still uses src/styles/global.css. -->

# Design System: Ali Works

## Overview

**Creative North Star: "The Service Manual"**

The site reads like a good workshop manual: a part, its name, its size, what went wrong and what fixed it. A recruiter should see real hardware in the first screen and the result of a project within a few seconds. Titles are loud, everything under them is calm.

**Key Characteristics:**
- The model or photo is the picture. There is no decoration around it.
- One page color, one button color, two fonts.
- Parts have names and sizes beside them, joined by a thin line.
- Tables and short rows carry the facts.

## Colors

Cool workshop blues and greys, so the parts are the warmest thing on the page.

### Primary
- **Blue**: the main button, the current page in the menu, focus rings and selected text.

### Neutral
- **Steel**: the background of every page.
- **Plate**: the panel behind a picture.
- **Ink**: text, strong rules, the menu and the footer.
- **Quiet**: captions and small notes. Never for a fact a recruiter needs.
- **Bay**: 3D and interactive viewers only.
- **Sky**: inside viewers only, for what is switched on and for focus rings on dark.

Thin rules are ink at 25% (`rgb(15 34 48 / .25)`), or plate at 20% inside a viewer, so they fit any background.

### Named Rules
**The Orange Rule.** Orange is never a site color. It comes only from the parts themselves.

**The Contrast Rule.** Text is at least 4.5 to 1 against what it sits on. Quiet on steel is the lowest pair, at 5.5.

## Typography

**Display Font:** Ali Works Title, which is League Gothic with small capitals in place of lowercase (`src/assets/fonts/ali-works-title.woff2`, made by `tools/title-font/make_font.py`)
**Body Font:** Work Sans, 400 and 600

**Character:** A pit board over a plain spec sheet.

### Hierarchy
- **Cover**: his name on the home page. Once on the whole site. 4rem on phones.
- **Page**: the title of every other page. Once per page.
- **Section**: headings within a page.
- **Item**: project, part and note names in a list.
- **Lead**: the first paragraph. 1.125rem on phones.
- **Body**: everything else, at most 70 characters wide.
- **Small**: sizes, captions and credits. Nothing goes below it.

### Named Rules
**The Seven Sizes Rule.** Every piece of text uses one of these seven. If something seems to need an eighth, change the layout.

**The Normal Writing Rule.** Type titles as normal words. The font makes the small capitals, so search engines and screen readers get plain text. Never add uppercase in CSS.

**The Numbers Rule.** Numbers in tables are Work Sans with tabular figures, lined up on the right, with the unit in the heading.

## Layout

Content is at most 1320px wide with 40px sides, 20px on phones. Spacing comes from the five steps only: 8, 16, 24, 48 and 96. On phones 48 becomes 32 and 96 becomes 64. The layout changes once, at 760px, where columns stack.

The first screen of a project page has to show its title, its result and part of the model. Full height sections use `dvh`.

## Elevation & Depth

Flat. No shadows on panels, buttons or text. Depth comes from the models. Inside a viewer a lighter surface means it sits higher.

## Shapes

Square with a slight corner (4px) on buttons, pictures and viewers. Rules are 2px ink above a project or under a table heading, and thin between rows. A corner inside another corner is the outer radius minus the padding, and never below 0.

## Components

### Bench
The home page opens on his real modeled projects standing on one floor, all in the same scale, each one a link. The name sits under the part with one short result. Pointing at a part lifts it and turns it a little. A project joins the bench when it has a model. If 3D does not load, the names stay as plain links.

### Navigation
A fixed ink strip on the right edge with five upright tabs. The current page is blue. On phones it is a bar along the bottom, 56px tall.

### Buttons
48px tall. One blue button per screen, everything beside it is outlined. Focus is a 3px blue ring, 3px away, or sky on dark.

### Project row
Picture on the left, name and three facts on the right: What, How, Result. Result starts with **Tested.** or **Not yet tested.** Credits sit under the facts in small text. A project with no picture gets no empty panel.

### Project facts
Status, dates, role, tools and context at the top of a project page, before any story.

### Video
Real footage beats a render, so when a project has a clip it takes the picture slot in the project row. Clips are silent, loop, run 5 to 15 seconds and stay under about 2 MB. They load and play only on screen, always with a Pause button, a still picture for loading and a caption saying what is happening. With reduced motion on they wait for Play. Crop out other people's faces and remove the sound before publishing.

### Problem table
Problem, What I found, What I did. On phones each row stacks and says Found and Did.

### Part label
Name in bold, size under it, and a thin ink line ending in a dot on the part. On phones the size is hidden.

### Viewer
All 3D and interactive viewers share one bay frame: name on the left, buttons on the right, 44px tall. They keep every function they have now.

### Motion
anime.js runs all motion, with three.js for models. There are three moves:
- **Take apart**: scrolling pulls a model into its parts and draws the label lines. Once per project page, only for real assemblies, never on the home page.
- **Push**: pressing a part swings it and it settles.
- **Wipe**: dragging changes one version into another. Only for real pairs. It is a range input, so arrow keys work.

With reduced motion on, models show already apart with every label, and nothing moves. If WebGL fails, a still picture takes its place. Keep three on 0.183 while `@google/model-viewer` needs it. anime.js reports an update before the parts have moved, so draw on the next animation frame.

## Do's and Don'ts

### Do:
- **Do** show hardware in the first screen of every project.
- **Do** keep both credits, CADelics for the arm and Sierra Stamper for the OTV CAD except the index.
- **Do** check every page at 1440 and 390 wide.

### Don't:
- **Don't** put small labels above headings, or number sections that are not steps.
- **Don't** use a monospace font for anything except code.
- **Don't** use gradients, glows, textures, background grids or cursor effects.
- **Don't** add a loading screen or change how scrolling feels.
- **Don't** give one page its own colors, sizes or fonts.
