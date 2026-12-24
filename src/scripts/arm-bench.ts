// The robotic arm's project page: its parts lie on a blueprint, each on its own drawing, and the arm builds itself.
//   1. the drawings appear, then the parts drop onto them
//   2. one part after another is picked up, carried over and slid into place. Clicking a part stops there and shows its words
//   3. one scroll down the sliders move the finished arm, inside the joint limits measured from the CAD
// The words are in ArmBench.astro, the colors in site.css, the arm itself in arm-model.ts.
import * as T from 'three';
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { loadArm, hinges, links, chain, posed, ORDER, Spring, clamp, mix, ease, out, span, type Part } from './arm-model';
import { blueprint, Eye, RAD, UP, type Box, type View } from './blueprint';

// Where things lie on the sheet, in meters from the middle: right, then away from you. `lay` turns a part onto its flat side, `yaw` turns it on the paper.
interface Spot { at: [number, number]; lay?: boolean; yaw?: number }
interface Sheet { size: [number, number]; title: boolean; letter: number; spots: Record<string, Spot> }
const WIDE: Sheet = { size: [0.68, 0.54], title: true, letter: 0.0122, spots: {
  Base: { at: [0.235, -0.15] }, 'Lower Arm Link': { at: [-0.225, -0.14], lay: true }, 'Upper Arm Link': { at: [-0.225, 0.13], lay: true },
  'Shoulder Drive Unit': { at: [0.135, 0.205], yaw: 90 }, 'Rotary Yoke Joint': { at: [0.262, 0.205] }, 'Wrist Modul': { at: [0.135, 0.115] }, 'Gripper Actuator': { at: [0.262, 0.115] },
  'grip-1': { at: [0.135, 0.035] }, 'grip-2': { at: [0.262, 0.035] },
} };
const TALL: Sheet = { size: [0.5, 0.57], title: false, letter: 0.017, spots: {
  Base: { at: [0.16, -0.165] }, 'Lower Arm Link': { at: [-0.153, -0.155], lay: true }, 'Upper Arm Link': { at: [-0.16, 0.165], lay: true },
  'Shoulder Drive Unit': { at: [0.075, 0.235], yaw: 90 }, 'Rotary Yoke Joint': { at: [0.187, 0.235] }, 'Wrist Modul': { at: [0.075, 0.143] }, 'Gripper Actuator': { at: [0.187, 0.143] },
  'grip-1': { at: [0.112, 0.055] }, 'grip-2': { at: [0.187, 0.055] },
} };
const AZ = 62, FOV = 24;

interface Piece extends Part { step: number; late: number; local: T.Vector3; at: T.Vector3; lie: T.Quaternion; seat: T.Quaternion; slide: T.Vector3; print: LineSegments2; hop: Spring; t: number; hit: number }

export async function startBench(root: HTMLElement) {
  const canvas = root.querySelector('canvas')!, layer = root.querySelector<HTMLElement>('.bn-layer')!, head = root.querySelector<HTMLElement>('.bn-head')!;
  const copy = root.querySelector<HTMLElement>('.bn-copy')!, foot = root.querySelector<HTMLElement>('.bn-foot')!;
  const cards = [...root.querySelectorAll<HTMLElement>('.bn-card')], segs = [...root.querySelectorAll<HTMLButtonElement>('.bn-seg')], total = root.querySelector<HTMLElement>('.bn-total')!;
  const name = root.querySelector<HTMLElement>('.bn-name')!, play = root.querySelector<HTMLButtonElement>('.bn-build')!;
  const sliders = [...root.querySelectorAll<HTMLInputElement>('.bn-pose input')];
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const STEPS = segs.length;

  const { renderer, scene, sun, assembly, parts, height, pen, INK, scan, fill, ink, px } = await loadArm(canvas, root);
  await document.fonts.load('800 40px "Big Shoulders Display"');
  const cam = new T.PerspectiveCamera(FOV, 1, 0.05, 20), eye = new Eye(cam);
  scan.value.set(-9, -9); fill.value = ink.value = 99;
  renderer.shadowMap.enabled = true;
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(2048); sun.shadow.radius = 5; sun.shadow.bias = -0.0004;
  Object.assign(sun.shadow.camera, { left: -0.5, right: 0.5, top: 0.5, bottom: -0.5, near: 0.1, far: 2.5 });

  // ── the pieces ────────────────────────────────────────────
  const CHALK = pen('--chalk'), HOT = pen('--c1');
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
  const draw = blueprint(flat, renderer, pen);

  function letter(s: Sheet) {
    const [w, d] = s.size;
    draw(w, d, 2560, ({ c, k, X, Y, css, NIGHT, CHALK }) => {
      const m = 0.013 * k;
      c.strokeStyle = css(CHALK); c.lineWidth = 0.0016 * k; c.strokeRect(m, m, c.canvas.width - 2 * m, c.canvas.height - 2 * m);
      c.font = `800 ${s.letter * k}px "Big Shoulders Display"`; c.textAlign = 'center'; c.textBaseline = 'top';
      pieces.forEach((q) => {
        const box = new T.Box3().setFromPoints(q.verts.map((p) => p.clone().applyMatrix4(q.rest.clone().invert()).applyQuaternion(turned(s.spots[spotOf(s, q)])))), sp = s.spots[spotOf(s, q)];
        const name = cards[q.step].dataset.name!, y = Y(sp.at[1] - (box.max.z - box.min.z) / 2 - 0.007);
        const text = s.title ? `${q.step + 1}  ${name}` : String(q.step + 1), wide = c.measureText(text).width + s.letter * k * 0.7;
        c.fillStyle = css(NIGHT); c.fillRect(X(sp.at[0]) - wide / 2, y - s.letter * k * 0.2, wide, s.letter * k * 1.3);
        c.fillStyle = '#fff'; c.fillText(text, X(sp.at[0]), y);
      });
      if (s.title) { // title block, in front of the arm like on a real sheet
        const bw = 0.2 * k, bh = 0.062 * k, bx = X(0) - bw / 2, by = c.canvas.height - m - bh;
        c.fillStyle = css(NIGHT); c.fillRect(bx, by, bw, bh); c.strokeRect(bx, by, bw, bh + 2);
        c.beginPath(); c.moveTo(bx, by + bh * 0.56); c.lineTo(bx + bw, by + bh * 0.56); c.stroke();
        c.textAlign = 'left'; c.fillStyle = '#fff'; c.font = `800 ${0.0185 * k}px "Big Shoulders Display"`; c.fillText(root.dataset.title!, bx + 0.008 * k, by + 0.0085 * k);
        c.font = `800 ${0.012 * k}px "Big Shoulders Display"`; c.fillStyle = css(CHALK); c.fillText(`${root.dataset.number}   ${root.dataset.by}`, bx + 0.008 * k, by + bh * 0.56 + 0.0078 * k);
      }
    });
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
  let W = 1, H = 1, tall = false, headH = 1, top = 0, stale = true, sharp = 1, spread0: Sheet | null = null;
  type Shots = [View, View, View]; // the whole sheet, closer while the arm grows, the arm
  let wide: Shots, near: Shots, show: View; // beside the title, above a part's words, beside the sliders
  function layout() {
    W = layer.clientWidth; H = layer.clientHeight; tall = W < 820 || innerHeight > innerWidth;
    headH = head.offsetHeight; top = root.offsetTop;
    eye.size(W, H);
    const s = tall ? TALL : WIDE;
    if (s !== spread0) { spread0 = s; spread(s); letter(s); }
    const [w, d] = s.size, corners = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => new T.Vector3((a * w) / 2, 0, (b * d) / 2).applyAxisAngle(UP, AZ * RAD));
    const armBox = (k: number) => [...corners.map((c) => c.clone().multiplyScalar(k)), new T.Vector3(0, height + 0.05, 0)]; // the arm and this much of the sheet
    const text = copy.getBoundingClientRect(), box = root.getBoundingClientRect(), bar = 64, card = Math.max(...cards.map((c) => c.offsetWidth)), low = foot.offsetHeight;
    const above = (list: HTMLElement[]) => Math.min(...list.map((c) => c.offsetTop)); // on a phone the words sit under the bench
    const shots = (b: Box): Shots => [
      eye.fit(corners, AZ, tall ? 38 : 44, new T.Vector3(), b),
      eye.fit([...corners, new T.Vector3(0, 0.2, 0)], AZ, tall ? 44 : 52, new T.Vector3(0, 0.03, 0), b),
      eye.fit(armBox(tall ? 0.45 : 0.95), AZ, 70, new T.Vector3(0, height * 0.45, 0), b),
    ];
    const stage = (list: HTMLElement[]) => (tall ? { x: 10, y: bar, w: W - 20, h: above(list) - bar - 6 } : { x: card + 90, y: bar + 10, w: W - card - 130, h: H - bar - low - 30 });
    const left = Math.max(text.right - box.left + 20, card + 40), under = text.bottom - box.top + 8;
    wide = shots(tall ? { x: 14, y: under, w: W - 28, h: Math.max(150, headH - under - (low - (H - headH)) - 4) } : { x: left, y: bar + 10, w: W - left - 24, h: headH - bar - low - 20 });
    near = tall ? shots(stage(cards.slice(0, STEPS))) : wide;
    show = eye.fit(armBox(tall ? 0.45 : 0.7), AZ, 70, new T.Vector3(0, height * 0.45, 0), stage(cards.slice(STEPS)));
    stale = dirty = true;
  }

  // ── input ─────────────────────────────────────────────────
  let dirty = true, over = -1, probe = false, posing = false, spinTo = 0, drag: { x: number; from: number; far: boolean } | null = null, touring = -1;
  const spin = new Spring(0, 9), scroll = new Spring(0, 11), mouse = new T.Vector2(), ray = new T.Raycaster();
  // made: how many parts are on the arm, 2.5 is halfway through the third. It runs by itself, or to the part that was picked
  let made = calm ? STEPS : 0, playing = !calm, picked = -1;
  const words = new Spring(0, 9);
  const jump = (k: number) => {
    if (k === picked) return build(); // the same part again puts its words away
    picked = k; playing = false; dirty = true; if (posing) scrollTo({ top, behavior: calm ? 'auto' : 'smooth' });
  };
  /** Put the words away and go on building, from the start if the arm is finished. */
  const build = () => { picked = -1; if (calm) made = STEPS; else playing = true; dirty = true; };
  play.addEventListener('click', () => { if (playing) playing = false; else { if (made >= STEPS) made = 0; build(); } dirty = true; });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && picked >= 0) build(); });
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
  canvas.addEventListener('pointerup', () => { if (drag && !drag.far) { const k = pick(); if (k >= 0 && !posing) jump(k); } drag = null; });
  canvas.addEventListener('pointercancel', () => { drag = null; });
  canvas.addEventListener('pointerleave', () => { over = -1; dirty = true; });
  segs.forEach((b, k) => {
    b.addEventListener('click', () => jump(k));
    b.addEventListener('pointerenter', () => { over = k; dirty = true; });
    b.addEventListener('pointerleave', () => { over = -1; dirty = true; });
  });

  const write = (e: HTMLElement, text: string) => { if (e.textContent !== text) e.textContent = text; };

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
    const pose = y > headH * 0.62;
    if (pose !== posing) {
      posing = pose; picked = -1; if (pose) playing = false;
      if (!pose) { touring = -1; if (Object.values(goal).some((g) => g)) rest(); }
      cards[STEPS].classList.toggle('is-on', pose);
    }
    // one part takes 0.8 seconds. Going to a part, or scrolling on before the arm is done, is faster the farther it is
    const aimAt = posing ? STEPS : picked >= 0 ? picked + 1 : playing ? STEPS : made, away = aimAt - made;
    if (calm) made = aimAt; else if (intro === 1 || !playing) made += Math.sign(away) * Math.min(Math.abs(away), dt * (playing ? 1.25 : 1.6 + Math.abs(away) * 2.4));
    if (made >= STEPS) playing = false;
    const s = made, busyWith = picked >= 0 ? picked : made < STEPS ? Math.ceil(made) - 1 : -1;
    cards.forEach((c, k) => { if (k < STEPS) c.classList.toggle('is-on', k === picked); });
    segs.forEach((b, k) => { b.classList.toggle('is-done', made >= k + 0.86); b.toggleAttribute('aria-current', k === picked); });
    write(name, busyWith >= 0 ? cards[busyWith].dataset.name! : made >= STEPS && !posing ? 'Click a part to read about it' : '');
    write(play, playing ? 'Pause' : made >= STEPS ? 'Build it again' : 'Keep building');
    play.hidden = calm && picked < 0; // nothing to play without motion
    if (touring >= 0) {
      touring += dt;
      const k = Math.floor(touring / 0.85);
      if (k >= TOUR.length) touring = beat = -1; else if (k !== beat) { beat = k; setJoint(...TOUR[k]); }
    }

    // camera: the whole sheet, then closer and lower while the arm grows
    const a = span(s, 0, 1.4), b = span(s, 2.2, STEPS - 0.4), c = span(y, headH * 0.2, headH * 0.8), w = words.to(picked >= 0 ? 1 : 0, dt);
    const shot = (o: Shots, f: (v: View) => number) => mix(mix(f(o[0]), f(o[1]), a), f(o[2]), b), mixV = (f: (o: View) => number) => mix(mix(shot(wide, f), shot(near, f), w), f(show), c);
    view.pol = mixV((o) => o.pol); view.dist = mixV((o) => o.dist) * (1 + (1 - out(intro)) * 0.12); view.x = mixV((o) => o.x); view.y = mixV((o) => o.y);
    view.look.copy(wide[0].look).lerp(wide[1].look, a).lerp(wide[2].look, b);
    const az = AZ - spin.to(spinTo, dt);
    eye.shoot(az, view);
    sun.position.set(-0.35, 1, 0.25).applyAxisAngle(UP, AZ * RAD); sun.target.position.set(0, 0, 0);
    px.value.set(1.9 / W, 1.9 / H);

    if (probe && !drag) { probe = false; over = pick(); canvas.style.cursor = over >= 0 && !posing ? 'pointer' : 'grab'; }
    for (const h of hinges) angle[h.id] = swing[h.id].to(goal[h.id], dt);
    chain(angle, now);
    const grip = claw.to(clawGoal, dt);

    ink2.opacity = 0.85 * ease(clamp(intro / 0.4));
    ink2.linewidth = 1.1;
    let busy = false, used = 0;
    pieces.forEach((q) => {
      let t = clamp((s - q.step - 0.02 - q.late) / 0.84);
      if (calm) t = t > 0 ? 1 : 0;
      if (t === 1 && q.t < 1 && !calm) q.hit = 1; // it just clicked in
      if (t === 1) used += Number(segs[q.step].dataset.each);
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
    write(total, used.toFixed(0));
    assembly.updateMatrixWorld(true);
    renderer.render(scene, cam);
    dirty = busy || intro < 1 || playing || Math.abs(aimAt - made) > 1e-6 || words.busy || Math.abs(w - (picked >= 0 ? 1 : 0)) > 0.005 || touring >= 0 || Math.abs(page - y) > 0.3 || spin.busy || claw.busy || Object.values(swing).some((g) => g.busy) || hinges.some((h) => Math.abs(angle[h.id] - goal[h.id]) > 0.05);
  }

  let seen = true;
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; dirty = true; }).observe(layer);
  addEventListener('scroll', () => { dirty = true; }, { passive: true });
  new ResizeObserver(layout).observe(layer);
  await document.fonts.ready;
  rest(); claw.x = clawGoal;
  layout();
  scroll.x = scrollY - top;
  // before anyone sees it: draw everything once and pick the sharpness this machine can keep up with, so nothing loads in the middle of the build
  await renderer.compileAsync(scene, cam);
  const from = intro, gl = renderer.getContext(), pixel = new Uint8Array(4);
  const cost = () => { const t = performance.now(); frame(0); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel); return performance.now() - t; };
  intro = 1; cost();
  while (cost() > 22 && Math.min(devicePixelRatio, 2) * sharp > 1.2) { sharp -= 0.15; stale = true; }
  intro = from; frame(0);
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
