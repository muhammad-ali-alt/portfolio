// The four things on the front page that the arm eats. Each one is a menu button: a race car, a gear, a plane and a wrench.
// Built from simple shapes about 1 long, nose toward +x. `tone` is the step of the arm color a piece takes: 0 is the dark base, 1 the light gripper.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

type Shape = [T.BufferGeometry, number];
const join = (shapes: Shape[]) => mergeGeometries(shapes.map(([g, tone]) => {
  const flat = g.index ? g.toNonIndexed() : g;
  return flat.setAttribute('tone', new T.Float32BufferAttribute(new Float32Array(flat.attributes.position.count).fill(tone), 1));
}))!;
const box = (x: number, y: number, z: number, w: number, h: number, d: number) => new T.BoxGeometry(w, h, d).translate(x, y, z);
/** A disc or a bar with its axis across the car. */
const roll = (x: number, y: number, z: number, r: number, d: number) => new T.CylinderGeometry(r, r, d, 28).rotateX(Math.PI / 2).translate(x, y, z);
const outline = (p: number[][]) => new T.Shape(p.map(([x, y]) => new T.Vector2(x, y)));
const slab = (s: T.Shape, d: number, bevel = 0) => new T.ExtrudeGeometry(s, { depth: d - 2 * bevel, curveSegments: 24, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1 }).translate(0, 0, bevel - d / 2);
const both = (f: (side: number) => Shape[]) => [...f(1), ...f(-1)];

function car() {
  const body = slab(outline([[0.52, 0.05], [0.52, 0.085], [0.2, 0.15], [0.12, 0.15], [0.06, 0.13], [-0.03, 0.15], [-0.07, 0.27], [-0.13, 0.27], [-0.44, 0.15], [-0.44, 0.05]]), 0.13, 0.012);
  return join([
    [box(-0.04, 0.045, 0, 0.72, 0.025, 0.36), 0.05], [body, 0.72], [new T.SphereGeometry(0.052, 18, 12).translate(0.045, 0.185, 0), 1],
    [box(0.52, 0.05, 0, 0.12, 0.022, 0.52), 1], [box(-0.5, 0.29, 0, 0.13, 0.024, 0.4), 1], [box(-0.47, 0.17, 0, 0.03, 0.22, 0.03), 0.2],
    [roll(0.31, 0.115, 0, 0.012, 0.4), 0.1], [roll(-0.33, 0.13, 0, 0.012, 0.4), 0.1],
    ...both((s) => [
      [box(-0.1, 0.105, s * 0.115, 0.34, 0.1, 0.12), 0.5], [box(0.52, 0.075, s * 0.26, 0.15, 0.075, 0.016), 0.4], [box(-0.5, 0.25, s * 0.2, 0.17, 0.15, 0.016), 0.4],
      [roll(0.31, 0.115, s * 0.22, 0.115, 0.1), 0], [roll(0.31, 0.115, s * 0.273, 0.06, 0.012), 0.8], [roll(-0.33, 0.13, s * 0.22, 0.13, 0.13), 0], [roll(-0.33, 0.13, s * 0.288, 0.065, 0.012), 0.8],
    ]),
  ]).translate(0, -0.15, 0);
}

function gear() {
  const N = 11, rim: number[][] = [];
  for (let i = 0; i < N; i++) for (const [at, r] of [[-0.27, 0.34], [-0.17, 0.46], [0.17, 0.46], [0.27, 0.34]]) { const a = ((i + at) / N) * Math.PI * 2; rim.push([Math.cos(a) * r, Math.sin(a) * r]); }
  const wheel = outline(rim), hub = new T.Shape().absarc(0, 0, 0.16, 0, Math.PI * 2, false);
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; wheel.holes.push(new T.Path().absarc(Math.cos(a) * 0.235, Math.sin(a) * 0.235, 0.05, 0, Math.PI * 2, true)); }
  hub.holes.push(new T.Path().absarc(0, 0, 0.075, 0, Math.PI * 2, true)); wheel.holes.push(new T.Path().absarc(0, 0, 0.075, 0, Math.PI * 2, true));
  return join([[slab(wheel, 0.16, 0.012), 0.66], [slab(hub, 0.27, 0.012), 0.95]]);
}

function plane() {
  const hull = new T.LatheGeometry([[0, -0.5], [0.028, -0.49], [0.05, -0.36], [0.092, -0.05], [0.102, 0.15], [0.1, 0.33], [0.082, 0.36], [0, 0.36]].map(([r, y]) => new T.Vector2(r, y)), 28).rotateZ(-Math.PI / 2);
  const wing = (tip: number, root: number, end: number, sweep: number) => slab(outline([[root / 2, 0], [end / 2 - sweep, tip], [-end / 2 - sweep, tip], [-root / 2, 0], [-end / 2 - sweep, -tip], [end / 2 - sweep, -tip]]), 0.026).rotateX(Math.PI / 2);
  return join([
    [hull, 0.7], [roll(0, 0, 0, 0.104, 0.05).rotateY(Math.PI / 2).translate(0.31, 0, 0), 0.1], [new T.SphereGeometry(0.085, 18, 12).scale(1.7, 0.85, 0.72).translate(0.08, 0.085, 0), 0.05],
    [wing(0.52, 0.25, 0.15, 0.03).translate(0.13, -0.035, 0), 0.95], [wing(0.2, 0.13, 0.08, 0.03).translate(-0.43, 0.02, 0), 0.95],
    [slab(outline([[-0.34, 0.03], [-0.45, 0.2], [-0.53, 0.2], [-0.5, 0.02]]), 0.024), 0.5],
    ...both((s) => [[roll(0.17, -0.17, s * 0.13, 0.045, 0.035), 0], [box(0.17, -0.1, s * 0.115, 0.018, 0.12, 0.018), 0.2]]),
  ]);
}
const propeller = () => join([[box(0, 0, 0, 0.018, 0.4, 0.045), 0], [new T.ConeGeometry(0.04, 0.08, 16).rotateZ(-Math.PI / 2).translate(0.02, 0, 0), 1]]).translate(0.385, 0, 0);

function wrench() {
  const jaw = new T.Shape(), a = 0.62, r = 0.17; // an open end, turned a little like a real one, and a ring with a hex hole
  jaw.absarc(0, 0, r, a, Math.PI * 2 - a, false); jaw.lineTo(-0.03, -Math.sin(a) * r * 0.92); jaw.lineTo(-0.075, 0); jaw.lineTo(-0.03, Math.sin(a) * r * 0.92); jaw.closePath();
  const ring = new T.Shape().absarc(0, 0, 0.135, 0, Math.PI * 2, false), hex = new T.Path();
  hex.setFromPoints([5, 4, 3, 2, 1, 0, 5].map((i) => new T.Vector2(Math.cos((i * Math.PI) / 3) * 0.08, Math.sin((i * Math.PI) / 3) * 0.08))); ring.holes.push(hex);
  return join([[slab(jaw, 0.1, 0.01).rotateZ(0.26).translate(0.37, 0, 0), 0.62], [slab(ring, 0.1, 0.01).translate(-0.4, 0, 0), 0.62], [slab(outline([[0.26, 0.05], [-0.29, 0.042], [-0.29, -0.042], [0.26, -0.05]]), 0.06, 0.012), 0.36]]);
}

/** The shape, a second one that spins (the propeller), how it is turned toward the visitor (radians), how big it is next to the others, and how fast it turns by itself. */
export const TOYS: Record<string, { make: () => T.BufferGeometry; spinner?: () => T.BufferGeometry; tilt: [number, number, number]; size: number; turn?: number }> = {
  car: { make: car, tilt: [0.42, 0.62, 0], size: 1 },
  gear: { make: gear, tilt: [0.2, 0.55, 0], size: 0.74, turn: 0.5 },
  plane: { make: plane, spinner: propeller, tilt: [0.62, 0.45, 0.06], size: 0.96 },
  wrench: { make: wrench, tilt: [0.3, 0.4, 0.3], size: 0.98 },
};
export const nut = () => { const s = outline([0, 1, 2, 3, 4, 5].map((i) => [Math.cos((i * Math.PI) / 3), Math.sin((i * Math.PI) / 3)])); s.holes.push(new T.Path().absarc(0, 0, 0.5, 0, Math.PI * 2, true)); return slab(s, 0.8); };
