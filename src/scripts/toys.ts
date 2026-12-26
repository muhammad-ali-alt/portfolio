// The four vehicles on the front page. Each one is a menu button: an F1 car, a racing drone, a jet and a rocket.
// Built in code about 1 long, nose toward +x. `tone` is the step of the arm color a piece takes: 0 is the dark base, 1 the light gripper, CARBON is black, NAVY dark blue, WHITE white.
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

/** Joins rings of points into one closed skin, whichever way around they were drawn. */
function skin(rings: number[][][]) {
  const n = rings[0].length, at = rings.flat(2), ix: number[] = [], e = (rings.length - 1) * n; let volume = 0;
  rings.forEach((_, r) => { if (r) for (let i = 0; i < n; i++) { const k = (i + 1) % n, p = (r - 1) * n, q = r * n; ix.push(p + i, p + k, q + i, p + k, q + k, q + i); } });
  for (let i = 1; i < n - 1; i++) ix.push(0, i + 1, i, e, e + i, e + i + 1);
  const point = (i: number) => new T.Vector3().fromArray(at, i * 3);
  for (let i = 0; i < ix.length; i += 3) volume += point(ix[i]).dot(point(ix[i + 1]).cross(point(ix[i + 2])));
  if (volume < 0) ix.reverse();
  const g = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(at, 3)); g.setIndex(ix); g.computeVertexNormals();
  return g;
}
/** A smooth body through cross sections from front to back: where it is (x), its bottom and top, half its width, its middle (z), and how square it is (2 is an oval). */
const loft = (rings: { x: number; y0: number; y1: number; w: number; z?: number; k?: number }[], n = 22) => skin(rings.map(({ x, y0, y1, w, z = 0, k = 2.6 }) => Array.from({ length: n }, (_, i) => {
  const a = (i / n) * Math.PI * 2, round = (v: number) => Math.sign(v) * Math.abs(v) ** (2 / k);
  return [x, (y0 + y1) / 2 + (round(Math.sin(a)) * (y1 - y0)) / 2, z + round(Math.cos(a)) * w];
})));
/** A wing that follows a line from tip to tip and may bend: [x, y, z, chord, how far its back end is raised (radians)]. */
const foil = (line: number[][]) => skin(line.map(([x, y, z, chord, up], i) => {
  const [, y0, z0] = line[Math.max(0, i - 1)], [, y1, z1] = line[Math.min(line.length - 1, i + 1)], l = Math.hypot(y1 - y0, z1 - z0), ny = (z1 - z0) / l, nz = (y0 - y1) / l;
  return [[0.5, 0], [0.32, 0.045], [0.05, 0.06], [-0.25, 0.035], [-0.5, 0.004], [-0.5, -0.004], [-0.2, 0], [0.32, -0.035]].map(([a, b]) => {
    const u = (a * Math.cos(up) + b * Math.sin(up)) * chord, v = (b * Math.cos(up) - a * Math.sin(up)) * chord;
    return [x + u, y + ny * v, z + nz * v];
  });
}));
const lathe = (p: number[][], n = 32) => new T.LatheGeometry(p.map(([r, x]) => new T.Vector2(r, x)), n).rotateZ(-Math.PI / 2);
/** A round bar from one point to another. */
function bar(a: number[], b: number[], r: number) {
  const p = new T.Vector3(...(a as [number, number, number])), d = new T.Vector3(...(b as [number, number, number])).sub(p), q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.clone().normalize());
  return new T.CylinderGeometry(r, r, d.length(), 8).applyQuaternion(q).translate(...p.addScaledVector(d, 0.5).toArray());
}

// The Red Bull RB20 of 2024, in meters: 5.5 long, 2 wide, 3.6 between the axles. No logos. CARBON is black, NAVY dark blue, WHITE white, 0 is the dark end of the arm's color and 1 the light end.
const CARBON = -1, NAVY = -2, WHITE = -3, FRONT = 1.75, REAR = -1.85, HUB = 0.36, CAR = 1 / 5.5;
const arc = (r0: number, r1: number, from: number, to: number) => outline([...Array.from({ length: 13 }, (_, i) => [r1, from + ((to - from) * i) / 12]), ...Array.from({ length: 13 }, (_, i) => [r0, to + ((from - to) * i) / 12])].map(([r, a]) => [Math.cos(a) * r, Math.sin(a) * r]));
/** One element of the front wing: swept back and drooping toward its ends. */
const flap = (x: number, y: number, chord: number, up: number) => foil([-0.97, -0.8, -0.55, -0.3, -0.12, 0.12, 0.3, 0.55, 0.8, 0.97].map((z) => { const out = Math.abs(z) / 0.97; return [x - 0.3 * out ** 1.6, y - 0.05 * Math.sin(out * Math.PI) + 0.02 * out, z, chord, up]; }));
function car() {
  const halo = new T.CatmullRomCurve3([[-0.42, 0.74, 0.3], [0.05, 0.84, 0.31], [0.42, 0.86, 0.2], [0.55, 0.86, 0], [0.42, 0.86, -0.2], [0.05, 0.84, -0.31], [-0.42, 0.74, -0.3]].map((v) => new T.Vector3(...(v as [number, number, number]))));
  const rear = [[-2.3, 0.44, 0.45, 0.3, 0], [-2.36, 0.62, 0.485, 0.4, 0], [-2.4, 0.78, 0.49, 0.44, 0.03], [-2.42, 0.875, 0.46, 0.42, 0.08], [-2.43, 0.91, 0.38, 0.38, 0.14], [-2.43, 0.895, 0.22, 0.36, 0.2]];
  return join([
    // nose and survival cell, then the engine cover running down to the gearbox
    [loft([{ x: 2.64, y0: 0.17, y1: 0.23, w: 0.1, k: 3.4 }, { x: 2.5, y0: 0.18, y1: 0.31, w: 0.14, k: 3.4 }, { x: 2.1, y0: 0.21, y1: 0.45, w: 0.16, k: 3.2 }, { x: 1.86, y0: 0.215, y1: 0.51, w: 0.18, k: 3 }]), 0.95],
    [loft([{ x: 1.86, y0: 0.215, y1: 0.51, w: 0.18, k: 3 }, { x: 1.5, y0: 0.21, y1: 0.58, w: 0.21, k: 3 }, { x: 1.05, y0: 0.17, y1: 0.64, w: 0.27 }, { x: 0.62, y0: 0.12, y1: 0.67, w: 0.33 }, { x: -0.4, y0: 0.1, y1: 0.66, w: 0.36 }, { x: -1.2, y0: 0.1, y1: 0.58, w: 0.3 }, { x: -2, y0: 0.16, y1: 0.44, w: 0.15 }, { x: -2.3, y0: 0.2, y1: 0.36, w: 0.08 }]), NAVY],
    [loft([{ x: -0.34, y0: 0.58, y1: 1, w: 0.14, k: 3 }, { x: -0.5, y0: 0.52, y1: 1.02, w: 0.175 }, { x: -0.86, y0: 0.47, y1: 0.97, w: 0.18 }]), 0.8],
    [loft([{ x: -0.86, y0: 0.47, y1: 0.97, w: 0.18 }, { x: -1.4, y0: 0.42, y1: 0.8, w: 0.14 }, { x: -2.1, y0: 0.34, y1: 0.58, w: 0.07 }]), NAVY],
    [loft([{ x: -0.325, y0: 0.75, y1: 0.97, w: 0.105, k: 3 }, { x: -0.36, y0: 0.75, y1: 0.97, w: 0.105, k: 3 }]), CARBON],
    [slab(outline([[-0.8, 0.95], [-1.5, 0.74], [-2.1, 0.54], [-2.2, 0.76], [-1.6, 0.88]]), 0.014), NAVY],
    [box(-0.46, 1.09, 0, 0.08, 0.035, 0.34), 1], [bar([-0.46, 1, 0], [-0.46, 1.08, 0], 0.016), CARBON], // the camera bar
    // cockpit, helmet, halo
    [new T.SphereGeometry(1, 20, 8).scale(0.44, 0.05, 0.25).translate(0.16, 0.665, 0), CARBON], [new T.SphereGeometry(0.135, 18, 12).scale(1.1, 1, 0.95).translate(0, 0.76, 0), 1],
    [new T.TubeGeometry(halo, 26, 0.034, 8), CARBON], [bar([0.55, 0.86, 0], [0.86, 0.63, 0], 0.026), CARBON],
    // floor and wings. The rear wing bends down into its own end plates
    [slab(outline([[1, 0.2], [0.8, 0.52], [0.3, 0.78], [-1.35, 0.78], [-1.6, 0.52], [-2.35, 0.48], [-2.35, -0.48], [-1.6, -0.52], [-1.35, -0.78], [0.3, -0.78], [0.8, -0.52], [1, -0.2]]), 0.04).rotateX(Math.PI / 2).translate(0, 0.07, 0), CARBON],
    [flap(2.6, 0.12, 0.26, 0.05), CARBON], [flap(2.42, 0.17, 0.2, 0.22), NAVY], [flap(2.28, 0.235, 0.18, 0.4), NAVY], [flap(2.16, 0.31, 0.15, 0.58), 0.66],
    [foil([...rear, ...rear.map(([x, y, z, c, u]) => [x, y, -z, c, u]).reverse()]), NAVY], [foil([-0.44, -0.2, 0.2, 0.44].map((z) => [-2.64, 0.99 - 0.02 * Math.abs(z), z, 0.21, 0.62])), 0.8],
    [foil([-0.4, 0, 0.4].map((z) => [-2.42, 0.42, z, 0.22, 0.3])), CARBON], [bar([-2.25, 0.3, 0], [-2.4, 0.86, 0], 0.025), CARBON],
    ...both((s) => [
      // side pods: a tall inlet beside the cockpit, cut away underneath, and the shelf along the engine cover above them
      [loft([{ x: 0.36, y0: 0.38, y1: 0.63, w: 0.13, z: s * 0.46, k: 4 }, { x: 0.12, y0: 0.32, y1: 0.65, w: 0.24, z: s * 0.47, k: 4 }, { x: -0.4, y0: 0.18, y1: 0.63, w: 0.28, z: s * 0.45, k: 3.4 }, { x: -1.1, y0: 0.1, y1: 0.48, w: 0.22, z: s * 0.37 }, { x: -1.7, y0: 0.1, y1: 0.33, w: 0.12, z: s * 0.24 }]), NAVY],
      [loft([{ x: 0.372, y0: 0.41, y1: 0.6, w: 0.1, z: s * 0.46, k: 4 }, { x: 0.35, y0: 0.41, y1: 0.6, w: 0.1, z: s * 0.46, k: 4 }]), CARBON],
      [loft([{ x: -0.3, y0: 0.64, y1: 0.7, w: 0.05, z: s * 0.3 }, { x: -0.8, y0: 0.56, y1: 0.7, w: 0.12, z: s * 0.24 }, { x: -1.5, y0: 0.46, y1: 0.62, w: 0.11, z: s * 0.18 }, { x: -2.15, y0: 0.36, y1: 0.47, w: 0.05, z: s * 0.1 }]), NAVY],
      [slab(outline([[2.4, 0.04], [2.42, 0.12], [2.22, 0.3], [2.0, 0.4], [1.86, 0.4], [1.9, 0.04]]), 0.02).rotateY(s * 0.08).translate(0.01, 0, s * 1.13), NAVY],
      [slab(outline([[-2.05, 0.1], [-2.15, 0.46], [-2.5, 0.46], [-2.5, 0.1]]), 0.02).translate(0, 0, s * 0.45), CARBON],
      [slab(arc(0.385, 0.4, 0.45, 2.3), 0.13).translate(FRONT, HUB, s * 0.67), NAVY], // the little arch over the front tire
      [box(0.62, 0.77, s * 0.56, 0.06, 0.07, 0.2), NAVY], [bar([0.6, 0.64, s * 0.32], [0.62, 0.75, s * 0.5], 0.011), CARBON],
      // wishbones
      ...[[1.98, 0.48], [1.5, 0.54]].map(([x, y]): Shape => [bar([x, y, s * 0.14], [FRONT, 0.47, s * 0.74], 0.016), CARBON]), ...[[2, 0.27], [1.45, 0.27]].map(([x, y]): Shape => [bar([x, y, s * 0.14], [FRONT, 0.25, s * 0.74], 0.016), CARBON]),
      ...[[-1.5, 0.42], [-2.1, 0.4]].map(([x, y]): Shape => [bar([x, y, s * 0.12], [REAR, 0.47, s * 0.66], 0.016), CARBON]), [bar([REAR, HUB, s * 0.1], [REAR, HUB, s * 0.66], 0.024), CARBON], [bar([-1.4, 0.2, s * 0.14], [REAR, 0.25, s * 0.66], 0.016), CARBON],
    ]),
  ]).translate(0, -0.5, 0).scale(CAR, CAR, CAR);
}
/** Both wheels of an axle, around the middle of the axle: a tire with round shoulders and two marks on its side, and a smooth cover with a colored rim. */
const axle = (width: number) => () => join(both((s) => {
  const z = s * (1 - width / 2), h = width / 2, face = z + s * (h - 0.012), tire = [[0.235, -h], [0.33, -h], [0.352, -h + 0.02], [0.36, -h + 0.05], [0.36, h - 0.05], [0.352, h - 0.02], [0.33, h], [0.235, h]].map(([r, y]) => new T.Vector2(r, y));
  const ring = (r0: number, r1: number, at: number, start = 0, length = Math.PI * 2) => new T.RingGeometry(r0, r1, Math.ceil(length * 5), 1, start, length).rotateY(s > 0 ? 0 : Math.PI).translate(0, 0, at);
  return [
    [new T.LatheGeometry(tire, 36).rotateX(Math.PI / 2).translate(0, 0, z), CARBON], [ring(0.29, 0.312, z + s * (h + 0.002), 0.2, 1.1), 0.9], [ring(0.29, 0.312, z + s * (h + 0.002), 0.2 + Math.PI, 1.1), 0.9],
    [roll(0, 0, z, 0.236, width - 0.03), CARBON], [ring(0.216, 0.234, z + s * (h - 0.013)), 0.6], [roll(0, 0, face, 0.045, 0.03), 0.9], [box(0.13, 0, face, 0.1, 0.016, 0.012), 0.4], [box(-0.13, 0, face, 0.1, 0.016, 0.012), 0.4],
  ];
})).scale(CAR, CAR, CAR);

// An FPV racing drone, built from a photo of a real one: two carbon plates on standoffs, a strapped battery, an action camera tilted up, an antenna, and four motors with three blade props. In millimeters, 250 from motor to motor.
const DRONE = 1 / 300, MOTORS = [[80, 98], [80, -98], [-80, 98], [-80, -98]];
const post = (x: number, y: number, z: number, r: number, h: number, n = 18) => new T.CylinderGeometry(r, r, h, n).translate(x, y + h / 2, z);
const plate = (p: number[][], y: number, d: number) => slab(outline([...p, ...p.map(([x, z]) => [x, -z]).reverse()]), d).rotateX(Math.PI / 2).translate(0, y + d / 2, 0);
const wire = (p: number[][], r: number) => new T.TubeGeometry(new T.CatmullRomCurve3(p.map(([x, y, z]) => new T.Vector3(x, y, z))), 12, r, 6);
const drone = () => join([
  [plate([[-92, 12], [-84, 19], [84, 19], [96, 13]], 0, 3), CARBON], [plate([[-86, 10], [-74, 19], [30, 19], [66, 17], [90, 17]], 35, 2.5), CARBON],
  ...both((s) => [-72, -30, 26, 84].flatMap((x): Shape[] => [[post(x, 3, s * 14, 2.8, 32, 6), CARBON], [post(x, 37.5, s * 14, 2.8, 1.6, 6), 1]])),
  [box(-6, 13, 0, 38, 2, 36), NAVY], [box(-6, 20, 0, 30, 2, 30), 0], // the flight controller and the power board
  // battery and strap, the plug and its wire, the antenna
  [box(-22, 51, 0, 82, 26, 34), NAVY], [box(-24, 51, 0, 18, 28, 36), CARBON], [wire([[-62, 50, 8], [-84, 56, 12], [-100, 40, 10], [-94, 22, 6], [-70, 14, 4]], 2.6), 0.5], [box(-101, 42, 10, 9, 17, 16), 1],
  [wire([[-76, 20, -8], [-98, 40, -14], [-108, 70, -16], [-112, 92, -16]], 2.2), 0.5], [post(-112, 88, -16, 4, 9, 6), CARBON], [new T.SphereGeometry(17, 16, 8).scale(1, 0.55, 1).translate(-113, 104, -16), CARBON],
  // the action camera on top, tilted up, and the small camera the pilot sees through
  ...([[box(0, 0, 0, 24, 44, 62), CARBON], [box(12.5, 0, 0, 1.5, 38, 56), 0], [new T.CylinderGeometry(15, 16, 12, 18).rotateZ(Math.PI / 2).translate(18, 3, 11), CARBON], [new T.CylinderGeometry(10, 10, 1, 16).rotateZ(Math.PI / 2).translate(24.4, 3, 11), 1], [new T.CylinderGeometry(7, 7, 1.4, 14).rotateZ(Math.PI / 2).translate(13.6, -4, -14), 0.6]] as Shape[]).map(([g, tone]): Shape => [g.rotateZ(0.42).translate(46, 62, 0), tone]),
  [box(82, 19, 0, 14, 21, 21), CARBON], [new T.CylinderGeometry(6.5, 7.5, 9, 18).rotateZ(Math.PI / 2).translate(93, 19, 0), CARBON], [new T.CylinderGeometry(4, 4, 1, 14).rotateZ(Math.PI / 2).translate(97.8, 19, 0), 1],
  ...MOTORS.flatMap(([x, z]): Shape[] => { const fx = Math.sign(x), fz = Math.sign(z), a = Math.atan2(z - fz * 14, x - fx * 58), at = (u: number, v: number) => [fx * 58 + u * Math.cos(a) - v * Math.sin(a), fz * 14 + u * Math.sin(a) + v * Math.cos(a)]; return [
    [slab(outline([at(0, -13), at(16, -9), at(70, -9), at(98, -12), at(104, -5), at(104, 5), at(98, 12), at(70, 9), at(16, 9), at(0, 13)]), 4).rotateX(Math.PI / 2).translate(0, 1.5, 0), CARBON],
    [box(0, 0, 0, 32, 7, 15).rotateY(-a).translate(at(42, 0)[0], 6.5, at(42, 0)[1]), NAVY], // its speed controller, wrapped in tape
    [post(x, 3.5, z, 12, 6, 14), 0.3], [post(x, 9, z, 13.5, 11, 18), CARBON], [post(x, 20, z, 2.6, 13, 6), CARBON], [post(x, 27.6, z, 4.6, 3, 6), 1],
  ]; }),
]).translate(0, -30, 0).scale(DRONE, DRONE, DRONE);
const propeller = () => join([[post(0, -3, 0, 7.5, 6), 0.5], ...[0, 1, 2].map((i): Shape => [slab(outline([[5, 4], [5, -4], [18, -8], [36, -8.5], [54, -5.5], [63, -1], [63.5, 2], [56, 5], [36, 7], [18, 6]]), 1.6).rotateX(Math.PI / 2 + 0.36).rotateY((i * Math.PI * 2) / 3), 0.5])]).scale(DRONE, DRONE, DRONE);

// The SR71, measured from the Air Force's three view drawing (public domain). Its pixels are the unit here: 1535 of them are the 32.74 m from the probe to the tail, and px 1086 is the middle.
const JET = 1 / 1535, back = (px: number) => 1086 - px;
function jet() {
  const body = [[366, 1, 0.5, 0.5], [397, 17, 6, 7], [450, 37, 15, 14], [515, 57, 26, 20], [580, 70, 38, 24], [697, 83, 51, 25], [800, 87, 53, 25], [1092, 88, 54, 25], [1180, 74, 55, 25], [1300, 62, 56, 24], [1500, 58, 55, 18], [1640, 52, 50, 8], [1740, 38, 45, -2], [1800, 24, 40, -12], [1852, 7, 33, -24]];
  const hull = skin(body.map(([px, w, top, low]) => { const mid = low < 0 ? -low : 0; // the sharp edge along its sides, a round back and a flat belly
    return Array.from({ length: 40 }, (_, i) => { const u = (i / 40) * 4, over = u < 2, t = over ? 1 - u : u - 3; return [back(px), over ? mid + (top - mid) * (0.5 + 0.5 * Math.cos(Math.PI * t)) ** 0.9 : mid - Math.max(low, 3) * Math.sqrt(Math.max(0, 1 - t * t)), t * w]; }); }));
  const half = [[1092, 87], [1208, 149], [1202, 199], [1190, 232], [1240, 251], [1300, 267], [1370, 279], [1457, 286], [1650, 394], [1675, 397], [1697, 388], [1711, 367], [1738, 261], [1705, 244], [1640, 238], [1640, 199], [1700, 155], [1715, 152], [1768, 127], [1793, 26]];
  const lean = 0.027; // engines and wings sit nose down by this much
  return join([
    [hull, CARBON], [bar([back(372), -1, 0], [back(318), -7, 0], 1.6), CARBON],
    [loft([{ x: back(548), y0: 20, y1: 34, w: 3 }, { x: back(580), y0: 20, y1: 52, w: 17 }, { x: back(612), y0: 20, y1: 60, w: 23 }, { x: back(700), y0: 20, y1: 61, w: 23 }, { x: back(790), y0: 20, y1: 54, w: 18 }]), CARBON],
    [slab(outline([...half, ...half.map(([x, z]) => [x, -z]).reverse()].map(([px, z]) => [back(px), z])), 9, 3.5).rotateX(Math.PI / 2).translate(0, 4, 0).rotateZ(-lean), CARBON],
    ...both((s): Shape[] => [
      // windows, engine, spike, fin, and the orange line that says where not to step
      ...[[574, 598, 34, 52], [602, 622, 40, 54], [664, 690, 41, 55]].map(([a, b, y0, y1]): Shape => [slab(outline([[back(a), y0], [back(b), y0], [back(b), y1], [back(a) - 9, y1]]), 1.5).translate(0, -y0, 0).rotateX(s * -0.42).translate(0, y0, s * 23.5), 0.95]),
      [lathe([[30, back(1240)], [35, back(1182)], [38, back(1180)], [41, back(1215)], [44, back(1300)], [45, back(1500)], [44, back(1630)]].reverse()).translate(0, 14, s * 199).rotateZ(-lean), CARBON],
      [lathe([[20, back(1700)], [29, back(1716)], [33, back(1716)], [43, back(1632)]]).translate(0, 14, s * 199).rotateZ(-lean), 0.3], [lathe([[34, back(1300)], [28, back(1235)], [21, back(1182)], [0, back(1112)]]).translate(0, 14, s * 199).rotateZ(-lean), 0],
      ...[[[1533, 0], [1548, 19], [1764, 15], [1766, 14], [1740, -2]], [[1550, 21], [1631, 112], [1745, 114], [1765, 17]]].map((f): Shape => [slab(outline(f.map(([px, y]) => [back(px), y])), 5, 1.5).rotateX(s * -0.262).translate(0, 72, s * 202), CARBON]),
      ...[[[1290, 146], [1158, 78]], [[1158, 78], [1655, 72]], [[1655, 72], [1676, 146]]].map(([a, b]): Shape => [bar([back(a[0]), 9.5, s * a[1]], [back(b[0]), 9.5, s * b[1]], 1.7).rotateZ(-lean), 0.8]),
    ]),
  ]).translate(0, -20, 0).scale(JET, JET, JET);
}

// NASA's SLS as it flew Artemis II, in meters from its tip: 98 tall, core 8.4 wide, boosters 54 tall and 3.7 wide. The published sizes give the scale, a launch photo gives the rest. No logos.
const SLS = 1 / 98;
function rocket() {
  const from = (p: number[][], n = 20) => lathe(p.map(([d, r]) => [r, 49 - d]).reverse(), n), band = (d: number, r: number, h: number, n = 20) => from([[d, r], [d + h, r]], n);
  return join([
    // escape tower, crew capsule and service module
    [from([[0, 0], [0.9, 0.3], [1.6, 0.45], [5.5, 0.45], [6.3, 0.95], [6.4, 0.45], [8.6, 0.5], [9.6, 0.85], [10.8, 1.6], [12.2, 2.25], [14.2, 2.6], [16.6, 2.65]]), WHITE], [from([[16.6, 2.65], [25.4, 2.65]]), WHITE], [band(21.6, 2.68, 0.3), CARBON], [band(16.6, 2.68, 0.35), CARBON],
    // the cone, then the orange core with its lighter seams and the white engine section
    [from([[25.4, 2.65], [33.6, 4.2]]), 0.42], [from([[33.6, 4.2], [88.8, 4.2]], 24), 0.36], ...[33.6, 36.8, 46.4, 53.7, 87].map((d): Shape => [band(d, 4.26, 0.8, 24), 0.62]), [from([[88.8, 4.2], [93.4, 4.2], [94, 3.4], [94, 0]]), WHITE],
    [bar([49 - 51.5, 0, -4.4], [49 - 90.5, 0, -4.4], 0.28), 0.62], [from([[50, 0], [51, 0.45], [52.4, 0.45]], 6).translate(0, 0, -4.35), 1],
    ...both((s) => both((t): Shape[] => [[from([[93.6, 0.55], [95, 0.8], [97.4, 1.2], [97.2, 0]], 14).translate(0, s * 1.75, t * 1.75), 0]])),
    ...both((s): Shape[] => { const at = (g: T.BufferGeometry) => g.translate(0, s * 6.25, 0); return [
      [at(from([[44, 0], [44.6, 0.35], [49.4, 1.85], [92.5, 1.85], [96.4, 2.6], [96.4, 0]], 16)), WHITE], ...[49.4, 53.4, 62.5, 72, 81.5, 90.5].map((d): Shape => [at(band(d, 1.9, 0.4, 16)), d === 49.4 ? CARBON : 0.2]), [at(from([[96, 1.1], [98, 1.75], [97.8, 0]], 14)), CARBON],
      ...[52, 91].map((d): Shape => [box(49 - d, s * 4.5, 0, 0.9, 1.4, 1.2), CARBON]),
    ]; }),
  ]).scale(SLS, SLS, SLS);
}

/** The shape, props that spin with where they sit, wheels that roll with where their axle is, how it is turned toward the visitor beside the arm and on the blueprint (radians), and how big it is next to the others. */
export const TOYS: Record<string, { make: () => T.BufferGeometry; props?: [() => T.BufferGeometry, number, number, number][]; wheels?: [() => T.BufferGeometry, number, number][]; tilt: [number, number, number]; drawn?: [number, number, number]; size: number }> = {
  car: { make: car, wheels: [[axle(0.305), FRONT * CAR, (HUB - 0.5) * CAR], [axle(0.405), REAR * CAR, (HUB - 0.5) * CAR]], tilt: [0.36, Math.PI + 0.6, 0], size: 1.12 },
  drone: { make: drone, props: MOTORS.map(([x, z]) => [propeller, x * DRONE, -5 * DRONE, z * DRONE]), tilt: [0.6, Math.PI + 0.62, 0], drawn: [0.4, Math.PI + 0.3, 0], size: 0.94 },
  jet: { make: jet, tilt: [0.85, Math.PI + 0.5, 0.1], drawn: [1.05, Math.PI + 0.3, 0], size: 1.16 },
  rocket: { make: rocket, tilt: [0.25, Math.PI + 0.3, 0.75], size: 1.36 },
};
