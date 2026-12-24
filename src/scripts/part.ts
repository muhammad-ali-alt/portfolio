// A page of the CAD library: the part falls onto its own drawing, then it stands still and a drag turns it around.
// The drawing is at real size: the grid is 10 mm and the two dimensions are measured from the model.
// The words are in PartStage.astro, the colors in site.css, the fall in drop.ts, the sheet and the camera in blueprint.ts.
import * as T from 'three';
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { loadArm, Glide, clamp, ease } from './arm-model';
import { blueprint, Eye, RAD, type View } from './blueprint';
import { drop, stand, type Fall } from './drop';

const START = 0.45, CLOSER = 0.62; // when it is let go, and how close the zoom button goes (share of the distance)

export async function startPart(root: HTMLElement) {
  const $ = <E extends HTMLElement>(q: string) => root.querySelector<E>(q)!;
  const canvas = $<HTMLCanvasElement>('canvas'), zoom = $<HTMLButtonElement>('.pt-zoom'), title = $('h1'), top = $('.pt-top'), foot = $('.pt-foot');
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, { also, only, turn: lie } = canvas.dataset;

  const { renderer, scene, sun, model, others, parts, pen, INK, scan, fill, ink, px } = await loadArm(canvas, root, also ? [also] : [], false, only);
  await document.fonts.load('800 40px "Big Shoulders Display"');
  const eye = new Eye(new T.PerspectiveCamera(24, 1, 0.01, 20)), V = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
  scan.value.set(-9, -9); fill.value = ink.value = 99;

  // ── the part, standing on 0 ───────────────────────────────
  // one part of the arm is turned the way it was modeled, not the way it sits in the arm
  if (only) { const [q] = parts, back = q.rest.clone().invert(); q.verts.forEach((p) => p.applyMatrix4(back)); q.node.matrix.identity(); model.updateMatrixWorld(true); }
  const { holder, points, size, heart } = stand(also ? others[0].node : model, also ? others[0].verts : parts.flatMap((q) => q.verts), lie);
  const drawn = also ? others.map((q) => ({ g: q.drawn, from: q.node as T.Object3D, ...q })) : parts.map((q) => ({ g: q.edges, from: q.node, ...q }));
  scene.add(holder); holder.updateMatrixWorld(true);
  drawn.forEach(({ lines, rim }) => { lines.color.copy(INK); lines.linewidth = 0.9; lines.opacity = 0.5; rim.value.copy(INK).convertLinearToSRGB(); });
  const box = new T.Box3(); // from every point, because these numbers are written on the drawing
  holder.traverse((o) => { if ((o as T.Mesh).isMesh && (o as any).material.isMeshStandardMaterial) { o.castShadow = o.receiveShadow = true; box.expandByObject(o, true); } });
  const real = box.getSize(new T.Vector3());
  const big = Math.max(size.x, size.z), reach = Math.max(big, size.y);

  // the sun follows the size of the part, so a 9 mm jaw gets as sharp a shadow as the whole vehicle
  renderer.shadowMap.enabled = true; renderer.shadowMap.autoUpdate = false;
  sun.castShadow = true; sun.shadow.mapSize.setScalar(2048); sun.shadow.radius = 4; sun.shadow.bias = -0.0004; sun.shadow.normalBias = reach * 0.002;
  Object.assign(sun.shadow.camera, { left: -1.3 * reach, right: 1.3 * reach, top: 1.3 * reach, bottom: -1.3 * reach, near: reach * 0.1, far: reach * 8 });
  sun.position.set(-1.1 * reach, 3 * reach, 1.3 * reach); sun.target.position.set(0, size.y * 0.3, 0);

  // ── its drawing ───────────────────────────────────────────
  const w = size.x + big * 0.85, d = size.z + big * 0.85, chalk = new LineMaterial({ color: pen('--chalk'), linewidth: 1, transparent: true, opacity: 0 });
  blueprint(scene, renderer, pen)(w, d, 2048, ({ c, k, X, Y, css, CHALK }) => {
    const u = big * k, m = 0.05 * u, mm = (n: number) => `${+(n * 1000).toFixed(1)} mm`;
    c.strokeStyle = c.fillStyle = css(CHALK); c.lineWidth = 0.006 * u; c.strokeRect(m, m, c.canvas.width - 2 * m, c.canvas.height - 2 * m);
    c.font = `800 ${0.09 * u}px "Big Shoulders Display"`; c.textAlign = 'center'; c.textBaseline = 'middle';
    /** A dimension from a to b along x: a line on each side of the number, an arrow at each end, and the two lines that carry it over from the part. */
    const measure = (a: number, b: number, y: number, from: number, words: string) => {
      const mid = (a + b) / 2, gap = c.measureText(words).width / 2 + 0.03 * u, tip = 0.035 * u, room = b - a > 2 * (gap + 2 * tip); // a short one gets its number beside it
      const line = (x0: number, y0: number, x1: number, y1: number) => { c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); };
      c.lineWidth = 0.005 * u;
      for (const [x, s] of [[a, 1], [b, -1]]) { line(x, from, x, y + 0.03 * u); c.beginPath(); c.moveTo(x, y); c.lineTo(x + s * tip, y - tip * 0.36); c.lineTo(x + s * tip, y + tip * 0.36); c.fill(); }
      if (room) { line(a, y, mid - gap, y); line(mid + gap, y, b, y); } else line(a, y, b, y);
      c.fillText(words, mid, room ? y : y + 0.085 * u);
    };
    measure(X(-size.x / 2), X(size.x / 2), Y(-size.z / 2 - big * 0.24), Y(-size.z / 2 - big * 0.06), mm(real.x));
    // the same thing up the right side
    c.save(); c.translate(X(0), Y(0)); c.rotate(-Math.PI / 2);
    measure((-size.z / 2) * k, (size.z / 2) * k, (size.x / 2 + big * 0.24) * k, (size.x / 2 + big * 0.06) * k, mm(real.z));
    c.restore();
  });
  drawn.forEach(({ g, from }) => {
    const print = new LineSegments2(g, chalk);
    print.matrixAutoUpdate = false; print.frustumCulled = false; print.raycast = () => {};
    print.matrix.makeScale(1, 0.0001, 1).setPosition(0, 0.0004, 0).multiply(from.matrixWorld);
    scene.add(print);
  });

  // ── layout ────────────────────────────────────────────────
  let W = 1, H = 1, stale = true, dirty = true, sharp = 1, AZ = 32, POL = 60, home: View, fall: Fall, END = 1, clock = 0;
  const p = V(0, 0, 0);
  function layout() {
    W = root.clientWidth; H = root.clientHeight; eye.size(W, H);
    const o = root.getBoundingClientRect(), tall = W < 820 || H > W, y = tall ? top.getBoundingClientRect().bottom - o.top : title.getBoundingClientRect().top - o.top, low = foot.getBoundingClientRect().top - o.top - 8;
    [AZ, POL] = tall ? [18, 50] : [32, 60]; // the camera around and down, in degrees. On a phone a straighter sheet is a bigger one
    const r = Math.hypot(w, d) / 2, sheet = Array.from({ length: 12 }, (_, i) => V(r * Math.sin((i * Math.PI) / 6), 0, r * Math.cos((i * Math.PI) / 6))); // the circle its corners travel, so none is cut off when it is turned
    home = eye.fit([...sheet, ...points], AZ, POL, V(0, size.y * 0.42, 0), tall ? { x: 14, y, w: W - 28, h: low - y } : { x: W * 0.36, y, w: W * 0.6, h: low - y });
    eye.shoot(AZ, home);
    if (!fall || clock < END) {
      // Let go above the screen. The fall is worked out as if the part were 25 cm big, so a 9 mm jaw does not land in the blink of an eye.
      const k = 0.25 / reach;
      let lift = reach * 0.4;
      while (lift < reach * 5 && points.some((q) => eye.see(p.copy(q).setY(q.y + lift))[1] > 0)) lift += reach * 0.2;
      const f = drop(points.map((q) => q.clone().multiplyScalar(k)), heart.clone().multiplyScalar(k), lift * k, [-5 * RAD, 7 * RAD], 0.26);
      fall = { time: f.time, pose: (t, at, way) => { f.pose(t, at, way); at.divideScalar(k); } };
      END = START + fall.time;
    }
    stale = dirty = true;
  }

  // ── one frame ─────────────────────────────────────────────
  let turn = 0, tilt = 0, near = false, drag: { x: number; y: number; turn: number; tilt: number } | null = null;
  const close = new Glide(7), view: View = { pol: 0, look: V(0, 0, 0), dist: 1, x: 0, y: 0 };
  function frame(dt: number) {
    if (stale) { stale = false; renderer.setPixelRatio(Math.min(devicePixelRatio, 2) * sharp); renderer.setSize(W, H, false); }
    if (clock < END) { clock = Math.min(END, clock + dt); fall.pose(clock - START, holder.position, holder.quaternion); renderer.shadowMap.needsUpdate = true; }
    chalk.opacity = 0.85 * ease(clamp(clock / 0.4)); sun.shadow.intensity = ease(clamp((clock - START) / 0.3));
    const goal = near ? 1 : 0, c = close.to(goal, dt);
    Object.assign(view, home, { pol: clamp(POL + tilt, 4, 88), dist: home.dist * CLOSER ** c });
    eye.shoot(AZ + turn, view);
    px.value.set(1.9 / W, 1.9 / H);
    renderer.render(scene, eye.cam);
    dirty = clock < END || Math.abs(c - goal) > 0.0005;
  }

  // ── input ─────────────────────────────────────────────────
  zoom.addEventListener('click', () => { near = !near; zoom.textContent = near ? 'Zoom out' : 'Zoom in'; if (calm) close.jump(near ? 1 : 0); dirty = true; });
  const lean = (n: number) => { tilt = clamp(n, 4 - POL, 88 - POL); dirty = true; };
  canvas.addEventListener('pointerdown', (e) => { if (e.button === 0) { drag = { x: e.clientX, y: e.clientY, turn, tilt }; canvas.setPointerCapture(e.pointerId); } });
  canvas.addEventListener('pointermove', (e) => { if (drag) { turn = drag.turn - (e.clientX - drag.x) * 0.4; lean(drag.tilt - (e.clientY - drag.y) * 0.3); } });
  ['pointerup', 'pointercancel'].forEach((n) => canvas.addEventListener(n, () => { drag = null; }));
  const ARROWS: Record<string, [number, number]> = { ArrowLeft: [8, 0], ArrowRight: [-8, 0], ArrowUp: [0, -5], ArrowDown: [0, 5] };
  canvas.addEventListener('keydown', (e) => { const n = ARROWS[e.key]; if (!n) return; e.preventDefault(); turn += n[0]; lean(tilt + n[1]); });

  // ── before anyone sees it ─────────────────────────────────
  let seen = true;
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; dirty = true; }).observe(root);
  await document.fonts.ready;
  layout();
  new ResizeObserver(layout).observe(root);
  // send everything to the graphics card now, then pick the sharpness this machine can draw in time. Doing either during the fall makes it stutter.
  clock = END - 1e-6; frame(1);
  await renderer.compileAsync(scene, eye.cam);
  const gl = renderer.getContext(), pixel = new Uint8Array(4);
  const cost = () => { const t = performance.now(); renderer.shadowMap.needsUpdate = true; frame(0); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel); return performance.now() - t; };
  cost();
  while (cost() > 22 && Math.min(devicePixelRatio, 2) * sharp > 1.2) { sharp -= 0.15; stale = true; }
  if (!calm) { clock = 0; frame(0); }
  root.classList.add('is-live');
  let last = performance.now(), slow = 0;
  renderer.setAnimationLoop((t) => {
    const gap = Math.max(0, (t - last) / 1000);
    last = t;
    root.classList.toggle('is-down', clock === END);
    if (!seen || !dirty) return;
    if (gap < 0.25) slow = gap > 0.022 ? slow + 1 : Math.max(0, slow - 2);
    if (slow > 25 && sharp > 0.55) { sharp -= 0.15; slow = 0; stale = true; }
    frame(Math.min(0.05, gap));
  });
}
