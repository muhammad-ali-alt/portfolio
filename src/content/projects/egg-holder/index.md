---
title: Egg Payload Holder
number: MA-003
summary: A four egg holder for the Terps Rockets FAR-OUT 2026-27 payload, in three iterations. The lightweight version uses 55% less material than the full one in the same envelope, and Rev C is a taller cage.
brief:
  what: "A four egg holder for the Terps Rockets FAR-OUT 2026-27 payload, in three versions."
  how: "I turned the existing CAD into a solid wall version and a rings and struts version in the same envelope, printed a PLA prototype, then drew a taller cage as Rev C."
  results: "The lightweight version uses 55% less material (38.5 vs 85.0 cm³). Rev C uses 61.4 cm³. Weights and drop tests come next."
  tested: false
numbers:
  - { value: "55%", label: "less material, light version" }
  - { value: "3", label: "versions" }
  - { value: "4", label: "eggs held" }
date: 2026-10-24
status: In progress
context: Terps Rockets
category: Engineering Design
disciplines: [Aerospace, Mechanical Design, 3D Printing]
tools: [SolidWorks, FDM 3D printing]
featured: true
cover: ./cover.png
models:
  - { src: /models/egg-holder-light.glb, label: 'Rev A, lightweight', image: ./lightweight.png, note: '38.5 cm³ of material', orbit: 35deg 62deg 100% }
  - { src: /models/egg-holder-full.glb, label: 'Rev B, full', image: ./full.png, note: '85.0 cm³ of material', orbit: 35deg 62deg 100% }
  - { src: /models/egg-holder-tall.glb, label: 'Rev C, tall cage', image: ./tall.png, note: '61.4 cm³ of material', orbit: 35deg 68deg 105% }
coverAlt: The three egg holder iterations side by side at true scale, the lightweight open frame, the full solid wall version and the taller Rev C cage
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
overview: FAR-OUT 2026-27 awards payload points for eggs that are launched and returned unbroken, 10 points per egg and up to 500 points. This holder carries four eggs. The first two iterations answer one question. Is the extra stiffness of a solid wall worth more than double the mass?
role: Modified the existing egg holder CAD into three iterations, then tuned the print settings and 3D printed a PLA prototype.
challenges:
  - challenge: Trade stiffness against mass inside a fixed envelope.
    solution: Two versions in the same envelope. One has a solid wall. The other has two rings joined by struts and uses **55% less material** (38.5 vs 85.0 cm³).
  - challenge: Print a prototype that is strong and fits.
    solution: Tuned the print settings for strength and fit, 3 perimeters and 20% cubic infill.
learned:
  - An egg breaks when force concentrates on a small area of the shell, so a holder should spread the load and keep the pressure low. That is the opposite job from a gripper's serrated teeth.
specs:
  - { label: Envelope, value: "120.6 × 63.5 × 120.7 mm (Rev A and B), 120.6 × 166.4 × 120.7 mm (Rev C)" }
  - { label: Capacity, value: 4 eggs }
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

Both are rotatable in 3D at the top of this page, and in the CAD library: [lightweight](/cad/egg-holder-light/), [full](/cad/egg-holder-full/).

I have not picked one yet. Next I will print both, weigh them, and drop test them from the same height to see if the full wall's extra stiffness is worth more than double the mass.

## Design thinking

An egg breaks when force is concentrated on a small area of the shell. That makes this the opposite problem from a gripper's serrated teeth (see the [robotic arm](/work/robotic-arm/)): the holder should spread the load over as much of the shell as possible to keep the pressure low.

Each egg rests in its own circular cutout in the center plate, so it can't slide into the others. A newer version adds a hole through the middle for a rod, which is part of the rocket, to pass through. The team is still working out how to fit as many eggs as possible.

## Rev C, a taller cage

Rev C keeps the same four egg plate and bottom ring as Rev A, with five struts up to a top ring 166.4 mm high. It uses 61.4 cm³ of material, which would be 76.1 g if printed solid in PLA.

PLACEHOLDER: why Rev C is taller, and which version flies

![Rev C: the same egg plate in a taller cage of five struts](./tall.png)
