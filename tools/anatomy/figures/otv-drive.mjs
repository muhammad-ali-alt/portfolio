// Fig: "Steering by speed". The ENES100 Over Terrain Vehicle drives across arena tiles.
// Truth (Team Builders milestone report and mission code):
//   front wheel drive, two Pololu 100:1 12 V gearmotors, one per front wheel (ShareGoo, 3 cm radius)
//   two passive 60 mm mecanum wheels at the back, on 3D printed stands
//   track (between the front wheels) 15.24 cm; acrylic chassis 8.70 x 6.00 in (221 x 152 mm)
//   turning comes only from the two front wheel speeds; measured 46.5 cm/s (6 tiles in 4 s, so a tile is 31 cm)
//   the left motor would not start (a bolt blocked it); the right ran slower; the code drives
//   left at speed 67 and right at 100. The motor driver maps speed s (1..100) to PWM duty
//   750 + 273 (s - 1) / 99 out of 1023, so 67 and 100 are 91% and 100% duty.
// Simplified drawing: chassis, wheels, motors, battery and boards from the CAD layout; the crane
// and index are left off so the drivetrain stays readable.
//
// Build: node tools/anatomy/figures/otv-drive.mjs   (writes src/figures/otv-drive.html)
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as k from '../kit/iso-kit.mjs';
import { kitScript, latheScript } from '../kit/inline-kit.mjs';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '../../../src/figures/otv-drive.html');
const ID = 'fig-otv-drive';
const W = 640, H = 430;

// world: millimetres, x across the arena, y along it, z up
const TILE = 310;
const MAT = { x: -387.5, y: -232.5, w: 775, d: 465, r: 6 };  // 2.5 x 1.5 tiles
const CH = { l: 221, w: 152.4, t: 3 };      // chassis plate
const TRACK = 152.4;                         // front wheel centres apart
const R = 30;                                // wheel radius (both kinds)
const AXLE_Z = R;
const PLATE_Z = 44;                          // underside of the chassis plate
const FRONT = 70, REAR = -78;                // axle positions along the vehicle, from its centre
const V_MAX = 465;                           // mm/s at full duty (measured 46.5 cm/s)
const SLOW = 1 / 3;                          // shown at a third of real speed

const P = k.fitProjection(k.boxCorners(MAT, -6, 70), W, H, { pad: 12, azimuth: 24, elevation: 40 });

function mat() {
  const o = [`<path class="iso-halo" d="${k.haloOf(MAT, -6, 6, P)}"/>`];
  o.push(k.solidSvg(k.slabOf(MAT, -6, 6, P, 6, 1), { tone: 'lo' }));
  // tile seams every 310 mm, run edge to edge
  const lines = [];
  for (let x = MAT.x + TILE; x < MAT.x + MAT.w - 1; x += TILE) lines.push(k.lineOnTop([x, MAT.y + 2], [x, MAT.y + MAT.d - 2], 0, P));
  for (let y = MAT.y + TILE; y < MAT.y + MAT.d - 1; y += TILE) lines.push(k.lineOnTop([MAT.x + 2, y], [MAT.x + MAT.w - 2, y], 0, P));
  o.push(k.lineSvg(lines.join(''), { tone: 'faint' }));
  // start box, taped like the arena's
  const box = { x: MAT.x + 30, y: -60, w: 120, d: 120, r: 0 };
  o.push(k.lineSvg(k.planOutline(box, 0.2, P), { tone: 'lo' }));
  // a tick ruler strip along the near edge, a tick every 31 mm, a major per tile... (10 per tile)
  const strip = { x: MAT.x + 20, y: MAT.y + 8, w: MAT.w - 40, d: 8, r: 1 };
  o.push(k.solidSvg(k.slabOf(strip, 0, 0.6, P, 3), { tone: 'lo', crease: 'none' }));
  const t = k.topTicks(strip.x + 2, strip.x + strip.w - 2, 31, 10, strip.y + 0.8, 0.6, [2.2, 4.6], P);
  o.push(k.lineSvg(t.minor, { tone: 'lo' }), k.lineSvg(t.major, { tone: 'mid' }));
  return o.join('');
}

const svg = k.figureSvg({
  width: W, height: H,
  label: 'The ENES100 vehicle on arena floor tiles, seen from above at an angle. Two motor driven wheels at the front, two free rolling mecanum wheels at the back. Its path is traced on the floor behind it.',
  body: [mat(), '<g data-part="trail"></g>', '<g data-part="car"></g>'],
});

const live = `
const root = document.getElementById(${JSON.stringify(ID)});
const P = ${JSON.stringify(P)};
const MAT = ${JSON.stringify(MAT)}, CH = ${JSON.stringify(CH)};
const TRACK = ${TRACK}, R = ${R}, AXLE_Z = ${AXLE_Z}, PLATE_Z = ${PLATE_Z}, FRONT = ${FRONT}, REAR = ${REAR}, V_MAX = ${V_MAX}, SLOW = ${SLOW};
const svg = root.querySelector('svg');
const carG = svg.querySelector('[data-part="car"]'), trailG = svg.querySelector('[data-part="trail"]');
const readout = root.querySelector('[data-readout]');
const still = matchMedia('(prefers-reduced-motion: reduce)');
const sL = root.querySelector('[data-motor="L"]'), sR = root.querySelector('[data-motor="R"]');
const oL = root.querySelector('[data-out="L"]'), oR = root.querySelector('[data-out="R"]');
const story = [...root.querySelectorAll('[data-story]')];
const note = root.querySelector('[data-note]');
// the motor driver's mapping, from the mission code
const duty = (s) => (s <= 0 || s > 100 ? 0 : (750 + (1023 - 750) * ((s - 1) / 99)) / 1023);
const STORIES = {
  blocked: { L: 100, R: 100, blockL: true, slowR: false, text: 'Step 1. The left motor would not start: a bolt blocked it, so its wheel drags. The right wheel drives the car around the stuck one, into right angle turns.' },
  slow: { L: 100, R: 100, blockL: false, slowR: true, text: 'Step 2. Bolt removed. Both motors get the same command, but the right one runs about 9% slower, so the car curves right.' },
  trim: { L: 67, R: 100, blockL: false, slowR: true, text: 'Step 3. The code drives the left motor at 67 and the right at 100. That is 91% and 100% duty, which evens out the slow right motor, and it runs straight.' },
  free: { L: null, R: null, blockL: false, slowR: true, text: 'Free drive. Set each motor. With two driven wheels the only way to turn is a speed difference; the mecanum wheels at the back just slide along.' },
};
let mode = 'blocked', cfg = STORIES.blocked;
let x = MAT.x + 90, y = 0, th = 0, trail = [[x, y]], spinL = 0, spinR = 0;
let frame = 0, last = 0, visible = false, touring = !still.matches, clock = 0, idle = 0;
const TOUR = ['blocked', 'slow', 'trim'];
function speeds() {
  const cL = cfg.L ?? Number(sL.value), cR = cfg.R ?? Number(sR.value);
  let vL = duty(cL) * V_MAX, vR = duty(cR) * V_MAX * (cfg.slowR ? 0.91 : 1);
  if (cfg.blockL) vL = 0;
  return { cL, cR, vL, vR };
}
function reset() { x = MAT.x + 90; y = 0; th = 0; trail = [[x + FRONT, y]]; }
// rotate a vehicle-frame point (u across, w forward) into the world
const toW = (u, w, z) => [x + u * Math.sin(th) + w * Math.cos(th), y - u * Math.cos(th) + w * Math.sin(th), z];
function box(u, w, lw, ld, z, h, tone) {
  // a box in the vehicle frame (lw across, ld along), as a rotated plan
  const pts = [[u - lw / 2, w - ld / 2], [u + lw / 2, w - ld / 2], [u + lw / 2, w + ld / 2], [u - lw / 2, w + ld / 2]].map(([a, b]) => toW(a, b, 0).slice(0, 2));
  return solidSvg(extrude(pts, z, h, P), { tone });
}
function plate() {
  const n = 6, rr = 10, pts = [];
  const cs = [[CH.w / 2 - rr, CH.l / 2 - rr, 0], [-CH.w / 2 + rr, CH.l / 2 - rr, Math.PI / 2], [-CH.w / 2 + rr, -CH.l / 2 + rr, Math.PI], [CH.w / 2 - rr, -CH.l / 2 + rr, Math.PI * 1.5]];
  for (const [cu, cw, a0] of cs) for (let i = 0; i <= n; i++) { const a = a0 + (i / n) * Math.PI / 2; pts.push(toW(cu + rr * Math.cos(a), cw + rr * Math.sin(a), 0).slice(0, 2)); }
  return solidSvg(extrude(pts, PLATE_Z, CH.t, P), { tone: 'mid' });
}
function wheel(side, w, kind, spin) {
  const u = side * (TRACK / 2 + (kind === 'drive' ? 6 : 4));
  const c = toW(u, w, AXLE_Z), axis = toW(side, w, AXLE_Z).map((v, i) => v - c[i]);
  axis[2] = 0;
  const F = G.frameAlong(c, axis);
  const hw = kind === 'drive' ? 12 : 13;
  if (kind === 'drive') {
    // tyre with a rounded shoulder, then a hub with spokes that turn with the wheel
    const tyre = solidSvg(G.lathe([[-hw, 18], [-hw, 26], [-hw + 2, R - 0.5, 1], [-hw + 5, R, 1], [hw - 5, R, 1], [hw - 2, R - 0.5, 1], [hw, 26], [hw, 18]], F, P, { steps: 40 }), { tone: 'lo' });
    const hub = solidSvg(G.solidOf([[-hw - 0.5, 17], [hw + 0.5, 17]], F, P), { tone: 'mid' });
    return tyre + hub;
  }
  // mecanum: a hub with rollers set at 45 degrees round the rim (these are free rolling)
  const core = solidSvg(G.solidOf([[-hw, 26], [-hw + 1, R, 1], [hw - 1, R, 1], [hw, 26]], F, P, { steps: 40 }), { tone: 'mid' });
  const ribs = G.ribsOf(F, -hw + 1.5, hw - 1.5, R + 0.2, 12, P, { twist: (side > 0 ? 1 : -1) * (2 * (hw - 1.5)) / R, phase: spin });
  return core + lineSvg(ribs, { tone: 'hi' });
}
function motor(side) {
  const c = toW(side * 42, FRONT, AXLE_Z), axis = toW(side, FRONT, AXLE_Z).map((v, i) => v - c[i]); axis[2] = 0;
  const F = G.frameAlong(c, axis);
  return solidSvg(G.solidOf([[-22, 10], [-20, 10.4, 1], [20, 10.4, 1], [22, 10]], F, P, { steps: 28 }), { tone: 'mid' });
}
function car() {
  const s = speeds();
  // parts sorted back to front by the depth of their centres
  const items = [];
  const add = (u, w, z, svgText) => items.push({ d: depthOf(toW(u, w, z), P), svgText });
  add(-TRACK / 2 - 6, FRONT, AXLE_Z, wheel(-1, FRONT, 'drive', spinL));
  add(TRACK / 2 + 6, FRONT, AXLE_Z, wheel(1, FRONT, 'drive', spinR));
  add(-TRACK / 2 - 4, REAR, AXLE_Z, wheel(-1, REAR, 'mecanum', spinL));
  add(TRACK / 2 + 4, REAR, AXLE_Z, wheel(1, REAR, 'mecanum', spinR));
  add(-42, FRONT, AXLE_Z, motor(-1)); add(42, FRONT, AXLE_Z, motor(1));
  // the deck: plate, then what sits on it (battery at the back, boards in the middle)
  const deck = plate() + box(0, -62, 56, 44, PLATE_Z + CH.t, 46, 'mid') + box(-18, 10, 70, 54, PLATE_Z + CH.t, 6, 'mid') + box(40, 18, 34, 44, PLATE_Z + CH.t, 10, 'mid') + box(0, CH.l / 2 - 14, 30, 12, PLATE_Z + CH.t, 16, 'hi');
  add(0, 0, PLATE_Z, deck);
  items.sort((a, b) => a.d - b.d);
  const halo = '<path class="iso-halo" style="filter:blur(4px)" d="' + pathOf([toW(-90, -120, 0), toW(90, -120, 0), toW(90, 120, 0), toW(-90, 120, 0)].map((p) => iso(p, P)), true) + '"/>';
  carG.innerHTML = halo + items.map((i) => i.svgText).join('');
  trailG.innerHTML = trail.length > 1 ? lineSvg(onTop(trail, 0.3, P), { tone: 'lit' }) : '';
  const turn = ((s.vR - s.vL) / TRACK) * 180 / Math.PI;
  const text = 'Left ' + (cfg.blockL ? 'blocked' : s.cL + ' → ' + Math.round(duty(s.cL) * 100) + '%') + ' · Right ' + s.cR + ' → ' + Math.round(duty(s.cR) * 100) + '%' + ' · turning ' + Math.abs(turn).toFixed(0) + '°/s ' + (Math.abs(turn) < 0.5 ? '' : turn > 0 ? 'left' : 'right');
  if (readout.textContent !== text) readout.textContent = text;
}
function step(dt) {
  const s = speeds();
  // differential drive at the front axle: forward speed and turn rate from the two wheels
  const v = (s.vL + s.vR) / 2, w = (s.vR - s.vL) / TRACK, h = dt * SLOW;
  const ax = x + FRONT * Math.cos(th), ay = y + FRONT * Math.sin(th);   // front axle centre
  const nx = ax + v * Math.cos(th) * h, ny = ay + v * Math.sin(th) * h;
  th += w * h;
  x = nx - FRONT * Math.cos(th); y = ny - FRONT * Math.sin(th);
  spinL += (s.vL / R) * h; spinR += (s.vR / R) * h;
  const fa = [x + FRONT * Math.cos(th), y + FRONT * Math.sin(th)];
  const lastP = trail[trail.length - 1];
  if (Math.hypot(fa[0] - lastP[0], fa[1] - lastP[1]) > 4) trail.push(fa);
  if (trail.length > 400) trail.shift();
  // off the mat: start again from the box
  if (Math.abs(y) > MAT.d / 2 - 50 || x > MAT.x + MAT.w - 70 || x < MAT.x + 40) { reset(); return true; }
  return false;
}
function tick(now) {
  const dt = last ? Math.min((now - last) / 1000, 1 / 30) : 1 / 60; last = now;
  if (touring) { clock += dt; const m = TOUR[Math.floor(clock / 7) % TOUR.length]; if (m !== mode) setMode(m, true); }
  step(dt); car();
  frame = visible ? requestAnimationFrame(tick) : 0;
}
const run = () => { if (!frame && visible && !still.matches) { last = 0; frame = requestAnimationFrame(tick); } };
// reduced motion: no driving, the whole path for this setting is drawn at once
function drawWholePath() { reset(); for (let i = 0; i < 900; i++) if (step(1 / 30)) break; car(); }
function setMode(m, fromTour) {
  mode = m; cfg = STORIES[m]; reset();
  story.forEach((b) => b.setAttribute('aria-checked', String(b.dataset.story === m)));
  root.querySelector('.isx-motors').hidden = m !== 'free';
  note.textContent = cfg.text;
  if (!fromTour) { touring = false; clearTimeout(idle); idle = setTimeout(() => { touring = !still.matches; clock = 0; }, 15000); }
  if (still.matches) drawWholePath(); else run();
}
story.forEach((b, i) => {
  b.addEventListener('click', () => setMode(b.dataset.story));
  b.addEventListener('keydown', (e) => {
    const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!d) return; e.preventDefault(); const n = story[(i + d + story.length) % story.length]; n.focus(); setMode(n.dataset.story);
  });
});
for (const [s, o] of [[sL, oL], [sR, oR]]) s.addEventListener('input', () => {
  o.textContent = s.value; touring = false; clearTimeout(idle);
  if (still.matches) drawWholePath(); else run();
});
new IntersectionObserver((es) => { visible = es[es.length - 1].isIntersecting; if (visible) run(); else { cancelAnimationFrame(frame); frame = 0; } }, { rootMargin: '80px 0px' }).observe(root);
setMode('blocked', true);
if (still.matches) drawWholePath(); else car();
`;

const controls = `<div class="isx-controls">
  <div class="isx-seg" role="radiogroup" aria-label="What the vehicle is doing">
    <button type="button" role="radio" data-story="blocked" aria-checked="true" tabindex="0">1 Left motor blocked</button>
    <button type="button" role="radio" data-story="slow" aria-checked="false" tabindex="-1">2 Right motor slow</button>
    <button type="button" role="radio" data-story="trim" aria-checked="false" tabindex="-1">3 Trimmed in code</button>
    <button type="button" role="radio" data-story="free" aria-checked="false" tabindex="-1">Free drive</button>
  </div>
  <div class="isx-motors" hidden>
    <label class="isx-range"><span>Left motor</span><input type="range" min="0" max="100" step="1" value="67" data-motor="L" /><output data-out="L">67</output></label>
    <label class="isx-range"><span>Right motor</span><input type="range" min="0" max="100" step="1" value="100" data-motor="R" /><output data-out="R">100</output></label>
  </div>
  <p class="isx-note" data-note aria-live="polite"></p>
</div>`;

const body = k.plateHtml({
  fig: 'Fig 2',
  title: 'Steering by speed',
  hint: 'Pick a step, or drive it yourself',
  readout: 'Left blocked · Right 100 → 100%',
  keys: [
    { mark: 'lit', label: 'Path of the front axle, traced on the floor' },
    { mark: 'raised', label: 'Driven wheels at the front, free mecanum wheels at the back' },
  ],
  caption: 'Front wheel drive: two 12 V gearmotors turn the front wheels, and the car turns only when their speeds differ (turn rate = speed difference / 15.24 cm track). The two mecanum wheels at the back are not driven; they let the back slide sideways through a turn. Floor tiles are 31 cm, from the 46.5 cm/s measured on video; shown at a third of real speed. The 9% speed gap is worked out from the code (67 and 100 map to 91% and 100% PWM duty), not measured. Drawing simplified from the team CAD, crane and index left off.',
  body: `<div class="iso-stage">${svg}</div>${controls}`,
});

const html = `<div class="iso isx" id="${ID}" data-theme="dark">${body}</div>\n<script type="module">${(kitScript() + latheScript() + live).replace(/<\/(script)/gi, '<\\/$1')}</script>\n`;
writeFileSync(OUT, html);
console.log('wrote', OUT, (html.length / 1024).toFixed(1), 'KB');
