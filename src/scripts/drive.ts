// The vehicle's project page: one vehicle, three sheets of blueprint side by side, and it plays by itself.
//   0 Real run    the real clip plays and the model beside it makes the same moves, read from the clip (tools/otv-run/track.py)
//   1 Ghost laps  the drift problem: two bad runs stay behind as line drawings, the third drives straight to the real clip
//   2 Your turn   the visitor puts the pylon anywhere and the vehicle turns, drives over and holds it (steer.ts)
// The words are in DriveStage.astro, the colors in site.css, the sheets and the camera in blueprint.ts.
import * as T from 'three';
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { loadArm, Glide, Spring, clamp, ease, mix } from './arm-model';
import { blueprint, Eye, RAD, type Box, type Pencil, type View } from './blueprint';
import { along, clear, cruise, fetchIt, follow, stop, HALF, HOLD, PYLON, type Plan, type Pose } from './steer';
import run from '../data/otv-run.json';

const SPEED = 0.465; // the measured 46.5 cm/s
const FAR = 2.6;     // from the middle of one sheet to the next
const SHEETS: [number, number][] = [[1.52, 0.74], [1.7, 1.24], [1.6, 1]];
// Ghost laps. Two motors at the same setting ran at different speeds, 0.91 to 1, because the code needs that much to drive straight: that bends the path this much.
const BEND = HALF * (1.91 / 0.09);
const LANES: { z: number; speed: number; path: [number, number][] }[] = [
  { z: -0.24, speed: 0.3, path: [[0.36, 0], [HALF * Math.PI / 2, 90], [0.05, 0]] }, // the left wheel is stuck, so it turns around that wheel
  { z: -0.02, speed: 0.42, path: [[0.85, -(0.85 / BEND) / RAD]] },                 // the right motor is slower, so it drifts right
  { z: 0.46, speed: SPEED, path: [[1.02, 0]] },
];
const LEFT = -0.54;    // the pylon of the real run, from the middle of its sheet
const START = -0.53, DWELL = [2.2, 2.6, 4.5]; // seconds to read each lane before it goes on
const PAR = 0.9;                              // seconds to carry the vehicle to the next lane

type Shot = View & { az: number };
const pose = (x = 0, z = 0, a = 0): Pose => ({ x, y: 0, z, a });
const mark = (e: HTMLElement, on: boolean) => { if (on) e.setAttribute('aria-current', 'true'); else e.removeAttribute('aria-current'); };
const near = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)); // the same turn, the short way around

export async function startDrive(root: HTMLElement) {
  const $ = <E extends HTMLElement>(q: string) => root.querySelector<E>(q)!, $$ = <E extends HTMLElement>(q: string) => [...root.querySelectorAll<E>(q)];
  const canvas = $<HTMLCanvasElement>('canvas'), film = $<HTMLVideoElement>('.dv-film'), hold = $<HTMLVideoElement>('.dv-hold'), play = $<HTMLButtonElement>('.dv-play');
  const tabs = $$<HTMLButtonElement>('.dv-tab'), fills = $$('.dv-tab b'), rooms = $$('.dv-view'), panels = $$('.dv-run'), words = $$<HTMLButtonElement>('.dv-lane'), grip = $<HTMLButtonElement>('.dv-pylon');
  const slide = $<HTMLInputElement>('.dv-graph input'), now = $('.dv-now'), angle = $('.dv-angle');
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const { renderer, scene, sun, others, pen, INK, scan, fill, ink, px } = await loadArm(canvas, root, [canvas.dataset.car!], true);
  await document.fonts.load('800 40px "Cooper Hewitt"');
  const eye = new Eye(new T.PerspectiveCamera(24, 1, 0.05, 40)), V = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
  scan.value.set(-9, -9); fill.value = ink.value = 99;
  renderer.shadowMap.enabled = true;
  sun.castShadow = true; sun.shadow.mapSize.setScalar(2048); sun.shadow.radius = 4; sun.shadow.bias = -0.0004;
  Object.assign(sun.shadow.camera, { left: -1.05, right: 1.05, top: 0.95, bottom: -0.95, near: 0.1, far: 4 });

  // ── the vehicle ───────────────────────────────────────────
  // In the CAD x is forward, y is left and z is up. Here it stands on the ground, faces right, and its middle is the front axle.
  const boxes = others.map((q) => new T.Box3().setFromPoints(q.verts)), mids = boxes.map((b) => b.getCenter(V(0, 0, 0)));
  const at = (name: string) => others.findIndex((q) => q.node.name.replace(/_/g, ' ') === name), fr = at('Wheel front right'), fl = at('Wheel front left');
  const floor = Math.min(...boxes.map((b) => b.min.z)), wide = (mids[fl].y - mids[fr].y) / 2, long = mids[fr].x - mids[at('Wheel rear right')].x;
  const stand = (...things: T.Object3D[]) => { const g = new T.Group(), inner = new T.Group(); inner.rotation.x = -Math.PI / 2; inner.position.set(-mids[fr].x, -floor, (mids[fr].y + mids[fl].y) / 2); inner.add(...things); g.add(inner); scene.add(g); return g; };
  const wheels: { hub: T.Group; r: number; side: number }[] = [];
  const car = stand(...others.map((q, i) => {
    q.lines.color.copy(INK); q.lines.linewidth = 0.9; q.lines.opacity = 0.5; q.rim.value.copy(INK).convertLinearToSRGB();
    q.node.traverse((o) => { if ((o as T.Mesh).isMesh && (o as any).material.isMeshStandardMaterial) o.castShadow = true; });
    if (!q.node.name.startsWith('Wheel')) return q.node;
    const hub = new T.Group(); hub.position.copy(mids[i]); q.node.position.copy(mids[i]).negate(); hub.add(q.node);
    wheels.push({ hub, r: (boxes[i].max.z - boxes[i].min.z) / 2, side: mids[i].y > (mids[fr].y + mids[fl].y) / 2 ? -1 : 1 });
    return hub;
  }));
  const CHALK = pen('--chalk'), HOT = pen('--c2');
  const ghosts = [0, 1].map(() => {
    const ink = new LineMaterial({ color: CHALK, linewidth: 1.1, transparent: true, opacity: 0 });
    return { ink, body: stand(...others.map((q) => { const l = new LineSegments2(q.drawn, ink); l.frustumCulled = false; return l; })) };
  });
  const put = (g: T.Object3D, p: Pose) => { g.position.set(p.x, p.y, p.z); g.rotation.y = p.a; };

  // ── things on the sheets ──────────────────────────────────
  const sheets = SHEETS.map((_, i) => { const g = new T.Group(); g.position.x = i * FAR; scene.add(g); return g; });
  const pylon = () => {
    const g = new T.Group(), black = new T.MeshStandardMaterial({ color: 0x15171c, roughness: 0.45 }), h = 0.12, wall = PYLON * 0.84;
    const out = new T.Mesh(new T.CylinderGeometry(PYLON, PYLON, h, 48, 1, true), black), inside = new T.Mesh(new T.CylinderGeometry(wall, wall, h, 48, 1, true), new T.MeshStandardMaterial({ color: 0x2a2e36, side: T.BackSide })), lip = new T.Mesh(new T.RingGeometry(wall, PYLON, 48), black);
    lip.rotation.x = -Math.PI / 2; lip.position.y = h; out.position.y = inside.position.y = h / 2; out.castShadow = true;
    g.add(out, inside, lip);
    return g;
  };
  const still = pylon(), mine = pylon(); still.position.x = LEFT; sheets[0].add(still); sheets[2].add(mine);
  /** The two lines the front wheels leave behind, drawn as far as `show` says (0 to 1). */
  function tracks(parent: T.Object3D, color: T.Color, list: Pose[]) {
    const pts: number[] = [], side = (p: Pose, s: number) => [p.x + Math.sin(p.a) * wide * s, 0.0015, p.z + Math.cos(p.a) * wide * s];
    for (let i = 1; i < list.length; i++) for (const s of [-1, 1]) pts.push(...side(list[i - 1], s), ...side(list[i], s));
    const g = new LineSegmentsGeometry().setPositions(pts), m = new LineSegments2(g, new LineMaterial({ color, linewidth: 0.007, worldUnits: true })), n = list.length - 1;
    m.frustumCulled = false; parent.add(m);
    return (k: number) => { g.instanceCount = Math.floor(clamp(k) * n) * 2; };
  }
  // the clip's own path. Its pylon is at 0, its start box 0.94 m to the right, and heading 0 faces the pylon, so left
  const real = run.path.map(([x, z, h]) => pose(x + LEFT, z, Math.PI - h * RAD)), trail = tracks(sheets[0], HOT, real.filter((_, i) => i % 2 === 0));
  const laps = LANES.map((l, i) => {
    const from = pose(START, l.z), d = l.path.reduce((a, [n]) => a + n, 0), trip = cruise(d, l.speed, 0.9);
    return { from, d, trip, at: 0, line: tracks(sheets[1], i < 2 ? CHALK : HOT, Array.from({ length: 121 }, (_, k) => along(from, l.path, (d * k) / 120, pose()))) };
  });
  laps.forEach((l, i) => { l.at = i ? laps[i - 1].at + laps[i - 1].trip.T + DWELL[i - 1] + PAR : 0; });
  const END = [run.length + 0.5, laps[2].at + laps[2].trip.T + DWELL[2]];
  laps.slice(0, 2).forEach((l, i) => { put(ghosts[i].body, along(l.from, LANES[i].path, l.d, pose())); sheets[1].add(ghosts[i].body); });
  // the real clip, standing at the finish. It shows the same video element as the first sheet, so it loads once
  const screen = new T.VideoTexture(film); screen.colorSpace = T.SRGBColorSpace; screen.generateMipmaps = false; screen.minFilter = T.LinearFilter;
  const board = new T.Group(), BH = 0.44, BW = (BH * 16) / 9;
  {
    const back = new T.Mesh(new T.BoxGeometry(BW + 0.014, BH + 0.014, 0.012), new T.MeshStandardMaterial({ color: INK, roughness: 0.7 })), face = new T.Mesh(new T.PlaneGeometry(BW, BH), new T.MeshBasicMaterial({ map: screen, toneMapped: false }));
    back.position.y = face.position.y = BH / 2 + 0.06; face.position.z = 0.0075; back.castShadow = true;
    board.add(back, face); board.position.set(0.79, 0, 0.12); board.rotation.y = -Math.PI / 2; sheets[1].add(board);
  }
  // the way to the pylon: dashes counted from the pylon back, so the vehicle eats them as it comes
  const DASH = 0.036, dashes = new LineSegmentsGeometry().setPositions(Array.from({ length: 40 }, (_, i) => [i * DASH, 0, 0, i * DASH + 0.02, 0, 0]).flat()), way = new LineSegments2(dashes, new LineMaterial({ color: HOT, linewidth: 0.008, worldUnits: true }));
  way.frustumCulled = false; way.position.y = 0.0015; sheets[2].add(way);

  const HOME = pose(-0.5, 0.16, 1.15), FIRST: [number, number] = [0.02, 0.24], DEMO: [number, number] = [0.5, -0.2];
  const papers = sheets.map((g) => blueprint(g, renderer, pen));
  function letter(tall: boolean) {
    const small = Math.min(innerWidth, innerHeight) < 600;
    papers.forEach((draw, i) => draw(...SHEETS[i], small ? 2048 : 3072, (p: Pencil) => {
      const { c, k, X, Y } = p, chalk = p.css(p.CHALK), square = (x: number, z: number, s: number) => { c.lineWidth = 0.007 * k; c.strokeRect(X(x - s / 2), Y(-z + s / 2), s * k, s * k); };
      const m = 0.018 * k; c.strokeStyle = chalk; c.lineWidth = 0.0028 * k; c.strokeRect(m, m, c.canvas.width - 2 * m, c.canvas.height - 2 * m);
      if (i === 0) { square(LEFT, 0, run.box); square(run.apart + LEFT, 0, run.box); c.fillStyle = '#7fb0e8'; c.fillRect(X(LEFT), Y(0.011), run.apart * k, 0.022 * k); }
      if (i === 1) {
        c.fillStyle = chalk;
        for (let r = 0; r < 41; r++) for (let q = 0; q < 2; q++) if ((r + q) % 2) c.fillRect(X(0.68 + q * 0.028), Y(0.574 - r * 0.028), 0.028 * k, 0.028 * k);
        c.fillStyle = '#fff'; c.font = `800 ${0.085 * k}px "Cooper Hewitt"`; c.textAlign = 'center'; c.textBaseline = 'middle';
        LANES.forEach((l, n) => { c.save(); c.translate(X(-0.785), Y(-l.z)); if (tall) c.rotate(Math.PI / 2); c.fillText(String(n + 1), 0, 0); c.restore(); });
      }
      if (i === 2) square(HOME.x, HOME.z, 0.44);
    }));
  }

  // ── layout ────────────────────────────────────────────────
  let W = 1, H = 1, tall = false, lettered: boolean | null = null, stale = true, dirty = true, sharp = 1;
  let homes: Shot[] = [], finish: Shot, close: Shot, frames: Box[] = [];
  const shoot = (points: T.Vector3[], az: number, pol: number, look: T.Vector3, box: Box): Shot => ({ ...eye.fit(points, az, pol, look, box), az });
  const aim = [[0, 25], [-20, 50], [-20, 50]], aimTall = [[0, 25], [-76, 44], [-76, 44]];
  function layout() {
    W = root.clientWidth; H = root.clientHeight; tall = W < 820 || H > W;
    eye.size(W, H);
    if (tall !== lettered) letter((lettered = tall));
    const o = root.getBoundingClientRect();
    // the words above fade out over the first pixels of the drawing, so it starts below that
    frames = rooms.map((r, i) => { const b = r.getBoundingClientRect(), pad = i ? 26 : 0; return { x: b.left - o.left, y: b.top - o.top + pad, w: b.width, h: b.height - pad }; });
    homes = SHEETS.map(([w, d], i) => {
      const [az, pol] = (tall ? aimTall : aim)[i];
      return shoot([[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => V(i * FAR + (a * w) / 2, 0, (b * d) / 2)), az, pol, V(i * FAR, 0, 0), frames[i]);
    });
    const f = frames[1], X = FAR;
    finish = shoot([V(X - 0.4, 0, -0.45), V(X + 0.85, 0.52, -0.3), V(X + 0.85, 0.52, 0.55), V(X + 0.1, 0, 0.55)], tall ? -72 : -62, tall ? 66 : 68, V(X + 0.45, 0.08, 0.1), f);
    closeUp();
    stale = dirty = true;
  }
  /** The camera beside the vehicle when the index holds the pylon, on the side that needs the least turning. */
  function closeUp() {
    const f = frames[2], p = follow(plan, plan.T, pose()), c = Math.cos(p.a), s = Math.sin(p.a), from = homes[2].az, deg = p.a / RAD;
    const az = [deg + 12, deg + 168].map((n) => from + near((n - from) * RAD) / RAD).sort((a, b) => Math.abs(a - from) - Math.abs(b - from))[0];
    const spot = (u: number, y: number, r: number) => V(2 * FAR + p.x + c * u + s * r, y, p.z - s * u + c * r);
    close = shoot([-0.19, 0.19].flatMap((u) => [-0.12, 0.12].flatMap((r) => [spot(u, 0, r), spot(u, u > 0 ? 0.13 : 0.1, r)])).concat(spot(0.03, 0.235, 0)), az, 62, spot(0.02, 0.07, 0), { x: f.x + f.w * 0.14, y: f.y + f.h * 0.1, w: f.w * 0.76, h: f.h * 0.76 });
  }

  // ── what is happening ─────────────────────────────────────
  let mode = 0, t = 0, playing = !calm, ended = false, scrubbing = false, blocked = false;
  let carry = 1, carryT = 1, was = 0, plan: Plan = fetchIt(stop(HOME, 0, 0), ...DEMO, SPEED), rest = 0, wait: ReturnType<typeof setTimeout>;
  const goal = pose(), from = pose(), here = pose(), before = pose(), spare = pose();
  let speed = 0, spin = 0;                                   // of the vehicle right now, on the ground
  const spot = { x: FIRST[0], z: FIRST[1], x0: FIRST[0], z0: FIRST[1], hop: 1 }, lift = new Spring(0, 14); // the pylon the visitor moves
  let held = false; // the pylon is in the visitor's hand

  const grab = () => { from.x = here.x; from.y = here.y; from.z = here.z; from.a = here.a; carry = calm ? 1 : 0; };
  /** Pick the vehicle up and put it down where this run starts, with the camera behind it. */
  function go(to: number, on = true) {
    was = mode; mode = to; t = 0; ended = false; playing = on; scrubbing = false; dirty = true;
    grab(); carryT = was === to ? 1 : 1.5;
    if (to === 2) { Object.assign(spot, { x: FIRST[0], z: FIRST[1], x0: FIRST[0], z0: FIRST[1], hop: 1 }); plan = { from: { ...HOME }, legs: [], T: 0 }; rest = 0.8; }
    if (to === 0) seek(0);
    root.dataset.mode = String(to);
    panels.forEach((p, i) => { p.inert = i !== to; });
    tabs.forEach((b, i) => mark(b, i === to));
    if (to === 1) hold.preload = 'auto';
    if (calm) jump = true;
  }
  /** Put the pylon down here. The vehicle stops, turns and comes. */
  function place(x: number, z: number, hop = true) {
    const halt = carry < 1 ? stop(HOME, 0, 0) : stop({ ...goal, x: goal.x - 2 * FAR }, speed, spin), [px, pz] = clear(x, z, follow(halt, halt.T, spare));
    Object.assign(spot, { x0: spot.x, z0: spot.z, x: px, z: pz, hop: hop && !calm ? 0 : 1 });
    plan = fetchIt(halt, px, pz, SPEED); t = rest = 0; ended = held = false; playing = true; dirty = true;
    closeUp();
  }
  const finishRun = () => { ended = true; playing = false; };

  // the clip. The page's clock follows it, or leads it when the browser will not play it (low power mode on a phone)
  let want = -1;
  const seek = (to: number) => { want = to; if (!film.seeking) { film.currentTime = to; want = -1; } };
  film.addEventListener('seeked', () => { if (want >= 0) seek(want); dirty = true; });
  const roll = () => { if (film.paused && !blocked) film.play().catch((e) => { if (e.name === 'NotAllowedError') blocked = true; }); };
  const rolling = () => mode === 0 ? playing && carry === 1 && !scrubbing && t < run.length : mode === 1 && (playing || ended) && t > laps[2].at;

  function clip(dt: number) {
    if (blocked) { t += dt; seek(Math.min(t, run.length)); return; }
    if (film.ended) { t += dt; return; }
    if (film.seeking || film.readyState < 3) return;
    const off = film.currentTime - t;
    t += dt; t += Math.abs(off) > 0.25 ? off : off * 0.12;
  }

  // ── one frame ─────────────────────────────────────────────
  const write = (e: HTMLElement, text: string) => { if (e.textContent !== text) e.textContent = text; };
  const fly = { x: new Glide(4.2), y: new Glide(4.2), z: new Glide(4.2), dist: new Glide(3.8), pol: new Glide(3.8), az: new Glide(3.8), ox: new Glide(4.2), oy: new Glide(4.2) };
  const KEYS = Object.keys(fly) as (keyof typeof fly)[], cam = { x: 0, y: 0, z: 0, dist: 0, pol: 0, az: 0, ox: 0, oy: 0 }, view: View = { pol: 0, look: V(0, 0, 0), dist: 1, x: 0, y: 0 };
  let jump = true, read = 0, lap = -1;

  /** Everything on the current sheet at time t, and where the vehicle should be. */
  function show() {
    let shot = homes[mode];
    if (mode === 0) {
      const f = clamp(t * run.fps, 0, real.length - 1), i = Math.min(real.length - 2, Math.floor(f)), a = real[i], b = real[i + 1], k = f - i;
      goal.x = mix(a.x, b.x, k); goal.y = 0; goal.z = mix(a.z, b.z, k); goal.a = mix(a.a, b.a, k);
      trail(carry < 1 ? 0 : t / run.length);
      while (read < run.heading.length - 1 && run.heading[read + 1][0] <= t) read++;
      while (read > 0 && run.heading[read][0] > t) read--;
      const seen = t - run.heading[read][0] < 0.35 || read === run.heading.length - 1;
      write(angle, seen ? `${Math.round(Math.abs(run.heading[read][1]))}°` : '?');
      now.style.transform = `translateX(${(clamp(t / run.length) * 100).toFixed(2)}%)`;
      if (!scrubbing) slide.value = String(t);
    } else if (mode === 1) {
      const n = t >= laps[2].at ? 2 : t >= laps[1].at ? 1 : 0, l = laps[n], s = l.trip.at(clamp(t - l.at, 0, l.trip.T)), back = t - l.at - l.trip.T - DWELL[n];
      along(l.from, LANES[n].path, s, goal);
      if (n < 2 && back > 0) { // carried back to the next start
        const k = ease(clamp(back / PAR)), next = laps[n + 1].from;
        goal.x = mix(goal.x, next.x, k); goal.z = mix(goal.z, next.z, k); goal.a = mix(goal.a, next.a, k); goal.y = Math.sin(k * Math.PI) * 0.16;
      }
      laps.forEach((q, i) => q.line(i < n ? 1 : i > n ? 0 : s / l.d));
      ghosts.forEach((g, i) => { const k = i < n ? 1 : i === n ? clamp(back / 0.3) : 0; g.ink.opacity = 0.8 * k; g.body.visible = k > 0; });
      const up = calm ? Number(n === 2) : ease(clamp((t - laps[2].at + 0.5) / 0.8)); board.visible = up > 0; board.scale.y = Math.max(0.001, up);
      if (n !== lap) { lap = n; words.forEach((b, i) => mark(b, i === n)); }
      if (n === 2 && t > l.at + 0.2) shot = finish;
    } else {
      follow(plan, t, goal);
      spot.hop = Math.min(1, spot.hop); const k = ease(spot.hop), x = mix(spot.x0, spot.x, k), z = mix(spot.z0, spot.z, k);
      mine.position.set(x, Math.sin(k * Math.PI) * 0.1 + lift.x, z);
      const gap = Math.hypot(x - goal.x, z - goal.z) - HOLD;
      way.position.x = x; way.position.z = z; way.rotation.y = Math.atan2(-(goal.z - z), goal.x - x); way.visible = plan.T > 0 && !held && spot.hop === 1;
      dashes.instanceCount = Math.max(0, Math.floor((gap - 0.06) / DASH)); way.translateX(0.06); way.position.y = 0.0015;
      if (plan.T && t > plan.T - 0.2 && t < plan.T + 3.6) shot = close;
    }
    goal.x += mode * FAR;
    return shot;
  }

  function frame(dt: number) {
    if (stale) { stale = false; renderer.setPixelRatio(Math.min(devicePixelRatio, 2) * sharp); renderer.setSize(W, H, false); }
    if (carry < 1) carry = Math.min(1, carry + dt / carryT);
    else if (playing && !scrubbing) {
      if (mode === 0) { if (t < run.length) clip(dt); else t += dt; } else if (mode === 2 && rest > 0) { rest -= dt; if (rest <= 0) place(...DEMO); } else t += dt;
      if (mode < 2 && t >= END[mode]) { if (calm) finishRun(); else go(mode + 1); }
      if (mode === 2 && plan.T && t > plan.T + 5.5) finishRun();
    }
    if (spot.hop < 1) spot.hop += dt / 0.42;
    lift.to(held ? 0.03 : 0, dt);
    if (rolling()) { if (mode === 1 && (film.ended || film.currentTime > 10.45 || film.currentTime < 7.7) && !film.seeking) film.currentTime = 7.95; roll(); } else if (!film.paused) film.pause();
    if (mode === 2 && playing ? hold.paused : !hold.paused) { if (hold.paused) hold.play().catch(() => {}); else hold.pause(); }

    const shot = show();
    // where the vehicle is: on its run, or in the air between two runs
    const k = ease(carry);
    here.x = mix(from.x, goal.x, k); here.z = mix(from.z, goal.z, k); here.a = from.a + near(goal.a - from.a) * k; here.y = mix(from.y, goal.y, k) + Math.sin(k * Math.PI) * 0.22;
    if (carry === 1) { here.x = goal.x; here.y = goal.y; here.z = goal.z; here.a = goal.a; }
    put(car, here);
    // the wheels roll as far as the ground under them moves
    const went = (here.x - before.x) * Math.cos(here.a) - (here.z - before.z) * Math.sin(here.a), turned = near(here.a - before.a), rolls = here.y < 0.001 && before.y < 0.001 && Math.abs(went) < 0.2;
    if (rolls) wheels.forEach((w) => { w.hub.rotation.y += (went + turned * wide * w.side) / w.r; });
    if (dt) { speed = rolls ? went / dt : 0; spin = rolls ? turned / dt : 0; }
    before.x = here.x; before.y = here.y; before.z = here.z; before.a = here.a;

    // the camera
    const away = Math.abs(fly.x.b.x - shot.look.x);
    cam.x = shot.look.x; cam.y = shot.look.y; cam.z = shot.look.z; cam.pol = shot.pol; cam.az = shot.az; cam.ox = shot.x; cam.oy = shot.y;
    cam.dist = Math.log(shot.dist) + clamp((away - 0.8) / 2) * 0.35; // it climbs on the way to another sheet
    let moving = false;
    KEYS.forEach((q) => { if (jump) fly[q].jump(cam[q]); else fly[q].to(cam[q], dt); moving ||= Math.abs(fly[q].b.x - cam[q]) > (q === 'ox' || q === 'oy' ? 0.2 : q === 'pol' || q === 'az' ? 0.02 : 0.0003); });
    jump = false;
    view.look.set(fly.x.b.x, fly.y.b.x, fly.z.b.x); view.dist = Math.exp(fly.dist.b.x); view.pol = fly.pol.b.x; view.x = fly.ox.b.x; view.y = fly.oy.b.x;
    eye.shoot(fly.az.b.x, view);
    sheets.forEach((g, i) => { g.visible = i === mode || (i === was && away > 0.3); });
    const light = mix(was * FAR, mode * FAR, k); sun.position.set(light - 0.5, 1.5, 0.7); sun.target.position.set(light, 0, 0);
    px.value.set(1.9 / W, 1.9 / H);
    if (mode === 2) { tip.copy(mine.position).setY(mine.position.y + 0.06); tip.x += 2 * FAR; const [x, y] = eye.see(tip); grip.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%)`; }

    fills.forEach((b, i) => { const done = i < mode ? 1 : i > mode ? 0 : mode === 2 ? (plan.T ? t / plan.T : 0) : t / END[mode]; b.style.transform = `scaleX(${clamp(done).toFixed(4)})`; });
    write(play, playing ? 'Pause' : ended ? 'Play again' : 'Play');
    renderer.render(scene, eye.cam);
    dirty = playing || carry < 1 || moving || held || spot.hop < 1 || lift.busy || rolling();
  }
  const tip = V(0, 0, 0);

  // ── input ─────────────────────────────────────────────────
  play.addEventListener('click', () => { if (playing) playing = false; else if (ended) go(calm ? mode : 0); else playing = true; dirty = true; });
  tabs.forEach((b, i) => b.addEventListener('click', () => go(i)));
  slide.addEventListener('input', () => { scrubbing = dirty = true; ended = false; t = Number(slide.value); seek(t); slide.setAttribute('aria-valuetext', `${t.toFixed(1)} seconds`); });
  slide.addEventListener('change', () => { scrubbing = false; dirty = true; });
  const lane = (n: number) => { grab(); carryT = 0.9; ended = false; playing = false; t = laps[n].at + laps[n].trip.T; dirty = true; }; // stop at the end of this lane
  words.forEach((b, i) => b.addEventListener('click', () => lane(i)));

  const ray = new T.Raycaster(), mouse = new T.Vector2(), ground = new T.Plane(V(0, 1, 0), 0), hit = V(0, 0, 0);
  /** Where the pointer is on the current sheet, in meters from its middle, or null when it is off the paper. */
  const paper = (e: PointerEvent, slack = 0) => {
    const r = canvas.getBoundingClientRect(); ray.setFromCamera(mouse.set(((e.clientX - r.left) / W) * 2 - 1, 1 - ((e.clientY - r.top) / H) * 2), eye.cam);
    if (!ray.ray.intersectPlane(ground, hit)) return null;
    const x = hit.x - mode * FAR, [w, d] = SHEETS[mode];
    return Math.abs(x) < w / 2 + slack && Math.abs(hit.z) < d / 2 + slack ? ([x, hit.z] as [number, number]) : null;
  };
  let down: { x: number; y: number } | null = null;
  canvas.addEventListener('pointerdown', (e) => { if (e.button === 0) down = { x: e.clientX, y: e.clientY }; });
  canvas.addEventListener('pointerup', (e) => {
    const tap = down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 8, p = tap && paper(e); down = null;
    if (!p) return;
    if (mode === 2) place(...p); else if (mode === 1) lane(LANES.reduce((a, l, i) => (Math.abs(l.z - p[1]) < Math.abs(LANES[a].z - p[1]) ? i : a), 0));
  });
  canvas.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') canvas.style.cursor = mode > 0 && paper(e) ? 'pointer' : ''; });
  // the pylon itself: drag it, or move it with the arrow keys
  grip.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    grip.setPointerCapture(e.pointerId); held = dirty = true; rest = 0; ended = false; playing = true;
    plan = carry < 1 ? { from: { ...HOME }, legs: [], T: 0 } : { ...stop({ ...goal, x: goal.x - 2 * FAR }, speed, spin), T: 0 }; t = 0;
    Object.assign(spot, { x0: mine.position.x, z0: mine.position.z, x: mine.position.x, z: mine.position.z, hop: 1 });
  });
  grip.addEventListener('pointermove', (e) => { const p = held && paper(e, 1); if (p) { spot.x = spot.x0 = clamp(p[0], -0.76, 0.76); spot.z = spot.z0 = clamp(p[1], -0.46, 0.46); dirty = true; } });
  const drop = () => { if (held) place(spot.x, spot.z, false); };
  grip.addEventListener('pointerup', drop); grip.addEventListener('pointercancel', drop);
  grip.addEventListener('keydown', (e) => {
    const step = ({ ArrowLeft: [-0.06, 0], ArrowRight: [0.06, 0], ArrowUp: [0, -0.06], ArrowDown: [0, 0.06] } as Record<string, number[]>)[e.key];
    if (!step) return;
    e.preventDefault(); rest = 0;
    spot.x0 = spot.x = clamp(spot.x + step[0], -0.57, 0.57); spot.z0 = spot.z = clamp(spot.z + step[1], -0.27, 0.27); spot.hop = 1; dirty = true;
    clearTimeout(wait); wait = setTimeout(() => { if (mode === 2) place(spot.x, spot.z, false); }, 450);
  });

  // ── before anyone sees it ─────────────────────────────────
  let seen = true;
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; dirty = true; if (!seen) { film.pause(); hold.pause(); } }).observe(root);
  await document.fonts.ready;
  layout();
  new ResizeObserver(() => { layout(); jump = true; }).observe(root);
  // Send every model, sheet and line to the graphics card now, from high above where all three sheets are in view. A thing that first shows in the middle of a run freezes it.
  root.dataset.mode = '0'; panels.forEach((p, i) => { p.inert = i !== 0; });
  sheets.forEach((g) => { g.visible = true; }); ghosts.forEach((g) => { g.ink.opacity = 1; g.body.visible = true; }); board.visible = way.visible = true;
  eye.shoot(tall ? 90 : 0, { pol: 1, look: V(FAR, 0, 0), dist: 18, x: 0, y: 0 });
  await renderer.compileAsync(scene, eye.cam);
  renderer.render(scene, eye.cam);
  // then pick the sharpness this machine can draw in time
  const gl = renderer.getContext(), pixel = new Uint8Array(4);
  const cost = () => { const a = performance.now(); frame(0); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel); return performance.now() - a; };
  cost();
  while (cost() > 22 && Math.min(devicePixelRatio, 2) * sharp > 1.2) { sharp -= 0.15; stale = true; }
  // the clip is playing already, so the model joins it. If it is over by now it starts again, so the model is seen
  if (film.ended) seek(0); else t = film.currentTime;
  frame(0);
  mark(tabs[0], true);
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
