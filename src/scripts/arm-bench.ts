// The robotic arm's project page: its parts lie on a blueprint, each on its own drawing, and scrolling builds the arm.
//   1. the drawings appear, then the parts drop onto them
//   2. every step picks up one part, carries it over and slides it into place
//   3. at the end the sliders move the finished arm, inside the joint limits measured from the CAD
// The words are in ArmBench.astro, the colors in site.css, the arm itself in arm-model.ts.
import * as T from 'three';
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { loadArm, hinges, links, chain, posed, ORDER, Spring, clamp, mix, ease, out, span, type Part } from './arm-model';

// Where things lie on the sheet, in meters from the middle: right, then away from you. `lay` turns a part onto its flat side, `yaw` turns it on the paper.
interface Spot { at: [number, number]; lay?: boolean; yaw?: number }
interface Sheet { size: [number, number]; title: boolean; letter: number; spots: Record<string, Spot> }
const WIDE: Sheet = { size: [0.68, 0.54], title: true, letter: 0.0098, spots: {
  Base: { at: [0.235, -0.15] }, 'Lower Arm Link': { at: [-0.225, -0.14], lay: true }, 'Upper Arm Link': { at: [-0.225, 0.13], lay: true },
  'Shoulder Drive Unit': { at: [0.135, 0.205], yaw: 90 }, 'Rotary Yoke Joint': { at: [0.262, 0.205] }, 'Wrist Modul': { at: [0.135, 0.115] }, 'Gripper Actuator': { at: [0.262, 0.115] },
  'grip-1': { at: [0.135, 0.035] }, 'grip-2': { at: [0.262, 0.035] },
} };
const TALL: Sheet = { size: [0.5, 0.57], title: false, letter: 0.017, spots: {
  Base: { at: [0.16, -0.165] }, 'Lower Arm Link': { at: [-0.153, -0.155], lay: true }, 'Upper Arm Link': { at: [-0.16, 0.165], lay: true },
  'Shoulder Drive Unit': { at: [0.075, 0.235], yaw: 90 }, 'Rotary Yoke Joint': { at: [0.187, 0.235] }, 'Wrist Modul': { at: [0.075, 0.143] }, 'Gripper Actuator': { at: [0.187, 0.143] },
  'grip-1': { at: [0.112, 0.055] }, 'grip-2': { at: [0.187, 0.055] },
} };
const AZ = 62, FOV = 24, TAN = Math.tan((FOV * Math.PI) / 360), RAD = Math.PI / 180;
const UP = new T.Vector3(0, 1, 0);

interface Piece extends Part { step: number; late: number; local: T.Vector3; at: T.Vector3; lie: T.Quaternion; seat: T.Quaternion; slide: T.Vector3; print: LineSegments2; hop: Spring; t: number; hit: number }

export async function startBench(root: HTMLElement) {
  const canvas = root.querySelector('canvas')!, layer = root.querySelector<HTMLElement>('.bn-layer')!, head = root.querySelector<HTMLElement>('.bn-head')!;
  const copy = root.querySelector<HTMLElement>('.bn-copy')!, tour = root.querySelector<HTMLElement>('.bn-tour')!, foot = root.querySelector<HTMLElement>('.bn-foot')!;
  const cards = [...root.querySelectorAll<HTMLElement>('.bn-card')], segs = [...root.querySelectorAll<HTMLButtonElement>('.bn-seg')], total = root.querySelector<HTMLElement>('.bn-total')!;
  const sliders = [...root.querySelectorAll<HTMLInputElement>('.bn-pose input')];
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const STEPS = segs.length;

  const { renderer, scene, sun, assembly, parts, height, pen, INK, scan, fill, ink, px } = await loadArm(canvas, root);
  await document.fonts.load('800 40px "Cooper Hewitt"');
  const cam = new T.PerspectiveCamera(FOV, 1, 0.05, 20);
  scan.value.set(-9, -9); fill.value = ink.value = 99;
  renderer.shadowMap.enabled = true;
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(2048); sun.shadow.radius = 5; sun.shadow.bias = -0.0004;
  Object.assign(sun.shadow.camera, { left: -0.5, right: 0.5, top: 0.5, bottom: -0.5, near: 0.1, far: 2.5 });

  // ── the pieces ────────────────────────────────────────────
  const NIGHT = pen('--night'), CHALK = pen('--chalk'), HOT = pen('--c1');
  const ink2 = new LineMaterial({ color: CHALK, linewidth: 1, transparent: true, opacity: 0 });
  const scale = new T.Vector3();
  const pieces: Piece[] = parts.map((q) => {
    q.node.traverse((o) => { if ((o as T.Mesh).isMesh && (o as any).material.isMeshStandardMaterial) o.castShadow = true; });
    const inv = q.rest.clone().invert(), box = new T.Box3().setFromPoints(q.verts.map((p) => p.clone().applyMatrix4(inv)));
    const seat = new T.Quaternion(); q.rest.decompose(new T.Vector3(), seat, scale);
    // it slides in along the arm, from the outside
    const before = parts.find((p) => p.order === q.order - 1);
    const slide = before ? q.center.clone().sub(before.center).normalize().addScaledVector(UP, 0.5).normalize() : UP.clone();
    const print = new LineSegments2(q.edges, ink2);
    print.matrixAutoUpdate = false; print.frustumCulled = false; print.raycast = () => {};
    scene.add(print);
    q.lines.color.copy(INK); q.lines.opacity = 0.5; q.lines.linewidth = 0.9;
    return { ...q, step: q.order, late: q.name === 'grip-2' ? 0.14 : 0, local: box.getCenter(new T.Vector3()), at: new T.Vector3(), lie: new T.Quaternion(), seat, slide, print, hop: new Spring(0, 14), t: 0, hit: 0 };
  });

  // ── the sheet ─────────────────────────────────────────────
  const flat = new T.Group();
  flat.rotation.y = AZ * RAD;
  scene.add(flat);
  const paper = document.createElement('canvas'), dim = document.createElement('canvas');
  const paperMap = new T.CanvasTexture(paper), dimMap = new T.CanvasTexture(dim);
  paperMap.colorSpace = T.SRGBColorSpace; paperMap.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const floor = (material: T.Material, y: number, order: number) => {
    const m = new T.Mesh(new T.PlaneGeometry(1, 1), material);
    m.rotation.x = -Math.PI / 2; m.position.y = y; m.renderOrder = order; m.raycast = () => {};
    flat.add(m);
    return m;
  };
  const under = floor(new T.MeshBasicMaterial({ map: dimMap, transparent: true, depthWrite: false, toneMapped: false }), -0.003, -3);
  const sheet = floor(new T.MeshBasicMaterial({ map: paperMap, toneMapped: false }), -0.001, -2);
  const cast = floor(new T.ShadowMaterial({ color: 0x030b1c, opacity: 0.5 }), 0, -1);
  cast.receiveShadow = true;

  function letter(s: Sheet) {
    const [w, d] = s.size, k = 2560 / Math.max(w, d), c = paper.getContext('2d')!;
    paper.width = Math.round(w * k); paper.height = Math.round(d * k);
    const css = (x: T.Color, a = 1) => { const [r, g, b] = x.clone().convertLinearToSRGB().toArray().map((n) => Math.round(n * 255)); return `rgba(${r},${g},${b},${a})`; };
    const X = (u: number) => (u + w / 2) * k, Y = (v: number) => (d / 2 - v) * k;
    c.fillStyle = css(NIGHT); c.fillRect(0, 0, paper.width, paper.height);
    // 10 mm grid, heavier every 50 mm, counted from the middle where the arm stands
    for (const [vertical, half] of [[true, w / 2], [false, d / 2]] as const) for (let n = -Math.floor(half * 100); n <= half * 100; n++) {
      c.fillStyle = css(CHALK, n % 5 ? 0.1 : 0.24);
      if (vertical) c.fillRect(X(n / 100) - 1, 0, 2, paper.height); else c.fillRect(0, Y(n / 100) - 1, paper.width, 2);
    }
    const m = 0.013 * k;
    c.strokeStyle = css(CHALK); c.lineWidth = 0.0016 * k; c.strokeRect(m, m, paper.width - 2 * m, paper.height - 2 * m);
    c.font = `800 ${s.letter * k}px "Cooper Hewitt"`; c.textAlign = 'center'; c.textBaseline = 'top';
    pieces.forEach((q) => {
      const box = new T.Box3().setFromPoints(q.verts.map((p) => p.clone().applyMatrix4(q.rest.clone().invert()).applyQuaternion(turned(s.spots[spotOf(s, q)])))), sp = s.spots[spotOf(s, q)];
      const name = cards[q.step].dataset.name!, y = Y(sp.at[1] - (box.max.z - box.min.z) / 2 - 0.007);
      const text = s.title ? `${q.step + 1}  ${name}` : String(q.step + 1), wide = c.measureText(text).width + s.letter * k * 0.7;
      c.fillStyle = css(NIGHT); c.fillRect(X(sp.at[0]) - wide / 2, y - s.letter * k * 0.2, wide, s.letter * k * 1.3);
      c.fillStyle = '#fff'; c.fillText(text, X(sp.at[0]), y);
    });
    if (s.title) { // title block, in front of the arm like on a real sheet
      const bw = 0.2 * k, bh = 0.062 * k, bx = X(0) - bw / 2, by = paper.height - m - bh;
      c.fillStyle = css(NIGHT); c.fillRect(bx, by, bw, bh); c.strokeRect(bx, by, bw, bh + 2);
      c.beginPath(); c.moveTo(bx, by + bh * 0.56); c.lineTo(bx + bw, by + bh * 0.56); c.stroke();
      c.textAlign = 'left'; c.fillStyle = '#fff'; c.font = `800 ${0.0155 * k}px "Cooper Hewitt"`; c.fillText(root.dataset.title!, bx + 0.008 * k, by + 0.01 * k);
      c.font = `800 ${0.0098 * k}px "Cooper Hewitt"`; c.fillStyle = css(CHALK); c.fillText(`${root.dataset.number}   ${root.dataset.by}`, bx + 0.008 * k, by + bh * 0.56 + 0.009 * k);
    }
    paperMap.dispose(); paperMap.needsUpdate = true;
    // a soft dark edge, so the paper lies on the page
    const e = dim.getContext('2d')!; dim.width = 512; dim.height = Math.round((512 * (d + 0.1)) / (w + 0.1));
    const mx = (0.05 * 512) / (w + 0.1);
    e.shadowColor = 'rgba(28,20,12,.55)'; e.shadowBlur = mx * 0.8; e.shadowOffsetY = mx * 0.25; e.fillStyle = '#1c140c'; e.fillRect(mx, mx, 512 - 2 * mx, dim.height - 2 * mx);
    dimMap.dispose(); dimMap.needsUpdate = true;
    sheet.scale.set(w, d, 1); cast.scale.set(w, d, 1); under.scale.set(w + 0.1, d + 0.1, 1);
  }
  const spotOf = (s: Sheet, q: Piece) => (s.spots[q.name] ? q.name : ORDER[q.step]);
  const turned = (s: Spot) => new T.Quaternion().setFromAxisAngle(UP, (s.yaw ?? 0) * RAD).multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), s.lay ? -Math.PI / 2 : 0));

  function spread(s: Sheet) {
    const world = new T.Quaternion().setFromAxisAngle(UP, AZ * RAD);
    pieces.forEach((q) => {
      const sp = s.spots[spotOf(s, q)], inv = q.rest.clone().invert();
      q.lie.copy(world).multiply(turned(sp));
      const box = new T.Box3().setFromPoints(q.verts.map((p) => p.clone().applyMatrix4(inv).sub(q.local).applyQuaternion(q.lie)));
      q.at.set(sp.at[0], 0, -sp.at[1]).applyQuaternion(world).setY(-box.min.y);
      place(q.at, q.lie, q.local, q.print.matrix).premultiply(new T.Matrix4().makeScale(1, 0.0001, 1)).premultiply(new T.Matrix4().makeTranslation(0, 0.0004, 0));
      q.print.matrixWorldNeedsUpdate = true;
    });
  }
  // the spot the arm is built on: the base, drawn where it will stand
  const goalPrint = new LineSegments2(pieces.find((q) => q.step === 0)!.edges, ink2);
  goalPrint.matrixAutoUpdate = false; goalPrint.frustumCulled = false; goalPrint.raycast = () => {};
  goalPrint.matrix.makeScale(1, 0.0001, 1).setPosition(0, 0.0004, 0);
  scene.add(goalPrint);

  // ── moving ────────────────────────────────────────────────
  const M = new T.Matrix4(), ONE = new T.Vector3(1, 1, 1), P = new T.Vector3(), Q = new T.Quaternion(), v = new T.Vector3();
  /** The matrix that puts a part's middle at `at`, turned by `q`. */
  const place = (at: T.Vector3, q: T.Quaternion, local: T.Vector3, to: T.Matrix4) => to.compose(v.copy(local).applyQuaternion(q).negate().add(at), q, ONE);
  const now = links();
  const swing: Record<string, Spring> = {}, angle: Record<string, number> = {}, goal: Record<string, number> = {};
  hinges.forEach((h) => { swing[h.id] = new Spring(0, 7); angle[h.id] = goal[h.id] = 0; });
  const claw = new Spring(0, 9);
  let clawGoal = 0;

  /** Where a part is on its way from the sheet (t = 0) to the arm (t = 1). */
  function travel(q: Piece, t: number, to: T.Matrix4) {
    const carry = ease(clamp(t / 0.72)), push = clamp((t - 0.72) / 0.28) ** 2;
    P.copy(q.center).addScaledVector(q.slide, 0.075);
    P.lerpVectors(q.at, P, carry);
    P.y += Math.sin(carry * Math.PI) * 0.045 + q.hop.x * 0.014;
    P.addScaledVector(q.slide, -0.075 * push);
    return place(P, Q.slerpQuaternions(q.lie, q.seat, ease(clamp((t - 0.1) / 0.6))), q.local, to);
  }

  // ── layout ────────────────────────────────────────────────
  let W = 1, H = 1, tall = false, headH = 1, run = 1, top = 0, stale = true, sharp = 1, spread0: Sheet | null = null;
  type View = { pol: number; look: T.Vector3; dist: number; x: number; y: number };
  let open: View, mid: View, end: View, show: View;
  const dirOf = (az: number, pol: number, to: T.Vector3) => to.set(Math.sin(pol * RAD) * Math.sin(az * RAD), Math.cos(pol * RAD), Math.sin(pol * RAD) * Math.cos(az * RAD));
  function shoot(az: number, o: View) {
    cam.position.copy(o.look).addScaledVector(dirOf(az, o.pol, v), o.dist);
    cam.lookAt(o.look);
    cam.setViewOffset(W, H, -o.x, -o.y, W, H);
    cam.updateMatrixWorld(true);
  }
  /** The camera distance and shift that fit these points into a box on the screen. */
  function fit(points: T.Vector3[], pol: number, look: T.Vector3, box: { x: number; y: number; w: number; h: number }): View {
    const view = { pol, look, dist: 1, x: 0, y: 0 };
    let near = 0.3, far = 8, b = [0, 0, 0, 0];
    for (let i = 0; i < 24; i++) {
      view.dist = (near + far) / 2;
      shoot(AZ, view);
      const s = points.map((p) => { v.copy(p).project(cam); return [(v.x + 1) * 0.5 * W, (1 - v.y) * 0.5 * H]; });
      b = [Math.min(...s.map((p) => p[0])), Math.max(...s.map((p) => p[0])), Math.min(...s.map((p) => p[1])), Math.max(...s.map((p) => p[1]))];
      if (b[1] - b[0] > box.w || b[3] - b[2] > box.h) near = view.dist; else far = view.dist;
    }
    view.x = box.x + box.w / 2 - (b[0] + b[1]) / 2; view.y = box.y + box.h / 2 - (b[2] + b[3]) / 2;
    return view;
  }
  function layout() {
    W = layer.clientWidth; H = layer.clientHeight; tall = W < 820 || innerHeight > innerWidth;
    headH = head.offsetHeight; top = root.offsetTop; run = Math.max(1, tour.offsetHeight - H);
    cam.aspect = W / H; cam.updateProjectionMatrix();
    const s = tall ? TALL : WIDE;
    if (s !== spread0) { spread0 = s; spread(s); letter(s); }
    const [w, d] = s.size, corners = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => new T.Vector3((a * w) / 2, 0, (b * d) / 2).applyAxisAngle(UP, AZ * RAD));
    const armBox = [...corners.map((c) => c.clone().multiplyScalar(tall ? 0.45 : 0.7)), new T.Vector3(0, height + 0.05, 0)];
    const text = copy.getBoundingClientRect(), box = root.getBoundingClientRect(), bar = 64, card = Math.max(...cards.map((c) => c.offsetWidth)), low = foot.offsetHeight;
    const above = (list: HTMLElement[]) => Math.min(...list.map((c) => c.offsetTop)); // on a phone the words sit under the bench
    open = fit(corners, tall ? 38 : 44, new T.Vector3(), tall
      ? { x: 14, y: text.bottom - box.top + 12, w: W - 28, h: Math.max(H * 0.36, headH - (text.bottom - box.top) - 26) }
      : { x: text.right - box.left + 20, y: bar + 10, w: W - (text.right - box.left) - 44, h: headH - bar - 50 });
    const stage = (list: HTMLElement[]) => (tall ? { x: 10, y: bar, w: W - 20, h: above(list) - bar - 6 } : { x: card + 90, y: bar + 10, w: W - card - 130, h: H - bar - low - 30 });
    const building = stage(cards.slice(0, STEPS));
    mid = fit([...corners, new T.Vector3(0, 0.26, 0)], tall ? 44 : 52, new T.Vector3(0, 0.03, 0), building);
    end = fit(armBox, 70, new T.Vector3(0, height * 0.45, 0), building);
    show = fit(armBox, 70, new T.Vector3(0, height * 0.45, 0), stage(cards.slice(STEPS)));
    stale = dirty = true;
  }

  // ── input ─────────────────────────────────────────────────
  let dirty = true, over = -1, probe = false, stepNow = -2, spinTo = 0, drag: { x: number; from: number; far: boolean } | null = null, touring = -1;
  const spin = new Spring(0, 9), scroll = new Spring(0, 11), mouse = new T.Vector2(), ray = new T.Raycaster();
  const START = () => headH * 0.55;
  const jump = (k: number) => scrollTo({ top: top + START() + ((k + 0.86) / (STEPS + 1)) * (headH + run - START()), behavior: calm ? 'auto' : 'smooth' });
  const pick = () => {
    ray.setFromCamera(mouse, cam);
    let o: T.Object3D | null = ray.intersectObject(assembly, true)[0]?.object ?? null;
    while (o && o.parent !== assembly) o = o.parent;
    return o ? pieces.find((q) => q.node === o)!.step : -1;
  };
  canvas.addEventListener('pointermove', (e) => {
    const r = canvas.getBoundingClientRect();
    mouse.set(((e.clientX - r.left) / W) * 2 - 1, 1 - ((e.clientY - r.top) / H) * 2); probe = e.pointerType === 'mouse'; dirty = true;
    if (drag) { if (Math.abs(e.clientX - drag.x) > 5) drag.far = true; spinTo = drag.from + (e.clientX - drag.x) * 0.4; }
  });
  canvas.addEventListener('pointerdown', (e) => {
    const r = canvas.getBoundingClientRect(); mouse.set(((e.clientX - r.left) / W) * 2 - 1, 1 - ((e.clientY - r.top) / H) * 2);
    if (e.button === 0) { drag = { x: e.clientX, from: spinTo, far: false }; canvas.setPointerCapture(e.pointerId); }
  });
  canvas.addEventListener('pointerup', () => { if (drag && !drag.far) { const k = pick(); if (k >= 0 && stepNow < STEPS) jump(k); } drag = null; });
  canvas.addEventListener('pointercancel', () => { drag = null; });
  canvas.addEventListener('pointerleave', () => { over = -1; dirty = true; });
  segs.forEach((b, k) => {
    b.addEventListener('click', () => jump(k));
    b.addEventListener('pointerenter', () => { over = k; dirty = true; });
    b.addEventListener('pointerleave', () => { over = -1; dirty = true; });
  });

  // the finished arm: one slider per joint
  const say = (s: HTMLInputElement) => { s.nextElementSibling!.textContent = s.dataset.joint ? `${s.value}°` : Number(s.value) > 60 ? 'open' : Number(s.value) < 20 ? 'closed' : 'half open'; };
  const setJoint = (s: HTMLInputElement, value: number) => {
    s.value = String(Math.round(value)); say(s);
    if (s.dataset.joint) goal[s.dataset.joint] = value; else clawGoal = mix(-0.64, 1, value / 100);
    dirty = true;
  };
  sliders.forEach((s) => s.addEventListener('input', () => { touring = -1; setJoint(s, Number(s.value)); }));
  const rest = () => sliders.forEach((s) => setJoint(s, s.dataset.joint ? 0 : 39));
  root.querySelector('.bn-rest')!.addEventListener('click', () => { touring = -1; rest(); });
  root.querySelector('.bn-play')!.addEventListener('click', () => { rest(); touring = 0; dirty = true; });
  // the tour moves one joint at a time, because that is how the limits were measured
  const TOUR = sliders.flatMap((s) => [[s, Number(s.min) * (s.dataset.wide ? 0.4 : 0.9)], [s, Number(s.max) * (s.dataset.wide ? 0.4 : 0.9)], [s, s.dataset.joint ? 0 : 39]] as [HTMLInputElement, number][]);
  let beat = -1;

  // ── one frame ─────────────────────────────────────────────
  let intro = calm ? 1 : 0, last = performance.now(), slow = 0;
  const view: View = { pol: 0, look: new T.Vector3(), dist: 1, x: 0, y: 0 };
  function frame(dt: number) {
    if (stale) { stale = false; renderer.setPixelRatio(Math.min(devicePixelRatio, 2) * sharp); renderer.setSize(W, H, false); }
    const page = scrollY - top, y = calm ? page : scroll.to(page, dt);
    if (intro < 1) intro = Math.min(1, intro + dt / 1.9);
    const s = clamp((y - START()) / (headH + run - START())) * (STEPS + 1); // 0 to 8 builds, 8 to 9 is the finished arm
    const step = s <= 0 ? -1 : Math.min(STEPS, Math.floor(s));
    if (step !== stepNow) {
      stepNow = step;
      cards.forEach((c, k) => c.classList.toggle('is-on', k === step));
      segs.forEach((b, k) => { b.classList.toggle('is-done', k <= step); b.toggleAttribute('aria-current', k === step); });
      foot.classList.toggle('is-on', step >= 0);
      total.textContent = segs[clamp(step, 0, STEPS - 1)].dataset.sum!;
      if (step < STEPS) { touring = -1; if (Object.values(goal).some((g) => g)) rest(); }
    }
    if (touring >= 0) {
      touring += dt;
      const k = Math.floor(touring / 0.85);
      if (k >= TOUR.length) touring = beat = -1; else if (k !== beat) { beat = k; setJoint(...TOUR[k]); }
    }

    // camera: the whole sheet, then closer and lower while the arm grows
    const a = ease(clamp(y / (headH * 0.8))), b = span(s, 2.4, STEPS - 0.6), c = span(s, STEPS - 0.15, STEPS + 0.3), mixV = (f: (o: View) => number) => mix(mix(mix(f(open), f(mid), a), f(end), b), f(show), c);
    view.pol = mixV((o) => o.pol); view.dist = mixV((o) => o.dist) * (1 + (1 - out(intro)) * 0.12); view.x = mixV((o) => o.x); view.y = mixV((o) => o.y);
    view.look.copy(open.look).lerp(mid.look, a).lerp(end.look, b);
    const az = AZ - spin.to(spinTo, dt);
    shoot(az, view);
    sun.position.set(-0.35, 1, 0.25).applyAxisAngle(UP, AZ * RAD); sun.target.position.set(0, 0, 0);
    px.value.set(1.9 / W, 1.9 / H);

    if (probe && !drag) { probe = false; over = pick(); canvas.style.cursor = over >= 0 && step < STEPS ? 'pointer' : 'grab'; }
    for (const h of hinges) angle[h.id] = swing[h.id].to(goal[h.id], dt);
    chain(angle, now);
    const grip = claw.to(clawGoal, dt);

    ink2.opacity = 0.85 * ease(clamp(intro / 0.4));
    ink2.linewidth = 1.1;
    let busy = false;
    pieces.forEach((q) => {
      let t = clamp((s - q.step - 0.06 - q.late) / 0.66);
      if (calm) t = t > 0 ? 1 : 0;
      if (t === 1 && q.t < 1 && !calm) q.hit = 1; // it just clicked in
      q.t = t; q.hit = Math.max(0, q.hit - dt * 2.2);
      q.hop.to(over === q.step && t === 0 ? 1 : 0, dt);
      const m = q.node.matrix;
      if (t < 1) travel(q, t, m); else posed(q, now, grip, m).multiply(q.rest);
      // the parts land on their drawings one after another when the page opens
      const drop = clamp((intro - 0.3 - q.step * 0.04) / 0.4);
      if (drop < 1) m.premultiply(M.makeTranslation(0, (1 - drop * drop) * 0.25, 0));
      q.node.visible = drop > 0;
      q.rim.value.copy(INK).lerp(HOT, q.hit).convertLinearToSRGB();
      q.lines.color.copy(INK).lerp(HOT, q.hit); q.lines.opacity = 0.5 + q.hit * 0.5;
      busy ||= q.hit > 0 || q.hop.busy || Math.abs(q.hop.x - (over === q.step && t === 0 ? 1 : 0)) > 0.01;
    });
    assembly.updateMatrixWorld(true);
    renderer.render(scene, cam);
    dirty = busy || intro < 1 || touring >= 0 || Math.abs(page - y) > 0.3 || spin.busy || claw.busy || Object.values(swing).some((g) => g.busy) || hinges.some((h) => Math.abs(angle[h.id] - goal[h.id]) > 0.05);
  }

  let seen = true;
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; dirty = true; }).observe(layer);
  addEventListener('scroll', () => { dirty = true; }, { passive: true });
  new ResizeObserver(layout).observe(layer);
  await document.fonts.ready;
  rest(); claw.x = clawGoal;
  layout();
  scroll.x = scrollY - top;
  frame(0);
  await renderer.compileAsync(scene, cam);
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
