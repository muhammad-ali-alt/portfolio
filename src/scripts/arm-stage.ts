// The front page scene. One live 3D arm does everything:
//   1. opens on a blueprint: the parts lie in a row, build the arm, and the sheet slides off the page
//   2. reaches for the pointer, inside the joint limits measured from the CAD
//      and when the pointer is too far away, the gripper comes apart along its center line and the jaws fly out to it
//   3. carries the menu: vehicles float beside it, and clicking one opens its page (four ways to do that while he picks one, see WAY)
//   4. looks for the visitor when they drag it around until it faces away: it stops, looks slowly to both sides, and turns back once they let go
// The markup (links, part names) lives in ArmStage.astro and every color in site.css. This file only moves things.
import * as T from 'three';
import { TOYS } from './toys';
import { loadArm, hinges, links, chain, posed as place, ORDER, Spring, clamp, mix, ease, type Part as Base } from './arm-model';

/** x, y: its middle on the screen, wide: its length there (pixels). at: its middle in the scene. pop: how much of its size it has. */
interface Toy { link: HTMLAnchorElement; node: T.Object3D; spinner?: T.Object3D; wheels: T.Object3D[]; tilt: number[]; size: number; turn: number; x: number; y: number; wide: number; at: T.Vector3; pop: Spring }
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
const HOLD = -0.1; // closed on a vehicle
const SHUT = -0.64; // the jaws rest half open, this closes them until the teeth meet
/** Dragged around until it faces away: the second each look starts, and how far it turns its body to look (degrees). */
const LOST = [[0, 0], [0.5, -34], [1.7, 34], [2.9, -34]], AGAIN = 4.1, ENOUGH = 1.5;
const LEAN = { gap: 0.115, far: 0.2, haste: 1.6 }; // it leans in on a vehicle the visitor points at
/**
 * What happens between a click and the next page. a: the arm picks the vehicle up and holds it out to the visitor. b: it drives off and the camera pans after it.
 * c: a blueprint sheet slides over the page and the vehicle becomes a drawing on it. d: the camera flies to the vehicle. The number is when the next page opens (seconds).
 */
const WAYS = { a: 1.85, b: 1.1, c: 1.75, d: 1.4 }, WAY = (new URLSearchParams(location.search).get('way') ?? 'a') as keyof typeof WAYS;
const GRAB = 0.46, LIFT = 0.62; // a: the jaws close, and carry it away
const AROUND = [[0.185, 0], [0.075, 0.25], [0.07, 0.66], [0.165, 1]]; // where each toy floats on a wide screen: how far toward the arm (of the width), how far down
const LEAD = 0.1; // seconds
const HUBS = 0.36 / 5.5; // radius of the car's wheels, of its length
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
    const { make, spinner, wheels = [], tilt, size, turn = 0 } = TOYS[link.dataset.toy!], node = dress(make()), blades = spinner && dress(spinner());
    if (blades) node.add(blades);
    const axles = wheels.map(([shape, x, y]) => { const w = dress(shape()); w.position.set(x, y, 0); node.add(w); return w; });
    node.matrixAutoUpdate = node.visible = false;
    scene.add(node);
    return { link, node, spinner: blades, wheels: axles, tilt, size, turn, x: 0, y: 0, wide: 1, at: new T.Vector3(), pop: new Spring(0, 11) };
  });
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
  /** Where a part sits for the current joint angles. */
  const posed = (q: Part, to: T.Matrix4) => place(q, now, grip, to);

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
    stale = dirty = true;
  }

  // ── input ─────────────────────────────────────────────────
  let dirty = true, under = false, held = false, focus = -1, spinTo = 0, go = -1, run = 0; // focus: the vehicle the visitor points at, go: the one they clicked, run: how long ago
  const spin = new Spring(0, 9);
  const mouse = new T.Vector2();
  let prey = false; // is there a pointer to hunt
  const ray = new T.Raycaster(), flat = new T.Vector2();
  const onArm = () => { ray.setFromCamera(mouse, cam); return ray.intersectObject(assembly, true).length > 0; };
  let drag: { x: number; spin: number; far: boolean } | null = null;
  const ready = () => intro >= 1 && go < 0;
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
      if (calm || e.metaKey || e.ctrlKey || e.shiftKey || (intro < 1 && go < 0)) return;
      e.preventDefault();
      if (go >= 0) return open(); // a second click does not wait for it to finish
      go = i; run = 0; drag = null; thrown = false; dirty = true; become('lurk'); held0 = false; cap.dataset.was ??= cap.textContent!; cap.textContent = link.textContent;
      setTimeout(() => { open(); if (pdf) reset(); }, 1000 * WAYS[WAY]); // a file may download and leave this page open, so there it goes on as if nothing happened
    });
  });
  /** Everything back in its place, after the back button or a download. */
  function reset() { go = focus = -1; under = false; become('lurk'); root.classList.remove('is-leaving', 'is-drawing', 'is-covered'); for (const k of ['--leave', '--pan', '--near']) root.style.removeProperty(k); wipes.forEach((w) => { w.style.clipPath = ''; }); if (cap.dataset.was) cap.textContent = cap.dataset.was; dirty = true; }
  addEventListener('pageshow', (e) => { if (e.persisted) { reset(); for (const t of toys) t.pop.x = 0; if (!calm) { intro = 0; root.classList.add('is-opening'); } } });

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
    if (mood === 'roll') { if (chase || since > 1) { turns = Math.round(angle.roll / 360); become(chase ? 'lurk' : 'chew'); } return; } // it stops on a whole turn, so the gripper never jumps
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
    if (mood === 'lurk' && chase) return 0.35 + 0.22 * Math.sin(clock * 9);
    if (mood === 'lurk') return prey && tries < 2 ? 0.1 + 0.6 * ease(clamp(since / 1.2)) : 0.12 * (1 + Math.sin(clock * 1.3));
    if (mood === 'coil') return 1;
    if (mood === 'strike') return since > (thrown ? 0.2 : 0.13) ? SHUT : 1;
    if (mood === 'chew') return mix(SHUT, 0, Math.abs(Math.sin(since * 7)) * clamp(since * 3));
    if (mood === 'miss') return since % 0.3 < 0.13 ? 0.6 : SHUT;
    return SHUT;
  }

  // ── lost ──────────────────────────────────────────────────
  let lost = -1, lostAt = 0, turn = 0; // seconds since it was turned away, the turn it was at then, and how far it looks to the side now
  const away = (base: number) => Math.abs(wrap(AZ.hero - spin.x - FORWARD - base)); // degrees from where the arm points to the visitor
  function search(dt: number) {
    if (lost < 0) {
      if (calm || !drag?.far || away(angle.base) < 120) return;
      lost = 0; lostAt = angle.base; thrown = false; become('lurk');
    }
    lost += dt;
    if (focus >= 0 || go >= 0 || (lost > ENOUGH && (!drag || away(lostAt) < 90))) { lost = -1; tries = 0; return; }
    if (lost > AGAIN) lost = LOST[1][0];
    for (const [at, deg] of LOST) if (at <= lost) turn = deg;
  }

  // ── one frame ─────────────────────────────────────────────
  let sheet = [0, 0]; // c: the left and right edge of the sheet
  let intro = 0, last = performance.now(), clock = 0, shown = -1, slow = 0;
  const look = new T.Vector3(), aim = new T.Vector3(), goal = new T.Vector3(), glass = new T.Plane();
  const turned = new T.Quaternion(), tilted = new T.Quaternion(), euler = new T.Euler(), size3 = new T.Vector3(), upright = new T.Quaternion(), nose = new T.Vector3(), grabbed = new T.Matrix4(), here = new T.Vector3(), tail = new T.Vector3();
  let born = 0, held0 = false; // held0: the jaws have it
  const heroDir = new T.Vector3(), home0 = new T.Vector3(), SHOULDER = new T.Vector3(0, 0.15, 0), spotted = TIP.clone(), eye = [new Spring(TIP.x, 30), new Spring(TIP.y, 30), new Spring(TIP.z, 30)], claw = new Spring(0, 12);

  /** b: how far the car has driven (in screen widths), and how far it has turned into the straight. */
  const gone = (t: number) => 0.5 * 3.5 * Math.max(0, t - 0.12) ** 2, steer = (t: number) => ease(clamp((t - 0.1) / 0.4));
  /** Draws the vehicles: they float beside the arm, and the one that was clicked goes its way. `here` is where that one is. */
  function serve(dt: number, landed: number, dir: T.Vector3, right: T.Vector3, up: T.Vector3) {
    born = landed < 1 ? 0 : born + dt;
    const perPixel = (2 * TAN * heroView.dist) / H;
    glass.setFromNormalAndCoplanarPoint(dir, MID);
    if (go < 0) upright.copy(cam.quaternion);
    toys.forEach((t, i) => {
      const mine = go === i, at = clock * 1.1 + i * 1.7;
      t.pop.to(landed < 1 || born < i * 0.08 ? 0 : mine || focus === i ? 1.06 : 1, dt);
      if (go < 0) { flat.set((t.x / W) * 2 - 1, 1 - (t.y / H) * 2); ray.setFromCamera(flat, cam); ray.ray.intersectPlane(glass, t.at); }
      const still = mine ? 1 - ease(clamp(run / 0.3)) : 1; // it stops floating once it is clicked
      let s = (calm ? landed : t.pop.x) * t.wide * perPixel * t.size, roll = 0;
      c.copy(t.at).addScaledVector(b.set(0, 1, 0).applyQuaternion(upright), calm ? 0 : Math.sin(at) * 2.5 * perPixel * still);
      euler.set(t.tilt[0], t.tilt[1] + (calm ? 0 : Math.sin(at * 0.6) * 0.07 * still), t.tilt[2] + (calm ? 0 : t.turn ? clock * t.turn : 0));
      turned.copy(upright).multiply(tilted.setFromEuler(euler));
      if (mine && WAY === 'b') {
        const far = gone(run) * W * perPixel; turned.copy(upright).multiply(tilted.setFromEuler(euler.set(euler.x * (1 - 0.35 * steer(run)), euler.y - 0.38 * steer(run), 0)));
        roll = far / (HUBS * s); c.addScaledVector(nose.set(1, 0, 0).applyQuaternion(turned), far); }
      if (mine && WAY === 'c') { // to the middle of the sheet, in front of the arm, turning to its side
        const k = ease(clamp(run / 0.7));
        c.lerp(b.copy(cam.position).addScaledVector(dir, -heroView.dist * 0.6).addScaledVector(right, -heroView.x * perPixel * 0.6).addScaledVector(up, heroView.y * perPixel * 0.6), k); s *= mix(1, ((tall ? 0.86 : 0.62) * W * 0.6) / (t.wide * t.size), k);
        turned.copy(upright).multiply(tilted.setFromEuler(euler.set(mix(euler.x, 0.2, k), mix(euler.y, Math.PI + 0.3 - 0.12 * (run - 0.7), k), 0)));
      }
      t.node.visible = s > 1e-4;
      const m = t.node.matrix.compose(c, turned, size3.setScalar(s));
      if (mine && WAY === 'a' && run >= LIFT) { // from here on it is part of the gripper
        if (!held0) { held0 = true; grabbed.copy(now[hinges.length]).invert().multiply(m); }
        m.multiplyMatrices(now[hinges.length], grabbed).decompose(c, turned, size3);
        turned.slerp(tilted.setFromEuler(euler.set(0.3, -Math.PI / 2 + 0.5, 0)).premultiply(upright), ease(clamp((run - LIFT) / 0.75))); // it turns the car level on the way, nose toward the visitor
        m.compose(c, turned, size3);
      }
      if (mine || (go < 0 && focus === i)) { here.setFromMatrixPosition(m); tail.set(1, 0, 0).applyQuaternion(turned).multiplyScalar(-0.22 * s).add(here); }
      t.node.matrixWorldNeedsUpdate = true;
      if (t.spinner && !calm) t.spinner.rotation.x += dt * 14;
      for (const w of t.wheels) w.rotation.z = -roll;
    });
  }

  function frame(dt: number) {
    if (stale) { stale = false; resize(); }
    if (intro < 1) {
      intro = root.classList.contains('is-opening') ? Math.min(1, intro + dt / OPENING) : 1; // the page takes the class off when a visitor skips
      if (intro === 1) root.classList.remove('is-opening');
    }
    const open = 1 - clamp((intro - 0.28) / 0.47); // the parts hold still, then come together
    const from = Math.round(W * ease(clamp((intro - 0.56) / 0.32))), landed = clamp((intro - 0.86) / 0.14); // then the sheet slides off, and the menu comes in
    if (go >= 0) run += dt;
    const carry = go >= 0 && WAY === 'a';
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
    const prize = go >= 0 ? toys[go] : focus >= 0 && alive > 0 ? toys[focus] : null;
    const stay = !prize && lost < 0 && under; // it stops as soon as it is touched
    if (prize) spotted.copy(carry && run > LIFT ? home0.copy(MID).addScaledVector(v.copy(heroDir), 0.6) : go >= 0 && !carry ? here : go >= 0 ? tail : prize.at);
    else if (prey && !stay && !drag && alive > 0) {
      ray.setFromCamera(mouse, cam);
      glass.setFromNormalAndCoplanarPoint(cam.getWorldDirection(v).negate(), goal.copy(MID).addScaledVector(v, 0.07));
      ray.ray.intersectPlane(glass, spotted);
    }
    if (go < 0) hunt(dt, prey && !stay && !drag && !prize && lost < 0 && alive > 0.95);
    const m = carry ? (run < LIFT ? { gap: 0, far: 0.3, haste: 1.7 } : { gap: 0.1, far: 0.24, haste: 1 }) : go >= 0 ? { gap: 0.17, far: 0.17, haste: 1.2 } : prize ? LEAN : MOODS[mood], sharpEyed = mood === 'strike' ? 4 : 1;
    haste += (m.haste - haste) * (1 - Math.exp(-dt * 30));
    aim.set(eye[0].to(spotted.x, dt, sharpEyed), eye[1].to(spotted.y, dt, sharpEyed), eye[2].to(spotted.z, dt, sharpEyed));
    if (mood !== 'strike' && go < 0) aim.add(v.set(eye[0].v, eye[1].v, eye[2].v).multiplyScalar(LEAD)); // look a little ahead of a moving pointer, or the arm always trails it
    if (stay && !held) Object.assign(want, angle);
    held = stay;
    const rest = calm ? 0 : -spinTo, home = rest + 360 * Math.round((swing.base.x - rest) / 360); // the nearest way back, as the visitor sees it
    if (!prey && !prize) { for (const id in want) want[id] = 0; want.base = home; }
    else if (!stay && !drag) {
      // the jaws travel on the line from the shoulder to the pointer
      const away = goal.copy(aim).sub(SHOULDER).length(), tug = mood === 'roll' ? 0.006 * (1 - Math.cos(since * 14)) : 0;
      goal.multiplyScalar((clamp(away - m.gap, 0.08, m.far) - tug) / Math.max(away, 1e-4)).add(SHOULDER);
      goal.y = Math.max(0.07, goal.y);
      reach(goal, aim, mood === 'strike' || mood === 'roll' || (carry && run < LIFT));
    }
    if (lost >= 0) { for (const id of ['elbow', 'shoulder', 'yoke', 'wrist']) want[id] = 0; want.base = lostAt + turn; }
    // the gripper sways while it lurks, tilts its head before a lunge and spins twice when it has a catch
    const twist = lost >= 0 || carry ? 0 : mood === 'coil' ? -48 : Math.sin(clock * 0.9) * 7;
    for (const id in angle) if (id !== 'roll' && id !== 'base') angle[id] = swing[id].to(alive * want[id], dt, lost < 0 ? haste : 1);
    const face = mix(home, want.base, alive);
    angle.base = swing.base.to(face, dt, lost >= 0 ? 0.34 : carry ? (run < LIFT ? 1.1 : 0.62) : 1 - 0.5 * clamp((Math.abs(face - angle.base) - 30) / 90)); // the whole arm hangs on this turn: small ones are quick, big ones swing around
    angle.roll = swing.roll.to(alive * twist + 360 * (turns + (mood === 'roll' ? ease(clamp(since / 0.95)) : 0)), dt, Math.max(1.5, haste));
    chain(angle, now);
    const gripTo = lost >= 0 ? 0 : carry ? (run < GRAB ? 0.95 : HOLD) : prize ? 0.45 : alive * gape();
    grip = claw.to(gripTo, dt, mood === 'lurk' && !chase && !prize ? 0.6 : 3.2);
    // the gripper comes loose before a throw, and flies to a pointer the arm cannot reach
    const loose = mood === 'coil' && thrown;
    ajar.to(alive * (loose ? 0.4 : 0), dt, loose ? 2 : 1);
    tether.to(thrown && (mood === 'strike' || mood === 'roll') ? alive : 0, dt, mood === 'strike' ? 1.5 : 0.62);
    along.copy(hinges.at(-1)!.axis).multiplyScalar(OUT).transformDirection(now[hinges.length]);
    tip.copy(TIP).applyMatrix4(now[hinges.length]);
    flung.copy(aim).sub(tip);

    // camera
    const o = ease(open), near = go < 0 ? 0 : carry ? clamp((run - 0.8) / 0.95) ** 2 : WAY === 'd' ? ease(clamp(run / 1.25)) : 0;
    const az = mix(AZ.hero, AZ.apart, o) - spin.x + (WAY === 'd' ? -62 * near : 0), pol = mix(POL.hero, POL.apart, o) + (WAY === 'd' ? 4 * near : 0);
    const { dir, right, up } = axes(az, pol), pan = go >= 0 && WAY === 'b' ? 0.94 * gone(run) * W : 0;
    if (go < 0) heroDir.copy(dir);
    look.copy(MID).lerp(here, WAY === 'd' ? ease(clamp(near * 1.6)) : near);
    shoot(dir, look, mix(heroView.dist, apart.dist, o) * mix(1, carry ? 0.14 : 0.105, near), heroView.x * (1 - o) * (1 - near) + pan, mix(heroView.y, apart.y, o) * (1 - near));
    sun.position.copy(look).add(v.set(0.5, 0.9, 0.35).applyAxisAngle(T.Object3D.DEFAULT_UP, (az * Math.PI) / 180 - 1.1));
    sun.target.position.copy(look);

    // page, parts and lettering all switch at the edge of the sheet. Two sheets slide over each other, which the browser can do without repainting the page.
    px.value.set(1.9 / W, 1.9 / H);
    if (intro < 1) {
      scan.value.set((from * canvas.width) / W, canvas.width);
      wipes.forEach((w) => { w.style.transform = `translateX(${from}px)`; (w.firstElementChild as HTMLElement).style.transform = `translateX(${-from}px)`; });
      layer.style.setProperty('--apart', clamp((open - 0.85) / 0.15).toFixed(3));
    } else if (go >= 0 && WAY === 'c') { // the sheet comes back from the right, stays for a moment and leaves to the left
      const edge = Math.round(W * (1 - ease(clamp(run / 0.62)))), end = Math.round(W * (1 - ease(clamp((run - 1.2) / 0.45))));
      sheet = [edge, end];
      scan.value.set((edge * canvas.width) / W, (end * canvas.width) / W);
      wipes.forEach((w) => { w.style.transform = `translateX(${edge}px)`; w.style.clipPath = `inset(0 ${W - end + edge}px 0 0)`; (w.firstElementChild as HTMLElement).style.transform = `translateX(${-edge}px)`; });
      root.classList.toggle('is-covered', edge < 1);
    } else scan.value.set(-9, -9);

    parts.forEach((q) => {
      const m = posed(q, q.node.matrix);
      if (q.go) m.premultiply(M.makeTranslation(c.copy(along).multiplyScalar(q.go[0] * GAP * ajar.x).addScaledVector(flung, q.go[1] * tether.x)));
      const e = ease(clamp(open * 1.5 - (7 - q.order) * 0.07)); // the base lands first, the gripper last
      if (e > 0) {
        c.copy(q.center).applyMatrix4(m); b.copy(c).lerp(q.slot, e);
        b.y += Math.sin(e * Math.PI) * 0.03 * (q.order % 2 ? 1 : -1);
        m.premultiply(M.makeTranslation(b.sub(c)));
      }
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
    if (landed !== shown) layer.style.setProperty('--menu', (shown = landed).toFixed(3));
    layer.classList.toggle('has-menu', landed > 0.4);
    serve(dt, landed, dir, right, up);
    // the center line, from the wrist out through the jaws
    const gone2 = Math.max(ajar.x * 1.95 * GAP, tether.x * flung.length());
    if (gone2 > 0.006) {
      const from = toScreen(a.copy(mid('Wrist Modul')).applyMatrix4(now[hinges.length])), fx = from.x, fy = from.y;
      const to = toScreen(a.copy(tip).addScaledVector(along, 1.95 * GAP * ajar.x + 0.03).addScaledVector(flung, tether.x));
      string.setAttribute('d', `M${fx.toFixed(1)} ${fy.toFixed(1)}L${to.x.toFixed(1)} ${to.y.toFixed(1)}`);
    }
    string.style.opacity = String(clamp((gone2 - 0.006) / 0.02));
    if (go >= 0) {
      root.classList.add('is-leaving'); root.classList.toggle('is-drawing', WAY === 'c');
      root.style.setProperty('--pan', `${pan.toFixed(1)}px`); root.style.setProperty('--near', near.toFixed(3));
      root.style.setProperty('--at', `${toys[go].x.toFixed(0)}px ${toys[go].y.toFixed(0)}px`); root.style.setProperty('--way', WAY);
      root.dataset.way = WAY;
      root.style.setProperty('--leave', clamp((run - WAYS[WAY] + (WAY === 'c' ? 0.05 : 0.17)) / (WAY === 'c' ? 0.04 : 0.15)).toFixed(3));
    }

    if (go >= 0 && WAY === 'c') { // left of the sheet the page as it was, on the sheet only the vehicle
      const [edge, end] = sheet, show = (all: boolean) => { assembly.visible = shadow.visible = wall.visible = all; toys.forEach((t, i) => { t.node.visible = all || i === go; }); };
      renderer.setScissorTest(false); renderer.clear(); renderer.setScissorTest(true);
      if (edge > 0) { renderer.setScissor(0, 0, edge, H); renderer.render(scene, cam); }
      show(false);
      if (end > edge) { renderer.setScissor(edge, 0, end - edge, H); renderer.render(scene, cam); }
      show(true); renderer.setScissorTest(false);
    } else renderer.render(scene, cam);
    dirty = intro < 1 || go >= 0 || (alive > 0 && !document.hidden) || spin.busy || claw.busy || ajar.busy || tether.busy || Object.values(swing).some((g) => g.busy);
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
