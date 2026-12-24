// The top of the Work page: the projects stand on one giant blueprint, at their real size, and the camera flies like a drone.
//   1. the drawings appear on the mat, then each project drops onto its own
//   2. pointing at a project lifts it, clicking flies the camera down to it and opens its card
//   3. from there the camera hops to the next project, or climbs back up over the whole mat
// The words are in WorkMat.astro, the colors in site.css, the mat and camera in blueprint.ts.
import * as T from 'three';
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { loadArm, Spring, clamp, ease, mix, out } from './arm-model';
import { blueprint, Eye, RAD, UP, type Box, type View } from './blueprint';
import { drop, type Fall } from './drop';

// Where each project stands, in meters from the middle of the mat: right, then away from you. `yaw` turns it, `tag` is where its name hangs
// (right, up, toward you, from the project; on the mat in front of it when left out) and `near` is the camera close up: around, down.
// The camera angles and turns are measured from the layout Muhammad picked: desktop 27 degrees above the mat, phone 33. The spots are his too, spread so
// the gaps are even. A project that moves sideways turns with it (atan of right over 1.6 to 1.9 m), so it still shows him the same side.
interface Spot { at: [number, number]; yaw: number; near: [number, number]; tag?: [number, number, number] }
interface Sheet { size: [number, number]; pol: number; aim: number; block: boolean; spots: Record<string, Spot> }
// real drawing sheets: Arch E1, and Arch D standing up
const WIDE: Sheet = { size: [1.067, 0.762], pol: 63, aim: 0.13, block: true, spots: {
  'enes100-otv': { at: [-0.152, -0.02], yaw: -106, near: [-14, 66] }, 'robotic-arm': { at: [0.262, 0.247], yaw: -211, near: [14, 76] }, 'egg-holder': { at: [0.275, -0.152], yaw: -272, near: [-12, 60] },
} };
const TALL: Sheet = { size: [0.61, 0.914], pol: 57, aim: 0.435, block: false, spots: {
  'enes100-otv': { at: [0, -0.155], yaw: -124, near: [-14, 62] }, 'robotic-arm': { at: [-0.14, 0.24], yaw: -217, near: [-13, 72], tag: [0.235, 0.25, 0] }, 'egg-holder': { at: [0.15, 0.2], yaw: -269, near: [30, 56], tag: [0.01, 0.162, 0] },
} };
const FOV = 24;
// how each project hangs when it is let go (degrees around its own x and z) and how much of its speed comes back: rubber tires, a heavy arm, a light print
const LET_GO: Record<string, { tilt: [number, number]; bounce: number }> = {
  'enes100-otv': { tilt: [3, -2], bounce: 0.24 }, 'robotic-arm': { tilt: [-9, 4], bounce: 0.15 }, 'egg-holder': { tilt: [-5, 8], bounce: 0.32 },
};

/** Two springs in a row: leaves gently, arrives gently, and can change its mind halfway without a jerk. */
class Glide {
  a: Spring; b: Spring;
  constructor(speed: number) { this.a = new Spring(0, speed); this.b = new Spring(0, speed); }
  to(goal: number, dt: number) { return this.b.to(this.a.to(goal, dt), dt); }
  jump(x: number) { this.a.x = this.b.x = x; this.a.v = this.b.v = 0; }
}
/** The outermost points of a model, which is all that framing it needs: the farthest one in each of 306 directions. */
const WAYS = [...[-1, 1].flatMap((n) => [[n, 0, 0], [0, n, 0], [0, 0, n]]), ...Array.from({ length: 300 }, (_, i) => { const y = 1 - (2 * i + 1) / 300, r = Math.sqrt(1 - y * y), a = i * 2.399963; return [r * Math.cos(a), y, r * Math.sin(a)]; })];
const shell = (points: T.Vector3[]) => [...new Set(WAYS.map(([x, y, z]) => { let far = points[0], most = -Infinity; for (const p of points) { const d = p.x * x + p.y * y + p.z * z; if (d > most) { most = d; far = p; } } return far; }))];
/** The center of mass of a model made of one material, seen from `frame`: every triangle makes a small pyramid with the origin. */
function heart(model: T.Object3D, frame: T.Object3D) {
  frame.updateWorldMatrix(true, true);
  const inv = frame.matrixWorld.clone().invert(), m = new T.Matrix4(), [a, b, c, n] = Array.from({ length: 4 }, () => new T.Vector3()), sum = new T.Vector3();
  let all = 0;
  model.traverse((o) => {
    const mesh = o as T.Mesh, g = mesh.geometry;
    if (!mesh.isMesh || !(mesh.material as T.MeshStandardMaterial).isMeshStandardMaterial) return;
    m.multiplyMatrices(inv, mesh.matrixWorld);
    for (let i = 0, p = g.attributes.position, ix = g.index, len = ix?.count ?? p.count; i < len; i += 3) {
      [a, b, c].forEach((v, k) => v.fromBufferAttribute(p, ix ? ix.getX(i + k) : i + k).applyMatrix4(m));
      const size = n.crossVectors(b, c).dot(a);
      all += size; sum.addScaledVector(a.add(b).add(c), size / 4);
    }
  });
  return sum.divideScalar(all);
}
interface Item { id: string; holder: T.Group; stand: T.Matrix4; points: T.Vector3[]; room: T.Box3; rims: { value: T.Color }[]; prints: { line: LineSegments2; from: T.Object3D }[]; hop: Spring; top: number; front: T.Vector3; tag: HTMLElement; card: HTMLElement; near: View; az: number; above: boolean; lift: number; heart: T.Vector3; fall: Fall }

export async function startMat(root: HTMLElement) {
  const canvas = root.querySelector('canvas')!, h1 = root.querySelector('h1')!;
  const tags = [...root.querySelectorAll<HTMLAnchorElement>('.mt-tag')], cards = [...root.querySelectorAll<HTMLElement>('.mt-card')];
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const { renderer, scene, sun, model, others, assembly, parts, pen, INK, scan, fill, ink, px } = await loadArm(canvas, root, canvas.dataset.also!.split(' '));
  await document.fonts.load('800 40px "Cooper Hewitt"');
  const eye = new Eye(new T.PerspectiveCamera(FOV, 1, 0.05, 20));
  scan.value.set(-9, -9); fill.value = ink.value = 99;
  renderer.shadowMap.enabled = true; renderer.shadowMap.autoUpdate = false; // the shadows only change while something moves
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(2048); sun.shadow.radius = 4; sun.shadow.bias = -0.0004;
  Object.assign(sun.shadow.camera, { left: -0.62, right: 0.62, top: 0.62, bottom: -0.62, near: 0.1, far: 2.6 });
  sun.position.set(-0.5, 1.3, 0.35);

  // ── the projects ──────────────────────────────────────────
  const HOT = pen('--c1');
  const chalk = new LineMaterial({ color: pen('--chalk'), linewidth: 1, transparent: true, opacity: 0 });
  const things = [
    { node: model, verts: parts.flatMap((q) => q.verts), lines: parts.map((q) => q.lines), rims: parts.map((q) => q.rim), drawn: parts.map((q) => ({ g: q.edges, from: q.node })) },
    ...others.map((q) => ({ node: q.node, verts: q.verts, lines: [q.lines], rims: [q.rim], drawn: [{ g: q.drawn, from: q.node }] })),
  ];
  const items: Item[] = tags.map((tag, i) => {
    const thing = things[Number(tag.dataset.model)], holder = new T.Group(), inner = new T.Group();
    // some CAD files lie on their side: the project says how to turn them (roll, pitch, yaw)
    const [roll, pitch, yaw] = tag.dataset.turn!.split(' ').map((n) => parseFloat(n) * RAD);
    inner.rotation.set(pitch, yaw, roll, 'YXZ');
    const points = shell(thing.verts.map((q) => q.clone().applyQuaternion(inner.quaternion))), box = new T.Box3().setFromPoints(points), mid = box.getCenter(new T.Vector3());
    inner.position.set(-mid.x, -box.min.y, -mid.z); inner.add(thing.node); holder.add(inner); scene.add(holder);
    holder.traverse((o) => { if ((o as T.Mesh).isMesh && (o as any).material.isMeshStandardMaterial) o.castShadow = true; });
    thing.lines.forEach((l) => { l.color.copy(INK); l.linewidth = 0.9; l.opacity = 0.5; });
    const prints = thing.drawn.map(({ g, from }) => {
      const line = new LineSegments2(g, chalk);
      line.matrixAutoUpdate = false; line.frustumCulled = false; line.raycast = () => {};
      scene.add(line);
      return { line, from };
    });
    return { id: tag.dataset.id!, holder, stand: new T.Matrix4(), points: points.map((q) => q.add(inner.position)), room: new T.Box3(), rims: thing.rims, prints, hop: new Spring(0, 14), top: box.max.y - box.min.y, front: new T.Vector3(), tag, card: cards[i], near: null!, az: 0, above: false, lift: 1, heart: heart(thing.node, holder), fall: null! };
  });

  // ── the mat ───────────────────────────────────────────────
  const draw = blueprint(scene, renderer, pen), small = Math.min(innerWidth, innerHeight) < 600;
  function letter(s: Sheet) {
    const [w, d] = s.size;
    draw(w, d, small ? 2048 : 4096, ({ c, k, css, NIGHT, CHALK }) => {
      const type = (size: number, color: string) => { c.font = `800 ${size * k}px "Cooper Hewitt"`; c.fillStyle = color; };
      // the frame of a real sheet: letters down the sides, numbers across
      const m = 0.01 * k, f = 0.0235 * k, W = c.canvas.width, H = c.canvas.height;
      c.strokeStyle = css(CHALK); c.lineWidth = 0.0008 * k; c.strokeRect(m, m, W - 2 * m, H - 2 * m);
      c.lineWidth = 0.0018 * k; c.strokeRect(f, f, W - 2 * f, H - 2 * f);
      c.textAlign = 'center'; c.textBaseline = 'middle'; type(0.0105, css(CHALK));
      const across = w > d ? 14 : 8, down = w > d ? 10 : 12, half = (m + f) / 2;
      for (let i = 0; i < across; i++) for (const y of [half, H - half]) { const x = f + ((i + 0.5) * (W - 2 * f)) / across; c.fillText(String(i + 1), x, y); if (i) c.fillRect(f + (i * (W - 2 * f)) / across, y - (f - m) / 2, 0.0008 * k, f - m); }
      for (let i = 0; i < down; i++) for (const x of [half, W - half]) { const y = f + ((i + 0.5) * (H - 2 * f)) / down; c.fillText('ABCDEFGHIJKL'[i], x, y); if (i) c.fillRect(x - (f - m) / 2, f + (i * (H - 2 * f)) / down, f - m, 0.0008 * k); }
      // the title strip along the front
      if (s.block) {
        const lh = 0.034 * k, top = H - f - lh, rows = root.dataset.block!.split('|'), pad = 0.014 * k;
        c.lineWidth = 0.0012 * k; c.strokeRect(f, top, W - 2 * f, lh); type(0.0155, css(CHALK));
        let x = f;
        rows.forEach((row, i) => { const end = i === rows.length - 1; c.textAlign = end ? 'right' : 'left'; c.fillText(row, end ? W - f - pad : x + pad, top + lh * 0.53); if (!end) { x += c.measureText(row).width + 2 * pad; c.fillRect(x, top, 0.0012 * k, lh); } });
      }
    });
  }
  function spread(s: Sheet) {
    items.forEach((q) => {
      const sp = s.spots[q.id];
      q.holder.position.set(sp.at[0], 0, -sp.at[1]); q.holder.rotation.set(0, sp.yaw * RAD, 0); q.holder.updateMatrixWorld(true); q.stand.copy(q.holder.matrixWorld);
      const box = q.room.setFromPoints(q.points.map((p) => p.clone().applyMatrix4(q.stand)));
      q.above = !!sp.tag;
      if (sp.tag) q.front.set(sp.at[0] + sp.tag[0], sp.tag[1], -sp.at[1] + sp.tag[2]); else q.front.set((box.min.x + box.max.x) / 2, 0, box.max.z);
      q.prints.forEach(({ line, from }) => { line.matrix.makeScale(1, 0.0001, 1).setPosition(0, 0.0004, 0).multiply(from.matrixWorld); line.matrixWorldNeedsUpdate = true; });
    });
    renderer.shadowMap.needsUpdate = true;
  }

  // ── the drop ──────────────────────────────────────────────
  // each project is let go above the screen and falls for real (drop.ts). END is when the last one stands still
  const START = (i: number) => 0.3 + i * 0.28;
  let clock = calm ? 1 : 0, END = 1;

  // ── layout ────────────────────────────────────────────────
  const up = new T.Vector3();
  let W = 1, H = 1, tall = false, stale = true, sharp = 1, dirty = true, laid: Sheet | null = null, home: View;
  function layout() {
    W = root.clientWidth; H = root.clientHeight; tall = W < 820 || H > W;
    eye.size(W, H);
    const s = tall ? TALL : WIDE, [w, d] = s.size;
    if (s !== laid) { laid = s; spread(s); letter(s); }
    const bar = 64, stand = items.map((q) => q.points.map((p) => p.clone().applyMatrix4(q.stand))), head = h1.offsetTop + h1.offsetHeight;
    // everything on the mat and its four corners
    const seen = [...stand.flat(), ...[[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]].map(([a, b]) => new T.Vector3(a * w, 0, b * d))];
    home = eye.fit(seen, 0, s.pol, new T.Vector3(0, 0, -s.aim), { x: tall ? 4 : 12, y: tall ? head + 6 : bar + 16, w: W - (tall ? 8 : 24), h: tall ? H - head - 26 : H - bar - 50 });
    eye.shoot(0, home);
    items.forEach((q, i) => { for (q.lift = 0.1; q.lift < 1 && stand[i].some((p) => eye.see(up.copy(p).setY(p.y + q.lift))[1] > 0); ) q.lift += 0.05; });
    if (clock < END) { // it hangs crooked, so a little higher than what just clears the top of the screen
      items.forEach((q) => { const { tilt: [a, b], bounce } = LET_GO[q.id] ?? { tilt: [4, 6], bounce: 0.2 }; q.fall = drop(q.points, q.heart, q.lift + 0.05, [a * RAD, b * RAD], bounce); });
      END = Math.max(...items.map((q, i) => START(i) + q.fall.time));
    }
    items.forEach((q, i) => {
      const sp = s.spots[q.id], world = stand[i], c = q.card;
      const box: Box = tall ? { x: 26, y: bar + 14, w: W - 52, h: c.offsetTop - bar - 34 } : { x: c.offsetLeft + c.offsetWidth + 60, y: bar + 40, w: W - c.offsetLeft - c.offsetWidth - 130, h: H - bar - 100 };
      q.az = sp.near[0]; q.near = eye.fit(world, q.az, sp.near[1], new T.Vector3(sp.at[0], q.top * 0.45, -sp.at[1]), box);
    });
    stale = dirty = true;
    if (still) land();
  }

  // ── the drone ─────────────────────────────────────────────
  const fly = { x: new Glide(4.6), y: new Glide(4.6), z: new Glide(4.6), dist: new Glide(4), pol: new Glide(4), az: new Glide(4), ox: new Glide(4.6), oy: new Glide(4.6) };
  const view: View = { pol: 0, look: new T.Vector3(), dist: 1, x: 0, y: 0 }, goal = { x: 0, y: 0, z: 0, dist: 0, pol: 0, az: 0, ox: 0, oy: 0 };
  let at = -1, hop = false, still = true, over = -1, sway = 0, tilt = 0, drag: { x: number; from: number; far: boolean } | null = null, turn = 0;
  const swayS = new Spring(0, 5), tiltS = new Spring(0, 5), turnS = new Spring(0, 10);
  function aim() {
    const o = at < 0 ? home : items[at].near;
    goal.x = o.look.x; goal.y = o.look.y; goal.z = o.look.z; goal.pol = o.pol; goal.az = at < 0 ? 0 : items[at].az; goal.ox = o.x; goal.oy = o.y;
    // from one project to the next it climbs first, so it flies over things instead of through them
    const gap = hop ? clamp(Math.hypot(fly.x.b.x - goal.x, fly.z.b.x - goal.z) / 0.3) : 0;
    goal.dist = Math.log(o.dist) + gap * 0.6; goal.pol = mix(o.pol, 38, gap * 0.6);
  }
  const KEYS = Object.keys(goal) as (keyof typeof goal)[];
  function land() { hop = false; aim(); KEYS.forEach((k) => fly[k].jump(goal[k])); }
  /** Fly to a project, or back over the whole mat with -1. */
  function go(to: number, focus = true) {
    if (to === at) return;
    const was = at;
    hop = was >= 0 && to >= 0; at = to; turn = 0; over = -1; still = calm; dirty = true;
    root.classList.toggle('is-in', at >= 0);
    items.forEach((q, i) => { q.card.classList.toggle('is-on', i === at); q.card.inert = i !== at; q.tag.inert = at >= 0; });
    if (calm) land();
    if (focus) (at >= 0 ? items[at].card : items[was].tag).focus({ preventScroll: true });
  }
  // every stop has its own address, so the browser's back button flies back up
  const read = () => items.findIndex((q) => '#' + q.id === location.hash);
  const visit = (to: number) => {
    const url = to < 0 ? location.pathname : '#' + items[to].id;
    if (to < 0 && history.state?.mat) history.back();
    else { if (at < 0) history.pushState({ mat: true }, '', url); else history.replaceState(to < 0 ? null : history.state, '', url); go(to); }
  };
  addEventListener('popstate', () => go(read()));
  root.addEventListener('click', (e) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('.mt-tag, [data-fly]');
    if (!el || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    visit(el.dataset.fly === 'up' ? -1 : el.dataset.fly === 'next' ? (at + 1) % items.length : tags.indexOf(el as HTMLAnchorElement));
  });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && at >= 0) visit(-1); });

  // ── pointer ───────────────────────────────────────────────
  const mouse = new T.Vector2(), ray = new T.Raycaster(), hit = new T.Vector3();
  let probe = false;
  const pick = () => {
    // the whole room a project takes up counts, so nobody has to hit a thin part
    ray.setFromCamera(mouse, eye.cam);
    let best = -1, near = Infinity;
    items.forEach((q, i) => { const p = ray.ray.intersectBox(q.room, hit), d = p ? p.distanceTo(eye.cam.position) : Infinity; if (d < near) { near = d; best = i; } });
    return best;
  };
  const track = (e: PointerEvent) => { const r = canvas.getBoundingClientRect(); mouse.set(((e.clientX - r.left) / W) * 2 - 1, 1 - ((e.clientY - r.top) / H) * 2); };
  root.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' && !drag) return;
    track(e); dirty = true; probe = e.target === canvas;
    if (!calm && e.pointerType === 'mouse') { sway = mouse.x * -3; tilt = mouse.y * -1.6; }
    if (drag) { if (Math.abs(e.clientX - drag.x) > 5) drag.far = true; turn = clamp(drag.from - (e.clientX - drag.x) * 0.25, -70, 70); }
  });
  root.addEventListener('pointerleave', () => { sway = tilt = 0; over = -1; dirty = true; });
  canvas.addEventListener('pointerdown', (e) => { track(e); if (e.button === 0) { drag = { x: e.clientX, from: turn, far: false }; canvas.setPointerCapture(e.pointerId); } });
  canvas.addEventListener('pointerup', () => { if (drag && !drag.far) { const k = pick(); if (k >= 0 && k !== at) visit(k); else if (k < 0 && at >= 0) visit(-1); } drag = null; if (at < 0) turn = 0; dirty = true; });
  canvas.addEventListener('pointercancel', () => { drag = null; if (at < 0) turn = 0; dirty = true; });
  tags.forEach((t, i) => {
    for (const on of ['pointerenter', 'focus']) t.addEventListener(on, () => { if (on === 'focus' && !t.matches(':focus-visible')) return; over = i; dirty = true; });
    for (const off of ['pointerleave', 'blur']) t.addEventListener(off, () => { over = -1; dirty = true; });
  });

  // ── one frame ─────────────────────────────────────────────
  let last = 0, slow = 0;
  const spot = new T.Vector3(), lean = new T.Quaternion(), face = new T.Quaternion();
  function frame(dt: number) {
    if (stale) { stale = false; renderer.setPixelRatio(Math.min(devicePixelRatio, 2) * sharp); renderer.setSize(W, H, false); }
    clock = Math.min(END, clock + dt);
    aim();
    if (!still) KEYS.forEach((k) => fly[k].to(goal[k], dt));
    const moving = !still && KEYS.some((k) => Math.abs(fly[k].b.x - goal[k]) > (k === 'ox' || k === 'oy' ? 0.2 : k === 'pol' || k === 'az' ? 0.02 : 0.0002) || Math.abs(fly[k].b.v) > 0.01);
    view.look.set(fly.x.b.x, fly.y.b.x, fly.z.b.x);
    view.dist = Math.exp(fly.dist.b.x) * (1 + (1 - out(clock / END)) * 0.14); view.x = fly.ox.b.x; view.y = fly.oy.b.x;
    view.pol = clamp(fly.pol.b.x + tiltS.to(tilt, dt), 5, 84);
    const az = fly.az.b.x + swayS.to(sway, dt) + turnS.to(turn, dt);
    // it leans into its turns
    eye.shoot(az, view, clamp((fly.x.b.v * Math.cos(az * RAD) - fly.z.b.v * Math.sin(az * RAD)) * -0.16, -0.08, 0.08));
    px.value.set(1.9 / W, 1.9 / H);
    if (probe && !drag) { probe = false; over = pick(); canvas.style.cursor = over >= 0 && over !== at ? 'pointer' : 'grab'; }

    chalk.opacity = 0.85 * ease(clamp(clock / 0.6)); sun.shadow.intensity = ease(clamp((clock - 0.3) / 0.3));
    let busy = false;
    items.forEach((q, i) => {
      const up = over === i && i !== at ? 1 : 0, was = q.holder.position.y, h = q.hop.to(up, dt);
      q.holder.position.setFromMatrixPosition(q.stand); face.setFromRotationMatrix(q.stand);
      if (clock < END) { q.fall.pose(clock - START(i), spot, lean); q.holder.position.add(spot.applyQuaternion(face)); face.multiply(lean); }
      q.holder.quaternion.copy(face); q.holder.position.y += h * 0.016;
      if (clock < END || q.holder.position.y !== was) renderer.shadowMap.needsUpdate = true;
      q.rims.forEach((r) => r.value.copy(INK).lerp(HOT, h).convertLinearToSRGB());
      busy ||= q.hop.busy || Math.abs(h - up) > 0.005;
      const [x, y] = eye.see(q.front);
      q.tag.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,${q.above ? -100 : 0}%)`;
      q.tag.classList.toggle('is-over', over === i);
    });
    renderer.render(scene, eye.cam);
    dirty = busy || moving || clock < END || swayS.busy || tiltS.busy || turnS.busy || Math.abs(turnS.x - turn) > 0.05 || Math.abs(swayS.x - sway) > 0.02;
    root.classList.toggle('is-ready', clock === END);
  }

  let seen = true;
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; dirty = true; }).observe(root);
  await document.fonts.ready;
  layout(); clock = END;
  new ResizeObserver(() => { const s = still; still = at < 0 || s; layout(); still = s; }).observe(root);
  if (read() >= 0) { go(read(), false); }
  land(); still = false;
  // before anyone sees it: send everything to the graphics card, then pick the sharpness it can draw in time. Doing either during the drop makes it stutter.
  await renderer.compileAsync(scene, eye.cam);
  const gl = renderer.getContext(), pixel = new Uint8Array(4);
  const cost = () => { const t = performance.now(); renderer.shadowMap.needsUpdate = true; frame(0); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel); return performance.now() - t; };
  cost();
  while (cost() > 22 && Math.min(devicePixelRatio, 2) * sharp > 1.2) { sharp -= 0.15; stale = true; }
  if (!calm) { clock = 0; frame(0); }
  root.classList.add('is-live');
  last = performance.now();
  renderer.setAnimationLoop((t) => {
    const gap = Math.max(0, (t - last) / 1000);
    last = t;
    if (!seen || !dirty) return;
    if (gap < 0.25) slow = gap > 0.022 ? slow + 1 : Math.max(0, slow - 2);
    if (slow > 25 && sharp > 0.55) { sharp -= 0.15; slow = 0; stale = true; }
    frame(Math.min(0.05, gap));
  });
}
