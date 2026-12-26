// The four things on the front page that the arm eats. Each one is a menu button: a race car, a gear, a plane and a wrench.
// Built from simple shapes about 1 long, nose toward +x. `tone` is the step of the arm color a piece takes: 0 is the dark base, 1 the light gripper.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

type Shape = [T.BufferGeometry, number];
const join = (shapes: Shape[]) => mergeGeometries(shapes.map(([g, tone]) => {
  const flat = g.index ? g.toNonIndexed() : g;
  flat.deleteAttribute('uv');
  return flat.setAttribute('tone', new T.Float32BufferAttribute(new Float32Array(flat.attributes.position.count).fill(tone), 1));
}))!;
const box = (x: number, y: number, z: number, w: number, h: number, d: number) => new T.BoxGeometry(w, h, d).translate(x, y, z);
/** A disc or a bar with its axis across the car. */
const roll = (x: number, y: number, z: number, r: number, d: number) => new T.CylinderGeometry(r, r, d, 28).rotateX(Math.PI / 2).translate(x, y, z);
const outline = (p: number[][]) => new T.Shape(p.map(([x, y]) => new T.Vector2(x, y)));
const slab = (s: T.Shape, d: number, bevel = 0) => new T.ExtrudeGeometry(s, { depth: d - 2 * bevel, curveSegments: 24, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1 }).translate(0, 0, bevel - d / 2);
const both = (f: (side: number) => Shape[]) => [...f(1), ...f(-1)];

/** A smooth body through cross sections from front to back: where it is (x), its bottom and top, half its width, its middle (z), and how square it is (2 is an oval). */
function loft(rings: { x: number; y0: number; y1: number; w: number; z?: number; k?: number }[], n = 28) {
  const at: number[] = [], ix: number[] = [];
  for (const { x, y0, y1, w, z = 0, k = 2.6 } of rings) for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), round = (v: number) => Math.sign(v) * Math.abs(v) ** (2 / k);
    at.push(x, (y0 + y1) / 2 + (round(s) * (y1 - y0)) / 2, z + round(c) * w);
  }
  rings.forEach((_, r) => { if (r) for (let i = 0; i < n; i++) { const j = (i + 1) % n, p = (r - 1) * n, q = r * n; ix.push(p + i, p + j, q + i, p + j, q + j, q + i); } });
  for (let i = 1; i < n - 1; i++) { ix.push(0, i + 1, i); const e = (rings.length - 1) * n; ix.push(e, e + i, e + i + 1); }
  const g = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(at, 3)); g.setIndex(ix); g.computeVertexNormals();
  return g;
}
/** A round bar from one point to another. */
function bar(a: number[], b: number[], r: number) {
  const p = new T.Vector3(...(a as [number, number, number])), d = new T.Vector3(...(b as [number, number, number])).sub(p), q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.clone().normalize());
  return new T.CylinderGeometry(r, r, d.length(), 8).applyQuaternion(q).translate(...p.addScaledVector(d, 0.5).toArray());
}

// The race car, in meters: 5.5 long, 2 wide, 3.6 between the axles, like the rules ask. CARBON is black, the rest is the color of the arm.
const CARBON = -1, FRONT = 1.75, REAR = -1.85, HUB = 0.36, CAR = 1 / 5.5;
const wing = (x: number, y: number, chord: number, span: number, tilt: number) => slab(outline([[chord / 2, 0], [chord * 0.2, 0.022], [-chord * 0.25, 0.016], [-chord / 2, 0], [-chord * 0.1, -0.012]]), span).rotateZ(tilt).translate(x, y, 0);
function car() {
  const halo = new T.CatmullRomCurve3([[-0.42, 0.74, 0.3], [0.05, 0.84, 0.31], [0.42, 0.86, 0.2], [0.55, 0.86, 0], [0.42, 0.86, -0.2], [0.05, 0.84, -0.31], [-0.42, 0.74, -0.3]].map((v) => new T.Vector3(...(v as [number, number, number]))));
  return join([
    // nose and survival cell, then the engine cover running down to the gearbox
    [loft([{ x: 2.66, y0: 0.17, y1: 0.25, w: 0.07 }, { x: 2.5, y0: 0.17, y1: 0.31, w: 0.11 }, { x: 2.1, y0: 0.2, y1: 0.43, w: 0.14 }, { x: 1.6, y0: 0.22, y1: 0.56, w: 0.19 }, { x: 1.05, y0: 0.17, y1: 0.64, w: 0.26 }, { x: 0.62, y0: 0.12, y1: 0.67, w: 0.33 }, { x: -0.4, y0: 0.1, y1: 0.66, w: 0.36 }, { x: -1.2, y0: 0.1, y1: 0.56, w: 0.3 }, { x: -2, y0: 0.16, y1: 0.42, w: 0.15 }, { x: -2.3, y0: 0.2, y1: 0.36, w: 0.08 }]), 0.62],
    [loft([{ x: -0.36, y0: 0.55, y1: 0.98, w: 0.14 }, { x: -0.5, y0: 0.5, y1: 1, w: 0.17 }, { x: -0.9, y0: 0.45, y1: 0.94, w: 0.17 }, { x: -1.5, y0: 0.4, y1: 0.76, w: 0.11 }, { x: -2.1, y0: 0.34, y1: 0.54, w: 0.05 }]), 0.62],
    [loft([{ x: -0.345, y0: 0.76, y1: 0.95, w: 0.1 }, { x: -0.37, y0: 0.76, y1: 0.95, w: 0.1 }]), CARBON],
    [slab(outline([[-1, 0.9], [-1.5, 0.74], [-2.1, 0.5], [-2.2, 0.78], [-1.7, 0.86]]), 0.014), 0.62],
    // cockpit, helmet, halo
    [new T.SphereGeometry(1, 28, 12).scale(0.44, 0.05, 0.25).translate(0.16, 0.665, 0), CARBON], [new T.SphereGeometry(0.135, 24, 16).scale(1.1, 1, 0.95).translate(0, 0.76, 0), 1],
    [new T.TubeGeometry(halo, 40, 0.032, 10), CARBON], [bar([0.55, 0.86, 0], [0.86, 0.63, 0], 0.026), CARBON],
    // floor and wings
    [slab(outline([[1, 0.2], [0.8, 0.52], [0.3, 0.78], [-1.35, 0.78], [-1.6, 0.52], [-2.35, 0.48], [-2.35, -0.48], [-1.6, -0.52], [-1.35, -0.78], [0.3, -0.78], [0.8, -0.52], [1, -0.2]]), 0.04).rotateX(Math.PI / 2).translate(0, 0.07, 0), CARBON],
    [wing(2.62, 0.1, 0.24, 1.96, 0.06), CARBON], [wing(2.44, 0.15, 0.2, 1.96, 0.24), 0.62], [wing(2.29, 0.215, 0.18, 1.96, 0.42), 0.62], [wing(2.17, 0.29, 0.14, 1.96, 0.6), CARBON],
    [wing(-2.4, 0.86, 0.34, 0.96, 0.16), CARBON], [wing(-2.6, 0.95, 0.2, 0.96, 0.62), 0.62], [wing(-2.42, 0.42, 0.22, 0.8, 0.3), CARBON], [bar([-2.25, 0.3, 0], [-2.38, 0.85, 0], 0.025), CARBON],
    ...both((s) => [
      // side pods, with a dark mouth, tucked in toward the back
      [loft([{ x: 0.42, y0: 0.3, y1: 0.6, w: 0.17, z: s * 0.49, k: 4 }, { x: 0.2, y0: 0.2, y1: 0.62, w: 0.24, z: s * 0.48, k: 4 }, { x: -0.4, y0: 0.12, y1: 0.6, w: 0.27, z: s * 0.45, k: 3.4 }, { x: -1.1, y0: 0.1, y1: 0.47, w: 0.22, z: s * 0.37 }, { x: -1.7, y0: 0.1, y1: 0.33, w: 0.12, z: s * 0.24 }]), 0.62],
      [loft([{ x: 0.432, y0: 0.35, y1: 0.55, w: 0.13, z: s * 0.49, k: 4 }, { x: 0.41, y0: 0.35, y1: 0.55, w: 0.13, z: s * 0.49, k: 4 }]), CARBON],
      [slab(outline([[2.72, 0.05], [2.74, 0.12], [2.3, 0.34], [2.08, 0.36], [2.08, 0.05]]), 0.02).translate(0, 0, s * 0.985), CARBON],
      [slab(outline([[-2.12, 0.42], [-2.2, 0.98], [-2.3, 1.02], [-2.72, 1.02], [-2.66, 0.62], [-2.5, 0.4]]), 0.02).translate(0, 0, s * 0.485), 0.62],
      [box(0.66, 0.74, s * 0.5, 0.05, 0.07, 0.15), CARBON], [bar([0.62, 0.62, s * 0.3], [0.65, 0.72, s * 0.46], 0.01), CARBON],
      // wishbones
      ...[[1.98, 0.5], [1.5, 0.52]].map(([x, y]): Shape => [bar([x, y, s * 0.14], [FRONT, 0.47, s * 0.74], 0.014), CARBON]), ...[[2, 0.27], [1.45, 0.27]].map(([x, y]): Shape => [bar([x, y, s * 0.14], [FRONT, 0.25, s * 0.74], 0.014), CARBON]),
      ...[[-1.5, 0.42], [-2.1, 0.4]].map(([x, y]): Shape => [bar([x, y, s * 0.12], [REAR, 0.47, s * 0.66], 0.016), CARBON]), [bar([REAR, HUB, s * 0.1], [REAR, HUB, s * 0.66], 0.024), CARBON], [bar([-1.4, 0.2, s * 0.14], [REAR, 0.25, s * 0.66], 0.016), CARBON],
    ]),
  ]).translate(0, -0.5, 0).scale(CAR, CAR, CAR);
}
/** Both wheels of an axle, around the middle of the axle: a tire with round shoulders, a thin colored ring and a rim with spokes. */
const axle = (width: number) => () => join(both((s) => {
  const z = s * (1 - width / 2), h = width / 2, face = z + s * (h - 0.012), tire = [[0.235, -h], [0.33, -h], [0.352, -h + 0.02], [0.36, -h + 0.05], [0.36, h - 0.05], [0.352, h - 0.02], [0.33, h], [0.235, h]].map(([r, y]) => new T.Vector2(r, y));
  return [
    [new T.LatheGeometry(tire, 44).rotateX(Math.PI / 2).translate(0, 0, z), CARBON], [new T.RingGeometry(0.285, 0.302, 44).rotateY(s > 0 ? 0 : Math.PI).translate(0, 0, z + s * (h + 0.002)), 0.75],
    [roll(0, 0, z, 0.236, width - 0.06), CARBON], [roll(0, 0, face, 0.05, 0.03), 0.9],
    ...[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i): Shape => [box(0.13, 0, face, 0.2, 0.022, 0.018).rotateZ((i / 10) * Math.PI * 2), 0.3]),
  ];
})).scale(CAR, CAR, CAR);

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
  const wings = (tip: number, root: number, end: number, sweep: number) => slab(outline([[root / 2, 0], [end / 2 - sweep, tip], [-end / 2 - sweep, tip], [-root / 2, 0], [-end / 2 - sweep, -tip], [end / 2 - sweep, -tip]]), 0.026).rotateX(Math.PI / 2);
  return join([
    [hull, 0.7], [roll(0, 0, 0, 0.104, 0.05).rotateY(Math.PI / 2).translate(0.31, 0, 0), 0.1], [new T.SphereGeometry(0.085, 18, 12).scale(1.7, 0.85, 0.72).translate(0.08, 0.085, 0), 0.05],
    [wings(0.52, 0.25, 0.15, 0.03).translate(0.13, -0.035, 0), 0.95], [wings(0.2, 0.13, 0.08, 0.03).translate(-0.43, 0.02, 0), 0.95],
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

/** The shape, a second one that spins (the propeller), wheels that roll with where their axle is, how it is turned toward the visitor (radians), how big it is next to the others, and how fast it turns by itself. */
export const TOYS: Record<string, { make: () => T.BufferGeometry; spinner?: () => T.BufferGeometry; wheels?: [() => T.BufferGeometry, number, number][]; tilt: [number, number, number]; size: number; turn?: number }> = {
  car: { make: car, wheels: [[axle(0.305), FRONT * CAR, (HUB - 0.5) * CAR], [axle(0.405), REAR * CAR, (HUB - 0.5) * CAR]], tilt: [0.36, Math.PI + 0.6, 0], size: 1.12 },
  gear: { make: gear, tilt: [0.2, 0.55, 0], size: 0.74, turn: 0.5 },
  plane: { make: plane, spinner: propeller, tilt: [0.62, 0.45, 0.06], size: 0.96 },
  wrench: { make: wrench, tilt: [0.3, 0.4, 0.3], size: 0.98 },
};
