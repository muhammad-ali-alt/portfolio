---
title: Autonomous Over Terrain Vehicle
number: MA-001
summary: An eight person ENES100 team built an autonomous vehicle that crosses an obstacle course, reads a signal, detects a magnetic puck and lifts it with a crane. I did all of the 3D printing, cut and drilled the chassis, and worked on propulsion.
brief:
  what: "An autonomous vehicle for ENES100 that crosses an obstacle course, reads a signal, finds a magnetic puck and lifts it with a crane."
  how: "Eight person team. I designed and laser cut the red index, printed every 3D printed part, laser cut and drilled the chassis, and worked on the front wheel drive."
  results: "Read the puck's magnetism and duty cycle on the official run. Drove 46.5 cm/s. Fixed its drift by freeing a blocked motor and trimming the motor speeds in code."
  tested: true
numbers:
  - { value: "46.5 cm/s", label: "measured speed" }
  - { value: "5", label: "prints for one wheel mount" }
  - { value: "8", label: "people on the team" }
date: 2025-09-01  # approximate: Fall 2025 semester
status: Complete
context: Academic
category: Physical Build
disciplines: [Robotics, Autonomy, Mechanical Design, 3D Printing, Manufacturing]
tools: [FDM 3D printing, Laser cutting]
skills: [Design for 3D printing, Fabrication, Mechanical troubleshooting, Teamwork]
featured: true
figures: [otv-drive]
# the 3D model leads; the photo callouts sit below the How it works figure
viewer: model
clips:
  - { src: /uploads/otv/otv-run.mp4, poster: /uploads/otv/otv-run.jpg, caption: "The OTV turning in the start box to find its heading, then driving to the data pylon." }
cover: ./cover.png
coverAlt: The Over Terrain Vehicle assembly, with mecanum wheels, electronics deck, crane mast and arms
model: /models/otv.glb
modelPoster: ./cover.png
hotspotsImage: /uploads/otv/otv-closeup.jpg
hotspots:
  - { x: 0.45, y: 0.7, label: My index, body: "I designed and laser cut it. It holds the data pylon steady while the crane lowers into it." }
  - { x: 0.71, y: 0.27, label: Mecanum wheels, body: "Free rolling mecanum wheels at the back. They let the back slide sideways while the front wheels steer by changing speed." }
  - { x: 0.28, y: 0.56, label: Ultrasonic sensor, body: "Measures the distance to obstacles so the vehicle can find its way through the course on its own." }
  - { x: 0.47, y: 0.42, label: Motor drivers, body: "Boards that take signals from the microcontroller and power the drive motors." }
  - { x: 0.52, y: 0.15, label: Battery pack, body: "The 12 V pack that powers the motors." }
  - { x: 0.31, y: 0.25, label: Crane mast, body: "The mast for the crane that lifts the puck." }
  - { x: 0.58, y: 0.52, label: Drive motor, body: "One of the drive motors. A blocked drive motor dragged a wheel and pulled the vehicle into right angle turns, so I redesigned the motor mount and the wheel to shaft connection." }
gallery:
  - { src: /uploads/otv/otv-side.jpg, kind: Photo, caption: "The finished vehicle in the lab." }
  - { src: /uploads/otv/otv-front.jpg, kind: Photo, caption: "Head on view, with the electronics deck and the mecanum wheels behind the crane mast." }
  - { src: /uploads/otv/otv-index.mp4, kind: Video, caption: "The red index I designed holding the data pylon steady under the crane." }
  - { src: /uploads/otv/otv-hallway.mp4, kind: Video, caption: "An early drive test down a hallway, before the index was added." }
modelOrientation: 0deg -90deg 0deg
modelOrbit: 135deg 68deg 95%
credit: ENES100 Introduction to Engineering Design, University of Maryland, Fall 2025. Team Builders, eight members. The CAD models were made by teammate Sierra Stamper, except the index, which I designed.
overview: The Over Terrain Vehicle had to drive itself through an obstacle course, read a duty cycle signal, detect whether a puck was magnetic, and lift the puck with a crane. The CAD came from teammate Sierra Stamper, and my job was turning those models into parts that actually fit and worked.
role: Fabrication, propulsion and the index on an eight person team.
contributions:
  - Designed and laser cut the index, the red arms that hold the data pylon steady while the crane lowers into it
  - Printed every 3D printed part on the vehicle
  - Laser cut and drilled the chassis
  - Worked on the propulsion system
challenges:
  - challenge: The rear wheel mounts didn't fit.
    solution: Sanding the first print did not fix it, so I adjusted the design and printed it again. It took **five prints** to get a mount that fit properly.
  - challenge: The vehicle would not drive straight.
    solution: I worked through it one cause at a time. The steps are in Debugging the drift below.
learned:
  - Fixing the obvious problem first made the smaller one visible.

---

## Debugging the drift, step by step

1. **Found a blocked drive motor.** It was dragging one wheel and pulling the vehicle into right angle turns.
2. **Redesigned the motor mount and the wheel to shaft connection** so the motor turned freely.
3. **Traced the remaining drift to unequal motor speeds.** With the mechanical problem gone, the leftover drift came from the two motors not spinning at the same speed.

The full notes are in the notebook: [five prints for one wheel mount](/notebook/2025-10-15-wheel-mount-five-prints/) and [tracing why the vehicle drifted](/notebook/2025-11-10-tracing-vehicle-drift/).

## Motor check

Our target was 20 cm/s. The Pololu 100:1 motors are rated 59.82 N·cm stall torque and 140 RPM with no load, and each wheel needed about 1.96 N·cm, so the motors ran near no load speed. We measured 46.5 cm/s on video.

## What I took from it

Check fit in CAD against the real parts before printing, and debug one cause at a time. The drift only made sense once the blocked motor was fixed.
