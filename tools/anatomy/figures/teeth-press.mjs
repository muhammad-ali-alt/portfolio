// Fig: "Pressure, not friction". A small screw press presses a jaw face into a soft test
// block. A coil spring under the screw is the force gauge (its squeeze is the grip force)
// and a dial reads the pressure, F / A. The three jaw faces and their contact areas are the
// example from the notebook entry "What serrated teeth actually do": flat 160 mm²,
// 10 teeth 40 mm², 20 teeth 80 mm² (example dimensions, not measured from the part).
//
// Build: node tools/anatomy/figures/teeth-press.mjs   (writes src/figures/teeth-press.html)
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as k from '../kit/iso-kit.mjs';
import { kitScript } from '../kit/inline-kit.mjs';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '../../../src/figures/teeth-press.html');
const ID = 'fig-teeth-press';
const W = 640, H = 470;

// ── the model: the notebook's numbers ──
const FACES = [
  { id: 'flat', label: 'Flat face', area: 160, teeth: 0 },
  { id: 't10', label: '10 teeth', area: 40, teeth: 10 },
  { id: 't20', label: '20 teeth', area: 80, teeth: 20 },
];
const F_MAX = 20;          // N, the knob's range
const P_MAX = 0.3;         // N/mm², full scale on the dial
const SPRING_FREE = 40;    // spring length with no load
const SPRING_RATE = 0.8;   // squeeze per newton (drawing units)
const BITE = 7;            // how far the teeth sink per N/mm² (drawn, exaggerated)

// ── geometry ──
const PLATE = { x: -128, y: -62, w: 256, d: 124, r: 9 };
const PLATE_H = 10, FOOT_H = 5;
const ANVIL = { x: -32, y: -24, w: 64, d: 48, r: 2 };
const ANVIL_H = 16;
const BLOCK = { x: -24, y: -17, w: 48, d: 34, r: 2.5 };
const BLOCK_Z = ANVIL_H, BLOCK_H = 18, BLOCK_TOP = BLOCK_Z + BLOCK_H;
const COLS = [[-58, 0], [58, 0]];
const COL_R = 5;
const HEAD_Z = 150, HEAD_H = 12;
const HEAD = { x: -70, y: -15, w: 140, d: 30, r: 4 };
const PLATEN = { x: -66, y: -18, w: 132, d: 36, r: 3 };
const PLATEN_H = 8;
const INSERT = { x: -26, y: -18, w: 52, d: 36, r: 1.2 };
const TOOTH_H = 3, INSERT_H = 3;
const SCREW_R = 3.4, KNOB_R = 13, KNOB_H = 7;
const DIAL = [92, -32], DIAL_R = 22, DIAL_Z = 56, DIAL_H = 9, DIAL_TOP = DIAL_Z + DIAL_H;
const RULER = { x: -76, y: 3, w: 6, d: 6 }; // strip on the left column's front, force scale

// the platen's underside sits where the jaw face meets the block, less the bite
const contactZ = (face, p) => BLOCK_TOP + (face.teeth ? TOOTH_H : 0) + INSERT_H - (face.teeth ? Math.min(TOOTH_H * 0.9, p * BITE) : Math.min(0.8, p * BITE));
const springLen = (f) => SPRING_FREE - f * SPRING_RATE;

const P = k.fitProjection(
  [...k.boxCorners(PLATE, -PLATE_H - FOOT_H, 0), [0, 0, HEAD_Z + HEAD_H + 40], [DIAL[0] + DIAL_R, DIAL[1], DIAL_TOP], [-70, 0, HEAD_Z + HEAD_H]],
  W, H, { pad: 26, azimuth: 40 },
);
const at = (p) => k.iso(p, P);
const S = (paths, style) => k.solidSvg(paths, style);
const L = (d, style) => k.lineSvg(d, style);
const D = (pts, style) => k.dotsSvg(pts, style);
const byDepth = (pts) => [...pts].sort((a, b) => k.depthOf([a[0], a[1], 0], P) - k.depthOf([b[0], b[1], 0], P));

function plate() {
  const o = [`<path class="iso-halo" d="${k.haloOf(PLATE, -PLATE_H - FOOT_H, PLATE_H, P)}"/>`];
  for (const [x, y] of byDepth(k.corners(PLATE, 22))) {
    o.push(S(k.cylinder(x, y, 7, -PLATE_H - FOOT_H, 1.6, P, 28), { tone: 'lo' }));
    o.push(S(k.cylinder(x, y, 5.4, -PLATE_H - FOOT_H + 1.6, FOOT_H - 1.6, P, 28), { tone: 'mid' }));
  }
  o.push(S(k.slabOf(PLATE, -PLATE_H, PLATE_H, P, 8, 1.6), { tone: 'mid' }));
  o.push(L(k.planOutline(k.insetPlan(PLATE, 5), 0, P), { tone: 'lo' }));
  const screws = k.corners(PLATE, 10);
  o.push(L(screws.map(([x, y]) => k.ring(x, y, 2.2, 0, P, 16)).join(''), { tone: 'lo' }));
  o.push(D(screws.map(([x, y]) => at([x, y, 0])), { size: 0.5 }));
  // label plate with three rule lines, front right
  const lp = { x: -112, y: -52, w: 40, d: 16, r: 1.5 };
  o.push(S(k.slabOf(lp, 0, 0.8, P, 3), { tone: 'lo', crease: 'none' }));
  for (const [i, yy] of [lp.y + 5, lp.y + 8, lp.y + 11].entries()) o.push(L(k.lineOnTop([lp.x + 5, yy], [lp.x + (i ? 28 : 34), yy], 0.8, P), { tone: 'faint', free: 'both' }));
  o.push(D([at([lp.x + 2.4, lp.y + 2.4, 0.8]), at([lp.x + lp.w - 2.4, lp.y + lp.d - 2.4, 0.8])], { size: 0.4 }));
  return o.join('');
}

function anvil() {
  const o = [];
  o.push(S(k.slabOf(ANVIL, 0, ANVIL_H, P, 4, 0.8), { tone: 'mid' }));
  o.push(L(k.planOutline(k.insetPlan(ANVIL, 3.5), ANVIL_H, P, 3), { tone: 'faint' }));
  o.push(D(k.corners(ANVIL, 4).map(([x, y]) => at([x, y, ANVIL_H])), { size: 0.45 }));
  return o.join('');
}

// the test block: the subject, the one part that takes the bite
function block() {
  const o = [`<path class="iso-halo" d="${k.haloOf(k.insetPlan(BLOCK, 2), BLOCK_Z, 0.1, P)}" style="filter:blur(3px)"/>`];
  o.push(S(k.slabOf(BLOCK, BLOCK_Z, BLOCK_H, P, 4, 1), { tone: 'hi', crease: 'lo' }));
  return o.join('');
}

function column([x, y], z0, z1) {
  return S(k.cylinder(x, y, COL_R, z0, z1 - z0, P, 28), { tone: 'mid', crease: 'none' });
}

function columnsBase() {
  const o = [];
  for (const [x, y] of COLS) {
    o.push(S(k.cylinder(x, y, 9, 0, 3, P, 32, 0.6), { tone: 'mid' }));
    o.push(D(k.circleRing(x, y, 7, 4).map(([px, py]) => at([px, py, 3])), { size: 0.4 }));
  }
  return o.join('');
}

function ruler() {
  // force scale on the left column's front: 0 at the spring's free length, a tick per newton
  const o = [];
  return o.join('');
}

function head() {
  const o = [];
  o.push(S(k.slabOf(HEAD, HEAD_Z, HEAD_H, P, 4, 0.8), { tone: 'mid' }));
  for (const [x, y] of COLS) {
    o.push(S(k.cylinder(x, y, 7.5, HEAD_Z + HEAD_H, 3, P, 6, 0.3), { tone: 'mid' }));      // hex nuts
    o.push(L(k.ring(x, y, 3.2, HEAD_Z + HEAD_H + 3, P, 16), { tone: 'lo' }));
  }
  o.push(S(k.cylinder(0, 0, 8, HEAD_Z + HEAD_H, 6, P, 32, 0.4), { tone: 'mid' }));         // threaded boss
  o.push(L(k.sideArc(0, 0, 8, HEAD_Z + HEAD_H + 3, P, 24), { tone: 'faint' }));
  o.push(D([at([HEAD.x + 5, 0, HEAD_Z + HEAD_H]), at([HEAD.x + HEAD.w - 5, 0, HEAD_Z + HEAD_H])], { size: 0.45 }));
  return o.join('');
}

// the platen rides the columns on bushings and carries the jaw insert underneath
function platen(face) {
  const o = [];
  const z = 0;
  o.push(S(k.slabOf(PLATEN, z, PLATEN_H, P, 4, 0.6), { tone: 'mid' }));
  for (const [x, y] of COLS) o.push(S(k.cylinder(x, y, 8, z + PLATEN_H, 4, P, 28, 0.4), { tone: 'mid' }));  // bushings
  o.push(L(k.lineOnTop([PLATEN.x + 18, PLATEN.y + 4], [PLATEN.x + PLATEN.w - 18, PLATEN.y + 4], z + PLATEN_H, P), { tone: 'faint' }));
  o.push(D([-36, 36].map((x) => at([x, 0, z + PLATEN_H])), { size: 0.45 }));
  // spring seat on top
  o.push(S(k.cylinder(0, 0, 9, z + PLATEN_H, 2, P, 32), { tone: 'mid' }));
  return o.join('');
}
// the insert hangs under the platen: a flat plate, or a plate with ridges (teeth)
function insert(face) {
  const o = [];
  const top = 0, z0 = -INSERT_H;
  o.push(S(k.slabOf(INSERT, z0, INSERT_H, P, 3, 0.4), { tone: 'mid' }));
  if (face.teeth) {
    const span = INSERT.w - 4, pitch = span / face.teeth, tw = pitch * 0.46;
    for (let i = face.teeth - 1; i >= 0; i--) {
      const x = INSERT.x + 2 + pitch * i + (pitch - tw) / 2;
      o.push(S(k.slabOf({ x, y: INSERT.y + 1, w: tw, d: INSERT.d - 2, r: 0.2 }, z0 - TOOTH_H, TOOTH_H, P, 1), { tone: 'hi', lit: true, crease: 'none' }));
    }
  } else {
    o.push(S(k.slabOf(k.insetPlan(INSERT, 1), z0 - 0.01, 0.01, P, 3), { tone: 'hi', lit: true, flat: true }));
  }
  o.push(D([at([INSERT.x + 2, INSERT.y + 2, top]), at([INSERT.x + INSERT.w - 2, INSERT.y + INSERT.d - 2, top])], { size: 0.4 }));
  return o.join('');
}

function dial() {
  const o = [];
  const [x, y] = DIAL;
  o.push(S(k.cylinder(x, y, 8, 0, 3, P, 28, 0.5), { tone: 'mid' }));
  o.push(S(k.cylinder(x, y, 2.9, 3, DIAL_Z - 3, P, 20), { tone: 'mid', crease: 'none' }));
  o.push(S(k.cylinder(x, y, DIAL_R, DIAL_Z, DIAL_H, P, 64, 0.8), { tone: 'hi', crease: 'lo' }));
  o.push(L(k.knurl(x, y, DIAL_R, DIAL_TOP - 3.2, DIAL_TOP, 88, P, 0.3), { tone: 'lo' }));
  o.push(L(k.ring(x, y, DIAL_R - 2.2, DIAL_TOP, P, 64), { tone: 'lo' }));
  // 0 to 0.30 N/mm² over 270 degrees; a minor tick every 0.01, a major every 0.05
  const SPAN = Math.PI * 1.5, FROM = -SPAN / 2;
  const t = k.radialTicks(x, y, DIAL_R - 3, 30, 5, DIAL_TOP, [1.3, 2.8], P, FROM, SPAN);
  o.push(L(t.minor, { tone: 'lo' }), L(t.major, { tone: 'mid' }));
  o.push(L(k.ring(x, y, 1.6, DIAL_TOP, P, 16), { tone: 'mid' }));
  o.push(k.faceTextSvg(k.topMatrix([x, y + 10], DIAL_TOP, P, 'x'), 'N/mm²', { size: 2.6, tone: 'lo', anchor: 'middle' }));
  return o.join('');
}
const needleAt = (p) => {
  const SPAN = Math.PI * 1.5, a = -SPAN / 2 + Math.max(0, Math.min(1, p / 0.3)) * SPAN;
  const [x, y] = DIAL;
  return k.lineOnTop([x - Math.sin(a) * 3.4, y + Math.cos(a) * 3.4], [x + Math.sin(a) * (DIAL_R - 4), y - Math.cos(a) * (DIAL_R - 4)], DIAL_TOP + 0.2, P);
};

// force scale: a strip on the right column with a tick per newton, the spring's top plate points at it
const SCALE = { x: COLS[1][0] - 3, y: COLS[1][1] + COL_R + 0.4, w: 6, d: 1.2, r: 0.4 };
function scale(zFree, zFull) {
  const o = [];
  o.push(S(k.slabOf(SCALE, zFull - 4, zFree - zFull + 8, P, 2), { tone: 'lo', crease: 'none' }));
  return o.join('');
}

// ── assemble ──
const f0 = FACES[0];
const z0 = contactZ(f0, 0);
const parts = {};
// moving groups are built at a rest height and translated in z by the live script
const PLATEN_REST = 0;
const svg = k.figureSvg({
  width: W, height: H,
  label: 'A small screw press on a base plate. A knurled knob turns a lead screw that pushes a platen down through a coil spring; the platen carries a jaw face that presses into a soft test block on an anvil. The spring\'s squeeze is the grip force; a dial on a post reads the pressure, force divided by contact area.',
  body: [
    plate(),
    columnsBase(),
    anvil(),
    block(),
    // back column, then the moving parts between the columns, then the front column
    column(COLS[0], 3, HEAD_Z),
    ...FACES.map((f, i) => `<g data-part="insert" data-face="${f.id}"${i ? ' style="display:none"' : ''}>${insert(f)}</g>`),
    `<g data-part="platen">${platen(f0)}</g>`,
    `<g data-part="spring"></g>`,
    `<g data-part="screw"></g>`,
    column(COLS[1], 3, HEAD_Z),
    head(),
    `<g data-part="screwtop"></g>`,
    `<g data-part="dial">${dial()}</g>`,
    `<path data-part="needle" class="iso-line" data-tone="lit" data-free="start" d="${needleAt(0)}" style="stroke-width:1.1"/>`,
  ],
});

const live = `
const root = document.getElementById(${JSON.stringify(ID)});
const P = ${JSON.stringify(P)};
const FACES = ${JSON.stringify(FACES)};
const F_MAX = ${F_MAX}, BLOCK_TOP = ${BLOCK_TOP}, TOOTH_H = ${TOOTH_H}, INSERT_H = ${INSERT_H}, BITE = ${BITE};
const PLATEN_H = ${PLATEN_H}, SPRING_FREE = ${SPRING_FREE}, SPRING_RATE = ${SPRING_RATE}, HEAD_Z = ${HEAD_Z}, HEAD_H = ${HEAD_H};
const SCREW_R = ${SCREW_R}, KNOB_R = ${KNOB_R}, KNOB_H = ${KNOB_H};
const DIAL = ${JSON.stringify(DIAL)}, DIAL_R = ${DIAL_R}, DIAL_TOP = ${DIAL_TOP};
const svg = root.querySelector('svg');
const q = (s) => svg.querySelector('[data-part="' + s + '"]');
const inserts = [...svg.querySelectorAll('[data-part="insert"]')];
const platenG = q('platen'), springG = q('spring'), screwG = q('screw'), topG = q('screwtop'), needle = q('needle');
const readout = root.querySelector('[data-readout]');
const faceBtns = [...root.querySelectorAll('[data-face-btn]')];
const forceIn = root.querySelector('[data-force]');
const forceOut = root.querySelector('[data-force-out]');
const still = matchMedia('(prefers-reduced-motion: reduce)');
const contactZ = ${contactZ.toString()};
const springLen = ${springLen.toString()};
const needleAt = ${needleAt.toString().replace(/k\./g, '')};
// a vertical coil spring around the screw, split into the half behind it and the half in front
function helix(z0, z1, r, turns) {
  const n = Math.round(turns * 24), back = [], front = []; let run = [], near = null;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * turns * Math.PI * 2, x = r * Math.cos(a), y = r * Math.sin(a), z = z0 + (z1 - z0) * (i / n);
    const facing = depthOf([Math.cos(a), Math.sin(a), 0], P) > 0, pt = iso([x, y, z], P);
    if (near === null) near = facing;
    if (facing !== near) { run.push(pt); (near ? front : back).push(pathOf(run)); run = [pt]; near = facing; } else run.push(pt);
  }
  if (run.length > 1) (near ? front : back).push(pathOf(run));
  return { back: back.join(''), front: front.join('') };
}
let face = 0, shown = 0, F = 0, Ftarget = 10, lift = 1, liftTarget = 0, frame = 0, last = 0, visible = false, touring = !still.matches, clock = 0, idle = 0;
const TOUR = [[0, 10], [1, 10], [2, 20]];
const pressure = () => F / FACES[shown].area;
function draw() {
  const f = FACES[shown], p = pressure();
  const zc = contactZ(f, p) + lift * 26;
  platenG.setAttribute('transform', translateAlong(P, [0, 0, zc]));
  inserts.forEach((g, i) => { g.style.display = i === shown ? '' : 'none'; g.setAttribute('transform', translateAlong(P, [0, 0, zc])); });
  const pt = zc + PLATEN_H + 2, len = springLen(F * (1 - lift)), sp = pt + len;
  const hx = helix(pt + 0.6, sp - 0.6, 7, 7);
  // back of the coil, the guide rod inside it, the front of the coil, then the top seat
  springG.innerHTML = lineSvg(hx.back, { tone: 'lo' })
    + solidSvg(cylinder(0, 0, 2.2, pt, sp - pt, P, 16), { tone: 'mid', crease: 'none' })
    + lineSvg(hx.front, { tone: 'hi' })
    + solidSvg(cylinder(0, 0, 9, sp, 2.5, P, 32, 0.3), { tone: 'mid' });
  screwG.innerHTML = solidSvg(cylinder(0, 0, SCREW_R, sp + 2.5, HEAD_Z - sp - 2.5, P, 20), { tone: 'mid', crease: 'none' });
  const travel = sp - (contactZ(FACES[0], 0) + PLATEN_H + 2 + SPRING_FREE);
  const top = HEAD_Z + HEAD_H + 6;
  topG.innerHTML = solidSvg(cylinder(0, 0, SCREW_R, top, 14 + travel, P, 20), { tone: 'mid', crease: 'none' })
    + solidSvg(cylinder(0, 0, KNOB_R, top + 14 + travel, KNOB_H, P, 48, 0.6), { tone: 'mid' })
    + lineSvg(knurl(0, 0, KNOB_R, top + 14 + travel, top + 14 + travel + KNOB_H, 44, P), { tone: 'lo' })
    + solidSvg(cylinder(0, 0, 4, top + 14 + travel + KNOB_H, 2, P, 24), { tone: 'mid' });
  needle.setAttribute('d', needleAt(p * (1 - lift)));
  const pp = p * (1 - lift);
  const text = f.label + ' · ' + (F * (1 - lift)).toFixed(1) + ' N on ' + f.area + ' mm² = ' + pp.toFixed(pp < 0.1 ? 4 : 3) + ' N/mm²';
  if (readout.textContent !== text) readout.textContent = text;
}
function tick(now) {
  const dt = last ? Math.min((now - last) / 1000, 1 / 30) : 1 / 60; last = now;
  if (touring) {
    clock += dt;
    const [fi, fv] = TOUR[Math.floor(clock / 3.4) % TOUR.length];
    if (fi !== face) select(fi, true); Ftarget = fv;
  }
  const k1 = 1 - Math.exp(-dt / 0.35), k2 = 1 - Math.exp(-dt / 0.22);
  // a face change lifts the platen first, swaps the insert while it is clear, then presses again
  if (face !== shown) { liftTarget = 1; if (lift > 0.96) shown = face; } else liftTarget = 0;
  lift += (liftTarget - lift) * k2; F += (Ftarget - F) * k1;
  if (Math.abs(liftTarget - lift) < 0.002) lift = liftTarget;
  if (Math.abs(Ftarget - F) < 0.01) F = Ftarget;
  draw(); sync();
  const done = !touring && face === shown && lift === liftTarget && F === Ftarget;
  frame = visible && !done ? requestAnimationFrame(tick) : 0;
}
const run = () => { if (!frame && visible) { last = 0; frame = requestAnimationFrame(tick); } };
function settleNow() { shown = face; lift = 0; liftTarget = 0; F = Ftarget; draw(); sync(); }
function sync() {
  faceBtns.forEach((b, i) => b.setAttribute('aria-checked', String(i === face)));
  if (document.activeElement !== forceIn) forceIn.value = String(Math.round(Ftarget));
  forceOut.textContent = Math.round(Ftarget) + ' N';
}
function select(i, fromTour) { face = i; if (!fromTour) take(); }
function take() { touring = false; clearTimeout(idle); idle = setTimeout(() => { touring = !still.matches; clock = 0; run(); }, 9000); }
faceBtns.forEach((b, i) => {
  b.addEventListener('click', () => { select(i); still.matches ? settleNow() : run(); });
  b.addEventListener('keydown', (e) => {
    const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!d) return; e.preventDefault(); const n = (face + d + FACES.length) % FACES.length; faceBtns[n].focus(); select(n); still.matches ? settleNow() : run();
  });
});
forceIn.addEventListener('input', () => { Ftarget = Number(forceIn.value); take(); still.matches ? settleNow() : run(); });
new IntersectionObserver((es) => { visible = es[es.length - 1].isIntersecting; if (visible) run(); }, { rootMargin: '120px 0px' }).observe(root);
Ftarget = 10; F = still.matches ? 10 : 0; lift = 0; draw(); sync();
`;

const controls = `<div class="isx-controls">
  <div class="isx-seg" role="radiogroup" aria-label="Jaw face">${FACES.map((f, i) => `<button type="button" role="radio" data-face-btn="${i}" aria-checked="${i === 0}" tabindex="${i === 0 ? 0 : -1}">${f.label}</button>`).join('')}</div>
  <label class="isx-range"><span>Grip force</span><input type="range" min="0" max="${F_MAX}" step="1" value="10" data-force /><output data-force-out>10 N</output></label>
</div>`;

const body = k.plateHtml({
  fig: 'Fig 1',
  title: 'Pressure, not friction',
  hint: 'Pick a jaw face, set the force',
  readout: 'Flat face · 10.0 N on 160 mm² = 0.0625 N/mm²',
  keys: [
    { mark: 'lit', label: 'Jaw face: where the force meets the block' },
    { mark: 'raised', label: 'Spring: its squeeze is the grip force' },
  ],
  caption: 'Friction is F = μN, and contact area is not in it: at the same grip force every face gives the same friction. What the teeth change is pressure. The same 10 N on 40 mm² of tooth tips is four times the pressure of the flat face on 160 mm², so the teeth dig in and lock the object. 20 teeth at 20 N give the same pressure as 10 teeth at 10 N. Example dimensions from my notebook, not measured from the part.',
  body: `<div class="iso-stage">${svg}</div>${controls}`,
});

const html = `<div class="iso isx" id="${ID}" data-theme="dark">${body}</div>\n<script type="module">${(kitScript() + live).replace(/<\/(script)/gi, '<\\/$1')}</script>\n`;
writeFileSync(OUT, html);
console.log('wrote', OUT, (html.length / 1024).toFixed(1), 'KB');
