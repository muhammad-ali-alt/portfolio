// The home page's 3D: one pinned canvas that scrolling runs like a timeline.
// The page (src/pages/index.astro) already holds every word; this only draws behind it.
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { animate, createTimeline, onScroll, scrambleText, splitText, spring, stagger } from 'animejs';

type V3 = [number, number, number];
type Joint = { id: string; axis: V3; point: V3; min: number; max: number; moves: string[] };
type Jaw = { node: string; axis: V3; point: V3; closed: number; open: number };
type Run = {
  arm?: { src: string; joints: Joint[]; jaws: Jaw[]; parts: { label: string; nodes: string[] }[] };
  work: { id: string; color: string; src: string | null; turn: string }[];
  versions: string[];
};

const $ = <E extends Element = HTMLElement>(s: string, el: ParentNode = document) => el.querySelector<E>(s)!;
const $$ = <E extends Element = HTMLElement>(s: string, el: ParentNode = document) => [...el.querySelectorAll<E>(s)];
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const smooth = (v: number, a: number, b: number) => { const k = clamp((v - a) / (b - a)); return k * k * (3 - 2 * k); };

// ── clips: silent, only on screen, always with a button ──
for (const fig of $$('.clip')) {
  const video = $<HTMLVideoElement>('video', fig), button = $('button', fig);
  let wanted = !matchMedia('(prefers-reduced-motion: reduce)').matches, seen = false;
  const sync = () => { if (wanted && seen) video.play().catch(() => {}); else video.pause(); };
  button.onclick = () => { wanted = video.paused; sync(); };
  video.onplay = video.onpause = () => { button.textContent = video.paused ? 'Play' : 'Pause'; };
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; sync(); }, { threshold: 0.4 }).observe(fig);
}

const root = document.documentElement;
if (root.classList.contains('run')) start().catch((e) => { console.error(e); root.classList.remove('run', 'in', 'up'); });

async function start() {
  const data: Run = JSON.parse($('#run-data').textContent!);
  const canvas = $<HTMLCanvasElement>('.stage canvas'), dial = $<SVGElement>('.dial'), shade = $('.shade');
  const cover = $('.cover'), build = document.querySelector<HTMLElement>('.build'), work = document.querySelector<HTMLElement>('.work'), compare = document.querySelector<HTMLElement>('.compare');
  const articles = work ? $$('article', work) : [], sides = articles.map((a) => $('.side', a));

  // words: letters rise into every title, blocks follow in order
  const letters = (el: HTMLElement) => splitText(el, { words: { class: 'w' }, chars: true }).chars, rise = { opacity: [0, 1], y: ['0.35em', '0em'], duration: 700, ease: 'outExpo' };
  animate(letters($('.cover h1')), { ...rise, duration: 1000, delay: stagger(45, { start: 150 }) });
  animate('.cover .lead, .cover-foot > *', { opacity: [0, 1], y: [16, 0], duration: 900, ease: 'outExpo', delay: stagger(110, { start: 500 }) });
  root.classList.add('in');
  // setting up the 3D blocks the page for a moment, so the words finish first while the arm downloads
  if (data.arm) fetch(data.arm.src).catch(() => {});
  await new Promise((ok) => setTimeout(ok, 1100));

  const R = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
  R.toneMapping = T.NeutralToneMapping; R.autoClear = false; R.setClearColor(0, 0);
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(20, 1, 0.1, 60);
  scene.environment = new T.PMREMGenerator(R).fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.42;
  // a white key from the front and a warm light that catches the edges from behind; both follow the camera
  const key = new T.DirectionalLight(0xffffff, 1.25), rim = new T.DirectionalLight(0xffc9a3, 3.4);
  scene.add(key, rim, key.target, rim.target);

  // ── a model that can be drawn as lines above a level and as the finished part below it ──
  const hex = (c: string) => { const n = parseInt(c.slice(1), 16); return new T.Vector3((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255); };
  const GROUND = hex('#161514'), BONE = hex('#dfdad4');
  function look(color: string) {
    return { uCut: { value: -9 }, uFade: { value: 1 }, uFill: { value: GROUND.clone() }, uBack: { value: GROUND.clone() }, uLine: { value: hex(color) } };
  }
  type Look = ReturnType<typeof look>;
  function patch(m: T.Material, u: Look, line: boolean) {
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, u);
      s.vertexShader = 'varying float vY;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vY = (modelMatrix * vec4(transformed, 1.0)).y;');
      s.fragmentShader = 'varying float vY; uniform float uCut, uFade; uniform vec3 uFill, uBack, uLine;\n' + s.fragmentShader.replace('#include <dithering_fragment>', line
        ? 'gl_FragColor = vec4(uLine, step(uCut, vY) * uFade);'
        : `float facing = abs(dot(normalize(normal), normalize(vViewPosition)));
           float edge = 1.0 - smoothstep(0.7, 1.5, facing / max(fwidth(facing), 1e-5));
           vec3 c = mix(gl_FragColor.rgb, mix(uFill, uLine, edge), step(uCut, vY));
           c = mix(c, uLine, smoothstep(0.012, 0.0, abs(vY - uCut)));
           gl_FragColor = vec4(mix(uBack, c, uFade), 1.0);`);
    };
    m.customProgramCacheKey = () => (line ? 'home-line' : 'home-part');
  }
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  async function actor(src: string, color: string, turn = '') {
    const model = (await loader.loadAsync(src)).scene, group = new T.Group(), u = look(color);
    // model-viewer writes orientation as "roll pitch yaw"
    const [roll = 0, pitch = 0, yaw = 0] = turn.split(/\s+/).map((v) => (parseFloat(v) || 0) * T.MathUtils.DEG2RAD);
    const inner = new T.Group(); inner.add(model); inner.rotation.set(pitch, yaw, roll, 'YXZ'); inner.updateMatrixWorld(true);
    const box = new T.Box3().setFromObject(inner), size = box.getSize(new T.Vector3());
    inner.position.copy(box.getCenter(new T.Vector3())).negate();
    group.add(inner); group.scale.setScalar(2 / size.length()); group.visible = false;
    const meshes: T.Mesh[] = []; model.traverse((o) => { if ((o as T.Mesh).isMesh) meshes.push(o as T.Mesh); });
    const ink = new T.LineBasicMaterial({ transparent: true }); patch(ink, u, true);
    const done = new Set<T.Material>();
    for (const m of meshes) {
      for (const mat of [m.material].flat()) if (!done.has(mat)) { done.add(mat); mat.polygonOffset = true; mat.polygonOffsetFactor = mat.polygonOffsetUnits = 1; patch(mat, u, false); }
      m.add(new T.LineSegments(new T.EdgesGeometry(m.geometry, 28), ink));
    }
    scene.add(group);
    return { group, model, u, height: size.y / size.length(), ratio: size.y / Math.max(size.x, size.z) };
  }
  type Actor = Awaited<ReturnType<typeof actor>>;

  // ── state the timelines write and paint() reads ──
  const S = { pin: 0, light: 0, apart: 0, lead: 0, step: 0, close: 0, grow: 0, turn: 0, finish: 0, ring: 0, spin: 0, born: 0, sway: -1, twist: 0 };
  let W = 0, H = 0, phone = false, queued = 0;
  // anime.js reports an update before its children have moved, so drawing waits for the next frame
  const draw = () => { queued ||= requestAnimationFrame(() => { queued = 0; paint(); }); };

  // ── the arm: joints turn about the pivots found in the CAD (tools/arm-joints) ──
  const arm = data.arm ? await actor(data.arm.src, '#2b2724') : null;
  const angle: Record<string, number> = { grip: 0 };
  // how far each part moves apart, in metres: up, then out along the arm's reach
  const APART: Record<string, [number, number]> = {
    'grip-1': [0.125, 0.05], 'grip-2': [0.108, 0.085], 'Gripper Actuator-1': [0.112, 0.022], 'Wrist Modul-1': [0.078, -0.06], 'Rotary Yoke Joint-1': [0.062, 0],
    'Shoulder Drive Unit-1': [0.03, 0.055], 'Upper Arm Link-1': [0.012, -0.03], 'Lower Arm Link-1': [-0.055, -0.03], 'Base-1': [-0.135, 0],
  };
  const joints = data.arm?.joints ?? [], jaws = data.arm?.jaws ?? [], armParts = data.arm?.parts ?? [];
  arm?.group.updateMatrixWorld(true);
  const pieces = armParts.flatMap((p, step) => p.nodes.map((node) => {
    const o = arm!.model.getObjectByName(T.PropertyBinding.sanitizeNodeName(node))!;
    const mid = o.worldToLocal(new T.Box3().setFromObject(o).getCenter(new T.Vector3()));
    return { node, step, o, pos: o.position.clone(), quat: o.quaternion.clone(), mid };
  }));
  const axis = new T.Vector3(), point = new T.Vector3(), q = new T.Quaternion();
  function swing(o: T.Object3D, a: V3, p: V3, deg: number) {
    if (!deg) return;
    q.setFromAxisAngle(axis.set(...a).normalize(), deg * T.MathUtils.DEG2RAD); point.set(...p);
    o.position.sub(point).applyQuaternion(q).add(point); o.quaternion.premultiply(q);
  }
  const jawRest = jaws[0] ? -jaws[0].closed / (jaws[0].open - jaws[0].closed) : 0;
  function poseArm(live: number) {
    for (const p of pieces) {
      p.o.position.copy(p.pos); p.o.quaternion.copy(p.quat);
      const jaw = jaws.find((j) => j.node === p.node);
      if (jaw) swing(p.o, jaw.axis, jaw.point, mix(jaw.closed, jaw.open, mix(jawRest, angle.grip, live)));
      // the hand first, then every joint closer to the base carries it
      for (let k = joints.length - 1; k >= 0; k--) if (joints[k].moves.includes(p.node)) swing(p.o, joints[k].axis, joints[k].point, (angle[joints[k].id] ?? 0) * live);
      const home = 1 - smooth(S.step - p.step, 0, 0.9), [up, out] = APART[p.node] ?? [0, 0];
      p.o.position.y += up * S.apart * home; p.o.position.z += out * S.apart * home;
    }
    arm!.group.updateMatrixWorld(true);
  }
  // pick something up, carry it across, put it down: each value is a share of that joint's free range
  if (arm) {
    const at = (id: string, f: number) => { const j = joints.find((x) => x.id === id); return j ? (f >= 0 ? f * j.max : -f * j.min) : 0; };
    const poses = [
      [-0.45, 0.35, -0.25, 0, 0.35, 0, 1], [-0.45, 0.55, -0.45, 0, 0.55, 0.3, 1], [-0.45, 0.55, -0.45, 0, 0.55, 0.3, 0.15], [-0.45, 0.2, -0.1, 0, 0.2, 0, 0.15],
      [0.45, 0.2, -0.1, 0.3, 0.2, -0.3, 0.15], [0.45, 0.5, -0.4, 0.3, 0.5, -0.3, 1], [0, 0, 0, 0, 0, 0, jawRest],
    ];
    const ids = ['base', 'elbow', 'shoulder', 'yoke', 'wrist', 'roll'];
    ids.forEach((id) => { angle[id] = 0; }); angle.grip = jawRest;
    const loop = createTimeline({ loop: true, loopDelay: 900, defaults: { duration: 1500, ease: 'inOutSine' }, onUpdate: () => { if (moving) draw(); } });
    for (const p of poses) loop.add(angle, { ...Object.fromEntries(ids.map((id, i) => [id, at(id, p[i])])), grip: p[6] }, '+=250');
  }
  let moving = true;

  // ── the CAD window ──
  const win = build && $('.win', build), hole = build && $('.hole', build), head = build && $('.build-head', build);
  const tree = build ? $$('.win-tree li', build) : [], props = build ? $$('.win-prop dl', build) : [], log = build ? $$('.log li', build) : [], playhead = build && $('.log .head', build);
  const labels = $$('.leads span'), svg = $<SVGSVGElement>('.leads svg'), leads = $('.leads');
  const lines = labels.map(() => ({ path: svg.appendChild(document.createElementNS(svg.namespaceURI, 'path')) as SVGPathElement, dot: svg.appendChild(document.createElementNS(svg.namespaceURI, 'circle')) as SVGCircleElement }));
  let full = 3; // window scale at which its picture covers the whole screen
  if (build && arm) {
    createTimeline({ defaults: { ease: 'inOutQuad', duration: 1000 }, onUpdate: draw, autoplay: onScroll({ target: build, enter: 'top top', leave: 'bottom bottom', sync: 0.4 }) })
      .add(S, { pin: 1, duration: 1500, ease: 'inOutCubic' }, 0)
      .add(S, { light: 1, duration: 1000 }, 700)
      .add(S, { apart: 1, duration: 1500 }, 1500)
      .add(S, { lead: 1, duration: 900, ease: 'linear' }, 2700)
      .add(S, { step: log.length, duration: 4000, ease: 'linear' }, 4000)
      .add(S, { lead: 0, duration: 400, ease: 'linear' }, 7900)
      .add(S, { light: 0, duration: 800 }, 8400)
      .add(S, { close: 1, duration: 1300, ease: 'inOutCubic' }, 8700);
  }
  if (compare) {
    createTimeline({ defaults: { ease: 'linear' }, onUpdate: draw, autoplay: onScroll({ target: compare, enter: 'bottom top', leave: 'top bottom', sync: 0.4 }) })
      .add(S, { turn: 1, duration: 1000 }, 0)
      .add(S, { grow: 1, duration: 260, ease: 'outQuad' }, 260)
      .add(S, { finish: 1, duration: 260, ease: 'inOutQuad' }, 480);
  }

  function size() {
    W = innerWidth; H = canvas.clientHeight; phone = W <= 760;
    R.setPixelRatio(Math.min(devicePixelRatio, 2)); R.setSize(W, H, false); cam.aspect = W / H;
    if (win && hole) {
      const old = win.style.transform; win.style.transform = 'none';
      const w = win.getBoundingClientRect(), h = hole.getBoundingClientRect(), pin = win.parentElement!.getBoundingClientRect(); win.style.transform = old;
      const cx = h.left + h.width / 2, cy = h.top - pin.top + h.height / 2;
      full = 1.06 * Math.max(cx / (h.width / 2), (W - cx) / (h.width / 2), cy / (h.height / 2), (H - cy) / (h.height / 2));
      win.style.transformOrigin = `${cx - w.left}px ${cy - (w.top - pin.top)}px`;
    }
    draw();
  }

  // ── one picture: which model, where on the screen, how big, from where ──
  type Box = { left: number; top: number; right: number; bottom: number };
  const DIR = new T.Vector3();
  function shot(a: Actor, box: Box, x: number, y: number, r: number, yaw: number, pitch: number) {
    const l = Math.max(0, box.left), t = Math.max(0, box.top), w = Math.min(W, box.right) - l, h = Math.min(H, box.bottom) - t;
    if (w <= 0 || h <= 0 || r < 1) return;
    // r is the screen radius, in pixels, of the sphere around the model
    const far = H / (2 * r * Math.tan((cam.fov * Math.PI) / 360));
    DIR.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    cam.position.copy(DIR).multiplyScalar(far); cam.near = Math.max(0.05, far - 4); cam.far = far + 4; cam.lookAt(0, 0, 0);
    cam.setViewOffset(W, H, W / 2 - x, H / 2 - y, W, H); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    key.position.set(DIR.x * 2 - DIR.z, 2.6, DIR.z * 2 + DIR.x); rim.position.set(-DIR.x * 2 + DIR.z * 2.2, 1.4, -DIR.z * 2 - DIR.x * 2.2);
    R.setScissor(l, H - t - h, w, h); a.group.visible = true; R.render(scene, cam); a.group.visible = false;
  }

  const items: (Actor | null)[] = data.work.map((w) => (w.src === null ? arm : null)), versions: Actor[] = [];
  const screen = (): Box => ({ left: 0, top: 0, right: W, bottom: H });
  let shown = -2, pos = -1, last = 0;
  function paint() {
    if (!W) return;
    R.setScissorTest(false); R.clear(); R.setScissorTest(true);
    const buildBox = build?.getBoundingClientRect(), workBox = work?.getBoundingClientRect(), compareBox = compare?.getBoundingClientRect();
    const workTop = workBox?.top ?? H, n = articles.length;

    // where the dial sits: under the words on a phone cover, in the middle on a computer, pinned to the top half for projects on a phone
    const coverBox = cover.getBoundingClientRect(), inWork = phone ? smooth(H - workTop, 0, H * 0.4) : 0;
    const words = phone ? $('.cover .lead').getBoundingClientRect() : null, foot = phone ? $('.cover-foot').getBoundingClientRect() : null;
    const room = phone ? Math.min(W * 0.43, Math.max(90, (foot!.top - words!.bottom) / 2 - 14)) : Math.min(H * 0.335, W / 2 - 84 - Math.min(336, W * 0.24));
    const heroY = phone ? (words!.bottom + foot!.top) / 2 - coverBox.top : H * 0.53;
    const dx = W / 2, dy = phone ? mix(heroY, 60 + (H * 0.5 - 60) / 2, inWork) : heroY, dr = phone ? mix(room, Math.min(W * 0.4, (H * 0.5 - 60) / 2 - 12), inWork) : room;

    if (phone) $('.cover-foot').style.opacity = String(1 - smooth(-coverBox.top, 0, 70));

    // which project the dial is on
    const line = phone ? H * 0.72 : H * 0.5;
    let goal = -clamp((workTop - line) / H);
    articles.forEach((el, i) => { const b = el.getBoundingClientRect(); if (b.top <= line) goal = i + clamp((line - b.top) / b.height, 0, 0.999); });
    if (compareBox && compareBox.top < -H * 0.2) goal = n;
    const now = performance.now(), ease = 1 - Math.exp(-(Math.min(now - last, 250)) / 130); last = now;
    pos = Math.abs(goal - pos) > 1 || Math.abs(goal - pos) < 0.0005 ? goal : mix(pos, goal, ease);
    if (pos !== goal) draw();
    const on = Math.floor(pos), along = pos - on;
    // the dot field fills the dial while one project hands over to the next
    const next = Math.round(pos), gap = n ? clamp((pos - next + 0.15) / 0.4) : 0;
    field.seek(next >= 0 && next < n ? gap * field.duration : 0);

    const buildOn = buildBox ? buildBox.top <= 0 && S.close < 1 : false;
    const ring = (buildBox ? 1 - smooth(-buildBox.top, 0, H * 0.35) : 1) + smooth(H - workTop, H * 0.05, H * 0.5);
    const leaving = phone && compareBox ? smooth(compareBox.top, H * 0.5, H * 0.72) : 1;
    dial.style.opacity = String(clamp(ring) * S.ring * leaving);
    dial.style.visibility = ring * leaving > 0 && !(compareBox && compareBox.top <= 0) ? 'visible' : 'hidden';
    dial.style.transform = `translate(${dx}px,${dy}px) scale(${dr / 484}) rotate(${S.spin}deg) translate(-520px,-520px)`;
    grab.x = dx; grab.y = dy; grab.r = dr;
    dial.style.setProperty('--k', on >= 0 && on < n ? data.work[on].color : '#ff4b4b');
    shade.style.opacity = String(inWork * leaving);
    arcs.forEach((a, i) => { const v = on < 0 && workTop > H ? clamp(S.ring * (1 + 0.35 * arcs.length) - 0.35 * i) : clamp(pos - i); for (const p of a) p.style.strokeDasharray = `${v} 1.01`, p.style.visibility = v > 0.002 ? 'inherit' : 'hidden'; });
    ruler.parentElement!.style.opacity = String(smooth(H - workTop, H * 0.3, H * 0.6) * (compareBox ? smooth(compareBox.bottom, H * 0.8, H) : 1));

    // the arm: cover, then CAD window
    moving = (coverBox.bottom > 0 || (on >= 0 && on < n && !(compareBox && compareBox.top <= 0))) && !document.hidden;
    if (moving) ripple.play(); else ripple.pause();
    leads.style.visibility = 'hidden';
    const past = workTop < H * 0.62;
    if (arm && !past) {
      poseArm(1 - S.pin);
      const h = hole!.getBoundingClientRect(), k = mix(S.pin, 0, S.close);
      win!.style.transform = `scale(${1 / mix(1 / full, 1, k)})`;
      win!.style.visibility = k > 0.02 ? 'visible' : 'hidden';
      head!.style.opacity = String(smooth(k, 0.75, 1));
      const bg = GROUND.clone().lerp(BONE, S.light);
      hole!.style.background = `rgb(${bg.toArray().map((v) => Math.round(v * 255)).join(' ')})`;
      const u = arm.u; u.uBack.value.copy(bg); u.uFill.value.copy(bg); u.uLine.value.copy(hex(S.light > 0 ? '#2b2724' : data.work[items.indexOf(arm)]?.color ?? '#ffa828'));
      u.uCut.value = S.light >= 1 ? -9 : S.light > 0 ? mix(1.3, -1.3, S.light) : mix(-1.3, 1.3, S.born);
      u.uFade.value = 1 - smooth(H - workTop, H * 0.05, H * 0.36);
      const r = mix(dr * 0.96, Math.min(h.height * 0.56, h.width * 0.62) / mix(1, 1.9, S.apart * (1 - smooth(S.step, armParts.length - 1, armParts.length))), k);
      const x = mix(dx, h.left + h.width / 2, buildOn ? k : 0), y = mix(dy, h.top + h.height / 2, buildOn ? k : 0);
      const yaw = 0.836 + (S.twist + S.sway * 0.1) * (1 - S.pin) + (S.step / Math.max(1, log.length)) * 1.1 * (1 - S.close);
      if (u.uFade.value > 0) shot(arm, buildOn && k > 0.02 ? h : screen(), x, y, r, yaw, 0.29);
      if (S.lead > 0 && buildOn) drawLeads(h);
    }
    if (build) {
      const now = Math.min(log.length - 1, Math.floor(S.step)), live = S.step > 0 && S.step < log.length ? now : -1;
      playhead!.style.transform = `translateX(${(S.step / Math.max(1, log.length)) * (playhead!.parentElement!.clientWidth - 24)}px)`;
      if (live !== shown) {
        shown = live;
        tree.forEach((el, i) => el.classList.toggle('on', i === live)); labels.forEach((el, i) => el.classList.toggle('on', i === live));
        const p = props[live + 1] ? live + 1 : 0; props.forEach((el, i) => { el.hidden = i !== p; });
        if (p) animate($$('dd', props[p]).slice(0, 3), { innerHTML: scrambleText({ settleDuration: 220 }), delay: stagger(60) });
      }
      log.forEach((el, i) => el.classList.toggle('on', S.step > i));
    }

    // projects: drawn as lines, then finished from the bottom up
    if (on >= 0 && on < n && workTop < H && (!compareBox || compareBox.top > 0)) {
      const a = items[on];
      if (a) {
        if (a === arm) poseArm(1);
        a.u.uBack.value.copy(GROUND); a.u.uFill.value.copy(GROUND); a.u.uLine.value.copy(hex(data.work[on].color));
        a.u.uFade.value = smooth(along, 0.05, 0.2) * (on === n - 1 && compareBox && !phone ? 1 : 1 - smooth(along, 0.9, 0.99)) * leaving;
        a.u.uCut.value = mix(-a.height - 0.1, a.height + 0.35, smooth(along, 0.2, 0.5));
        if (a.u.uFade.value > 0) shot(a, { ...screen(), bottom: compareBox && !phone ? compareBox.top : H }, dx, dy, dr * (a === arm ? 0.84 : 0.86) * mix(0.9, 1, smooth(along, 0, 0.3)), mix(0.35, 1.5, along) + S.twist + S.sway * 0.14, 0.42);
      }
      if (items[on] === arm) $$('.joints dl div', articles[on]).forEach((el, i) => { const j = joints[i]; el.style.setProperty('--at', String(((angle[j.id] ?? 0) - j.min) / (j.max - j.min))); });
    }

    if (!phone) articles.forEach((el, i) => { sides[i].style.opacity = String(smooth(H - el.getBoundingClientRect().top - sides[i].offsetHeight - 170, -140, 0)); });

    // the versions, side by side at one scale
    if (compareBox && versions.length && compareBox.top < H && compareBox.bottom > 0) {
      compare!.style.setProperty('--grow', String(S.grow));
      const pin = compare!.firstElementChild!.getBoundingClientRect(), told = $('.told', compare!).getBoundingClientRect(), card = $('.card', compare!).getBoundingClientRect();
      // the tallest fills the space above the card, and all of them stand on one line
      const top = phone ? told.bottom : pin.top + 72, big = Math.min(phone ? W * 0.27 : (W - 420) * 0.27, (card.top - top - 44) / 1.72), y0 = (top + card.top - 24) / 2, floor = Math.max(...versions.map((v) => v.height * v.group.userData.size)) / tallest;
      versions.forEach((v, i) => {
        v.u.uBack.value.copy(BONE); v.u.uFill.value.copy(BONE); v.u.uCut.value = mix(-1.1, 1.3, clamp(S.finish * 1.6 - i * 0.3));
        const r = big * (tallest ? v.group.userData.size / tallest : 1);
        const x = phone ? W * (0.2 + i * 0.3) : 330 + (W - 330) * (0.2 + i * 0.29), y = y0 + (big * floor - r * v.height) * Math.cos(0.42);
        shot(v, compareBox, x, y, r, 0.5 + S.turn * 1.6, 0.42);
        names[i].style.transform = `translate(${x - W / 2}px,${y0 - pin.top + big * 0.86 + 8}px)`;
      });
    }
    ruler.style.transform = `translateX(${clamp(scrollY / Math.max(1, root.scrollHeight - H)) * 265}px)`;
  }
  let tallest = 0;
  // the dial never sits still: a wave runs around the ticks
  const ripple = animate('.tick', { y2: [{ to: -404, duration: 180, ease: 'outQuad' }, { to: -428, duration: 900, ease: 'outElastic(1, .5)' }], opacity: [{ to: 1, duration: 180 }, { to: 0.42, duration: 900 }], delay: stagger(18), loop: true, loopDelay: 500 });
  const field = createTimeline({ autoplay: false })
    .add('.dots circle', { r: [{ from: 0, to: 9, duration: 500, ease: 'outBack' }, { to: 2.5, duration: 400 }, { to: 0, duration: 300, ease: 'inQuad' }], opacity: [{ from: 0, to: 1, duration: 400 }, { to: 0.5, duration: 400 }, { to: 0, duration: 400 }] }, stagger(90, { grid: [13, 13], from: 'center' }));
  animate(S, { sway: 1, duration: 5200, ease: 'inOutSine', loop: true, alternate: true, onUpdate: () => { if (moving) draw(); } });

  // push: press or drag the dial and the part swings, then settles
  const grab = { x: 0, y: 0, r: 0 }; let held: number | null = null;
  const inDial = (e: PointerEvent) => dial.style.visibility !== 'hidden' && moving && Math.hypot(e.clientX - grab.x, e.clientY - grab.y) < grab.r * 0.86 && !(e.target as Element).closest('a, button, video, .card, .told, .lead, h1');
  const settle = (from: number) => animate(S, { twist: [from, 0], ease: spring({ bounce: 0.55, duration: 900 }), onUpdate: draw });
  addEventListener('pointerdown', (e) => { if (e.button || !inDial(e)) return; if (e.pointerType === 'mouse') { held = e.clientX; e.preventDefault(); } else settle(0.5); });
  addEventListener('pointermove', (e) => { if (held !== null) { S.twist = ((e.clientX - held) / grab.r) * 1.6; draw(); } else if (e.pointerType === 'mouse') root.style.cursor = inDial(e) ? 'grab' : ''; }, { passive: true });
  addEventListener('pointerup', () => { if (held === null) return; held = null; settle(Math.abs(S.twist) < 0.05 ? 0.5 : S.twist); });
  const names = $$('.compare .names span');
  const ruler = $('.ruler i');
  const arcs = $$<SVGPathElement>('.dial g:not(.dots)').map((g) => $$<SVGPathElement>('.arc, .glow', g as any)) as SVGPathElement[][];

  // names in two columns beside the model, each joined to its part; the side is chosen from where the part is
  const v = new T.Vector3(), told: boolean[] = [];
  let columns: number[][] | null = null; // part numbers on the left and right, top to bottom
  function say(el: HTMLElement, on: boolean, was = false) { if (on && !was) animate(el, { innerHTML: scrambleText({ override: ' ', settleDuration: 260 }) }); return on; }
  function drawLeads(h: DOMRect) {
    leads.style.visibility = 'visible';
    const at = armParts.map((_, i) => { const p = pieces.find((x) => x.step === i)!; v.copy(p.mid).applyMatrix4(p.o.matrixWorld).project(cam); return { i, x: ((v.x + 1) * W) / 2, y: ((1 - v.y) * H) / 2 }; });
    if (!columns) {
      const byX = at.slice().sort((a, b) => a.x - b.x || a.i - b.i), half = Math.ceil(at.length / 2);
      columns = [byX.slice(0, half), byX.slice(half)].map((c) => c.sort((a, b) => a.y - b.y).map((p) => p.i));
    }
    for (const side of [0, 1]) {
      const list = columns[side].map((i) => at[i]), pad = phone ? 10 : 20, gap = (h.height - 2 * pad - 20) / Math.max(1, list.length - 1);
      list.forEach((p, k) => {
        const el = labels[p.i], w = el.offsetWidth, y = h.top + pad + 10 + k * gap, x = side ? h.right - pad - w : h.left + pad, s = clamp(S.lead * 1.6 - k * 0.15) * (1 - smooth(S.step - p.i, 0.95, 1.2));
        el.style.transform = `translate(${x}px,${y - el.offsetHeight / 2}px)`; el.style.opacity = String(smooth(s, 0.45, 0.6)); told[p.i] = say(el, s > 0.5, told[p.i]);
        const from = side ? x - 8 : x + w + 8, elbow = from + (side ? -1 : 1) * (phone ? 6 : 26), { path, dot } = lines[p.i];
        path.setAttribute('pathLength', '1'); path.setAttribute('stroke-dasharray', `${s} 1.01`); path.setAttribute('d', `M${p.x} ${p.y}L${elbow} ${y}L${from} ${y}`);
        dot.setAttribute('cx', String(p.x)); dot.setAttribute('cy', String(p.y)); dot.setAttribute('r', s > 0 ? '3' : '0');
      });
    }
  }

  size(); new ResizeObserver(() => { columns = null; size(); }).observe(canvas); addEventListener('resize', size); addEventListener('scroll', draw, { passive: true });
  document.fonts?.ready.then(size);
  root.classList.add('up');
  animate(S, { ring: 1, spin: [-70, 0], duration: 1900, ease: 'outExpo', onUpdate: draw });
  animate(S, { born: 1, duration: 1700, delay: 350, ease: 'inOutQuad', onUpdate: draw });

  // each plays once when first seen; anything already scrolled past counts as seen, so no words can stay hidden
  const seen = (el: HTMLElement, params: Parameters<typeof animate>[1], targets: any = el) => {
    const run = animate(targets, { ...params, autoplay: false });
    const watch = new IntersectionObserver(([e]) => { if (e.isIntersecting) { run.play(); watch.disconnect(); } }, { rootMargin: '99999px 0px -6% 0px' });
    watch.observe(el);
  };
  for (const h of $$('.work h3 a, .compare h2, .plain h2:not(.sr), .big')) seen(h, { ...rise, delay: stagger(h.matches('.big') ? 10 : 24) }, letters(h));
  for (const el of $$('.table > div, .about > img, .about > div > :not(h2), .ask .card > :not(h2)')) seen(el, { opacity: [0, 1], y: [28, 0], duration: 900, ease: 'outExpo' });
  // project words come up as they enter and dim as they leave
  if (!phone) for (const el of $$('.work .told')) createTimeline({ defaults: { ease: 'linear' }, autoplay: onScroll({ target: el, enter: 'bottom top', leave: 'top bottom', sync: 0.5 }) }).add(el, { opacity: [0, 1], duration: 220 }, 0).add(el, { opacity: 0, duration: 160 }, 840);

  // the other models load once the arm is up, one at a time so scrolling stays smooth
  const idle = () => new Promise<void>((ok) => ('requestIdleCallback' in window ? requestIdleCallback(() => ok(), { timeout: 800 }) : setTimeout(ok, 120)));
  for (const [i, w] of data.work.entries()) if (w.src) { await idle(); items[i] = await actor(w.src, w.color, w.turn).catch(() => null); draw(); }
  for (const src of data.versions) {
    await idle(); const a = await actor(src, '#2b2724'); a.group.userData.size = 1 / a.group.scale.x; tallest = Math.max(tallest, a.group.userData.size); versions.push(a); draw();
  }
}
