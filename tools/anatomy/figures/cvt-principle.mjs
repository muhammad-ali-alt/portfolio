// Fig: "How a CVT changes ratio". General principle, drawn before the MA-002 redesign:
// not the Terps Racing CVT and not measured from one. Two pulleys, each a fixed cone half and
// a sliding cone half. Closing the drive pulley's halves pushes the belt out to a larger
// radius; the belt is a fixed length, so it is pulled down into the driven pulley, whose
// halves spread apart. Ratio = driven radius / drive radius.
// Lying flat (shafts vertical) so the sliding halves read as moving along their shafts.
//
// Build: node tools/anatomy/figures/cvt-principle.mjs   (writes src/figures/cvt-principle.html)
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as k from '../kit/iso-kit.mjs';
import { kitScript, latheScript } from '../kit/inline-kit.mjs';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '../../../src/figures/cvt-principle.html');
const ID = 'fig-cvt';
const W = 640, H = 400;

const PLATE = { x: -150, y: -70, w: 300, d: 140, r: 8 };
const C = 150;                       // centre distance
const A = [-C / 2, 0], B = [C / 2, 0];
const RMAX = 52, HUB = 9, SLOPE = 0.28, BW = 7, BASE = 22;  // sheave size, cone slope, belt thickness, fixed half height
const R1MIN = 18, R1MAX = 34;        // drive pulley's belt radius from idle to full
// the belt keeps one length: open belt L = 2C + π(r1 + r2) + (r2 − r1)² / C
const LEN = (r1, r2) => 2 * C + Math.PI * (r1 + r2) + ((r2 - r1) ** 2) / C;
const L0 = LEN(R1MIN, 46);
const r2Of = (r1) => { let lo = 5, hi = RMAX; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; LEN(r1, m) > L0 ? (hi = m) : (lo = m); } return (lo + hi) / 2; };
// where the sliding half must sit for the belt to ride at radius r
const gapFor = (r) => BW + 2 * SLOPE * (RMAX - r);

const P = k.fitProjection([...k.boxCorners(PLATE, -14, 0), [A[0], A[1], 110], [B[0], B[1], 110]], W, H, { pad: 22, azimuth: 38, elevation: 34 });

function plate() {
  const o = [`<path class="iso-halo" d="${k.haloOf(PLATE, -14, 10, P)}"/>`];
  for (const [x, y] of k.corners(PLATE, 20).sort((a, b) => k.depthOf([a[0], a[1], 0], P) - k.depthOf([b[0], b[1], 0], P))) {
    o.push(k.solidSvg(k.cylinder(x, y, 6, -14, 4, P, 24), { tone: 'mid' }));
  }
  o.push(k.solidSvg(k.slabOf(PLATE, -10, 10, P, 8, 1.4), { tone: 'mid' }));
  o.push(k.lineSvg(k.planOutline(k.insetPlan(PLATE, 5), 0, P), { tone: 'lo' }));
  const sc = k.corners(PLATE, 9);
  o.push(k.dotsSvg(sc.map(([x, y]) => k.iso([x, y, 0], P)), { size: 0.5 }));
  // pillow blocks under each shaft
  for (const [x, y] of [A, B]) {
    const pb = { x: x - 18, y: y - 12, w: 36, d: 24, r: 2 };
    o.push(k.solidSvg(k.slabOf(pb, 0, 10, P, 3, 0.6), { tone: 'mid' }));
    o.push(k.dotsSvg([k.iso([pb.x + 4, y, 10], P), k.iso([pb.x + pb.w - 4, y, 10], P)], { size: 0.45 }));
  }
  return o.join('');
}

const svg = k.figureSvg({
  width: W, height: H,
  label: 'A continuously variable transmission lying flat on a plate: a drive pulley and a driven pulley, each made of a fixed cone half and a sliding cone half, joined by a belt. Raising engine speed closes the drive pulley and opens the driven one.',
  body: [plate(), '<g data-part="cvt"></g>'],
});

const live = `
const root = document.getElementById(${JSON.stringify(ID)});
const P = ${JSON.stringify(P)};
const A = ${JSON.stringify(A)}, B = ${JSON.stringify(B)}, C = ${C}, RMAX = ${RMAX}, HUB = ${HUB}, SLOPE = ${SLOPE}, BW = ${BW}, BASE = ${BASE}, R1MIN = ${R1MIN}, R1MAX = ${R1MAX};
const LEN = ${LEN.toString()};
const L0 = ${L0};
const r2Of = ${r2Of.toString()};
const gapFor = ${gapFor.toString()};
const g = root.querySelector('[data-part="cvt"]');
const readout = root.querySelector('[data-readout]');
const speedIn = root.querySelector('[data-speed]'), speedOut = root.querySelector('[data-speed-out]');
const still = matchMedia('(prefers-reduced-motion: reduce)');
let s = 0.15, sT = 0.15, spinA = 0, spinB = 0, frame = 0, last = 0, visible = false, touring = !still.matches, clock = 0, idle = 0;
// engine speed share -> drive radius: below engagement the belt sits at the smallest radius
const r1Of = (v) => v < 0.3 ? R1MIN : R1MIN + (R1MAX - R1MIN) * Math.min(1, (v - 0.3) / 0.7);
const F = (c, z) => G.frameAlong([c[0], c[1], z], [0, 0, 1]);
// one pulley: fixed half below, belt, sliding half above (it is cut where the belt wraps, so it is drawn after)
function sheaves(c, r, spin, flip) {
  const gap = gapFor(r), t = SLOPE * (RMAX - HUB);
  const fixedZ = BASE, slideZ = BASE + 2 + t + gap - 2;
  const lower = solidSvg(G.lathe([[0, HUB], [0, RMAX], [2, RMAX], [2 + t, HUB]], F(c, fixedZ - 2), P, { steps: 56 }), { tone: 'mid' });
  const upper = solidSvg(G.lathe([[0, HUB], [t, RMAX], [t + 2, RMAX], [t + 2, HUB]], F(c, slideZ - t), P, { steps: 56 }), { tone: flip ? 'hi' : 'mid' });
  const marks = lineSvg(G.ribsOf(F(c, slideZ - t), t + 2, t + 2.01, RMAX - 6, 3, P, { phase: spin }), { tone: 'lo' });
  const shaft = solidSvg(cylinder(c[0], c[1], HUB - 3, 10, slideZ + 14 - 10, P, 24), { tone: 'mid', crease: 'none' });
  const cap = solidSvg(cylinder(c[0], c[1], HUB + 2, slideZ + 2, 6, P, 28, 0.4), { tone: 'mid' });
  return { lower: shaft + lower, upper: upper + marks + cap, beltZ: fixedZ + 2 + SLOPE * (RMAX - r) + BW / 2 };
}
// open belt: two tangent spans and the arcs that wrap each pulley
function beltLoop(r1, z1, r2, z2, off) {
  const ra = r1 + off, rb = r2 + off, phi = Math.asin((rb - ra) / C), pts = [];
  const n = 40;
  // wrap on the drive pulley: the back side (left), from top tangent round to bottom tangent
  for (let i = 0; i <= n; i++) { const a = Math.PI / 2 + phi + (i / n) * (Math.PI - 2 * phi); pts.push([A[0] + ra * Math.cos(a), A[1] + ra * Math.sin(a), z1]); }
  for (let i = 0; i <= n; i++) { const a = -Math.PI / 2 + phi + (i / n) * (Math.PI - 2 * phi); pts.push([B[0] + rb * Math.cos(a), B[1] + rb * Math.sin(a), z2]); }
  return pts;
}
function draw() {
  const r1 = r1Of(s), r2 = r2Of(r1);
  const pa = sheaves(A, r1, spinA, true), pb = sheaves(B, r2, spinB, false);
  const outer = beltLoop(r1, pa.beltZ, r2, pb.beltZ, BW / 2), inner = beltLoop(r1, pa.beltZ, r2, pb.beltZ, -BW / 2);
  const loop = (pts) => pathOf(pts.map((p) => iso(p, P)), true);
  // cogs across the belt, moving with it, so the belt reads as running
  const cogs = []; const total = outer.length;
  const step = 6, phase = ((spinA * r1) % step + step) % step;
  for (let i = 0; i < total; i++) if (Math.floor((i + phase) % step) === 0) cogs.push(pathOf([iso(outer[i], P), iso(inner[i], P)]));
  g.innerHTML = pa.lower + pb.lower
    + lineSvg(loop(outer) + loop(inner), { tone: 'hi' }) + lineSvg(cogs.join(''), { tone: 'lo' })
    + pa.upper + pb.upper;
  const ratio = r2 / r1;
  const text = 'Drive radius ' + r1.toFixed(0) + ' · driven radius ' + r2.toFixed(0) + ' · ratio ' + ratio.toFixed(2) + ' : 1' + (s < 0.3 ? ' · below engagement' : ratio > 1.6 ? ' · low gear' : ratio < 1.0 ? ' · high gear' : '');
  if (readout.textContent !== text) readout.textContent = text;
}
function tick(now) {
  const dt = last ? Math.min((now - last) / 1000, 1 / 30) : 1 / 60; last = now;
  if (touring) { clock += dt; sT = 0.15 + 0.85 * (0.5 - 0.5 * Math.cos(clock * 0.45)); }
  s += (sT - s) * (1 - Math.exp(-dt / 0.6));
  const r1 = r1Of(s), w = s < 0.3 ? 0.6 + s * 4 : 1.8 + s * 6;   // drive shaft turns faster with engine speed
  spinA += w * dt; spinB += w * (r1 / r2Of(r1)) * dt * (s < 0.3 ? 0 : 1);
  draw(); if (document.activeElement !== speedIn) { speedIn.value = String(Math.round(sT * 100)); speedOut.textContent = Math.round(sT * 100) + '%'; }
  frame = visible ? requestAnimationFrame(tick) : 0;
}
const run = () => { if (!frame && visible && !still.matches) { last = 0; frame = requestAnimationFrame(tick); } };
speedIn.addEventListener('input', () => {
  sT = Number(speedIn.value) / 100; speedOut.textContent = speedIn.value + '%'; touring = false; clearTimeout(idle);
  idle = setTimeout(() => { touring = !still.matches; clock = 0; }, 9000);
  if (still.matches) { s = sT; draw(); } else run();
});
new IntersectionObserver((es) => { visible = es[es.length - 1].isIntersecting; if (visible) run(); else { cancelAnimationFrame(frame); frame = 0; } }, { rootMargin: '80px 0px' }).observe(root);
draw();
`;

const controls = `<div class="isx-controls">
  <label class="isx-range"><span>Engine speed</span><input type="range" min="0" max="100" step="1" value="15" data-speed /><output data-speed-out>15%</output></label>
</div>`;

const body = k.plateHtml({
  fig: 'Fig 1',
  title: 'How a CVT changes ratio',
  hint: 'Set the engine speed',
  readout: '',
  keys: [
    { mark: 'lit', label: 'Belt: one fixed length' },
    { mark: 'raised', label: 'Sliding cone halves: the gap sets where the belt rides' },
  ],
  caption: 'The general principle, drawn before my redesign: not the Terps Racing CVT and not to its sizes. As engine speed rises, the drive pulley’s halves close and push the belt out to a bigger radius. The belt cannot stretch, so it is pulled down into the driven pulley, whose halves spread apart. Ratio is driven radius over drive radius, so it falls smoothly from low gear to high gear with no steps. Lying flat here so the sliding halves are easy to see.',
  body: `<div class="iso-stage">${svg}</div>${controls}`,
});

const html = `<div class="iso isx" id="${ID}" data-theme="dark">${body}</div>\n<script type="module">${(kitScript() + latheScript() + live).replace(/<\/(script)/gi, '<\\/$1')}</script>\n`;
writeFileSync(OUT, html);
console.log('wrote', OUT, (html.length / 1024).toFixed(1), 'KB');
