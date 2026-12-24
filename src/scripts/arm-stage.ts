// The front page scene. One live 3D arm does everything:
//   1. opens as a CAD line drawing, then fills in with color
//   2. reaches for the pointer, inside the joint limits measured from the CAD
//   3. is the menu: each group of parts is a link
//   4. comes apart, turns into a drawing and goes back together as you scroll
// The markup (links, part names) lives in ArmStage.astro and every color in site.css. This file only moves things.
import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import rig from '../data/model-joints/robotic-arm-assembly.json';

interface Group { link: HTMLAnchorElement; anchor: T.Vector3; line: SVGPathElement; x: number; y: number; end: { x: number; y: number } }
interface Part {
  name: string; node: T.Object3D; rest: T.Matrix4; center: T.Vector3; group: number; order: number;
  depth: number; gray: { value: number }; lines: LineMaterial; rim: { value: T.Color }; verts: T.Vector3[]; slot: T.Vector3; tag: number; half: number;
}

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => t * t * (3 - 2 * t);
const out = (t: number) => 1 - (1 - t) ** 3;
const span = (x: number, a: number, b: number) => ease(clamp((x - a) / (b - a)));
/** Up between a and b, holds, down between c and d. */
const window4 = (x: number, a: number, b: number, c: number, d: number) => span(x, a, b) * (1 - span(x, c, d));

/** A critically damped spring: starts and stops gently, never overshoots, and moves the same at any frame rate. */
class Spring {
  v = 0;
  constructor(public x: number, private speed: number) {}
  to(goal: number, dt: number, haste = 1) {
    const s = this.speed * haste, d = this.x - goal, k = this.v + s * d, e = Math.exp(-s * dt);
    this.x = goal + (d + k * dt) * e;
    this.v = (this.v - s * k * dt) * e;
    return this.x;
  }
  get busy() { return Math.abs(this.v) > 0.02; }
}

const FOV = 22;
const TAN = Math.tan((FOV * Math.PI) / 360);
// Base first: the order the parts line up in when the arm is apart
const ORDER = ['Base', 'Lower Arm Link', 'Upper Arm Link', 'Shoulder Drive Unit', 'Rotary Yoke Joint', 'Wrist Modul', 'Gripper Actuator', 'grip'];
// Degrees each joint may move from rest while it hunts the pointer: inside the CAD limits, and never folded into itself
const PLAY: Record<string, [number, number]> = { elbow: [-60, 36], shoulder: [-26, 85], yoke: [-28, 28], wrist: [-78, 30] };
/**
 * The arm hunts the pointer like a crocodile: it lurks with its jaws slowly opening, pulls back, lunges and snaps.
 * A catch ends in a death roll and a chew, a miss in two quick snaps at the air.
 * gap: how far the jaws stay from the pointer, far: how far the arm stretches (both in meters), haste: how fast the joints answer.
 */
const MOODS = {
  lurk: { gap: 0.045, far: 0.24, haste: 2.4 },
  coil: { gap: 0.125, far: 0.14, haste: 2 },
  strike: { gap: 0, far: 0.28, haste: 4.5 },
  roll: { gap: 0, far: 0.28, haste: 2.5 },
  chew: { gap: 0.07, far: 0.2, haste: 1.4 },
  miss: { gap: 0.03, far: 0.23, haste: 1.6 },
};
const LEAD = 0.1; // seconds
const SHUT = -0.64; // the jaws rest half open, this closes them until the teeth meet
// Every finish in the CAD becomes a shade of the one arm color: how far it moves from the gradient, and toward the dark or the light end
const FINISH: Record<string, [number, number]> = { orange: [0, 0], red: [0, 0], slate: [0.72, 0], deep: [0.9, 0], cyan: [0.85, 1], steel: [0.45, 1], brass: [0.5, 1] };

export async function startStage(root: HTMLElement) {
  const canvas = root.querySelector('canvas')!;
  const layer = root.querySelector<HTMLElement>('.st-layer')!;
  const hero = root.querySelector<HTMLElement>('.st-hero')!;
  const copy = root.querySelector<HTMLElement>('.st-copy')!;
  const tour = root.querySelector<HTMLElement>('.st-tour')!;
  const cap = root.querySelector<HTMLElement>('.st-cap')!, scale = root.querySelector<HTMLElement>('.st-scale')!, corner = root.querySelector<HTMLElement>('.st-corner')!;
  const wipes = [...root.querySelectorAll<HTMLElement>('.st-wipe')], edge = root.querySelector<HTMLElement>('.st-edge')!, axisLine = root.querySelector<HTMLElement>('.st-axis')!;
  const bar = [...document.querySelectorAll<HTMLElement>('.bar a')].map((el) => ({ el, x: 0 }));
  const tags = [...root.querySelectorAll<HTMLElement>('.st-tag')];
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = T.NeutralToneMapping;
  const scene = new T.Scene();
  const pmrem = new T.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.85;
  const sun = new T.DirectionalLight(0xffffff, 1.7);
  scene.add(sun, sun.target);
  const cam = new T.PerspectiveCamera(FOV, 1, 0.05, 20);

  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const { scene: model } = await loader.loadAsync(canvas.dataset.src!);
  scene.add(model);
  model.updateMatrixWorld(true);

  // ── shared by every surface ───────────────────────────────
  // scan: between these two x positions (in pixels) everything is a drawing on navy, outside it is solid on white.
  // A part drawn flat takes the page color, so it hides the lines behind it like a real drawing.
  const scan = { value: new T.Vector2(0, 0) }, fill = { value: -1 }, ink = { value: -1 }, px = { value: new T.Vector2(1, 1) };
  const css = getComputedStyle(root), pen = (name: string) => new T.Color(css.getPropertyValue(name).trim());
  const flat = (name: string) => ({ value: pen(name).convertLinearToSRGB() }); // written after tone mapping, so already in screen color
  const paper = flat('--paper'), night = flat('--night'), chalk = flat('--chalk');
  const ramp = { value: ['--c4', '--c3', '--c2', '--c1'].map(pen) }; // base to gripper
  const INK = pen('--ink'), DRAFT = pen('--draft'), GHOST = pen('--ink').lerp(pen('--paper'), 0.6);
  const INSIDE = 'float inside = step(uScan.x, gl_FragCoord.x) * step(gl_FragCoord.x, uScan.y);';

  const groups: Group[] = [...root.querySelectorAll<HTMLAnchorElement>('.st-link')].map((link, i) => ({
    link, anchor: new T.Vector3(), x: 0, y: 0, end: { x: -99, y: -99 },
    line: root.querySelectorAll<SVGPathElement>('.st-leads path')[i],
  }));
  const groupOf = (name: string) => groups.findIndex((g) => g.link.dataset.parts!.split('|').includes(name));

  function surface(src: T.MeshStandardMaterial, gray: Part['gray']) {
    const m = src.clone();
    const [shift, end] = FINISH[src.name.split('|')[1]] ?? [0, 0];
    m.metalness *= 0.5; m.roughness = Math.max(0.42, m.roughness);
    m.polygonOffset = true; m.polygonOffsetFactor = 1; m.polygonOffsetUnits = 1;
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uScan: scan, uFill: fill, uGray: gray, uRamp: ramp, uPaper: paper, uNight: night, uFinish: { value: new T.Vector2(shift, end) } });
      s.vertexShader = s.vertexShader
        .replace('void main() {', 'attribute float tone;\nvarying float vWy, vTone;\nvoid main() {')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvWy = (modelMatrix * vec4(transformed, 1.0)).y; vTone = tone;');
      s.fragmentShader = s.fragmentShader
        .replace('void main() {', `varying float vWy, vTone;
          uniform vec2 uScan, uFinish; uniform float uFill, uGray; uniform vec3 uRamp[4], uPaper, uNight;
          void main() {`)
        .replace('#include <color_fragment>', `float t = clamp(vTone, 0.0, 1.0) * 3.0;
          vec3 tint = mix(mix(uRamp[0], uRamp[1], clamp(t, 0.0, 1.0)), mix(uRamp[2], uRamp[3], clamp(t - 2.0, 0.0, 1.0)), clamp(t - 1.0, 0.0, 1.0));
          diffuseColor.rgb = mix(tint, uFinish.y > 0.5 ? uRamp[3] : uRamp[0] * 0.45, uFinish.x);`)
        .replace('#include <dithering_fragment>', `#include <dithering_fragment>
          float lum = dot(gl_FragColor.rgb, vec3(0.3, 0.59, 0.11));
          gl_FragColor.rgb = mix(gl_FragColor.rgb, uPaper * mix(0.78, 1.0, lum), uGray);
          ${INSIDE}
          gl_FragColor.rgb = mix(mix(gl_FragColor.rgb, uPaper, step(uFill, vWy)), uNight, inside);`);
    };
    return m;
  }

  // ── parts ─────────────────────────────────────────────────
  const parts: Part[] = [];
  const assembly = model.getObjectByName('grip-1')!.parent!;
  const TALL = new T.Box3().setFromObject(assembly).max.y;
  for (const node of [...assembly.children]) {
    const name = node.name.replace(/-\d$/, '').replace(/_/g, ' ');
    await new Promise((go) => setTimeout(go)); // one part at a time, so the page never freezes while the arm loads
    const gray = { value: 0 }, rim = { value: new T.Color() }, group = groupOf(name);
    const pos: number[] = [], verts: T.Vector3[] = [], done = new Map<string, T.Material>();
    const inv = node.matrixWorld.clone().invert(), v = new T.Vector3();
    node.traverse((o) => {
      const mesh = o as T.Mesh;
      if (!mesh.isMesh) return;
      const src = mesh.material as T.MeshStandardMaterial;
      if (!done.has(src.name)) done.set(src.name, surface(src, gray));
      mesh.material = done.get(src.name)!;
      mesh.frustumCulled = false;
      const p = mesh.geometry.attributes.position, ix = mesh.geometry.index!, local = inv.clone().multiply(mesh.matrixWorld);
      // edges are found in millimeters: at meter scale the tiny triangles round to nothing
      for (let i = 0; i < ix.count; i++) { v.fromBufferAttribute(p, ix.getX(i)).applyMatrix4(local).multiplyScalar(1000); pos.push(v.x, v.y, v.z); }
      // where each point sits on the gradient: its height in the assembled arm, so a part keeps its color when it moves
      mesh.geometry = mesh.geometry.clone().setAttribute('tone', new T.Float32BufferAttribute(Array.from({ length: p.count }, (_, i) => v.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld).y / TALL), 1));
      for (let i = 0; i < p.count; i += 4) verts.push(v.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld).clone());
    });
    const soup = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    const edges = new T.EdgesGeometry(soup, 30).attributes.position.array as Float32Array;
    const lines = new LineMaterial({ color: DRAFT, linewidth: 1, transparent: true });
    lines.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uInk: ink, uScan: scan, uChalk: chalk });
      s.vertexShader = s.vertexShader.replace('void main() {', 'varying float vWy;\nvoid main() {\nvWy = (modelMatrix * vec4(position.y < 0.5 ? instanceStart : instanceEnd, 1.0)).y;');
      s.fragmentShader = s.fragmentShader
        .replace('void main() {', 'varying float vWy;\nuniform float uInk;\nuniform vec2 uScan;\nuniform vec3 uChalk;\nvoid main() {\nif (vWy > uInk) discard;')
        .replace('#include <premultiplied_alpha_fragment>', `${INSIDE}\ngl_FragColor = mix(gl_FragColor, vec4(uChalk, 1.0), inside);\n#include <premultiplied_alpha_fragment>`);
    };
    // the outline of curved faces: the same shape pushed out by a pixel, seen from behind
    const rims: T.Mesh[] = [];
    node.traverse((o) => {
      const mesh = o as T.Mesh;
      if (!mesh.isMesh) return;
      const shell = new T.Mesh(mesh.geometry, new T.ShaderMaterial({
        side: T.BackSide, uniforms: { uScan: scan, uInk: ink, uPx: px, uRim: rim, uChalk: chalk },
        vertexShader: `uniform vec2 uPx; varying float vWy;
          void main() {
            vWy = (modelMatrix * vec4(position, 1.0)).y;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            vec2 n = (projectionMatrix * vec4(normalMatrix * normal, 0.0)).xy;
            gl_Position.xy += normalize(n + 1e-6) * uPx * gl_Position.w;
          }`,
        fragmentShader: `uniform vec2 uScan; uniform vec3 uRim, uChalk; uniform float uInk; varying float vWy;
          void main() { if (vWy > uInk) discard; ${INSIDE} gl_FragColor = vec4(mix(uRim, uChalk, inside), 1.0); }`,
      }));
      shell.matrix.copy(mesh.matrix); shell.matrixAutoUpdate = false; shell.frustumCulled = false; shell.raycast = () => {};
      rims.push(shell); (mesh.parent as T.Object3D).userData.add = [...((mesh.parent as T.Object3D).userData.add ?? []), shell];
    });
    node.traverse((o) => { const add = o.userData.add as T.Mesh[] | undefined; if (add) { delete o.userData.add; o.add(...add); } });
    const drawing = new LineSegments2(new LineSegmentsGeometry().setPositions(edges.map((n) => n / 1000)), lines);
    drawing.frustumCulled = false;
    drawing.raycast = () => {};
    node.add(drawing);
    node.matrixAutoUpdate = false;
    node.updateMatrix();
    const box = new T.Box3().setFromPoints(verts), center = box.getCenter(new T.Vector3());
    parts.push({ name: node.name.replace(/_/g, ' '), node, rest: node.matrix.clone(), center, group, order: ORDER.indexOf(name), depth: rig.joints.filter((j) => j.moves.includes(node.name.replace(/_/g, ' '))).length, gray, rim, lines, verts, slot: new T.Vector3(), half: Math.min(box.max.x - box.min.x, box.max.z - box.min.z) / 2, tag: tags.findIndex((t) => t.dataset.part === name) });
  }
  const height = TALL;

  // soft contact shadow, so the arm stands on the page instead of floating
  const pad = document.createElement('canvas');
  pad.width = pad.height = 128;
  const g2 = pad.getContext('2d')!, grad = g2.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(16,19,28,.7)'); grad.addColorStop(0.62, 'rgba(16,19,28,.38)'); grad.addColorStop(1, 'rgba(16,19,28,0)');
  g2.fillStyle = grad; g2.fillRect(0, 0, 128, 128);
  const shadow = new T.Mesh(new T.PlaneGeometry(0.2, 0.2), new T.MeshBasicMaterial({ map: new T.CanvasTexture(pad), transparent: true, depthWrite: false, toneMapped: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = -0.001; shadow.renderOrder = -1;
  scene.add(shadow);

  // ── joints ────────────────────────────────────────────────
  // Every vector and matrix below is reused: a frame leaves no garbage, so the browser never pauses to clean up.
  const v3 = (a: number[]) => new T.Vector3(a[0], a[1], a[2]);
  const hinges = rig.joints.map((j) => ({ ...j, axis: v3(j.axis).normalize(), point: v3(j.point) }));
  const jaws = new Map(rig.jaws.map((j) => [j.node, { axis: v3(j.axis).normalize(), point: v3(j.point), open: j.open }]));
  // heavy joints answer slower than light ones, so the motion runs from the base out to the gripper
  const swing: Record<string, Spring> = { base: new Spring(0, 14), elbow: new Spring(0, 6.5), shoulder: new Spring(0, 7.5), yoke: new Spring(0, 8.5), wrist: new Spring(0, 9.5), roll: new Spring(0, 8) };
  const angle: Record<string, number> = { base: 0, elbow: 0, shoulder: 0, yoke: 0, wrist: 0, roll: 0 };
  let grip = 0;
  const M = new T.Matrix4(), S = new T.Vector3();
  function turn(m: T.Matrix4, axis: T.Vector3, point: T.Vector3, deg: number) {
    M.makeRotationAxis(axis, (deg * Math.PI) / 180);
    S.copy(point).applyMatrix4(M);
    return m.multiply(M.setPosition(point.x - S.x, point.y - S.y, point.z - S.z));
  }
  const links = () => Array.from({ length: hinges.length + 1 }, () => new T.Matrix4());
  /** out[k] is where everything carried by the first k joints sits. The base itself is out[0]: it never moves. */
  function chain(at: Record<string, number>, to: T.Matrix4[]) {
    hinges.forEach((h, k) => turn(to[k + 1].copy(to[k]), h.axis, h.point, h.max - h.min >= 360 ? at[h.id] : clamp(at[h.id], h.min, h.max)));
  }
  const now = links(), trial = links();
  /** Where a part sits for the current joint angles, following the pivots measured from the CAD. */
  function posed(q: Part, to: T.Matrix4) {
    to.copy(now[q.depth]);
    const jaw = jaws.get(q.name);
    return jaw ? turn(to, jaw.axis, jaw.point, jaw.open * grip) : to;
  }

  // ── following the pointer ─────────────────────────────────
  // Each joint in turn swings the gripper a little closer to the goal (cyclic coordinate descent), starting from rest every time.
  const want: Record<string, number> = { base: 0, elbow: 0, shoulder: 0, yoke: 0, wrist: 0, roll: 0 };
  const TIP = parts.filter((p) => p.name.startsWith('grip')).reduce((a, p) => a.add(p.center), new T.Vector3()).divideScalar(2);
  const axis = new T.Vector3(), pivot = new T.Vector3(), a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3();
  // The arm turns its whole body toward the pointer first, then reaches. Turning goes past the viewer, never behind, so left and right look alike.
  const wrap = (deg: number) => ((((deg + 180) % 360) + 360) % 360) - 180;
  const heading = (x: number, z: number) => (Math.atan2(x, z) * 180) / Math.PI;
  const FORWARD = heading(-hinges[1].axis.z, hinges[1].axis.x); // where the arm points at rest: square to its elbow
  let front = 0; // the turn that would face the viewer
  /** The base turn that faces `aim`. */
  function facing(aim: T.Vector3) {
    cam.getWorldDirection(v);
    front += wrap(heading(-v.x, -v.z) - FORWARD - front);
    // a pointer right above the arm has no side, so there the arm leans toward the viewer
    const x = aim.x - hinges[0].point.x, z = aim.z - hinges[0].point.z, lean = Math.max(0, 0.09 - Math.hypot(x, z)) / Math.hypot(v.x, v.z);
    return front + wrap(heading(x - v.x * lean, z - v.z * lean) - FORWARD - front);
  }
  /** Joint angles that bring the gripper to `goal` and point it at `aim`. A bite has to land, anything else is pulled a little toward rest so it looks at ease. */
  function reach(goal: T.Vector3, aim: T.Vector3, bite: boolean) {
    for (const h of hinges) want[h.id] = 0;
    const face = (want.base = facing(aim));
    for (let round = 0; round < (bite ? 20 : 10); round++) for (const k of [0, 4, 3, 2, 1]) {
      const h = hinges[k];
      chain(want, trial);
      axis.copy(h.axis).transformDirection(trial[k]); pivot.copy(h.point).applyMatrix4(trial[k]);
      a.copy(TIP).applyMatrix4(trial[hinges.length]).sub(pivot).projectOnPlane(axis);
      b.copy(k > 2 ? aim : goal).sub(pivot).projectOnPlane(axis);
      const deg = (Math.atan2(axis.dot(c.crossVectors(a, b)), a.dot(b)) * 180) / Math.PI;
      const from = k ? 0 : face, [min, max] = PLAY[h.id] ?? [face - 20, face + 20];
      want[h.id] = clamp(from + (want[h.id] - from) * (bite ? 1 : 0.985) + deg * (bite ? 0.9 : 0.5), min, max);
    }
  }

  // ── layout: measured again whenever the window changes ─────
  let stale = true, sharp = 1; // drops in steps on a slow machine: a softer picture beats a choppy one
  let W = 1, H = 1, tall = false, heroH = 1, travel = 1, top = 0;
  const heroView = { x: 0, y: 0, dist: 1 }, apart = { dist: 1, y: 0 };
  const AZ = { hero: 62, apart: 84 }, POL = { hero: 76, apart: 80 };
  const axes = (az: number, pol: number) => {
    const a = (az * Math.PI) / 180, p = (pol * Math.PI) / 180;
    const dir = new T.Vector3(Math.sin(p) * Math.sin(a), Math.cos(p), Math.sin(p) * Math.cos(a));
    const right = new T.Vector3(Math.cos(a), 0, -Math.sin(a));
    return { dir, right, up: new T.Vector3().crossVectors(dir, right) };
  };
  const MID = new T.Vector3(0, height * 0.5, -0.02);
  const v = new T.Vector3();
  const toScreen = (p: T.Vector3) => { v.copy(p).project(cam); return { x: (v.x + 1) * 0.5 * W, y: (1 - v.y) * 0.5 * H }; };
  function shoot(dir: T.Vector3, look: T.Vector3, dist: number, x: number, y: number) {
    cam.position.copy(look).addScaledVector(dir, dist);
    cam.lookAt(look);
    cam.setViewOffset(W, H, -x, -y, W, H);
    cam.updateMatrixWorld(true);
  }
  const lead = (g: Group) => parts.find((q) => q.name.startsWith(g.link.dataset.parts!.split('|')[0]))!;
  const spot = new T.Matrix4();
  /** Where a label's line ends: on the side of the part that faces the label, clear of the parts in front. */
  function anchor(g: Group, right: T.Vector3) {
    const q = lead(g);
    g.anchor.copy(q.center).applyMatrix4(posed(q, spot)).addScaledVector(right, Number(g.link.dataset.side) * q.half * Number(g.link.dataset.end));
    if (q.order === 0) g.anchor.y -= 0.008;
    return toScreen(g.anchor);
  }

  /** Resizing empties the canvas, so it only happens right before a frame is drawn. */
  function resize() {
    renderer.setPixelRatio(Math.min(devicePixelRatio, tall ? 2 : 1.75) * sharp);
    renderer.setSize(W, H, false);
  }

  function layout() {
    W = layer.clientWidth; H = layer.clientHeight; tall = W < 820 || innerHeight > innerWidth; // same rule as the styles
    heroH = hero.clientHeight; top = root.offsetTop; travel = Math.max(1, tour.offsetHeight - H);
    cam.aspect = W / H;

    // hero: the arm takes the space the text leaves
    const text = copy.getBoundingClientRect(), box = root.getBoundingClientRect(), textEnd = Math.max(...[...copy.querySelectorAll('h1, .st-lede')].map((e) => e.getBoundingClientRect().right));
    const area = tall
      ? { x: 0, y: text.bottom - box.top, w: W, h: heroH - (text.bottom - box.top) }
      : { x: textEnd - box.left, y: 64, w: W - (textEnd - box.left), h: heroH - 64 };
    const need = Math.max((height * 1.12) / (area.h * (tall ? 0.94 : 0.9)), 0.25 / (area.w * (tall ? 0.6 : 0.64)));
    heroView.dist = (need * H) / (2 * TAN);
    heroView.x = area.x + area.w * (tall ? 0.47 : 0.45) - W / 2;
    heroView.y = area.y + area.h / 2 - H / 2;

    // the labels stay put while the arm moves, so they are easy to hit. Only their lines follow the parts.
    const front = axes(AZ.hero, POL.hero), pose = { ...angle };
    for (const id in angle) angle[id] = 0;
    chain(angle, now);
    shoot(front.dir, MID, heroView.dist, heroView.x, heroView.y);
    for (const g of groups) {
      const s = anchor(g, front.right), side = Number(g.link.dataset.side), cx = W / 2 + heroView.x;
      const far = tall ? W * 0.32 : area.w * 0.36, edge = tall ? 14 : 40, wide = g.link.offsetWidth;
      g.x = side > 0 ? Math.min(cx + far, W - edge - wide) : Math.max(cx - far, edge + wide);
      g.y = s.y + Number(g.link.dataset.lift) * (tall ? 0.6 : 1);
      g.link.style.transform = `translate(${g.x.toFixed(1)}px, ${g.y.toFixed(1)}px) translate(${side < 0 ? '-100%' : '0'}, -50%)`;
    }
    Object.assign(angle, pose);

    // apart: parts line up base to gripper, across on a desktop, upward on a phone
    const { right, up } = axes(AZ.apart, POL.apart);
    const rows = ORDER.map((_, k) => {
      const mine = parts.filter((p) => p.order === k), pts = mine.flatMap((p) => p.verts);
      const xs = pts.map((v) => v.dot(right)), ys = pts.map((v) => v.dot(up));
      return { mine, x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
    });
    // on a phone the caption sits on top, so the parts get the space under it
    const roof = tall ? cap.offsetTop + cap.offsetHeight + 14 : 0, room = tall ? heroH - roof - 18 : H;
    const gap = tall ? 0.012 : 0.03;
    const size = rows.map((r) => (tall ? r.y1 - r.y0 : r.x1 - r.x0));
    const total = size.reduce((a, b) => a + b, 0) + gap * (rows.length - 1);
    let at = -total / 2;
    rows.forEach((r, k) => {
      const c = right.clone().multiplyScalar((r.x0 + r.x1) / 2).addScaledVector(up, (r.y0 + r.y1) / 2);
      const goal = MID.clone().addScaledVector(tall ? up : right, at + size[k] / 2);
      if (tall) goal.addScaledVector(right, -(0.2 * W * total) / room);
      at += size[k] + gap;
      for (const p of r.mine) {
        const flatC = right.clone().multiplyScalar(p.center.dot(right)).addScaledVector(up, p.center.dot(up));
        p.slot.copy(goal).add(flatC.sub(c));
      }
    });
    // on a desktop the row sits halfway between the top border and whatever is lettered at the bottom
    const ceil = 100, foot = Math.min(cap.offsetTop, corner.offsetTop) - 14;
    apart.y = (tall ? roof + room / 2 : (ceil + foot) / 2) - H / 2;
    apart.dist = tall ? (total * H) / (room * 2 * TAN) : Math.max(total / (0.9 * 2 * TAN * cam.aspect), 0.2 / (0.42 * 2 * TAN));
    // part names on the blueprint. The camera and the parts' places do not change while it shows, so once is enough.
    shoot(axes(AZ.apart, POL.apart).dir, MID, apart.dist, 0, apart.y);
    const perMeter = H / (2 * TAN * apart.dist), edgeX = W - 18 - Math.max(...tags.map((t) => t.offsetWidth));
    rows.forEach((r, k) => {
      const tag = tags[r.mine[0].tag], s = toScreen(r.mine.reduce((a, q) => a.add(q.slot), new T.Vector3()).divideScalar(r.mine.length));
      if (tall) {
        tag.style.transform = `translate(${edgeX.toFixed(1)}px, ${s.y.toFixed(1)}px) translateY(-50%)`;
        tag.querySelector('i')!.style.width = `${Math.max(8, edgeX - 14 - s.x - ((r.x1 - r.x0) / 2) * perMeter).toFixed(0)}px`;
      } else {
        const down = k % 2 ? 1 : -1, drop = Math.min(H * 0.2, (foot - ceil) / 2 - tag.offsetHeight);
        s.x = Math.min(s.x, W - 32 - tag.offsetWidth / 2); // stays inside the border
        tag.style.transform = `translate(${s.x.toFixed(1)}px, ${(H / 2 + apart.y + down * drop).toFixed(1)}px) translate(-50%, ${down > 0 ? '0' : '-100%'})`;
        tag.querySelector('i')!.style.width = '';
      }
      tag.classList.toggle('is-above', !tall && k % 2 === 0);
    });
    bar.forEach((b) => { const r = b.el.getBoundingClientRect(); b.x = r.left + r.width / 2; });
    // 100 mm at the size the parts are drawn
    scale.style.width = `${(0.1 * perMeter).toFixed(1)}px`;
    axisLine.style.top = `${(H / 2 + apart.y).toFixed(1)}px`;
    stale = dirty = true;
  }

  // ── input ─────────────────────────────────────────────────
  let dirty = true, over = -1, under = -1, held = false, dwell = 0, focus = -1, spinTo = 0, leaving = -1, leave = 0;
  const spin = new Spring(0, 9);
  const mouse = new T.Vector2();
  let prey = false; // is there a pointer to hunt
  const ray = new T.Raycaster();
  const pick = () => {
    const x = ((mouse.x + 1) / 2) * W, y = ((1 - mouse.y) / 2) * H;
    const end = groups.findIndex((g) => Math.hypot(g.end.x - x, g.end.y - y) < 14); // where a menu line ends is its part, even with another part in front
    if (end >= 0) return end;
    ray.setFromCamera(mouse, cam);
    let o = ray.intersectObject(assembly, true)[0]?.object ?? null;
    while (o && o.parent !== assembly) o = o.parent;
    return o ? parts.find((p) => p.node === o)!.group : -1;
  };
  let drag: { x: number; spin: number; far: boolean } | null = null;
  const ready = () => scrollY - top < heroH * 0.5 && intro >= 1 && leaving < 0;
  // events only note where the pointer is, the next frame does the work once
  let probe = false, touch = false;
  const note = (e: PointerEvent) => {
    mouse.set((e.clientX / W) * 2 - 1, 1 - (e.clientY / H) * 2); dirty = true; prey = true; touch = e.pointerType !== 'mouse';
    if (Math.hypot(e.clientX - bitten.x, e.clientY - bitten.y) > 30) tries = 0;
    probe = e.pointerType === 'mouse' && e.target === canvas;
    if (!probe) under = -1;
    if (drag) {
      if (Math.abs(e.clientX - drag.x) > 5) drag.far = true;
      spinTo = drag.spin + (e.clientX - drag.x) * 0.45;
    }
  };
  document.documentElement.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') { prey = false; dirty = true; } });
  // on the whole window, so the arm also follows over the headline and the top bar
  addEventListener('pointermove', note);
  addEventListener('pointerdown', note);
  canvas.addEventListener('pointerdown', (e) => { if (ready() && e.button === 0) { drag = { x: e.clientX, spin: spinTo, far: false }; canvas.setPointerCapture(e.pointerId); } });
  canvas.addEventListener('pointerup', (e) => {
    if (drag && !drag.far) { const hit = pick(); if (hit >= 0) groups[hit].link.click(); }
    drag = null;
  });
  canvas.addEventListener('pointercancel', () => { drag = null; });
  layer.addEventListener('pointerleave', () => { under = -1; dirty = true; });
  groups.forEach((g, i) => {
    g.link.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') { focus = i; dirty = true; } });
    g.link.addEventListener('pointerleave', () => { focus = -1; dirty = true; });
    g.link.addEventListener('focus', () => { focus = i; dirty = true; });
    g.link.addEventListener('blur', () => { focus = -1; dirty = true; });
    g.link.addEventListener('click', (e) => {
      if (calm || e.metaKey || e.ctrlKey || e.shiftKey || /\.pdf$/.test(g.link.pathname)) return;
      e.preventDefault();
      leaving = i; leave = 0; dirty = true;
      setTimeout(() => { location.href = g.link.href; }, 620);
    });
  });
  addEventListener('pageshow', (e) => { if (e.persisted) { leaving = -1; leave = 0; focus = -1; under = -1; root.style.removeProperty('--leave'); dirty = true; } });

  // ── the hunt ──────────────────────────────────────────────
  let mood: keyof typeof MOODS = 'lurk', since = 0, haste = 1, turns = 0;
  let tries = 0; // two bites at a pointer that sits still, then it lies in wait, so it never nags someone who is reading
  const bitten = { x: 0, y: 0 };
  const speed = () => Math.hypot(eye[0].v, eye[1].v, eye[2].v); // of the pointer, in meters a second
  let chase = false; // the pointer is on the run: stay on it with snapping jaws, wind up for a bite once it slows down
  const become = (m: typeof mood) => { mood = m; since = 0; };
  /** Moves the hunt along. `free` is false while a visitor points at a part, drags, or scrolls. */
  function hunt(dt: number, free: boolean) {
    since += dt;
    if (mood === 'roll') { if (chase || since > 1.15) { turns = Math.round(angle.roll / 360); become(chase ? 'lurk' : 'chew'); } return; } // it stops on a whole turn, so the gripper never jumps
    if (!free) { if (mood !== 'lurk') become('lurk'); since = Math.min(since, 0.4); return; }
    const missBy = goal.copy(TIP).applyMatrix4(now[hinges.length]).distanceTo(spotted);
    if (mood === 'lurk') {
      if (chase) since = Math.min(since, 0.4); // let the pointer settle first
      if (touch && tries > 0) prey = false; // a tap feeds it once
      // it only attacks what it faces
      else if (tries < 2 && !chase && Math.abs(swing.base.x - want.base) < 10 && since > 0.7) become('coil');
    } else if (mood === 'coil' && chase) become('lurk');
    else if (mood === 'coil' && since > 0.34) {
      tries++; bitten.x = ((mouse.x + 1) / 2) * W; bitten.y = ((1 - mouse.y) / 2) * H;
      become('strike');
    } else if (mood === 'strike' && (missBy < 0.012 || since > 0.3)) become(missBy < 0.035 ? 'roll' : 'miss');
    else if (mood === 'chew' && (chase || since > 0.9)) become('lurk');
    else if (mood === 'miss' && (chase || since > 0.6)) become('lurk');
  }
  /** How far the jaws are open: 1 is wide, SHUT is closed. */
  function gape() {
    if (mood === 'lurk' && chase) return 0.25 + 0.5 * Math.sin(clock * 16);
    if (mood === 'lurk') return prey && tries < 2 ? 0.1 + 0.6 * ease(clamp(since / 1.2)) : 0.12 * (1 + Math.sin(clock * 1.3));
    if (mood === 'coil') return 1;
    if (mood === 'strike') return since > 0.13 ? SHUT : 1;
    if (mood === 'chew') return mix(SHUT, 0.15, Math.abs(Math.sin(since * 10)) * clamp(since * 3));
    if (mood === 'miss') return since % 0.3 < 0.13 ? 0.6 : SHUT;
    return SHUT;
  }

  // ── one frame ─────────────────────────────────────────────
  let intro = calm ? 1 : 0, last = performance.now(), clock = 0, shown = -1, slow = 0;
  const color = new T.Color(), look = new T.Vector3(), aim = new T.Vector3(), goal = new T.Vector3(), glass = new T.Plane();
  const JAWS = parts.find((q) => q.name === 'grip-1')!.group;
  const SHOULDER = new T.Vector3(0, 0.15, 0), spotted = TIP.clone(), eye = [new Spring(TIP.x, 30), new Spring(TIP.y, 30), new Spring(TIP.z, 30)], claw = new Spring(0, 12), scroll = new Spring(scrollY - root.offsetTop, 11);

  function frame(dt: number) {
    if (stale) { stale = false; resize(); }
    // a mouse wheel moves the page in jumps, the arm glides after it
    const page = scrollY - top, y = calm ? page : scroll.to(page, dt);
    const h = clamp(y / heroH);                 // 0 at the top, 1 when the headline is gone
    const p = clamp((y - heroH * 0.75) / (travel + heroH * 0.25)); // 0 to 1 through the teardown
    if (intro < 1) intro = Math.min(1, intro + dt / 2.6);
    if (leaving >= 0) leave = Math.min(1, leave + dt / 0.6);
    clock += dt;

    // timeline
    const open = window4(p, 0.03, 0.32, 0.8, 0.98);
    const from = Math.round(W * clamp((p - 0.66) / 0.14)), to = Math.round(W * clamp((p - 0.34) / 0.14)); // the scan line crosses twice

    // the gripper reaches for the pointer. It holds still while you point at a part or a label, so nothing moves away from a click.
    spin.to(spinTo, dt);
    chase = prey && speed() > 0.2;
    if (probe && !chase) { // passing over the arm is not pointing at it
      probe = false;
      let hit = ready() ? pick() : -1;
      if (hit === JAWS && (mood === 'strike' || mood === 'roll')) hit = -1; // it is biting the pointer, nobody is pointing at it
      if (hit !== under) { under = hit; dwell = 0; }
      canvas.style.cursor = hit >= 0 ? 'pointer' : ready() ? 'grab' : '';
    }
    // a part lights up once the pointer rests on it, so sweeping across the arm does not make it flash
    dwell += dt;
    if (calm || under < 0 || over >= 0 || dwell > 0.15) over = under;
    const alive = calm ? 0 : (1 - clamp(open * 6)) * clamp((intro - 0.85) / 0.15);
    const on = focus >= 0 && !chase ? focus : over;
    const lit = leaving >= 0 ? leaving : ready() ? on : -1;
    const stay = lit >= 0 || (ready() && under >= 0); // it stops as soon as it is touched, so a part never slides away from the pointer
    if (prey && !stay && !drag && alive > 0) {
      ray.setFromCamera(mouse, cam);
      glass.setFromNormalAndCoplanarPoint(cam.getWorldDirection(v).negate(), goal.copy(MID).addScaledVector(v, 0.07));
      ray.ray.intersectPlane(glass, spotted);
    }
    hunt(dt, prey && !stay && !drag && alive > 0.95);
    const m = MOODS[mood], sharpEyed = mood === 'strike' ? 4 : 1;
    haste += (m.haste - haste) * (1 - Math.exp(-dt * 30));
    aim.set(eye[0].to(spotted.x, dt, sharpEyed), eye[1].to(spotted.y, dt, sharpEyed), eye[2].to(spotted.z, dt, sharpEyed));
    if (mood !== 'strike') aim.add(v.set(eye[0].v, eye[1].v, eye[2].v).multiplyScalar(LEAD)); // look a little ahead of a moving pointer, or the arm always trails it
    if (stay && !held) Object.assign(want, angle);
    held = stay;
    const home = 360 * Math.round(swing.base.x / 360); // the nearest way back
    if (!prey) { for (const id in want) want[id] = 0; want.base = home; }
    else if (!stay && !drag) {
      // the jaws travel on the line from the shoulder to the pointer
      const away = goal.copy(aim).sub(SHOULDER).length(), tug = mood === 'roll' ? 0.012 * (1 - Math.cos(since * 14)) : 0;
      goal.multiplyScalar((clamp(away - m.gap, 0.08, m.far) - tug) / Math.max(away, 1e-4)).add(SHOULDER);
      goal.y = Math.max(0.07, goal.y);
      reach(goal, aim, mood === 'strike' || mood === 'roll');
    }
    // the gripper sways while it lurks, tilts its head before a lunge and spins twice when it has a catch
    const twist = mood === 'coil' ? -65 : Math.sin(clock * 0.9) * 9;
    for (const id in angle) if (id !== 'roll' && id !== 'base') angle[id] = swing[id].to(alive * want[id], dt, haste);
    const face = mix(home, want.base, alive);
    angle.base = swing.base.to(face, dt, 1 - 0.5 * clamp((Math.abs(face - angle.base) - 30) / 90)); // the whole arm hangs on this turn: small ones are quick, big ones swing around
    angle.roll = swing.roll.to(alive * twist + 360 * (turns + (mood === 'roll' ? 2 * ease(clamp(since / 1.1)) : 0)), dt, Math.max(1.5, haste));
    chain(angle, now);
    const gripTo = lit >= 0 && lit === JAWS ? 0.75 : alive * gape();
    grip = claw.to(gripTo, dt, mood === 'lurk' && !chase ? 0.6 : 3.2);

    // camera
    const start = out(clamp(intro / 0.8));
    const az = mix(AZ.hero - (1 - start) * 95, AZ.apart, ease(clamp(h * 0.6 + p * 4))) - spin.x * (1 - open) * (1 - h);
    const pol = mix(POL.hero, POL.apart, h);
    const { dir, right } = axes(az, pol);
    const near = ease(leave);
    let dist = mix(heroView.dist, tall ? heroView.dist * 0.95 : heroView.dist * 1.05, h);
    dist = mix(dist, apart.dist, clamp(open * 1.6)) * mix(1, 0.42, near);
    look.copy(MID);
    if (leaving >= 0) look.lerp(groups[leaving].anchor, near);
    const gone = 1 - ease(h);
    shoot(dir, look, dist, heroView.x * gone, heroView.y * gone + apart.y * open);
    sun.position.copy(look).add(v.set(0.5, 0.9, 0.35).applyAxisAngle(T.Object3D.DEFAULT_UP, (az * Math.PI) / 180 - 1.1));
    sun.target.position.copy(look);

    // the scan: page, parts and captions all switch at the same line
    const ratio = canvas.width / W, on2 = to > from;
    scan.value.set(on2 ? from * ratio : -9, on2 ? to * ratio : -9);
    px.value.set(1.9 / W, 1.9 / H);
    // two sheets slide over each other, which the browser can do without repainting the page
    const shift = to < W ? to - W : from;
    wipes.forEach((w) => { w.style.transform = `translateX(${shift}px)`; (w.firstElementChild as HTMLElement).style.transform = `translateX(${-shift}px)`; w.style.visibility = on2 ? 'visible' : 'hidden'; });
    edge.style.transform = `translateX(${to < W ? to : from}px)`;
    edge.style.visibility = on2 && (to < W || from > 0) ? 'visible' : 'hidden';
    document.documentElement.classList.toggle('is-scan', on2);
    bar.forEach((b) => b.el.classList.toggle('on-night', on2 && b.x > from && b.x < to));

    // the opening: lines climb first, color follows
    ink.value = intro >= 1 ? 99 : mix(-0.02, height * 1.05, ease(clamp(intro / 0.55)));
    fill.value = intro >= 1 ? 99 : mix(-0.02, height * 1.05, ease(clamp((intro - 0.42) / 0.5)));
    const settled = clamp((intro - 0.7) / 0.3);

    parts.forEach((q) => {
      const m = posed(q, q.node.matrix);
      const e = ease(clamp(open * 1.5 - (7 - q.order) * 0.07)); // the gripper lets go first, the base last
      if (e > 0) {
        c.copy(q.center).applyMatrix4(m); b.copy(c).lerp(q.slot, e);
        b.y += Math.sin(e * Math.PI) * 0.03 * (q.order % 2 ? 1 : -1);
        m.premultiply(M.makeTranslation(-c.x, -c.y, -c.z)).premultiply(M.makeRotationY((p - 0.55) * 1.5 * e)).premultiply(M.makeTranslation(b));
      }
      m.multiply(q.rest);
      const dim = lit >= 0 && q.group !== lit ? 1 : 0;
      q.gray.value += (dim - q.gray.value) * (1 - Math.exp(-dt * 12));
      q.lines.color.copy(DRAFT).lerp(INK, settled);
      q.lines.opacity = mix(1, 0.5, settled) * (1 - q.gray.value * 0.65);
      q.lines.linewidth = mix(1.3, 0.9, settled);
      color.copy(q.lines.color).lerp(GHOST, q.gray.value).convertLinearToSRGB();
      q.rim.value.copy(color);
    });
    assembly.updateMatrixWorld(true);
    (shadow.material as T.MeshBasicMaterial).opacity = clamp((intro - 0.5) * 2) * (1 - clamp(open * 5));
    shadow.visible = open < 0.2;

    // menu labels
    const menu = (1 - clamp(h * 3)) * clamp((intro - 0.82) / 0.18) * (1 - leave);
    if (menu !== shown) layer.style.setProperty('--menu', (shown = menu).toFixed(3));
    layer.classList.toggle('has-menu', menu > 0.4);
    if (menu > 0) groups.forEach((grp, i) => {
      const s = anchor(grp, right), side = Number(grp.link.dataset.side);
      grp.end.x = s.x; grp.end.y = s.y;
      grp.line.setAttribute('d', `M${s.x.toFixed(1)} ${s.y.toFixed(1)}L${(grp.x - side * 26).toFixed(1)} ${grp.y.toFixed(1)}H${grp.x.toFixed(1)}`);
      grp.link.classList.toggle('is-on', lit === i);
      grp.link.classList.toggle('is-off', lit >= 0 && lit !== i);
      grp.line.classList.toggle('is-off', lit >= 0 && lit !== i);
    });
    if (leaving >= 0) root.style.setProperty('--leave', String(clamp((leave - 0.45) / 0.55)));

    renderer.render(scene, cam);
    dirty = intro < 1 || leaving >= 0 || (alive > 0 && !document.hidden) || Math.abs(page - y) > 0.3 || spin.busy || claw.busy
      || Object.values(swing).some((g) => g.busy) || parts.some((q) => q.gray.value > 0.004 && q.gray.value < 0.996);
  }

  // draw only while the scene is on screen and something moves
  let seen = true;
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (!seen) document.documentElement.classList.remove('is-scan'); dirty = true; }).observe(layer);
  addEventListener('scroll', () => { dirty = true; }, { passive: true });
  new ResizeObserver(layout).observe(layer);
  await document.fonts.ready;
  layout();
  scroll.x = scrollY - top;
  frame(0);
  await renderer.compileAsync(scene, cam); // shaders are ready before anything moves
  root.classList.add('is-live');
  last = performance.now();
  renderer.setAnimationLoop((t) => {
    const gap = Math.max(0, (t - last) / 1000);
    last = t;
    if (!seen || !dirty) return;
    // under about 45 frames a second for half a second: draw fewer pixels
    if (gap < 0.25) slow = gap > 0.022 ? slow + 1 : Math.max(0, slow - 2);
    if (slow > 25 && sharp > 0.55) { sharp -= 0.15; slow = 0; stale = true; }
    frame(Math.min(0.05, gap));
  });
}
