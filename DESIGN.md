---
name: Ali Works
description: One engineer's projects as real parts that move.
colors:
  ground: "#161514"
  panel: "#211f1e"
  raised: "#2d2b29"
  text: "#f6f4f2"
  soft: "#b3aca6"
  bone: "#dfdad4"
  bone-text: "#2b2724"
  go: "#ffe22a"
  red: "#ff4b4b"
typography:
  cover: { fontFamily: "Ali Works Title, sans-serif", fontSize: "clamp(4.5rem, min(8.6vw, 14.5dvh), 8.5rem)", fontWeight: 400, lineHeight: 0.84 }
  section: { fontFamily: "Ali Works Title, sans-serif", fontSize: "clamp(3rem, 5vw, 4.75rem)", fontWeight: 400, lineHeight: 0.9 }
  item: { fontFamily: "Ali Works Title, sans-serif", fontSize: "2rem", fontWeight: 400, lineHeight: 0.9 }
  lead: { fontFamily: "Work Sans, system-ui, sans-serif", fontSize: "1.25rem", fontWeight: 400, lineHeight: 1.45 }
  body: { fontFamily: "Work Sans, system-ui, sans-serif", fontSize: "1.0625rem", fontWeight: 400, lineHeight: 1.5 }
  small: { fontFamily: "Work Sans, system-ui, sans-serif", fontSize: "0.9375rem", fontWeight: 400, lineHeight: 1.35 }
  code: { fontFamily: "JetBrains Mono, monospace", fontSize: "0.8125rem", fontWeight: 400, lineHeight: 1.4 }
rounded:
  base: "4px"
  card: "8px"
spacing: { s1: "8px", s2: "16px", s3: "24px", s4: "48px", s5: "96px" }
---

<!-- Built on the home page (src/styles/site.css, src/layouts/Site.astro, src/scripts/home.ts).
     The other pages still use src/styles/global.css until their turn. -->

# Design System: Ali Works

## Overview

**Creative North Star: "The Running Machine"**

He asked for the site to be as close as possible to animejs.com, and for its animations above all (Dec 23 2026). That replaced the steel blue service manual look. What we take is the way it moves and is staged. What fills it is his: his CAD, his joint limits, his build log, his video.

- One 3D stage is pinned behind the page and scrolling runs it like a timeline.
- Every movement shows something true about a part. The arm turns about the pivots found in its CAD. It goes back together in the order it was modeled.
- Words stay plain and still long enough to read. A recruiter finds the result of a project without waiting for anything.

## Colors

Warm near black, off white text, one yellow button. `bone` is the light sheet used inside the CAD window and behind the egg holder versions.

- **Go** (yellow): the one main button on a screen, focus rings, and the part being talked about.
- **Red**: the playhead, the ruler marker and the cover ticks. Never for text.
- **Project colors**: each featured project gets one, in order: `#4d9cff`, `#ffa828`, `#26f2d5`, `#ff7d36`, `#8dff55`, `#a98bff`. It colors that project's title, arc, ticks and wireframe, and nothing else.
- Thin rules are text at 16%. Text is at least 4.5 to 1 against what it sits on.

## Typography

- **Ali Works Title** for titles only: League Gothic with small capitals in place of lowercase (`tools/title-font/make_font.py`). Type titles as normal words, never add uppercase in CSS.
- **Work Sans** 400 and 600 for everything people read.
- **JetBrains Mono** for buttons, the menu, part labels and measured values. Not for sentences.

Only the seven sizes above. On phones, part labels and build dates may drop to 0.75rem inside the 3D window.

## Layout

Sides are 64px, 20px on phones. Spacing uses the five steps only (on phones 48 becomes 32 and 96 becomes 64). The layout changes at 760px. The ring always keeps 20px clear of the columns beside it. On phones the ring is pinned to the top half and the words scroll under it.

## Motion

anime.js runs all of it, three.js draws the models. Shared rules first:

- **Scroll scrubs, and glides.** Scenes are tied to the scroll position and ease after it. Never take over scrolling itself.
- **Something is always alive.** While a ring is on screen, a wave runs around its ticks and the model sways or works its joints. It all stops when the ring is off screen or the tab is hidden.
- **Nothing pops.** Models start as lines and fill from the base up. Dots burst from the center while one project hands over to the next. Labels scramble in.
- **Words are never trapped.** Titles rise letter by letter once, and blocks follow. Jumping down the page shows everything above.

The scenes on the home page:

1. **Cover**: the arm draws itself in the ring, then picks something up and puts it down.
2. **Build**: the arm comes apart in a CAD window, label lines draw, and each part returns along the real build log. A label leaves when its part is back.
3. **Projects**: one ring, one arc per featured project. The arc fills as you read.
4. **Versions**: the egg holders at one scale, from lines to finished, as the material bars grow.

**Push**: press or drag the ring and the part swings, then settles on a spring.

With reduced motion, no WebGL, or a model that fails to load, the same page shows pictures in place of the stage and nothing is missing. Keep three on 0.183 while `@google/model-viewer` needs it. anime.js reports an update before its children have moved, so drawing waits for the next frame.

## Components

- **Menu**: a bar on top, 72px (60px on phones, with a Menu button).
- **Button**: 48px tall, 4px corners. One yellow per screen, the rest outlined.
- **Project**: What, How, Result on the left, the ring in the middle, proof on the right (real video first, then joints or specs). Result starts with **Tested.** or **Not yet tested.** Credit sits under the proof.
- **Video**: silent, loops, 5 to 15 seconds, under about 2 MB, plays only on screen, always with a Pause button, a still picture and a caption. Crop out faces and remove sound first.
- **Card**: panel color, 8px corners, no shadow.
- **Viewers** on project pages keep every function they have now.

## Do and don't

- **Do** keep both credits, CADelics for the arm and Sierra Stamper for the OTV CAD except the index.
- **Do** check pages at 1440, 1280, 1024 and 390 wide, with motion on, off, and with the 3D file blocked.
- **Do** record new motion as video frames before calling it done. Still pictures hide flashes.
- **Don't** copy anime.js artwork, text or its engine model. Credit it in the footer.
- **Don't** add small labels above headings, a loading screen, or an effect that says nothing about the part.
