# Arm joints

Finds the robotic arm's joint axes from the CAD and the range each joint can turn,
then writes `src/data/model-joints/robotic-arm-assembly.json` for the Pose and Build
log modes of the 3D assembly viewer.

Run from the repo root, with a scratch folder for the working files:

    mkdir -p /tmp/joints && ln -sf "$PWD/node_modules" /tmp/joints/node_modules
    node tools/arm-joints/dump.mjs /tmp/joints/verts.json       # world vertices of every part
    cd /tmp/joints && cp "$OLDPWD"/tools/arm-joints/*.py . 
    python3 axes.py      # joint axes from where neighbouring parts touch -> joints.json
    python3 limits.py    # sweep each joint until parts first touch -> limits.json (slow, ~20 min)
    python3 make.py "$OLDPWD/src/data/model-joints/robotic-arm-assembly.json"

How it works: two parts that meet at a joint touch on a flat ring (face) or a pin in a
bore. The contact normals give the axis (one direction for a face, a plane of
directions for a pin) and a circle fit of the contact gives the centre. Ranges stop
where moving parts first enter space another part fills, with the rest of the arm at
rest, and never below the underside of the base (the table). Needs numpy.
