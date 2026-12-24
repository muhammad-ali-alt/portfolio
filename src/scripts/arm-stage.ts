// The front page scene. One live 3D arm does everything:
//   1. opens as a CAD line drawing, then fills in with color
//   2. is the menu: each group of parts is a link
//   3. comes apart, turns into a drawing and goes back together as you scroll
// The markup (links, part names, captions) lives in ArmStage.astro. This file only moves things.
import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import rig from '../data/model-joints/robotic-arm-assembly.json';

type Joint = (typeof rig.joints)[number];
interface Group { link: HTMLAnchorElement; color: T.Color; anchor: T.Vector3; line: SVGPathElement; side: number; lift: number }
interface Part {
  name: string; node: T.Object3D; rest: T.Matrix4; center: T.Vector3; group: number; order: number;
  gray: { value: number }; lines: LineMaterial; rim: { value: T.Color }; verts: T.Vector3[]; slot: T.Vector3; tag: number; half: number;
}

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => t * t * (3 - 2 * t);
const out = (t: number) => 1 - (1 - t) ** 3;
const span = (x: number, a: number, b: number) => ease(clamp((x - a) / (b - a)));
/** Up between a and b, holds, down between c and d. */
const window4 = (x: number, a: number, b: number, c: number, d: number) => span(x, a, b) * (1 - span(x, c, d));

const FOV = 22;
const TAN = Math.tan((FOV * Math.PI) / 360);
const INK = new T.Color('#10131c'), GHOST = new T.Color('#a7acb8'), DRAFT = new T.Color('#1f4bff');
// Base first: the order the parts line up in when the arm is apart
const ORDER = ['Base', 'Lower Arm Link', 'Upper Arm Link', 'Shoulder Drive Unit', 'Rotary Yoke Joint', 'Wrist Modul', 'Gripper Actuator', 'grip'];

export async function startStage(root: HTMLElement) {
  const canvas = root.querySelector('canvas')!;
  const layer = root.querySelector<HTMLElement>('.st-layer')!;
  const hero = root.querySelector<HTMLElement>('.st-hero')!;
  const copy = root.querySelector<HTMLElement>('.st-copy')!;
  const tour = root.querySelector<HTMLElement>('.st-tour')!;
  const cap = root.querySelector<HTMLElement>('.st-cap')!, plan = root.querySelector<HTMLElement>('.st-plan')!;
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
  const NIGHT = 'vec3(0.0431, 0.0706, 0.1882)', CHALK = 'vec3(0.84, 0.9, 1.0)';
  const INSIDE = 'float inside = step(uScan.x, gl_FragCoord.x) * step(gl_FragCoord.x, uScan.y);';

  const groups: Group[] = [...root.querySelectorAll<HTMLAnchorElement>('.st-link')].map((link, i) => ({
    link, color: new T.Color(link.dataset.color), anchor: new T.Vector3(), side: 1, lift: 0,
    line: root.querySelectorAll<SVGPathElement>('.st-leads path')[i],
  }));
  const groupOf = (name: string) => groups.findIndex((g) => g.link.dataset.parts!.split('|').includes(name));

  function surface(src: T.MeshStandardMaterial, part: Pick<Part, 'gray' | 'group'>) {
    const m = src.clone();
    // the "orange" faces of the CAD take the color of the link this part belongs to
    if (/\|(orange|red)$/.test(src.name)) { m.color.copy(groups[part.group].color); m.roughness = 0.45; }
    if (/\|cyan$/.test(src.name)) { m.color.set('#ffffff'); m.metalness = 0; }
    m.polygonOffset = true; m.polygonOffsetFactor = 1; m.polygonOffsetUnits = 1;
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uScan: scan, uFill: fill, uGray: part.gray });
      s.vertexShader = s.vertexShader
        .replace('void main() {', 'varying float vWy;\nvoid main() {')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvWy = (modelMatrix * vec4(transformed, 1.0)).y;');
      s.fragmentShader = s.fragmentShader
        .replace('void main() {', 'varying float vWy;\nuniform vec2 uScan;\nuniform float uFill, uGray;\nvoid main() {')
        .replace('#include <dithering_fragment>', `#include <dithering_fragment>
          float lum = dot(gl_FragColor.rgb, vec3(0.3, 0.59, 0.11));
          gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(mix(0.74, 0.98, lum)), uGray);
          ${INSIDE}
          gl_FragColor.rgb = mix(mix(gl_FragColor.rgb, vec3(1.0), step(uFill, vWy)), ${NIGHT}, inside);`);
    };
    return m;
  }

  // ── parts ─────────────────────────────────────────────────
  const parts: Part[] = [];
  const assembly = model.getObjectByName('grip-1')!.parent!;
  for (const node of [...assembly.children]) {
    const name = node.name.replace(/-\d$/, '').replace(/_/g, ' ');
    const gray = { value: 0 }, rim = { value: new T.Color() }, group = groupOf(name);
    const pos: number[] = [], verts: T.Vector3[] = [], done = new Map<string, T.Material>();
    const inv = node.matrixWorld.clone().invert(), v = new T.Vector3();
    node.traverse((o) => {
      const mesh = o as T.Mesh;
      if (!mesh.isMesh) return;
      const src = mesh.material as T.MeshStandardMaterial;
      if (!done.has(src.name)) done.set(src.name, surface(src, { gray, group }));
      mesh.material = done.get(src.name)!;
      mesh.frustumCulled = false;
      const p = mesh.geometry.attributes.position, ix = mesh.geometry.index!, local = inv.clone().multiply(mesh.matrixWorld);
      // edges are found in millimeters: at meter scale the tiny triangles round to nothing
      for (let i = 0; i < ix.count; i++) { v.fromBufferAttribute(p, ix.getX(i)).applyMatrix4(local).multiplyScalar(1000); pos.push(v.x, v.y, v.z); }
      for (let i = 0; i < p.count; i += 4) verts.push(v.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld).clone());
    });
    const soup = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    const edges = new T.EdgesGeometry(soup, 30).attributes.position.array as Float32Array;
    const lines = new LineMaterial({ color: 0x1f4bff, linewidth: 1, transparent: true });
    lines.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uInk: ink, uScan: scan });
      s.vertexShader = s.vertexShader.replace('void main() {', 'varying float vWy;\nvoid main() {\nvWy = (modelMatrix * vec4(position.y < 0.5 ? instanceStart : instanceEnd, 1.0)).y;');
      s.fragmentShader = s.fragmentShader
        .replace('void main() {', 'varying float vWy;\nuniform float uInk;\nuniform vec2 uScan;\nvoid main() {\nif (vWy > uInk) discard;')
        .replace('#include <premultiplied_alpha_fragment>', `${INSIDE}\ngl_FragColor = mix(gl_FragColor, vec4(${CHALK}, 1.0), inside);\n#include <premultiplied_alpha_fragment>`);
    };
    // the outline of curved faces: the same shape pushed out by a pixel, seen from behind
    const rims: T.Mesh[] = [];
    node.traverse((o) => {
      const mesh = o as T.Mesh;
      if (!mesh.isMesh) return;
      const shell = new T.Mesh(mesh.geometry, new T.ShaderMaterial({
        side: T.BackSide, uniforms: { uScan: scan, uInk: ink, uPx: px, uRim: rim },
        vertexShader: `uniform vec2 uPx; varying float vWy;
          void main() {
            vWy = (modelMatrix * vec4(position, 1.0)).y;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            vec2 n = (projectionMatrix * vec4(normalMatrix * normal, 0.0)).xy;
            gl_Position.xy += normalize(n + 1e-6) * uPx * gl_Position.w;
          }`,
        fragmentShader: `uniform vec2 uScan; uniform vec3 uRim; uniform float uInk; varying float vWy;
          void main() { if (vWy > uInk) discard; ${INSIDE} gl_FragColor = vec4(mix(uRim, ${CHALK}, inside), 1.0); }`,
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
    parts.push({ name: node.name.replace(/_/g, ' '), node, rest: node.matrix.clone(), center, group, order: ORDER.indexOf(name), gray, rim, lines, verts, slot: new T.Vector3(), half: Math.min(box.max.x - box.min.x, box.max.z - box.min.z) / 2, tag: tags.findIndex((t) => t.dataset.part === name) });
  }
  const height = Math.max(...parts.flatMap((p) => p.verts.map((v) => v.y)));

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
  const angle: Record<string, number> = { base: 0, elbow: 0, shoulder: 0, yoke: 0, wrist: 0, roll: 0 };
  let grip = 0;
  const turn = (m: T.Matrix4, axis: number[], point: number[], deg: number) => {
    if (!deg) return;
    const a = new T.Vector3(...axis).normalize(), p = new T.Vector3(...point);
    m.premultiply(new T.Matrix4().makeTranslation(-p.x, -p.y, -p.z))
      .premultiply(new T.Matrix4().makeRotationAxis(a, (deg * Math.PI) / 180))
      .premultiply(new T.Matrix4().makeTranslation(p));
  };
  /** Where a part sits for the current joint angles, following the pivots measured from the CAD. */
  function posed(name: string) {
    const m = new T.Matrix4();
    const jaw = rig.jaws.find((j) => j.node === name);
    if (jaw) turn(m, jaw.axis, jaw.point, jaw.open * grip);
    for (let k = rig.joints.length - 1; k >= 0; k--) {
      const j: Joint = rig.joints[k];
      if (j.moves.includes(name)) turn(m, j.axis, j.point, clamp(angle[j.id], j.min, j.max));
    }
    return m;
  }

  // ── layout: measured again whenever the window changes ─────
  let area2 = 1, W = 1, H = 1, tall = false, heroH = 1, travel = 1, top = 0;
  const heroView = { x: 0, y: 0, dist: 1 }, apart = { dist: 1, y: 0 };
  const AZ = { hero: 62, apart: 84 }, POL = { hero: 76, apart: 80 };
  const axes = (az: number, pol: number) => {
    const a = (az * Math.PI) / 180, p = (pol * Math.PI) / 180;
    const dir = new T.Vector3(Math.sin(p) * Math.sin(a), Math.cos(p), Math.sin(p) * Math.cos(a));
    const right = new T.Vector3(Math.cos(a), 0, -Math.sin(a));
    return { dir, right, up: new T.Vector3().crossVectors(dir, right) };
  };
  const MID = new T.Vector3(0, height * 0.5, -0.02);

  function layout() {
    W = layer.clientWidth; H = layer.clientHeight; tall = W < 820;
    heroH = hero.clientHeight; top = root.offsetTop; travel = Math.max(1, tour.offsetHeight - H);
    renderer.setPixelRatio(Math.min(devicePixelRatio, tall ? 2 : 1.75));
    renderer.setSize(W, H, false);
    cam.aspect = W / H;

    // hero: the arm takes the space the text leaves
    const text = copy.getBoundingClientRect(), box = root.getBoundingClientRect(), nameEnd = copy.querySelector('h1')!.getBoundingClientRect().right;
    const area = tall
      ? { x: 0, y: text.bottom - box.top, w: W, h: heroH - (text.bottom - box.top) }
      : { x: nameEnd - box.left, y: 64, w: W - (nameEnd - box.left), h: heroH - 64 };
    const need = Math.max((height * 1.12) / (area.h * (tall ? 0.94 : 0.9)), 0.25 / (area.w * (tall ? 0.6 : 0.64)));
    heroView.dist = (need * H) / (2 * TAN); area2 = area.w;
    heroView.x = area.x + area.w * (tall ? 0.47 : 0.45) - W / 2;
    heroView.y = area.y + area.h / 2 - H / 2;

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
    apart.y = tall ? roof + room / 2 - H / 2 : -H * 0.08;
    apart.dist = tall ? (total * H) / (room * 2 * TAN) : Math.max(total / (0.9 * 2 * TAN * cam.aspect), 0.2 / (0.42 * 2 * TAN));
    dirty = true;
  }

  // ── input ─────────────────────────────────────────────────
  let dirty = true, over = -1, focus = -1, spin = 0, spinTo = 0, leaving = -1, leave = 0;
  const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
  const ray = new T.Raycaster();
  const pick = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(new T.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), cam);
    let o = ray.intersectObject(assembly, true)[0]?.object ?? null;
    while (o && o.parent !== assembly) o = o.parent;
    return o ? parts.find((p) => p.node === o)!.group : -1;
  };
  let drag: { x: number; spin: number; far: boolean } | null = null;
  const ready = () => scrollY - top < heroH * 0.5 && intro >= 1 && leaving < 0;
  layer.addEventListener('pointermove', (e) => {
    if (drag) {
      if (Math.abs(e.clientX - drag.x) > 5) drag.far = true;
      spinTo = drag.spin + (e.clientX - drag.x) * 0.45;
    } else if (e.pointerType === 'mouse') {
      mouse.tx = (e.clientX / innerWidth) * 2 - 1; mouse.ty = (e.clientY / innerHeight) * 2 - 1;
      over = ready() ? pick(e) : -1;
      canvas.style.cursor = over >= 0 ? 'pointer' : ready() ? 'grab' : '';
    }
    dirty = true;
  });
  // the headline sits above the canvas, so the arm still follows the pointer over there
  hero.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') { mouse.tx = (e.clientX / innerWidth) * 2 - 1; mouse.ty = (e.clientY / innerHeight) * 2 - 1; over = -1; dirty = true; } });
  canvas.addEventListener('pointerdown', (e) => { if (ready() && e.button === 0) { drag = { x: e.clientX, spin: spinTo, far: false }; canvas.setPointerCapture(e.pointerId); } });
  canvas.addEventListener('pointerup', (e) => {
    if (drag && !drag.far) { const hit = pick(e); if (hit >= 0) groups[hit].link.click(); }
    drag = null;
  });
  canvas.addEventListener('pointercancel', () => { drag = null; });
  layer.addEventListener('pointerleave', () => { over = -1; dirty = true; });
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
  addEventListener('pageshow', (e) => { if (e.persisted) { leaving = -1; leave = 0; focus = -1; over = -1; root.style.removeProperty('--leave'); dirty = true; } });

  // ── one frame ─────────────────────────────────────────────
  let intro = calm ? 1 : 0, last = performance.now(), clock = 0;
  const v = new T.Vector3(), color = new T.Color(), look = new T.Vector3();
  const toScreen = (p: T.Vector3) => { v.copy(p).project(cam); return { x: (v.x + 1) * 0.5 * W, y: (1 - v.y) * 0.5 * H }; };

  function frame(dt: number) {
    const y = scrollY - top;
    const h = clamp(y / heroH);                 // 0 at the top, 1 when the headline is gone
    const p = clamp((y - heroH * 0.75) / (travel + heroH * 0.25)); // 0 to 1 through the teardown
    if (intro < 1) intro = Math.min(1, intro + dt / 2.6);
    if (leaving >= 0) leave = Math.min(1, leave + dt / 0.6);
    clock += dt;

    // timeline
    const open = window4(p, 0.03, 0.32, 0.8, 0.98);
    const from = W * clamp((p - 0.66) / 0.14), to = W * clamp((p - 0.34) / 0.14); // the scan line crosses twice

    // pointer: the arm looks where you look
    const k = 1 - Math.exp(-dt * 6);
    mouse.x += (mouse.tx - mouse.x) * k; mouse.y += (mouse.ty - mouse.y) * k; spin += (spinTo - spin) * k;
    const alive = calm ? 0 : (1 - h) * clamp((intro - 0.85) / 0.15);
    const on = focus >= 0 ? focus : over;
    const lit = leaving >= 0 ? leaving : ready() ? on : -1;
    angle.base = alive * mouse.x * 16; angle.shoulder = alive * (4 - mouse.y * 7);
    angle.yoke = alive * (mouse.x * 14 + Math.sin(clock * 0.9) * 3); angle.wrist = alive * (-mouse.y * 9 + Math.sin(clock * 0.7) * 2 - 4);
    angle.roll = alive * Math.sin(clock * 0.55) * 7;
    const gripTo = lit >= 0 && lit === parts.find((q) => q.name === 'grip-1')!.group ? 0.75 : 0.12 * alive * (1 + Math.sin(clock * 1.3));
    grip += (gripTo - grip) * (1 - Math.exp(-dt * 9));

    // camera
    const start = out(clamp(intro / 0.8));
    const az = mix(AZ.hero - (1 - start) * 95, AZ.apart, ease(clamp(h * 0.6 + p * 4))) - spin * (1 - open) * (1 - h);
    const pol = mix(POL.hero, POL.apart, h);
    const { dir } = axes(az, pol);
    const near = ease(leave);
    let dist = mix(heroView.dist, tall ? heroView.dist * 0.95 : heroView.dist * 1.05, h);
    dist = mix(dist, apart.dist, clamp(open * 1.6)) * mix(1, 0.42, near);
    look.copy(MID);
    if (leaving >= 0) look.lerp(groups[leaving].anchor, near);
    cam.position.copy(look).addScaledVector(dir, dist);
    cam.lookAt(look);
    const gone = 1 - ease(h);
    cam.setViewOffset(W, H, -heroView.x * gone, -heroView.y * gone - apart.y * open, W, H);
    cam.updateMatrixWorld(true);
    sun.position.copy(look).add(v.set(0.5, 0.9, 0.35).applyAxisAngle(T.Object3D.DEFAULT_UP, (az * Math.PI) / 180 - 1.1));
    sun.target.position.copy(look);

    // the scan: page, parts and captions all switch at the same line
    const ratio = canvas.width / W, on2 = to > from;
    scan.value.set(on2 ? from * ratio : -9, on2 ? to * ratio : -9);
    px.value.set(1.9 / W, 1.9 / H);
    root.style.setProperty('--from', `${from.toFixed(1)}px`);
    root.style.setProperty('--to', `${(to >= W ? W + 6 : to).toFixed(1)}px`);
    plan.style.visibility = on2 ? 'visible' : 'hidden';
    document.documentElement.classList.toggle('is-scan', on2);

    // the opening: lines climb first, color follows
    ink.value = intro >= 1 ? 99 : mix(-0.02, height * 1.05, ease(clamp(intro / 0.55)));
    fill.value = intro >= 1 ? 99 : mix(-0.02, height * 1.05, ease(clamp((intro - 0.42) / 0.5)));
    const settled = clamp((intro - 0.7) / 0.3);

    parts.forEach((q) => {
      const m = posed(q.name);
      const e = ease(clamp(open * 1.5 - (7 - q.order) * 0.07)); // the gripper lets go first, the base last
      if (e > 0) {
        const c = q.center.clone().applyMatrix4(m), to = c.clone().lerp(q.slot, e);
        to.y += Math.sin(e * Math.PI) * 0.03 * (q.order % 2 ? 1 : -1);
        m.premultiply(new T.Matrix4().makeTranslation(-c.x, -c.y, -c.z))
          .premultiply(new T.Matrix4().makeRotationY((p - 0.55) * 1.5 * e))
          .premultiply(new T.Matrix4().makeTranslation(to));
      }
      q.node.matrix.copy(m.multiply(q.rest));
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
    layer.style.setProperty('--menu', menu.toFixed(3));
    layer.classList.toggle('has-menu', menu > 0.4);
    if (menu > 0) groups.forEach((grp, i) => {
      const q = parts.find((n) => n.name.startsWith(grp.link.dataset.parts!.split('|')[0]))!;
      grp.anchor.copy(q.center).applyMatrix4(q.node.matrixWorld.clone().multiply(q.rest.clone().invert()));
      // end the line on the side of the part that faces its label, clear of the parts in front
      grp.anchor.addScaledVector(axes(az, pol).right, Number(grp.link.dataset.side) * q.half * Number(grp.link.dataset.end));
      if (q.order === 0) grp.anchor.y -= 0.008;
      const s = toScreen(grp.anchor), side = Number(grp.link.dataset.side);
      const cx = W / 2 + heroView.x, reach = tall ? W * 0.32 : area2 * 0.36;
      const edge = tall ? 14 : 40, wide = grp.link.offsetWidth;
      const lx = side > 0 ? Math.min(cx + reach, W - edge - wide) : Math.max(cx - reach, edge + wide), ly = s.y + Number(grp.link.dataset.lift) * (tall ? 0.6 : 1);
      grp.link.style.transform = `translate(${lx.toFixed(1)}px, ${ly.toFixed(1)}px) translate(${side < 0 ? '-100%' : '0'}, -50%)`;
      grp.line.setAttribute('d', `M${s.x.toFixed(1)} ${s.y.toFixed(1)}L${(lx - side * 26).toFixed(1)} ${ly.toFixed(1)}H${lx.toFixed(1)}`);
      grp.link.classList.toggle('is-on', lit === i);
      grp.link.classList.toggle('is-off', lit >= 0 && lit !== i);
      grp.line.classList.toggle('is-off', lit >= 0 && lit !== i);
    });
    if (leaving >= 0) root.style.setProperty('--leave', String(clamp((leave - 0.45) / 0.55)));

    // part names
    if (on2) tags.forEach((tag, i) => {
      const mine = parts.filter((q) => q.tag === i), k = mine[0].order;
      const c = mine.reduce((a, q) => a.add(q.slot), new T.Vector3()).divideScalar(mine.length), s = toScreen(c);
      const lead = tag.querySelector<HTMLElement>('i')!;
      if (tall) {
        tag.style.transform = `translate(${(W * 0.63).toFixed(1)}px, ${s.y.toFixed(1)}px) translateY(-50%)`;
        lead.style.width = `${Math.max(16, W * 0.63 - s.x - 58).toFixed(0)}px`;
      } else {
        const down = k % 2 ? 1 : -1, drop = H * 0.2;
        tag.style.transform = `translate(${s.x.toFixed(1)}px, ${(s.y + down * drop).toFixed(1)}px) translate(-50%, ${down > 0 ? '0' : '-100%'})`;
        tag.classList.toggle('is-above', down < 0);
      }
    });

    renderer.render(scene, cam);
    const busy = intro < 1 || leaving >= 0 || Math.abs(spinTo - spin) > 0.05 || Math.abs(mouse.tx - mouse.x) > 0.002 || Math.abs(mouse.ty - mouse.y) > 0.002
      || parts.some((q) => q.gray.value > 0.004 && q.gray.value < 0.996) || (alive > 0 && !document.hidden);
    dirty = busy;
  }

  // draw only while the scene is on screen and something moves
  let seen = true;
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (!seen) document.documentElement.classList.remove('is-scan'); dirty = true; }).observe(layer);
  addEventListener('scroll', () => { dirty = true; }, { passive: true });
  new ResizeObserver(layout).observe(layer);
  await document.fonts.ready;
  layout();
  root.classList.add('is-live');
  renderer.setAnimationLoop((now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (seen && dirty) frame(dt);
  });
}
