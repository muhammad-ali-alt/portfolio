---
title: Egg Payload Holder
number: MA-003
summary: An egg carrier for the Terps Rockets FAR-OUT 2026-27 payload. One carrier holds 12 eggs in three layers with foam between them. Two carriers stack to hold 24.
brief:
  what: "An egg carrier for the Terps Rockets FAR-OUT 2026-27 payload. The newest version holds 12 eggs, and two stack to hold 24."
  how: "I started from an existing egg holder CAD, made a light version and a solid wall version, printed a PLA prototype, then drew a taller cage and a carrier that stacks."
  results: "The newest carrier holds 12 eggs and stacks. Next come the rod hole, the weights and the drop tests."
  tested: false
numbers:
  - { value: "55%", label: "less material, light version" }
  - { value: "12", label: "eggs in the newest one" }
  - { value: "24", label: "eggs with two stacked" }
date: 2026-10-24
status: In progress
context: Terps Rockets
category: Engineering Design
disciplines: [Aerospace, Mechanical Design, 3D Printing]
tools: [SolidWorks, FDM 3D printing]
featured: true
cover: ./loaded.png
models:
  - { src: /models/egg-holder-light.glb, label: 'Rev A, lightweight', image: ./lightweight.png, note: '38.5 cm³ of material', orbit: 35deg 62deg 100% }
  - { src: /models/egg-holder-full.glb, label: 'Rev B, full', image: ./full.png, note: '85.0 cm³ of material', orbit: 35deg 62deg 100% }
  - { src: /models/egg-holder-tall.glb, label: 'Rev C, tall cage', image: ./tall.png, note: '61.4 cm³ of material', orbit: 35deg 68deg 105% }
  - { src: /models/egg-holder-5.glb, label: 'Newest', image: ./newest.png, note: '139.4 cm³ of material', orbit: 35deg 68deg 105% }
coverAlt: The newest egg carrier with its front wall cut away, three layers of four eggs with foam on each layer
charts:
  - title: Material per iteration
    kind: bar
    x: Iteration
    y: Material volume (cm³)
    note: Rev A and B share a 120.6 × 63.5 × 120.7 mm envelope and the same four egg plate. Swapping the solid wall for two rings and struts cuts material by 55%. Rev C is a taller cage, 166.4 mm high.
    series:
      - name: Material volume
        points:
          - { x: Rev A lightweight, y: 38.5 }
          - { x: Rev B full, y: 85.0 }
          - { x: Rev C tall cage, y: 61.4 }
overview: FAR-OUT 2026-27 awards payload points for eggs that are launched and returned unbroken, 10 points per egg and up to 500 points. The newest carrier holds 12 eggs and two stack to hold 24. The first two iterations answer one question. Is the extra stiffness of a solid wall worth more than double the mass?
role: Modified the existing egg holder CAD through several iterations, tuned the print settings and 3D printed a PLA prototype.
challenges:
  - challenge: Trade stiffness against mass inside a fixed envelope.
    solution: Two versions in the same envelope. One has a solid wall. The other has two rings joined by struts and uses **55% less material** (38.5 vs 85.0 cm³).
  - challenge: Print a prototype that is strong and fits.
    solution: Tuned the print settings for strength and fit, 3 perimeters and 20% cubic infill.
learned:
  - An egg breaks when force concentrates on a small area of the shell, so a holder should spread the load and keep the pressure low. That is the opposite job from a gripper's serrated teeth.
specs:
  - { label: Envelope, value: "120.6 × 63.5 × 120.7 mm (Rev A and B), 120.6 × 166.4 × 120.7 mm (Rev C and the newest)" }
  - { label: Capacity, value: 12 eggs in the newest carrier and 24 with two stacked }
revisions:
  - rev: A
    date: 2026-11-24
    note: Lightweight version. Solid outer wall replaced with two rings joined by vertical struts.
  - rev: B
    date: 2026-11-24
    note: Full version. Solid wall all the way around, to compare sturdiness.
  - rev: C
    date: 2026-11-19
    note: Tall cage. Same egg plate and bottom ring as Rev A, with five struts up to a top ring 166.4 mm high.
credit: Terps Rockets, liquids subteam, University of Maryland.
---

## Rules the design has to meet

- Independent of any critical part of the rocket's structure
- At least 1 kg
- Rigidly secured
- Hits the ground at **25 ft/s or less**
- No animals
- Eggs are marked by competition staff

## Work so far

Modified the existing egg holder CAD and 3D printed a PLA prototype. Print settings were tuned for strength and fit: **3 perimeters, 20% cubic infill**.

## Two iterations

Both versions hold four eggs in the same plate with four circular cutouts, and both fit the same envelope. The difference is the outer wall.

![Lightweight version: two rings joined by vertical struts](./lightweight.png)

![Full version: a solid cylindrical wall](./full.png)

| | Lightweight (Rev A) | Full (Rev B) | Tall cage (Rev C) |
|---|---|---|---|
| Outer wall | Two rings joined by vertical struts | Solid cylinder | Five struts up to a top ring |
| Height | 63.5 mm | 63.5 mm | 166.4 mm |
| Material volume | 38.5 cm³ | 85.0 cm³ | 61.4 cm³ |
| Mass if printed solid in PLA | 47.8 g | 105.4 g | 76.1 g |

Volumes are measured from the STL exports. Solid PLA mass uses a density of 1.24 g/cm³ and is an upper bound, since the parts print with partial infill.

The question the two versions answer: is the extra stiffness of a solid wall worth more than doubling the mass?

Both can be turned around in 3D in the CAD library: [lightweight](/cad/egg-holder-light/), [full](/cad/egg-holder-full/).

The way to answer it is to print both, weigh them, and drop test them from the same height to see if the full wall's extra stiffness is worth more than double the mass.

## Design thinking

An egg breaks when force is concentrated on a small area of the shell. That makes this the opposite problem from a gripper's serrated teeth (see the [robotic arm](/work/robotic-arm/)): the holder should spread the load over as much of the shell as possible to keep the pressure low.

Each egg rests in its own circular cutout in the center plate, so it can't slide into the others. The openings narrow to 43 mm, and a large egg is about 44 mm wide, so it sits in the opening.

A rod that is part of the rocket passes through the middle. Rev C has a hole for it.

## Rev C, a taller cage

Rev C keeps the same four egg plate and bottom ring as Rev A, with five struts up to a top ring 166.4 mm high. It uses 61.4 cm³ of material, which would be 76.1 g if printed solid in PLA.

PLACEHOLDER: which version flies

![Rev C: the same egg plate in a taller cage of five struts](./tall.png)

## The newest carrier

It is as tall as Rev C, with a wall and six pointed windows instead of struts. It uses 139.4 cm³ of material, which would be 172.8 g if printed solid in PLA.

Four eggs sit in the plate and foam covers them. Then come four more eggs, more foam, four more eggs and the last foam. That makes 12 eggs in one carrier.

Each layer is turned so its eggs sit between the eggs below. For a large egg of 57 by 44 mm that leaves about 4 mm of foam between one layer and the next at the thinnest spot. I worked this out from the CAD and have not tested it.

The lip on top is 3.8 mm high and fits inside the bottom of the next carrier. Two stacked carriers are 329 mm tall and hold 24 eggs, which is 240 points if every egg comes back whole.

The hole for the rod is not in the CAD yet. The one on this page is drawn at the size of the hole in Rev C.

![The newest carrier, a wall with six pointed windows](./newest.png)

PLACEHOLDER: rev letter and date of the newest carrier, foam thickness, rod size, and if it is printed yet

PLACEHOLDER: who made the egg holder CAD I started from, so I can credit them
