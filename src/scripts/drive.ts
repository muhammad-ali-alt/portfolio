// The vehicle's project page. It plays by itself, laid out like the real run in the clip: the vehicle starts turned away in its box on the right,
// turns, drives left along the tape and holds the pylon. Then it stands still, and a drag turns it around. A tap on the sheet moves the pylon and it goes there (steer.ts).
// The words are in DriveStage.astro, the colors in site.css, the sheet and the camera in blueprint.ts.
import * as T from 'three';
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { loadArm, Glide, clamp, ease, mix } from './arm-model';
import { blueprint, Eye, RAD, type Box, type Pencil, type View } from './blueprint';
import { clear, fetchIt, follow, stop, HOLD, PYLON, type Plan, type Pose } from './steer';

const SPEED = 0.465; // the measured 46.5 cm/s
const SHEET: [number, number] = [1.6, 1];
// measured in the clip, in meters: a box is this big, the start box is this far right of the pylon, and the vehicle starts 155 degrees turned away from it
const LEFT = -0.54, APART = 0.944, BOX = 0.284, START = { x: LEFT + 1.052, z: -0.046, a: 25 };

type Shot = View & { az: number };
const pose = (x = 0, z = 0, a = 0): Pose => ({ x, y: 0, z, a });
const near = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)); // the same turn, the short way around

export async function startDrive(root: HTMLElement) {
  const $ = <E extends HTMLElement>(q: string) => root.querySelector<E>(q)!;
  const canvas = $<HTMLCanvasElement>('canvas'), film = $<HTMLVideoElement>('.dv-film'), play = $<HTMLButtonElement>('.dv-play'), bar = $('.dv-bar b'), room = $('.dv-view'), grip = $<HTMLButtonElement>('.dv-pylon');
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const { renderer, scene, sun, others, pen, INK, scan, fill, ink, px } = await loadArm(canvas, root, [canvas.dataset.car!], true);
  const eye = new Eye(new T.PerspectiveCamera(24, 1, 0.05, 40)), V = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
  scan.value.set(-9, -9); fill.value = ink.value = 99;
  renderer.shadowMap.enabled = true;
  sun.castShadow = true; sun.shadow.mapSize.setScalar(2048); sun.shadow.radius = 4; sun.shadow.bias = -0.0004;
  Object.assign(sun.shadow.camera, { left: -1.05, right: 1.05, top: 0.95, bottom: -0.95, near: 0.1, far: 4 });
  sun.position.set(-0.5, 1.5, 0.7); sun.target.position.set(0, 0, 0);

  // ── the vehicle ───────────────────────────────────────────
  // In the CAD x is forward, y is left and z is up. Here it stands on the ground, faces right, and its middle is the front axle.
  const boxes = others.map((q) => new T.Box3().setFromPoints(q.verts)), mids = boxes.map((b) => b.getCenter(V(0, 0, 0)));
  const at = (name: string) => others.findIndex((q) => q.node.name.replace(/_/g, ' ') === name), fr = at('Wheel front right'), fl = at('Wheel front left');
  const floor = Math.min(...boxes.map((b) => b.min.z)), wide = (mids[fl].y - mids[fr].y) / 2;
  const car = new T.Group(), inner = new T.Group(); inner.rotation.x = -Math.PI / 2; inner.position.set(-mids[fr].x, -floor, (mids[fr].y + mids[fl].y) / 2); car.add(inner); scene.add(car);
  const wheels: { hub: T.Group; r: number; side: number }[] = [];
  inner.add(...others.map((q, i) => {
    q.lines.color.copy(INK); q.lines.linewidth = 0.9; q.lines.opacity = 0.5; q.rim.value.copy(INK).convertLinearToSRGB();
    q.node.traverse((o) => { if ((o as T.Mesh).isMesh && (o as any).material.isMeshStandardMaterial) o.castShadow = true; });
    if (!q.node.name.startsWith('Wheel')) return q.node;
    const hub = new T.Group(); hub.position.copy(mids[i]); q.node.position.copy(mids[i]).negate(); hub.add(q.node);
    wheels.push({ hub, r: (boxes[i].max.z - boxes[i].min.z) / 2, side: mids[i].y > (mids[fr].y + mids[fl].y) / 2 ? -1 : 1 });
    return hub;
  }));
  const HOT = pen('--c2');
  const put = (g: T.Object3D, p: Pose) => { g.position.set(p.x, p.y, p.z); g.rotation.y = p.a; };

  // ── things on the sheet ───────────────────────────────────
  const mine = new T.Group(); scene.add(mine); // the pylon
  {
    const black = new T.MeshStandardMaterial({ color: 0x15171c, roughness: 0.45 }), h = 0.12, wall = PYLON * 0.84;
    const out = new T.Mesh(new T.CylinderGeometry(PYLON, PYLON, h, 48, 1, true), black), inside = new T.Mesh(new T.CylinderGeometry(wall, wall, h, 48, 1, true), new T.MeshStandardMaterial({ color: 0x2a2e36, side: T.BackSide })), lip = new T.Mesh(new T.RingGeometry(wall, PYLON, 48), black);
    lip.rotation.x = -Math.PI / 2; lip.position.y = h; out.position.y = inside.position.y = h / 2; out.castShadow = true;
    mine.add(out, inside, lip);
  }
  // the way to the pylon when it is not at the end of the tape: dashes counted from the pylon back, so the vehicle eats them as it comes
  const DASH = 0.036, dashes = new LineSegmentsGeometry().setPositions(Array.from({ length: 40 }, (_, i) => [i * DASH, 0, 0, i * DASH + 0.02, 0, 0]).flat()), way = new LineSegments2(dashes, new LineMaterial({ color: HOT, linewidth: 0.008, worldUnits: true }));
  way.frustumCulled = false; scene.add(way);

  const HOME = pose(START.x, START.z, START.a * RAD), paper = blueprint(scene, renderer, pen);
  const letter = () => paper(...SHEET, Math.min(innerWidth, innerHeight) < 600 ? 2048 : 3072, ({ c, k, X, Y, css, CHALK }: Pencil) => {
    const square = (x: number) => { c.lineWidth = 0.007 * k; c.strokeRect(X(x - BOX / 2), Y(BOX / 2), BOX * k, BOX * k); }, m = 0.018 * k;
    c.strokeStyle = css(CHALK); c.lineWidth = 0.0028 * k; c.strokeRect(m, m, c.canvas.width - 2 * m, c.canvas.height - 2 * m);
    square(LEFT); square(LEFT + APART); c.fillStyle = '#7fb0e8'; c.fillRect(X(LEFT), Y(0.011), APART * k, 0.022 * k); // the tape
  });

  // ── layout ────────────────────────────────────────────────
  let W = 1, H = 1, stale = true, dirty = true, sharp = 1, home: Shot, close: Shot, box: Box;
  const shoot = (points: T.Vector3[], az: number, pol: number, look: T.Vector3, into: Box): Shot => ({ ...eye.fit(points, az, pol, look, into), az });
  function layout() {
    W = root.clientWidth; H = root.clientHeight;
    eye.size(W, H);
    // the words above fade out over the first pixels of the drawing, so it starts below that
    const o = root.getBoundingClientRect(), b = room.getBoundingClientRect(), pad = 26;
    box = { x: b.left - o.left, y: b.top - o.top + pad, w: b.width, h: b.height - pad };
    // seen from where the clip was filmed. On a phone the empty ends of the sheet may run off the screen
    const tall = W < 820 || H > W, w = tall ? 0.71 : SHEET[0] / 2, d = SHEET[1] / 2;
    home = shoot([V(-w, 0, -d), V(w, 0, -d), V(-w, 0, d), V(w, 0, d)], 0, tall ? 28 : 38, V(0, 0, 0), box);
    closeUp();
    stale = dirty = true;
  }
  /** The camera beside the vehicle and a little behind it when the index holds the pylon, on the side that needs the least turning. */
  function closeUp() {
    const p = follow(plan, plan.T, pose()), c = Math.cos(p.a), s = Math.sin(p.a), deg = p.a / RAD;
    const az = [deg - 20, deg + 200].map((n) => near(n * RAD) / RAD).sort((a, b) => Math.abs(a) - Math.abs(b))[0];
    const spot = (u: number, y: number, r: number) => V(p.x + c * u + s * r, y, p.z - s * u + c * r);
    close = shoot([-0.19, 0.19].flatMap((u) => [-0.12, 0.12].flatMap((r) => [spot(u, 0, r), spot(u, u > 0 ? 0.13 : 0.1, r)])).concat(spot(0.03, 0.235, 0)), az, 58, spot(0.02, 0.07, 0), { x: box.x + box.w * 0.12, y: box.y + box.h * 0.08, w: box.w * 0.76, h: box.h * 0.78 });
  }

  // ── what is happening ─────────────────────────────────────
  let t = 0, playing = false, ended = false, carry = 1, plan: Plan = { from: { ...HOME }, legs: [], T: 0 }, rest = 0, wait: ReturnType<typeof setTimeout>;
  const goal = pose(HOME.x, HOME.z, HOME.a), from = pose(), here = { ...goal }, before = { ...goal }, spare = pose();
  let speed = 0, spin = 0;                                                    // of the vehicle right now, on the ground
  const spot = { x: LEFT, z: 0, x0: LEFT, z0: 0, hop: 1 };                    // the pylon
  let turn = 0, tilt = 0, drag: { x: number; y: number; turn: number; tilt: number; far: boolean } | null = null; // how far the visitor turned the view, in degrees

  /** The turned view becomes the camera's own place, so it glides home from there. */
  const settle = () => { fly.az.a.x = fly.az.b.x = near((fly.az.b.x + turn) * RAD) / RAD; fly.pol.a.x = fly.pol.b.x = tipped(); turn = tilt = 0; drag = null; };
  const tipped = () => clamp(fly.pol.b.x + tilt, 4, 86);
  const run = (on: boolean) => { playing = on; if (!on) film.pause(); else if (!film.ended) film.play().catch(() => {}); };
  /** From the top: the vehicle is carried back to its box, and the clip starts over with it. */
  function go() {
    settle(); clearTimeout(wait); Object.assign(from, here); carry = Math.hypot(here.x - HOME.x, here.z - HOME.z) > 0.01 ? 0 : 1;
    Object.assign(spot, { x0: spot.x, z0: spot.z, x: LEFT, z: 0, hop: 0 });
    plan = { from: { ...HOME }, legs: [], T: 0 }; t = 0; rest = 0.7; ended = false; dirty = true;
    film.currentTime = 0; run(true);
  }
  /** Put the pylon down here. The vehicle stops, turns and comes. */
  function place(x: number, z: number, hop = true) {
    const halt = carry < 1 ? stop(HOME, 0, 0) : stop(goal, speed, spin), [px, pz] = clear(x, z, follow(halt, halt.T, spare));
    Object.assign(spot, { x0: spot.x, z0: spot.z, x: px, z: pz, hop: hop ? 0 : 1 });
    plan = fetchIt(halt, px, pz, SPEED); t = rest = 0; ended = false; playing = dirty = true;
    closeUp();
  }
  /** The same, asked for by the visitor. With reduced motion the vehicle is simply there. */
  function send(x: number, z: number, hop: boolean) {
    settle(); place(x, z, hop);
    if (calm) { t = plan.T; playing = false; ended = jump = true; spot.hop = 1; }
  }

  // ── one frame ─────────────────────────────────────────────
  const fly = { x: new Glide(4.2), y: new Glide(4.2), z: new Glide(4.2), dist: new Glide(3.8), pol: new Glide(3.8), az: new Glide(3.8), ox: new Glide(4.2), oy: new Glide(4.2) };
  const KEYS = Object.keys(fly) as (keyof typeof fly)[], cam = { x: 0, y: 0, z: 0, dist: 0, pol: 0, az: 0, ox: 0, oy: 0 }, view: View = { pol: 0, look: V(0, 0, 0), dist: 1, x: 0, y: 0 };
  let jump = true;

  function frame(dt: number) {
    if (stale) { stale = false; renderer.setPixelRatio(Math.min(devicePixelRatio, 2) * sharp); renderer.setSize(W, H, false); }
    if (carry < 1) carry = Math.min(1, carry + dt);
    else if (playing) {
      if (rest > 0) { rest -= dt; if (rest <= 0) place(LEFT, 0, false); } else t += dt;
      if (plan.T && t >= plan.T) { t = plan.T; playing = false; ended = true; }
    }
    if (spot.hop < 1) spot.hop = Math.min(1, spot.hop + dt / 0.42);

    // the pylon, and the dashes that lead to it
    follow(plan, t, goal);
    const h = ease(spot.hop), x = mix(spot.x0, spot.x, h), z = mix(spot.z0, spot.z, h), hopped = Math.hypot(spot.x - spot.x0, spot.z - spot.z0) > 0.01;
    mine.position.set(x, hopped ? Math.sin(h * Math.PI) * 0.1 : 0, z);
    way.visible = plan.T > 0 && spot.hop === 1 && Math.hypot(spot.x - LEFT, spot.z) > 0.02;
    way.rotation.y = Math.atan2(-(goal.z - z), goal.x - x); way.position.set(x, 0.0015, z); way.translateX(0.06);
    dashes.instanceCount = Math.max(0, Math.floor((Math.hypot(x - goal.x, z - goal.z) - HOLD - 0.06) / DASH));

    // where the vehicle is: on its way, or carried back to the start
    const k = ease(carry);
    here.x = mix(from.x, goal.x, k); here.z = mix(from.z, goal.z, k); here.a = from.a + near(goal.a - from.a) * k; here.y = Math.sin(k * Math.PI) * 0.22;
    if (carry === 1) { here.x = goal.x; here.y = 0; here.z = goal.z; here.a = goal.a; }
    put(car, here);
    // the wheels roll as far as the ground under them moves
    const went = (here.x - before.x) * Math.cos(here.a) - (here.z - before.z) * Math.sin(here.a), turned = near(here.a - before.a), rolls = here.y < 0.001 && before.y < 0.001 && Math.abs(went) < 0.2;
    if (rolls) wheels.forEach((w) => { w.hub.rotation.y += (went + turned * wide * w.side) / w.r; });
    if (dt) { speed = rolls ? went / dt : 0; spin = rolls ? turned / dt : 0; }
    Object.assign(before, here);

    // the camera: over the sheet on the way, beside the vehicle once it holds the pylon, and turned by the visitor on top of that
    const shot = plan.T && t > plan.T - 0.25 ? close : home;
    cam.x = shot.look.x; cam.y = shot.look.y; cam.z = shot.look.z; cam.pol = shot.pol; cam.az = shot.az; cam.ox = shot.x; cam.oy = shot.y; cam.dist = Math.log(shot.dist);
    let moving = false;
    KEYS.forEach((q) => { if (jump) fly[q].jump(cam[q]); else fly[q].to(cam[q], dt); moving ||= Math.abs(fly[q].b.x - cam[q]) > (q === 'ox' || q === 'oy' ? 0.2 : q === 'pol' || q === 'az' ? 0.02 : 0.0003); });
    jump = false;
    view.look.set(fly.x.b.x, fly.y.b.x, fly.z.b.x); view.dist = Math.exp(fly.dist.b.x); view.pol = tipped(); view.x = fly.ox.b.x; view.y = fly.oy.b.x;
    eye.shoot(fly.az.b.x + turn, view);
    px.value.set(1.9 / W, 1.9 / H);
    tip.copy(mine.position).setY(mine.position.y + 0.06); const [sx, sy] = eye.see(tip); grip.style.transform = `translate(${sx.toFixed(1)}px,${sy.toFixed(1)}px) translate(-50%,-50%)`;

    bar.style.transform = `scaleX(${(plan.T ? t / plan.T : 0).toFixed(4)})`;
    const word = playing ? 'Pause' : ended ? 'Play again' : 'Play'; if (play.textContent !== word) play.textContent = word;
    renderer.render(scene, eye.cam);
    dirty = playing || carry < 1 || moving || spot.hop < 1;
  }
  const tip = V(0, 0, 0);

  // ── input ─────────────────────────────────────────────────
  play.addEventListener('click', () => { if (playing) run(false); else if (ended) go(); else run(true); dirty = true; });

  const ray = new T.Raycaster(), mouse = new T.Vector2(), ground = new T.Plane(V(0, 1, 0), 0), hit = V(0, 0, 0);
  /** Where the pointer is on the sheet, in meters from its middle, or null when it is off the paper or on the vehicle. */
  const onPaper = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect(); ray.setFromCamera(mouse.set(((e.clientX - r.left) / W) * 2 - 1, 1 - ((e.clientY - r.top) / H) * 2), eye.cam);
    if (ray.intersectObject(car, true).length || !ray.ray.intersectPlane(ground, hit)) return null;
    return Math.abs(hit.x) < SHEET[0] / 2 && Math.abs(hit.z) < SHEET[1] / 2 ? ([hit.x, hit.z] as [number, number]) : null;
  };
  canvas.addEventListener('pointerdown', (e) => { if (e.button === 0) { drag = { x: e.clientX, y: e.clientY, turn, tilt, far: false }; canvas.setPointerCapture(e.pointerId); } });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.far && Math.hypot(dx, dy) < 6) return;
    drag.far = true; turn = drag.turn - dx * 0.4; tilt = clamp(drag.tilt - dy * 0.3, 4 - fly.pol.b.x, 86 - fly.pol.b.x); dirty = true;
  });
  canvas.addEventListener('pointerup', (e) => { const p = drag && !drag.far && onPaper(e); drag = null; if (p) send(...p, true); });
  canvas.addEventListener('pointercancel', () => { drag = null; });
  // the same with a keyboard: arrow keys turn the view, or move the pylon when that has the focus
  const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  canvas.addEventListener('keydown', (e) => { const a = ARROWS[e.key]; if (!a) return; e.preventDefault(); turn -= a[0] * 8; tilt = clamp(tilt - a[1] * 5, 4 - fly.pol.b.x, 86 - fly.pol.b.x); dirty = true; });
  grip.addEventListener('keydown', (e) => {
    const a = ARROWS[e.key]; if (!a) return;
    e.preventDefault(); rest = 0;
    spot.x0 = spot.x = clamp(spot.x + a[0] * 0.06, -0.57, 0.57); spot.z0 = spot.z = clamp(spot.z + a[1] * 0.06, -0.27, 0.27); spot.hop = 1; dirty = true;
    clearTimeout(wait); wait = setTimeout(() => send(spot.x, spot.z, false), 450);
  });

  // ── before anyone sees it ─────────────────────────────────
  let seen = true;
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; dirty = true; }).observe(root);
  await document.fonts.ready;
  letter(); layout();
  new ResizeObserver(() => { layout(); jump = true; }).observe(root);
  // Send everything to the graphics card now, from above where all of it is in view. A thing that first shows in the middle of a run freezes it.
  put(car, HOME); way.visible = true;
  eye.shoot(0, { pol: 1, look: V(0, 0, 0), dist: 9, x: 0, y: 0 });
  await renderer.compileAsync(scene, eye.cam);
  renderer.render(scene, eye.cam);
  // then pick the sharpness this machine can draw in time
  const gl = renderer.getContext(), pixel = new Uint8Array(4);
  const cost = () => { const a = performance.now(); frame(0); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel); return performance.now() - a; };
  cost();
  while (cost() > 22 && Math.min(devicePixelRatio, 2) * sharp > 1.2) { sharp -= 0.15; stale = true; }
  if (calm) send(LEFT, 0, false); else go();
  frame(0);
  root.classList.add('is-live');
  let last = performance.now(), slow = 0;
  renderer.setAnimationLoop((time) => {
    const gap = Math.max(0, (time - last) / 1000);
    last = time;
    if (!seen || !dirty) return;
    if (gap < 0.25) slow = gap > 0.022 ? slow + 1 : Math.max(0, slow - 2);
    if (slow > 25 && sharp > 0.55) { sharp -= 0.15; slow = 0; stale = true; }
    frame(Math.min(0.05, gap));
  });
}
