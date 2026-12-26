// A drawing that unfolds: every corner of a vehicle starts in a small picture and moves out to its own place.
// Neighbors start next to each other and leave at the same moment, so the lines bend and stretch but never come apart.
import * as T from 'three';
import type { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';

const STEPS = 120; // directions around the middle
const mod = (n: number) => ((n % STEPS) + STEPS) % STEPS;
/** How far something reaches in the direction x, y, between the two measured directions next to it. */
function reach(rim: number[], x: number, y: number) {
  const d = ((Math.atan2(y, x) / (2 * Math.PI)) * STEPS + STEPS) % STEPS, i = Math.floor(d);
  return rim[mod(i)] + (rim[mod(i + 1)] - rim[mod(i)]) * (d - i);
}
/** How far the outlines reach in every direction. */
const outline = (loops: number[][][]) => Array.from({ length: STEPS }, (_, k) => {
  const c = Math.cos((k / STEPS) * 2 * Math.PI), s = Math.sin((k / STEPS) * 2 * Math.PI); let far = 0;
  for (const loop of loops) loop.forEach(([x, y], i) => { // where the ray crosses this side
    const [px, py] = loop.at(i - 1)!, dx = x - px, dy = y - py, across = c * dy - s * dx, t = (px * dy - py * dx) / across, u = (px * s - py * c) / across;
    if (Math.abs(across) > 1e-9 && u >= -1e-6 && u <= 1 + 1e-6 && t > far) far = t;
  });
  return far;
});
/**
 * Gives every corner of `node` its place in the picture (in dots, y up) and its turn: what is nearest to `from` (in the vehicle) goes first. `turned` is how the vehicle will be seen.
 * car: the wheel at `from` is the picture, `dots` to a length, and the rest of the car waits in its rim. rocket: the small one in the picture, `dots` long, standing up.
 * jet: squeezed into the outlines. drone: all in one point, and it comes out from right to left.
 */
export function seed(kind: string, node: T.Object3D, turned: number[], loops: number[][][], from: T.Vector3, dots = 0) {
  const spin = new T.Matrix4().makeRotationFromEuler(new T.Euler(turned[0], turned[1], turned[2])), flat = new T.Matrix4(), v = new T.Vector3(), center = from.clone().applyMatrix4(spin);
  const all: { x: number; y: number; z: number; to: Float32Array; i: number }[] = [];
  node.updateMatrixWorld(true); flat.copy(node.matrixWorld).invert().premultiply(spin);
  node.traverse((o) => {
    const g = (o as T.Mesh).geometry, m = new T.Matrix4().multiplyMatrices(flat, o.matrixWorld);
    if (!g || g.attributes.seed) return; // an outline shares the shape it goes around
    const lines = (o as LineSegments2).isLineSegments2;
    for (const [at, name] of lines ? [['instanceStart', 'seedA'], ['instanceEnd', 'seedB']] : [['position', 'seed']]) {
      const p = g.attributes[at], to = new Float32Array(p.count * 4);
      for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m).sub(center); all.push({ x: v.x, y: v.y, z: v.z, to, i: i * 4 }); }
      g.setAttribute(name, lines ? new T.InstancedBufferAttribute(to, 4) : new T.BufferAttribute(to, 4));
    }
  });
  let far = 0, left = 0, right = 0;
  for (const l of all) { far = Math.max(far, Math.hypot(l.x, l.y)); left = Math.min(left, l.x); right = Math.max(right, l.x); }
  if (kind === 'drone') { for (const l of all) l.to[l.i + 3] = (right - l.x) / (right - left); return; }
  if (kind === 'rocket') {
    v.set(1, 0, 0).applyMatrix4(spin); const up = Math.PI / 2 - Math.atan2(v.y, v.x), c = Math.cos(up) * dots, s = Math.sin(up) * dots;
    for (const l of all) l.to.set([l.x * c - l.y * s, l.x * s + l.y * c, l.z * dots, (right - l.x) / (right - left)], l.i);
    return;
  }
  if (kind === 'car') { for (const l of all) { const r = Math.hypot(l.x, l.y), k = Math.min(dots, 16.5 / r); l.to.set([l.x * k, l.y * k, l.z * k, r / far], l.i); } return; }
  // how far the vehicle reaches in every direction, smoothed so that neighbors stay neighbors
  let rim = Array<number>(STEPS).fill(0); const shape = outline(loops);
  for (const l of all) { const k = mod(Math.round((Math.atan2(l.y, l.x) / (2 * Math.PI)) * STEPS)); rim[k] = Math.max(rim[k], Math.hypot(l.x, l.y)); }
  rim = rim.map((_, k) => Math.max(...[-3, -2, -1, 0, 1, 2, 3].map((d) => rim[mod(k + d)]), far * 0.05));
  for (let n = 0; n < 3; n++) rim = rim.map((r, k) => (rim[mod(k - 1)] + r + rim[mod(k + 1)]) / 3);
  for (const l of all) { const k = reach(shape, l.x, l.y) / reach(rim, l.x, l.y); l.to.set([l.x * k, l.y * k, l.z * k, Math.hypot(l.x, l.y) / far], l.i); }
}
