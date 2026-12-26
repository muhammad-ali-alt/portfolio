// The front page scene. One live 3D arm does everything:
//   1. opens on a blueprint: the parts lie in a row, build the arm, and the sheet slides off the page
//   2. reaches for the pointer, inside the joint limits measured from the CAD
//      and when the pointer is too far away, the gripper comes apart along its center line and the jaws fly out to it
//   3. eats the menu: a race car, a gear, a plane and a wrench float beside it. Click one and it bites, chews and swallows it, then its jaws shut on the page
//   4. gets lost when a visitor drags it around until it faces away: question marks, a double take, then it whips around and finds them
// The markup (links, part names) lives in ArmStage.astro and every color in site.css. This file only moves things.
import * as T from 'three';
import { TOYS, nut } from './toys';
import { loadArm, hinges, links, chain, posed as place, ORDER, Spring, clamp, mix, ease, type Part as Base } from './arm-model';

/** x, y: its middle on the screen, wide: its length there (pixels). at: its middle in the scene. pop: how far it has popped up. */
interface Toy { link: HTMLAnchorElement; node: T.Object3D; spinner?: T.Object3D; tilt: number[]; size: number; turn: number; x: number; y: number; wide: number; at: T.Vector3; pop: { x: number; v: number } }
interface Part extends Base { slot: T.Vector3; tag: number; go?: [number, number] }

const FOV = 22;
const TAN = Math.tan((FOV * Math.PI) / 360);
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
const SHUT = -0.64; // the jaws rest half open, this closes them until the teeth meet
/**
 * Dragged around until it faces away, the arm is lost. Let go, it finds the visitor again. Both are played pose to pose like a cartoon, the springs do the rest.
 * Each row: the second it starts, then degrees for the body turn, elbow, shoulder, yoke, wrist and roll, how far the jaws open, and how tall it stands (1 is its real size).
 */
const LOST = [
  [0, 0, 14, 50, 0, -34, 0, 1, 1.12], // huh?
  [0.38, -62, 10, 44, -16, 0, -22, 0.2, 1], // nobody on this side
  [0.86, 62, 10, 44, 16, 0, 22, 0.2, 1], // or on that one
  [1.3, -44, 26, 44, 0, 10, 0, -0.3, 0.9], // looks twice
  [1.5, 44, 26, 44, 0, 10, 0, -0.3, 0.9],
  [1.72, 42, 8, 40, 28, -22, 70, 0.6, 1.06], // tilts its head like a dog
  [2.5, -42, 8, 40, -28, -22, -70, 0.6, 1.02],
  [3.3, 0, 14, 50, 0, -34, 0, 1, 1.1],
];
const AGAIN = 3.5, ENOUGH = 2.3; // it starts looking around again, and the least it plays before it finds the visitor
const FOUND = [
  [0, 0, 12, 48, 0, -44, 0, 1, 1.12], // there you are
  [0.34, -34, 36, 18, 0, 22, 0, SHUT, 0.72], // winds up
  [0.58, 0, 8, 42, 0, -28, 0, 1, 1.16], // whips around
  [0.84, 0, 28, 14, 0, 6, 0, SHUT, 0.8], // lands
  [1, 0, 0, 0, 0, 0, 0, SHUT, 1], // shakes it off
];
const WHIP = 0.58, DONE = 1.7, NECK = ['elbow', 'shoulder', 'yoke', 'wrist'];
const HUNGRY = { gap: 0.115, far: 0.2, haste: 2 }; // it leans in on a toy the visitor points at
/** A meal in seconds: the jaws land, three chews, the lump starts down, it turns to the visitor, its jaws start to shut on the page, the next page opens. */
const MEAL = { bite: 0.34, chews: [0.49, 0.64, 0.79], gulp: 0.8, turn: 0.98, shut: 1.34, done: 1.65 }, CHEW = 0.15;
const AROUND = [[0.185, 0], [0.075, 0.25], [0.07, 0.66], [0.165, 1]]; // where each toy floats on a wide screen: how far toward the arm (of the width), how far down
const LEAD = 0.1; // seconds
const OPENING = 1.8; // seconds, he asked for less than two
/** How far each part of the gripper goes: apart by itself (in gaps between two parts), and out to a far pointer (of the whole way). */
const APART: Record<string, [number, number]> = { 'Wrist Modul': [0.55, 0.1], 'Gripper Actuator': [1.25, 0.4], grip: [1.95, 1] };

export async function startStage(root: HTMLElement) {
  const canvas = root.querySelector('canvas')!;
  const layer = root.querySelector<HTMLElement>('.st-layer')!;
  const copy = root.querySelector<HTMLElement>('.st-copy')!, [firstName, lastName] = root.querySelectorAll<HTMLElement>('h1 span');
  const cap = root.querySelector<HTMLElement>('.st-cap')!, scale = root.querySelector<HTMLElement>('.st-scale')!, corner = root.querySelector<HTMLElement>('.st-corner')!;
  const wipes = [...root.querySelectorAll<HTMLElement>('.st-wipe')], axisLine = root.querySelector<HTMLElement>('.st-axis')!;
  const tags = [...root.querySelectorAll<HTMLElement>('.st-tag')];
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const { dress, pen, renderer, scene, sun, assembly, parts: loaded, height, INK, scan, fill, ink, px } = await loadArm(canvas, root);
  fill.value = ink.value = 99;
  const cam = new T.PerspectiveCamera(FOV, 1, 0.05, 20);

  const toys: Toy[] = [...root.querySelectorAll<HTMLAnchorElement>('.st-link')].map((link) => {
    const { make, spinner, tilt, size, turn = 0 } = TOYS[link.dataset.toy!], node = dress(make()), blades = spinner && dress(spinner());
    if (blades) node.add(blades);
    node.matrixAutoUpdate = node.visible = false;
    scene.add(node);
    return { link, node, spinner: blades, tilt, size, turn, x: 0, y: 0, wide: 1, at: new T.Vector3(), pop: { x: 0, v: 0 } };
  });
  const crumbs = new T.InstancedMesh(nut(), new T.MeshStandardMaterial({ metalness: 0.3, roughness: 0.5 }), 24); // nuts that fly out while it chews
  for (let i = 0; i < crumbs.count; i++) crumbs.setColorAt(i, pen(['--c1', '--c2', '--c3', '--c4'][i % 4]));
  crumbs.frustumCulled = crumbs.visible = false;
  scene.add(crumbs);

  const parts: Part[] = loaded.map((p) => {
    const name = ORDER[p.order];
    return { ...p, slot: new T.Vector3(), tag: tags.findIndex((t) => t.dataset.part === name), go: APART[name] };
  });

  // soft contact shadow, so the arm stands on the page instead of floating
  const pad = document.createElement('canvas');
  pad.width = pad.height = 128;
  const g2 = pad.getContext('2d')!, grad = g2.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(16,19,28,.7)'); grad.addColorStop(0.62, 'rgba(16,19,28,.38)'); grad.addColorStop(1, 'rgba(16,19,28,0)');
  g2.fillStyle = grad; g2.fillRect(0, 0, 128, 128);
  const shadow = new T.Mesh(new T.PlaneGeometry(0.2, 0.2), new T.MeshBasicMaterial({ map: new T.CanvasTexture(pad), transparent: true, depthWrite: false, toneMapped: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = -0.001; shadow.renderOrder = -1;
  scene.add(shadow);

  // and a soft one behind it, on the page and over his name, from a lamp up and to the left of the viewer
  const lamp = new T.DirectionalLight(0xffffff, 0), wall = new T.Mesh(new T.PlaneGeometry(0.86, 0.86), new T.ShadowMaterial({ color: 0x180a02, transparent: true, depthWrite: false, toneMapped: false }));
  renderer.shadowMap.enabled = true; renderer.shadowMap.autoUpdate = false; // not VSM: that also draws the wall into its own shadow, which shows as a woven pattern on a real graphics card
  lamp.castShadow = wall.receiveShadow = true; wall.renderOrder = -2;
  lamp.shadow.mapSize.set(256, 256); lamp.shadow.radius = 2; // few, wide pixels: their own blur hides the grain of a wide radius
  Object.assign(lamp.shadow.camera, { left: -0.45, right: 0.45, top: 0.45, bottom: -0.45, near: 0.1, far: 2 });
  wall.material.onBeforeCompile = (s) => { // it fades toward the floor, where the contact shadow takes over, and toward the edge of what the lamp covers
    s.vertexShader = s.vertexShader.replace('void main() {', 'varying vec3 vAt;\nvoid main() {\nvAt = vec3(position.xy, (modelMatrix * vec4(position, 1.0)).y);');
    s.fragmentShader = s.fragmentShader.replace('void main() {', 'varying vec3 vAt;\nvoid main() {').replace('#include <tonemapping_fragment>', 'gl_FragColor.a *= smoothstep(0.0, 0.12, vAt.z) * smoothstep(0.42, 0.32, max(abs(vAt.x), abs(vAt.y)));\n#include <tonemapping_fragment>');
  };
  for (const node of [assembly, ...toys.map((t) => t.node)]) node.traverse((o) => { if ((o as T.Mesh).isMesh && ((o as T.Mesh).material as T.MeshStandardMaterial).isMeshStandardMaterial) o.castShadow = true; });
  scene.add(wall, lamp, lamp.target);

  // ── joints ────────────────────────────────────────────────
  // Every vector and matrix here is reused: a frame leaves no garbage, so the browser never pauses to clean up.
  // heavy joints answer slower than light ones, so the motion runs from the base out to the gripper
  const swing: Record<string, Spring> = { base: new Spring(0, 14), elbow: new Spring(0, 6.5), shoulder: new Spring(0, 7.5), yoke: new Spring(0, 8.5), wrist: new Spring(0, 9.5), roll: new Spring(0, 8) };
  const angle: Record<string, number> = { base: 0, elbow: 0, shoulder: 0, yoke: 0, wrist: 0, roll: 0 };
  let grip = 0;
  const M = new T.Matrix4();
  const now = links(), trial = links();
  // It stretches, squashes and leans like a cartoon. The base part never does, so it stays planted.
  const rubber = new T.Matrix4(), stretch = { x: 1, v: 0 }, sway = { x: 0, v: 0 };
  /** A spring that overshoots and wobbles, unlike the calm ones the joints use. */
  const boing = (s: { x: number; v: number }, goal: number, dt: number) => { s.v += (420 * (goal - s.x) - 13 * s.v) * dt; s.x += s.v * dt; };
  /** Where a part sits for the current joint angles. */
  const posed = (q: Part, to: T.Matrix4) => { place(q, now, grip, to); return q.order ? to.premultiply(rubber) : to; };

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

  // ── the gripper comes apart ───────────────────────────────
  const mid = (name: string) => parts.find((p) => p.name.startsWith(name))!.center;
  const GAP = mid('Gripper Actuator').distanceTo(mid('Wrist Modul')), OUT = Math.sign(a.copy(TIP).sub(mid('Wrist Modul')).dot(hinges.at(-1)!.axis));
  const ajar = new Spring(0, 9), tether = new Spring(0, 15); // slid apart a little, and thrown at a far pointer
  let thrown = false;
  const along = new T.Vector3(), flung = new T.Vector3(), tip = new T.Vector3(); // its center line, the way to the pointer, and where the jaws are on the arm
  const string = root.querySelector<SVGPathElement>('.st-tether')!;

  // ── layout: measured again whenever the window changes ─────
  let stale = true, sharp = 1; // drops in steps on a slow machine: a softer picture beats a choppy one
  let W = 1, H = 1, tall = false, top = 0;
  const letter = document.createRange(); letter.setStart(firstName.firstChild!, 0); letter.setEnd(firstName.firstChild!, 1); // the M of his name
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
  /** Resizing empties the canvas, so it only happens right before a frame is drawn. */
  function resize() {
    renderer.setPixelRatio(Math.min(devicePixelRatio, tall ? 2 : 1.75) * sharp);
    renderer.setSize(W, H, false);
  }

  function layout() {
    W = layer.clientWidth; H = layer.clientHeight; tall = W < 820 || innerHeight > innerWidth; // same rule as the styles
    top = root.offsetTop;
    cam.aspect = W / H;

    // hero: the arm stands in the middle, in front of the first name. On a phone it stands on the words, right of the last name and the labels.
    const words = copy.getBoundingClientRect(), box = root.getBoundingClientRect(), first = firstName.getBoundingClientRect(), last = lastName.getBoundingClientRect();
    const roomTop = tall ? first.bottom - box.top + 6 : H * 0.04, roomEnd = tall ? words.top - box.top - 12 : H;
    const need = Math.max((height * 1.12) / ((roomEnd - roomTop) * (tall ? 1.04 : 0.86)), 0.25 / (W * (tall ? 0.84 : 0.356)));
    heroView.dist = (need * H) / (2 * TAN);
    heroView.x = tall ? Math.min(W * 0.16, W / 2 - 0.112 / need) : 0; // all of it stays on the screen
    heroView.y = (tall ? roomEnd - 0.178 / need : (roomTop + roomEnd) / 2) - H / 2; // its base reaches 0.178 m under its middle

    // the toys float in a curve around the arm, below his first name. On a phone they stand in a column beside it. They stay put while the arm moves, so they are easy to hit.
    shoot(axes(AZ.hero, POL.hero).dir, MID, heroView.dist, heroView.x, heroView.y);
    const colTop = (tall ? last.bottom + 6 : first.bottom + 14) - box.top, colEnd = tall ? words.top - box.top - 6 : H - 34, word = parseFloat(getComputedStyle(toys[0].link).fontSize) * 1.06; // word: the height of the text under a toy
    const step = (colEnd - colTop) / toys.length, wide = tall ? Math.min(W * 0.24, (step - word) * 1.45) : Math.min(W * 0.13, step * 1.45), left = first.left - box.left + wide * 0.55;
    toys.forEach((t, i) => {
      const tallest = Math.min(step * (tall ? 0.98 : 1.1), wide * 0.78 + word), y = colTop + (tall ? step * (i + 0.5) : mix(tallest / 2, colEnd - colTop - tallest / 2, AROUND[i][1]));
      t.wide = wide;
      t.x = left + (tall ? 0 : W * AROUND[i][0]);
      t.y = y - word * 0.55;
      t.link.style.cssText += `;width:${(wide * 0.98).toFixed(0)}px;height:${tallest.toFixed(0)}px;transform:translate(${t.x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`;
    });
    root.style.setProperty('--floor', `${toScreen(v.set(0, 0, 0)).y.toFixed(0)}px`);

    // apart: parts line up base to gripper, across on a desktop, upward on a phone
    const { right, up } = axes(AZ.apart, POL.apart);
    const rows = ORDER.map((_, k) => {
      const mine = parts.filter((p) => p.order === k), pts = mine.flatMap((p) => p.verts);
      const xs = pts.map((v) => v.dot(right)), ys = pts.map((v) => v.dot(up));
      return { mine, x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
    });
    // on a phone the caption sits on top, so the parts get the space under it
    const roof = tall ? cap.offsetTop + cap.offsetHeight + 14 : 0, room = tall ? H - roof - 18 : H;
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
    const ceil = 56, foot = Math.min(cap.offsetTop, corner.offsetTop) - 14;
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
    // 100 mm at the size the parts are drawn
    scale.style.width = `${(0.1 * perMeter).toFixed(1)}px`;
    axisLine.style.top = `${(H / 2 + apart.y).toFixed(1)}px`;
    mark = parseFloat(getComputedStyle(huh).fontSize);
    stale = dirty = true;
  }

  // ── input ─────────────────────────────────────────────────
  let dirty = true, under = false, held = false, focus = -1, spinTo = 0, meal = -1, fed = 0, leave = 0; // focus: the toy the visitor points at, meal: the one it eats, fed: for how long
  const spin = new Spring(0, 9);
  const mouse = new T.Vector2();
  let prey = false; // is there a pointer to hunt
  const ray = new T.Raycaster(), flat = new T.Vector2();
  const onArm = () => { ray.setFromCamera(mouse, cam); return ray.intersectObject(assembly, true).length > 0; };
  let drag: { x: number; spin: number; far: boolean } | null = null;
  const ready = () => intro >= 1 && meal < 0;
  // events only note where the pointer is, the next frame does the work once
  let probe = false, touch = false;
  const note = (e: PointerEvent) => {
    const y = e.clientY + scrollY - top;
    mouse.set((e.clientX / W) * 2 - 1, 1 - (y / H) * 2); dirty = true; prey = true; touch = e.pointerType !== 'mouse';
    if (Math.hypot(e.clientX - bitten.x, y - bitten.y) > 30) tries = 0;
    probe = e.pointerType === 'mouse' && e.target === canvas;
    if (!probe) under = false;
    if (drag) {
      if (Math.abs(e.clientX - drag.x) > 5) drag.far = true;
      spinTo = drag.spin + (e.clientX - drag.x) * 0.45;
    }
  };
  document.documentElement.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') { prey = false; dirty = true; } });
  // on the whole window, so the arm also follows over the headline
  addEventListener('pointermove', note);
  addEventListener('pointerdown', note);
  canvas.addEventListener('pointerdown', (e) => { if (ready() && e.button === 0) { drag = { x: e.clientX, spin: spinTo, far: false }; canvas.setPointerCapture(e.pointerId); } });
  canvas.addEventListener('pointerup', () => { drag = null; });
  canvas.addEventListener('pointercancel', () => { drag = null; });
  layer.addEventListener('pointerleave', () => { under = false; dirty = true; });
  toys.forEach(({ link }, i) => {
    const open = () => { location.href = link.href; }, pdf = /\.pdf$/.test(link.pathname);
    link.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') { focus = i; dirty = true; } });
    link.addEventListener('pointerleave', () => { focus = -1; dirty = true; });
    link.addEventListener('focus', () => { focus = i; dirty = true; });
    link.addEventListener('blur', () => { focus = -1; dirty = true; });
    link.addEventListener('click', (e) => {
      if (calm || e.metaKey || e.ctrlKey || e.shiftKey || (intro < 1 && meal < 0)) return;
      e.preventDefault();
      if (meal >= 0) return open(); // a second click does not wait for it to finish
      meal = i; fed = 0; drag = null; thrown = false; dirty = true; become('coil');
      setTimeout(() => { open(); if (pdf) { meal = focus = -1; leave = 0; toys[i].pop.x = 0; become('lurk'); } }, 1000 * (pdf ? MEAL.turn : MEAL.done)); // a file may download and leave this page open, so there it goes on as if nothing happened
    });
  });
  addEventListener('pageshow', (e) => { if (e.persisted) { meal = focus = -1; leave = 0; under = false; for (const t of toys) t.pop.x = 0; become('lurk'); root.classList.remove('is-eating'); root.style.removeProperty('--leave'); if (!calm) { intro = 0; root.classList.add('is-opening'); } dirty = true; } }); // back button

  // ── the hunt ──────────────────────────────────────────────
  let mood: keyof typeof MOODS = 'lurk', since = 0, haste = 1, turns = 0;
  let tries = 0; // two bites at a pointer that sits still, then it lies in wait, so it never nags someone who is reading
  const bitten = { x: 0, y: 0 };
  const speed = () => Math.hypot(eye[0].v, eye[1].v, eye[2].v); // of the pointer, in meters a second
  let chase = false; // the pointer is on the run: stay on it with snapping jaws, wind up for a bite once it slows down
  const become = (m: typeof mood) => { mood = m; since = 0; };
  /** Would a lunge get to the pointer? If not, it throws its jaws. */
  function reachable() {
    const away = goal.copy(aim).sub(SHOULDER).length();
    goal.multiplyScalar(clamp(away, 0.08, MOODS.strike.far) / Math.max(away, 1e-4)).add(SHOULDER);
    goal.y = Math.max(0.07, goal.y);
    reach(goal, aim, true);
    chain(want, trial);
    return goal.copy(TIP).applyMatrix4(trial[hinges.length]).distanceTo(aim) < 0.03;
  }
  /** Moves the hunt along. `free` is false while a visitor points at a part or drags. */
  function hunt(dt: number, free: boolean) {
    since += dt;
    if (mood === 'roll') { if (chase || since > 1.15) { turns = Math.round(angle.roll / 360); become(chase ? 'lurk' : 'chew'); } return; } // it stops on a whole turn, so the gripper never jumps
    if (!free) { if (mood !== 'lurk') become('lurk'); since = Math.min(since, 0.4); return; }
    const missBy = goal.copy(tip).addScaledVector(flung, tether.x).distanceTo(spotted);
    if (mood === 'lurk') {
      if (chase) since = Math.min(since, 0.4); // let the pointer settle first
      if (touch && tries > 0) prey = false; // a tap feeds it once
      // it only attacks what it faces
      else if (tries < 2 && !chase && Math.abs(swing.base.x - want.base) < 10 && since > 0.7) { thrown = !reachable(); become('coil'); }
    } else if (mood === 'coil' && chase) become('lurk');
    else if (mood === 'coil' && since > 0.34) {
      tries += thrown ? 2 : 1; // it throws its jaws once, then waits for the pointer to move
      bitten.x = ((mouse.x + 1) / 2) * W; bitten.y = ((1 - mouse.y) / 2) * H;
      become('strike');
    } else if (mood === 'strike' && (missBy < 0.012 || since > (thrown ? 0.7 : 0.3))) become(missBy < 0.035 ? 'roll' : 'miss');
    else if (mood === 'chew' && (chase || since > 0.9)) become('lurk');
    else if (mood === 'miss' && (chase || since > 0.6)) become('lurk');
  }
  /** How far the jaws are open: 1 is wide, SHUT is closed. */
  function gape() {
    if (mood === 'lurk' && chase) return 0.25 + 0.5 * Math.sin(clock * 16);
    if (mood === 'lurk') return prey && tries < 2 ? 0.1 + 0.6 * ease(clamp(since / 1.2)) : 0.12 * (1 + Math.sin(clock * 1.3));
    if (mood === 'coil') return 1;
    if (mood === 'strike') return since > (thrown ? 0.2 : 0.13) ? SHUT : 1;
    if (mood === 'chew') return mix(SHUT, 0.15, Math.abs(Math.sin(since * 10)) * clamp(since * 3));
    if (mood === 'miss') return since % 0.3 < 0.13 ? 0.6 : SHUT;
    return SHUT;
  }

  // ── lost ──────────────────────────────────────────────────
  let lost = -1, found = -1, lostAt = 0; // seconds since it got lost and since it found the visitor, and the turn it got lost at
  let play = LOST[0], mark = 1; // the size of a question mark in pixels
  const huh = root.querySelector<HTMLElement>('.st-huh')!;
  /** Degrees from where the arm points, with its body turned `base`, to the visitor. */
  const off = (base: number) => wrap(AZ.hero - spin.x - FORWARD - base), away = (base: number) => Math.abs(off(base));
  /** It searches the far side, so it never looks past the visitor. */
  const getLost = () => { lost = 0; found = -1; const o = off(angle.base); lostAt = angle.base - Math.sign(o) * Math.min(35, 180 - Math.abs(o)); };
  function search(dt: number) {
    if (lost < 0) {
      if (calm || !drag?.far || away(angle.base) < 120) return;
      getLost(); thrown = false; become('lurk');
    } else if (found < 0) {
      lost += dt;
      if (focus >= 0 || meal >= 0) lost = -1; // someone wants the menu
      else if (lost > ENOUGH && (!drag || away(lostAt) < 90)) found = 0;
      else if (lost > AGAIN) lost = LOST[1][0];
    } else {
      found += dt;
      if (drag?.far && away(angle.base) > 120) getLost(); // turned away again
      else if (found > DONE || focus >= 0 || meal >= 0) { lost = found = -1; tries = 0; become('lurk'); }
    }
    const rows = found < 0 ? LOST : FOUND, at = found < 0 ? lost : found;
    for (const r of rows) if (r[0] <= at) play = r;
    layer.classList.toggle('is-lost', lost >= 0 && found < 0);
    layer.classList.toggle('is-found', found >= 0 && found < WHIP + 0.3);
  }

  // ── one frame ─────────────────────────────────────────────
  let intro = 0, last = performance.now(), clock = 0, shown = -1, slow = 0;
  const look = new T.Vector3(), aim = new T.Vector3(), goal = new T.Vector3(), glass = new T.Plane();
  const mouth = new T.Vector3(), turned = new T.Quaternion(), tilted = new T.Quaternion(), euler = new T.Euler(), size3 = new T.Vector3(), burst = MEAL.chews.map(() => new T.Vector3());
  let born = 0, chewed = 0;
  const SHOULDER = new T.Vector3(0, 0.15, 0), spotted = TIP.clone(), eye = [new Spring(TIP.x, 30), new Spring(TIP.y, 30), new Spring(TIP.z, 30)], claw = new Spring(0, 12);

  /** How far the jaws are open for a toy: they water while it is pointed at, snap shut on it, chew, and open wide for the visitor. */
  function bite() {
    if (meal < 0) return 0.6 + 0.3 * Math.sin(clock * 9);
    if (fed < MEAL.bite - 0.03 || fed > MEAL.turn) return 1.25;
    return fed > MEAL.gulp ? SHUT : mix(SHUT, 0.6, Math.abs(Math.sin((Math.PI * (fed - MEAL.bite)) / CHEW)));
  }

  /** Draws the toys: they pop up, float, tremble when the arm looks at them, and the one that is eaten goes along in the jaws and gets smaller with every bite. */
  function serve(dt: number, landed: number, dir: T.Vector3) {
    born = landed < 1 ? 0 : born + dt;
    const perPixel = (2 * TAN * heroView.dist) / H;
    glass.setFromNormalAndCoplanarPoint(dir, MID);
    mouth.copy(tip).addScaledVector(flung, tether.x);
    toys.forEach((t, i) => {
      const eaten = meal === i, hot = eaten || (meal < 0 && focus === i), scared = !calm && lost < 0 && (hot || meal >= 0), at = clock * 1.6 + i * 1.7;
      if (calm) t.pop.x = landed; else boing(t.pop, landed < 1 || born < i * 0.08 || (leave > 0 && !eaten) ? 0 : hot ? 1.14 : 1, dt);
      if (!eaten || !fed) { flat.set((t.x / W) * 2 - 1, 1 - (t.y / H) * 2); ray.setFromCamera(flat, cam); ray.ray.intersectPlane(glass, t.at); }
      let s = Math.max(0, t.pop.x), squash = 1;
      c.copy(t.at); b.set(0, 1, 0).applyQuaternion(cam.quaternion);
      if (!calm) c.addScaledVector(b, Math.sin(at) * 4 * perPixel);
      if (scared) c.addScaledVector(b.set(1, 0, 0).applyQuaternion(cam.quaternion), Math.sin(clock * 75 + i) * 1.7 * perPixel);
      if (eaten && fed < MEAL.bite) squash = 1 + 0.35 * Math.sin(Math.min(1, fed / 0.16) * Math.PI); // it jumps
      if (eaten && fed >= MEAL.bite) {
        c.copy(mouth);
        const n = MEAL.chews.filter((x) => fed > x).length;
        if (n > chewed) burst[n - 1].copy(mouth);
        chewed = n;
        s *= [0.85, 0.62, 0.38, 0][n]; squash = 1 - 0.35 * Math.abs(Math.cos((Math.PI * (fed - MEAL.bite)) / CHEW));
      }
      t.node.visible = s > 0.01;
      if (!t.node.visible) return;
      s *= t.wide * perPixel * t.size;
      euler.set(t.tilt[0], t.tilt[1] + (calm ? 0 : Math.sin(at * 0.6) * 0.16), t.tilt[2] + (calm ? 0 : t.turn ? clock * t.turn : Math.sin(at * 0.8) * 0.06));
      turned.copy(cam.quaternion).multiply(tilted.setFromEuler(euler));
      t.node.matrix.compose(c, turned, size3.set(s / Math.sqrt(squash), s * squash, s / Math.sqrt(squash)));
      t.node.matrixWorldNeedsUpdate = true;
      if (t.spinner && !calm) t.spinner.rotation.x += dt * (scared ? 40 : 14);
    });
    // nuts fly out with every chew and drop
    crumbs.visible = chewed > 0 && meal >= 0;
    if (!crumbs.visible) { if (meal < 0) chewed = 0; return; }
    for (let j = 0; j < crumbs.count; j++) {
      const k = j % 3, age = fed - MEAL.chews[k], r = (n: number) => { const x = Math.sin(j * 12.9898 + n * 78.233) * 43758.5453; return x - Math.floor(x); };
      const s = age < 0 || k >= chewed ? 0 : (0.0035 + 0.004 * r(1)) * clamp((0.6 - age) / 0.2);
      c.copy(burst[k]).add(b.set((r(2) - 0.5) * 0.7, 0.15 + r(3) * 0.4, (r(4) - 0.5) * 0.7).multiplyScalar(Math.max(0, age))); c.y -= 1.5 * age * age;
      crumbs.setMatrixAt(j, M.compose(c, tilted.setFromEuler(euler.set(age * 14 * r(5), age * 17 * r(6), j)), size3.setScalar(s)));
    }
    crumbs.instanceMatrix.needsUpdate = true;
  }

  function frame(dt: number) {
    if (stale) { stale = false; resize(); }
    if (intro < 1) {
      intro = root.classList.contains('is-opening') ? Math.min(1, intro + dt / OPENING) : 1; // the page takes the class off when a visitor skips
      if (intro === 1) root.classList.remove('is-opening');
    }
    const open = 1 - clamp((intro - 0.28) / 0.47); // the parts hold still, then come together
    const from = Math.round(W * ease(clamp((intro - 0.56) / 0.32))), landed = clamp((intro - 0.86) / 0.14); // then the sheet slides off, and the menu comes in
    if (meal >= 0) { fed += dt; leave = clamp((fed - MEAL.turn) / (MEAL.shut + 0.1 - MEAL.turn)); }
    clock += dt;

    // the gripper reaches for the pointer. It holds still while you point at a part or a label, so nothing moves away from a click.
    spin.to(spinTo, dt);
    chase = prey && speed() > 0.2;
    if (probe && !chase) { // passing over the arm is not pointing at it
      probe = false;
      under = ready() && onArm() && mood !== 'strike' && mood !== 'roll'; // while it bites the pointer, nobody is touching it
      canvas.style.cursor = ready() ? 'grab' : '';
    }
    const alive = calm ? 0 : landed;
    search(dt);
    const prize = meal >= 0 ? toys[meal] : focus >= 0 && alive > 0 ? toys[focus] : null;
    const stay = !prize && lost < 0 && under; // it stops as soon as it is touched
    if (prize) spotted.copy(meal >= 0 && fed > MEAL.turn ? cam.position : prize.at);
    else if (prey && !stay && !drag && alive > 0) {
      ray.setFromCamera(mouse, cam);
      glass.setFromNormalAndCoplanarPoint(cam.getWorldDirection(v).negate(), goal.copy(MID).addScaledVector(v, 0.07));
      ray.ray.intersectPlane(glass, spotted);
    }
    if (meal < 0) hunt(dt, prey && !stay && !drag && !prize && lost < 0 && alive > 0.95);
    else {
      since += dt;
      if (mood === 'coil' && fed > 0.13) { thrown = !reachable(); become('strike'); }
      if (mood === 'strike' && fed > MEAL.bite) become('chew');
    }
    const m = prize && meal < 0 ? HUNGRY : MOODS[mood], sharpEyed = mood === 'strike' ? 4 : 1;
    haste += (m.haste - haste) * (1 - Math.exp(-dt * 30));
    aim.set(eye[0].to(spotted.x, dt, sharpEyed), eye[1].to(spotted.y, dt, sharpEyed), eye[2].to(spotted.z, dt, sharpEyed));
    if (mood !== 'strike') aim.add(v.set(eye[0].v, eye[1].v, eye[2].v).multiplyScalar(LEAD)); // look a little ahead of a moving pointer, or the arm always trails it
    if (stay && !held) Object.assign(want, angle);
    held = stay;
    const rest = calm ? 0 : -spinTo, home = rest + 360 * Math.round((swing.base.x - rest) / 360); // the nearest way back, as the visitor sees it
    if (!prey && !prize) { for (const id in want) want[id] = 0; want.base = home; }
    else if (!stay && !drag) {
      if (lost >= 0) front += 360 * Math.round((lostAt - front) / 360); // the short way around
      // the jaws travel on the line from the shoulder to the pointer
      const away = goal.copy(aim).sub(SHOULDER).length(), tug = mood === 'roll' ? 0.012 * (1 - Math.cos(since * 14)) : 0;
      goal.multiplyScalar((clamp(away - m.gap, 0.08, m.far) - tug) / Math.max(away, 1e-4)).add(SHOULDER);
      goal.y = Math.max(0.07, goal.y);
      reach(goal, aim, mood === 'strike' || mood === 'roll');
    }
    if (lost >= 0) {
      let turn = lostAt + play[1] * (found < 0 ? 1 : Math.sign(want.base - lostAt) || 1);
      if (found >= WHIP) turn = want.base + 60 * Math.sin((found - 1) * 36) * clamp((DONE - found) / 0.6) * Number(found > 1);
      for (let i = 0; i < 4; i++) want[NECK[i]] = mix(play[i + 2], want[NECK[i]], clamp((found - 1) / 0.5));
      want.base = turn;
    }
    // the gripper sways while it lurks, tilts its head before a lunge and spins twice when it has a catch
    const twist = lost >= 0 ? play[6] : meal >= 0 && fed > MEAL.gulp ? 38 : mood === 'coil' ? -65 : Math.sin(clock * 0.9) * 9;
    for (const id in angle) if (id !== 'roll' && id !== 'base') angle[id] = swing[id].to(alive * want[id], dt, lost < 0 ? haste : 2.6);
    const face = mix(home, want.base, alive);
    angle.base = swing.base.to(face, dt, lost >= 0 ? 1.5 : meal >= 0 ? 1.4 : 1 - 0.5 * clamp((Math.abs(face - angle.base) - 30) / 90)); // the whole arm hangs on this turn: small ones are quick, big ones swing around
    angle.roll = swing.roll.to(alive * twist + 360 * (turns + (mood === 'roll' ? 2 * ease(clamp(since / 1.1)) : 0)), dt, Math.max(1.5, haste));
    boing(stretch, lost < 0 ? 1 : play[8], dt);
    boing(sway, lost < 0 ? 0 : clamp(swing.base.v / -2600, -0.4, 0.4), dt); // the head trails behind a fast turn
    const y0 = hinges[0].point.y, thin = 1 / Math.sqrt(stretch.x), points = ((FORWARD + angle.base) * Math.PI) / 180, kx = -sway.x * Math.cos(points), kz = sway.x * Math.sin(points);
    rubber.set(thin, kx, 0, -kx * y0, 0, stretch.x, 0, y0 * (1 - stretch.x), 0, kz, thin, -kz * y0, 0, 0, 0, 1);
    chain(angle, now);
    const gripTo = lost >= 0 ? play[7] : prize ? bite() : alive * gape();
    grip = claw.to(gripTo, dt, mood === 'lurk' && !chase && !prize ? 0.6 : 3.2);
    // the gripper comes loose before a throw, and flies to a pointer the arm cannot reach
    const loose = mood === 'coil' && thrown;
    ajar.to(alive * (loose ? 0.4 : 0), dt, loose ? 2 : 1);
    tether.to(thrown && (mood === 'strike' || mood === 'roll') ? alive : 0, dt, mood === 'strike' ? 1.5 : 0.62);
    along.copy(hinges.at(-1)!.axis).multiplyScalar(OUT).transformDirection(now[hinges.length]);
    tip.copy(TIP).applyMatrix4(now[hinges.length]);
    flung.copy(aim).sub(tip);

    // camera
    const o = ease(open), near = ease(leave);
    const az = mix(AZ.hero, AZ.apart, o) - spin.x, pol = mix(POL.hero, POL.apart, o);
    const { dir, right, up } = axes(az, pol);
    look.copy(MID);
    if (leave > 0) look.lerp(tip, near);
    shoot(dir, look, mix(heroView.dist, apart.dist, o) * mix(1, 0.42, near), heroView.x * (1 - o), mix(heroView.y, apart.y, o));
    sun.position.copy(look).add(v.set(0.5, 0.9, 0.35).applyAxisAngle(T.Object3D.DEFAULT_UP, (az * Math.PI) / 180 - 1.1));
    sun.target.position.copy(look);

    // page, parts and lettering all switch at the edge of the sheet. Two sheets slide over each other, which the browser can do without repainting the page.
    px.value.set(1.9 / W, 1.9 / H);
    if (intro < 1) {
      scan.value.set((from * canvas.width) / W, canvas.width);
      wipes.forEach((w) => { w.style.transform = `translateX(${from}px)`; (w.firstElementChild as HTMLElement).style.transform = `translateX(${-from}px)`; });
      layer.style.setProperty('--apart', clamp((open - 0.85) / 0.15).toFixed(3));
    } else scan.value.set(-9, -9);

    const lump = meal >= 0 && fed > MEAL.gulp ? 7.6 - ((fed - MEAL.gulp) / 0.3) * 8 : -9; // the part the lump in its throat is at
    parts.forEach((q) => {
      const m = posed(q, q.node.matrix);
      if (q.go) m.premultiply(M.makeTranslation(c.copy(along).multiplyScalar(q.go[0] * GAP * ajar.x).addScaledVector(flung, q.go[1] * tether.x)));
      const e = ease(clamp(open * 1.5 - (7 - q.order) * 0.07)); // the base lands first, the gripper last
      if (e > 0) {
        c.copy(q.center).applyMatrix4(m); b.copy(c).lerp(q.slot, e);
        b.y += Math.sin(e * Math.PI) * 0.03 * (q.order % 2 ? 1 : -1);
        m.premultiply(M.makeTranslation(b.sub(c)));
      }
      if (lump > -2 && q.order) { const k = 1 + 0.4 * Math.exp(-(((q.order - lump) / 0.8) ** 2)); m.multiply(M.makeScale(k, k, k).setPosition(c.copy(q.center).multiplyScalar(1 - k))); }
      m.multiply(q.rest);
      q.lines.color.copy(INK);
      q.lines.opacity = mix(1, 0.5, landed);
      q.lines.linewidth = mix(1.3, 0.9, landed);
      q.rim.value.copy(INK).convertLinearToSRGB();
    });
    assembly.updateMatrixWorld(true);
    (shadow.material as T.MeshBasicMaterial).opacity = landed;
    wall.material.opacity = 0.42 * landed;
    wall.position.copy(MID).addScaledVector(dir, -0.14); wall.quaternion.copy(cam.quaternion);
    lamp.target.position.copy(MID); lamp.position.copy(MID).addScaledVector(dir, 0.9).addScaledVector(right, -0.12).addScaledVector(up, 0.1);
    renderer.shadowMap.needsUpdate = true;

    // menu labels
    const menu = landed * (1 - clamp(leave * 4));
    if (menu !== shown) layer.style.setProperty('--menu', (shown = menu).toFixed(3));
    layer.classList.toggle('has-menu', menu > 0.4);
    layer.classList.toggle('is-fed', meal >= 0);
    serve(dt, landed, dir);
    if (lost >= 0) { // over its head, and never off the top or the sides
      const s = toScreen(a.copy(mid('Wrist Modul')).applyMatrix4(now[hinges.length]).applyMatrix4(rubber));
      huh.style.transform = `translate(${clamp(s.x, mark * 1.35, W - mark * 1.7).toFixed(1)}px, ${Math.max(s.y, mark * 1.7).toFixed(1)}px)`;
    }
    // the center line, from the wrist out through the jaws
    const gone2 = Math.max(ajar.x * 1.95 * GAP, tether.x * flung.length());
    if (gone2 > 0.006) {
      const from = toScreen(a.copy(mid('Wrist Modul')).applyMatrix4(now[hinges.length])), fx = from.x, fy = from.y;
      const to = toScreen(a.copy(tip).addScaledVector(along, 1.95 * GAP * ajar.x + 0.03).addScaledVector(flung, tether.x));
      string.setAttribute('d', `M${fx.toFixed(1)} ${fy.toFixed(1)}L${to.x.toFixed(1)} ${to.y.toFixed(1)}`);
    }
    string.style.opacity = String(clamp((gone2 - 0.006) / 0.02));
    if (meal >= 0) {
      root.classList.toggle('is-eating', fed > MEAL.shut);
      root.style.setProperty('--bite', (clamp((fed - MEAL.shut) / 0.16) ** 2).toFixed(3));
      root.style.setProperty('--leave', clamp((fed - MEAL.shut - 0.2) / 0.1).toFixed(3));
    }

    renderer.render(scene, cam);
    dirty = intro < 1 || meal >= 0 || (alive > 0 && !document.hidden) || spin.busy || claw.busy || ajar.busy || tether.busy || Object.values(swing).some((g) => g.busy);
  }

  // draw only while the scene is on screen and something moves
  let seen = true;
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; dirty = true; }).observe(layer);
  new ResizeObserver(layout).observe(layer);
  await document.fonts.ready;
  layout();
  await renderer.compileAsync(scene, cam); // in the background, so the page still answers a click, and ready before anything moves
  frame(0);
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
