// The robotic arm in 3D, shared by the front page (arm-stage.ts), its project page (arm-bench.ts) and the Work page (work-mat.ts):
// loads the CAD model, paints every part in one color from the gripper down to the base, draws its outlines,
// and moves its joints about the pivots measured from the CAD.
import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import rig from '../data/model-joints/robotic-arm-assembly.json';

export interface Part {
  name: string; node: T.Object3D; rest: T.Matrix4; center: T.Vector3; order: number; depth: number;
  gray: { value: number }; lines: LineMaterial; edges: LineSegmentsGeometry; rim: { value: T.Color }; verts: T.Vector3[]; half: number;
}

export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const ease = (t: number) => t * t * (3 - 2 * t);
export const out = (t: number) => 1 - (1 - t) ** 3;
export const span = (x: number, a: number, b: number) => ease(clamp((x - a) / (b - a)));

/** A critically damped spring: starts and stops gently, never overshoots, and moves the same at any frame rate. */
export class Spring {
  v = 0;
  constructor(public x: number, private speed: number) {}
  to(goal: number, dt: number, haste = 1) {
    const s = this.speed * haste, d = this.x - goal, k = this.v + s * d, e = Math.exp(-s * dt);
    this.x = goal + (d + k * dt) * e;
    this.v = (this.v - s * k * dt) * e;
    return this.x;
  }
  get busy() { return Math.abs(this.v) > 0.02; }
}
/** Two springs in a row: leaves gently, arrives gently, and can change its mind halfway without a jerk. */
export class Glide {
  a: Spring; b: Spring;
  constructor(speed: number) { this.a = new Spring(0, speed); this.b = new Spring(0, speed); }
  to(goal: number, dt: number) { return this.b.to(this.a.to(goal, dt), dt); }
  jump(x: number) { this.a.x = this.b.x = x; this.a.v = this.b.v = 0; }
}

// Base first: the order the parts line up in when the arm is apart
export const ORDER = ['Base', 'Lower Arm Link', 'Upper Arm Link', 'Shoulder Drive Unit', 'Rotary Yoke Joint', 'Wrist Modul', 'Gripper Actuator', 'grip'];
// Every finish in the CAD becomes a shade of the one arm color: how far it moves from the gradient, and toward the dark or the light end
const FINISH: Record<string, [number, number]> = { orange: [0, 0], red: [0, 0], slate: [0.72, 0], deep: [0.9, 0], cyan: [0.85, 1], steel: [0.45, 1], brass: [0.5, 1] };

/** Opens the scene and loads the arm. `root` holds the colors (site.css), `also` is other models to load and draw in the same style.
 *  A canvas without data-src gets no arm (the vehicle page). `apart` gives every piece of the other models its own entry, so it can move.
 *  `only` keeps one part of the arm, in the color it has in the whole arm (the CAD library). */
export async function loadArm(canvas: HTMLCanvasElement, root: HTMLElement, also: string[] = [], apart = false, only = '') {
  const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = T.NeutralToneMapping;
  const scene = new T.Scene();
  const pmrem = new T.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.85;
  const sun = new T.DirectionalLight(0xffffff, 1.7);
  scene.add(sun, sun.target);

  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const src = canvas.dataset.src, rest = (await Promise.all([...(src ? [src] : []), ...also].map((url) => loader.loadAsync(url)))).map((g) => g.scene);
  const model = src ? rest.shift()! : new T.Group();
  scene.add(model);
  model.updateMatrixWorld(true);

  // ── shared by every surface ───────────────────────────────
  // scan: between these two x positions (in pixels) everything is a drawing on navy, outside it is solid on white.
  // A part drawn flat takes the page color, so it hides the lines behind it like a real drawing.
  const scan = { value: new T.Vector2(0, 0) }, fill = { value: -1 }, ink = { value: -1 }, px = { value: new T.Vector2(1, 1) };
  const css = getComputedStyle(root), pen = (name: string) => new T.Color(css.getPropertyValue(name).trim());
  const flat = (name: string) => ({ value: pen(name).convertLinearToSRGB() }); // written after tone mapping, so already in screen color
  const paper = flat('--paper'), night = flat('--night'), chalk = flat('--chalk');
  const ramp = { value: ['--c4', '--c3', '--c2', '--c1'].map(pen) }; // base to gripper
  const INK = pen('--ink'), DRAFT = pen('--draft'), GHOST = pen('--ink').lerp(pen('--paper'), 0.6);
  const INSIDE = 'float inside = step(uScan.x, gl_FragCoord.x) * step(gl_FragCoord.x, uScan.y);';

  function surface(src: T.MeshStandardMaterial, gray: Part['gray']) {
    const m = src.clone();
    const [shift, end] = FINISH[src.name.split('|')[1]] ?? [0, 0];
    m.metalness *= 0.5; m.roughness = Math.max(0.42, m.roughness);
    m.polygonOffset = true; m.polygonOffsetFactor = 1; m.polygonOffsetUnits = 1;
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uScan: scan, uFill: fill, uGray: gray, uRamp: ramp, uPaper: paper, uNight: night, uFinish: { value: new T.Vector2(shift, end) } });
      s.vertexShader = s.vertexShader
        .replace('void main() {', 'attribute float tone;\nvarying float vWy, vTone;\nvoid main() {')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvWy = (modelMatrix * vec4(transformed, 1.0)).y; vTone = tone;');
      s.fragmentShader = s.fragmentShader
        .replace('void main() {', `varying float vWy, vTone;
          uniform vec2 uScan, uFinish; uniform float uFill, uGray; uniform vec3 uRamp[4], uPaper, uNight;
          void main() {`)
        .replace('#include <color_fragment>', `float t = clamp(vTone, 0.0, 1.0) * 3.0;
          vec3 tint = mix(mix(uRamp[0], uRamp[1], clamp(t, 0.0, 1.0)), mix(uRamp[2], uRamp[3], clamp(t - 2.0, 0.0, 1.0)), clamp(t - 1.0, 0.0, 1.0));
          diffuseColor.rgb = vTone < -2.5 ? vec3(0.74, 0.72, 0.69) : vTone < -1.5 ? vec3(0.012, 0.027, 0.085) : vTone < -0.5 ? vec3(0.022) : mix(tint, uFinish.y > 0.5 ? uRamp[3] : uRamp[0] * 0.45, uFinish.x);`)
        .replace('#include <dithering_fragment>', `#include <dithering_fragment>
          float lum = dot(gl_FragColor.rgb, vec3(0.3, 0.59, 0.11));
          gl_FragColor.rgb = mix(gl_FragColor.rgb, uPaper * mix(0.78, 1.0, lum), uGray);
          ${INSIDE}
          gl_FragColor.rgb = mix(mix(gl_FragColor.rgb, uPaper, step(uFill, vWy)), uNight, inside);`);
    };
    return m;
  }

  /** Draws a model's edges and outline on top of it. `least` leaves out edges shorter than this many millimeters (threads, tiny fillets). */
  function trace(node: T.Object3D, least = 0) {
    const pos: number[] = [], inv = node.matrixWorld.clone().invert(), v = new T.Vector3(), rim = { value: new T.Color() };
    node.traverse((o) => {
      const mesh = o as T.Mesh;
      if (!mesh.isMesh) return;
      const p = mesh.geometry.attributes.position, ix = mesh.geometry.index, local = inv.clone().multiply(mesh.matrixWorld);
      // edges are found in millimeters: at meter scale the tiny triangles round to nothing
      for (let i = 0, n = ix?.count ?? p.count; i < n; i++) { v.fromBufferAttribute(p, ix ? ix.getX(i) : i).applyMatrix4(local).multiplyScalar(1000); pos.push(v.x, v.y, v.z); }
    });
    const soup = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    let edges = [...(new T.EdgesGeometry(soup, 30).attributes.position.array as Float32Array)];
    if (least) edges = edges.filter((_, i) => { const k = i - (i % 6); return Math.hypot(edges[k] - edges[k + 3], edges[k + 1] - edges[k + 4], edges[k + 2] - edges[k + 5]) > least; });
    const lines = new LineMaterial({ color: DRAFT, linewidth: 1, transparent: true });
    lines.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uInk: ink, uScan: scan, uChalk: chalk });
      s.vertexShader = s.vertexShader.replace('void main() {', 'varying float vWy;\nvoid main() {\nvWy = (modelMatrix * vec4(position.y < 0.5 ? instanceStart : instanceEnd, 1.0)).y;');
      s.fragmentShader = s.fragmentShader
        .replace('void main() {', 'varying float vWy;\nuniform float uInk;\nuniform vec2 uScan;\nuniform vec3 uChalk;\nvoid main() {\nif (vWy > uInk) discard;')
        .replace('#include <premultiplied_alpha_fragment>', `${INSIDE}\ngl_FragColor = mix(gl_FragColor, vec4(uChalk, 1.0), inside);\n#include <premultiplied_alpha_fragment>`);
    };
    // the outline of curved faces: the same shape pushed out by a pixel, seen from behind
    const rims: T.Mesh[] = [];
    node.traverse((o) => {
      const mesh = o as T.Mesh;
      if (!mesh.isMesh) return;
      const shell = new T.Mesh(mesh.geometry, new T.ShaderMaterial({
        side: T.BackSide, uniforms: { uScan: scan, uInk: ink, uPx: px, uRim: rim, uChalk: chalk },
        vertexShader: `uniform vec2 uPx; varying float vWy;
          void main() {
            vWy = (modelMatrix * vec4(position, 1.0)).y;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            vec2 n = (projectionMatrix * vec4(normalMatrix * normal, 0.0)).xy;
            gl_Position.xy += normalize(n + 1e-6) * uPx * gl_Position.w;
          }`,
        fragmentShader: `uniform vec2 uScan; uniform vec3 uRim, uChalk; uniform float uInk; varying float vWy;
          void main() { if (vWy > uInk) discard; ${INSIDE} gl_FragColor = vec4(mix(uRim, uChalk, inside), 1.0); }`,
      }));
      shell.matrix.copy(mesh.matrix); shell.matrixAutoUpdate = false; shell.frustumCulled = false; shell.raycast = () => {};
      rims.push(shell); (mesh.parent as T.Object3D).userData.add = [...((mesh.parent as T.Object3D).userData.add ?? []), shell];
    });
    node.traverse((o) => { const add = o.userData.add as T.Mesh[] | undefined; if (add) { delete o.userData.add; o.add(...add); } });
    const drawn = new LineSegmentsGeometry().setPositions(edges.map((n) => n / 1000)), drawing = new LineSegments2(drawn, lines);
    drawing.frustumCulled = false;
    drawing.raycast = () => {};
    node.add(drawing);
    return { rim, lines, drawn };
  }

  // ── parts ─────────────────────────────────────────────────
  const parts: Part[] = [];
  const assembly = model.getObjectByName('grip-1')?.parent ?? model;
  const TALL = new T.Box3().setFromObject(assembly).max.y;
  for (const node of [...assembly.children]) {
    const name = node.name.replace(/-\d$/, '').replace(/_/g, ' ');
    if (only && (name !== only || parts.length)) { node.removeFromParent(); continue; }
    await new Promise((go) => setTimeout(go)); // one part at a time, so the page never freezes while the arm loads
    const gray = { value: 0 };
    const verts: T.Vector3[] = [], done = new Map<string, T.Material>();
    const v = new T.Vector3();
    node.traverse((o) => {
      const mesh = o as T.Mesh;
      if (!mesh.isMesh) return;
      const src = mesh.material as T.MeshStandardMaterial;
      if (!done.has(src.name)) done.set(src.name, surface(src, gray));
      mesh.material = done.get(src.name)!;
      mesh.frustumCulled = false;
      const p = mesh.geometry.attributes.position;
      // where each point sits on the gradient: its height in the assembled arm, so a part keeps its color when it moves
      mesh.geometry = mesh.geometry.clone().setAttribute('tone', new T.Float32BufferAttribute(Array.from({ length: p.count }, (_, i) => v.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld).y / TALL), 1));
      for (let i = 0; i < p.count; i += 4) verts.push(v.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld).clone());
    });
    const { rim, lines, drawn } = trace(node);
    node.matrixAutoUpdate = false;
    node.updateMatrix();
    const box = new T.Box3().setFromPoints(verts), center = box.getCenter(new T.Vector3());
    parts.push({ name: node.name.replace(/_/g, ' '), node, rest: node.matrix.clone(), center, order: ORDER.indexOf(name), depth: rig.joints.filter((j) => j.moves.includes(node.name.replace(/_/g, ' '))).length, gray, rim, lines, edges: drawn, verts, half: Math.min(box.max.x - box.min.x, box.max.z - box.min.z) / 2 });
  }

  // the other models keep their own colors
  const own = new Set<T.Material>(), pieces: T.Object3D[] = apart ? rest.flatMap((g) => [...g.children].map((c) => { const node = new T.Group(); node.name = c.name; return node.add(c); })) : rest;
  const others = pieces.map((node) => {
    const verts: T.Vector3[] = [], v = new T.Vector3();
    scene.add(node); node.updateMatrixWorld(true);
    node.traverse((o) => {
      const mesh = o as T.Mesh;
      if (!mesh.isMesh) return;
      const m = mesh.material as T.MeshStandardMaterial, p = mesh.geometry.attributes.position;
      if (!own.has(m)) { own.add(m); m.metalness *= 0.5; m.roughness = Math.max(0.42, m.roughness); m.polygonOffset = true; m.polygonOffsetFactor = m.polygonOffsetUnits = 1; }
      mesh.frustumCulled = false;
      for (let i = 0; i < p.count; i += 4) verts.push(v.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld).clone());
    });
    return { node, verts, ...trace(node, 7) };
  });

  // How far a homemade shape is drawn on the blueprint. seed: the middle of the picture it unfolds from, as the camera sees it, and how big one of its dots is.
  // formed: how far it has unfolded. wave: 0 is everything at once, more is one part after the other. drawn: how clear it is. paint: how far the color has come, it runs over the vehicle the way the lines did.
  const forming = { uSeed: { value: new T.Vector4() }, uFormed: { value: 1 }, uWave: { value: 0 }, uDrawn: { value: 1 }, uPaint: { value: 0 } };
  const UNFOLD = `uniform vec4 uSeed; uniform float uFormed, uWave, uPaint; varying float vPaint;
    vec3 unfold(vec4 seed, vec3 to) {
      float k = clamp(uFormed * (1.0 + uWave) - seed.w * uWave, 0.0, 1.0);
      return uFormed < 1.0 ? mix(uSeed.xyz + seed.xyz * uSeed.w, to, k * k * k * (k * (k * 6.0 - 15.0) + 10.0)) : to;
    }
    void main() {`;
  /** Paints a homemade shape like the arm. Its geometry brings its own `tone`, below 0 is black rubber and carbon. Give it to `seed` (form.ts) before it is drawn. */
  function dress(shape: T.BufferGeometry) {
    const node = new T.Group(), mesh = new T.Mesh(shape, surface(new T.MeshStandardMaterial({ metalness: 0.3, roughness: 0.5 }), { value: 0 }));
    mesh.frustumCulled = false; node.add(mesh);
    const { lines, rim } = trace(node), paint = mesh.material, plain = paint.onBeforeCompile, ruled = lines.onBeforeCompile;
    const clear = (code: string) => code.replace('void main() {', 'uniform float uDrawn; varying float vPaint;\nvoid main() {').replace('uNight, inside)', 'uNight, inside * (1.0 - vPaint))').replace('uChalk, inside)', 'uChalk, inside * (1.0 - vPaint))').replace(/}\s*$/, 'gl_FragColor *= mix(1.0, uDrawn, inside);\n}');
    paint.side = T.DoubleSide; // while it unfolds a piece can turn over for a moment
    lines.color.copy(INK); lines.opacity = 0.35; lines.linewidth = 0.8; rim.value.copy(INK).convertLinearToSRGB();
    paint.onBeforeCompile = (s, r) => {
      plain.call(paint, s, r); Object.assign(s.uniforms, forming);
      s.vertexShader = s.vertexShader.replace('void main() {', `attribute vec4 seed; ${UNFOLD}`).replace('#include <project_vertex>', '#include <project_vertex>\nvPaint = clamp(uPaint * 1.7 - seed.w * 0.7, 0.0, 1.0); mvPosition.xyz = unfold(seed, mvPosition.xyz); gl_Position = projectionMatrix * mvPosition;');
      s.fragmentShader = clear(s.fragmentShader);
    };
    node.traverse((o) => { // the outline
      const m = (o as T.Mesh).material as T.ShaderMaterial;
      if (!m?.isShaderMaterial || m === (lines as T.ShaderMaterial)) return;
      Object.assign(m.uniforms, forming); m.polygonOffset = true; m.polygonOffsetFactor = 1; m.polygonOffsetUnits = 4; // behind its own face, so only the pixel around it shows
      m.vertexShader = m.vertexShader.replace('void main() {', `attribute vec4 seed; ${UNFOLD}`).replace('gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0)', 'vPaint = clamp(uPaint * 1.7 - seed.w * 0.7, 0.0, 1.0); gl_Position = projectionMatrix * vec4(unfold(seed, (modelViewMatrix * vec4(position, 1.0)).xyz), 1.0)');
      m.fragmentShader = clear(m.fragmentShader);
    });
    lines.onBeforeCompile = (s, r) => {
      ruled.call(lines, s, r); Object.assign(s.uniforms, forming);
      s.vertexShader = s.vertexShader.replace('void main() {', `attribute vec4 seedA, seedB; ${UNFOLD}`)
        .replace('vec4 end = modelViewMatrix * vec4( instanceEnd, 1.0 );', 'vec4 end = modelViewMatrix * vec4( instanceEnd, 1.0 );\nvPaint = clamp(uPaint * 1.7 - seedA.w * 0.7, 0.0, 1.0); start.xyz = unfold(seedA, start.xyz); end.xyz = unfold(seedB, end.xyz);');
      s.fragmentShader = s.fragmentShader.replace('void main() {', 'uniform float uDrawn; varying float vPaint;\nvoid main() {').replace('vec4(uChalk, 1.0), inside)', 'vec4(uChalk, 1.0), inside * (1.0 - vPaint))').replace('#include <premultiplied_alpha_fragment>', 'gl_FragColor.a *= mix(1.0, uDrawn, inside);\n#include <premultiplied_alpha_fragment>');
    };
    return node;
  }

  return { dress, forming, renderer, scene, sun, model, others, assembly, parts, height: TALL, pen, INK, DRAFT, GHOST, scan, fill, ink, px };
}

// ── joints ──────────────────────────────────────────────────
// Every vector and matrix below is reused: a frame leaves no garbage, so the browser never pauses to clean up.
const v3 = (a: number[]) => new T.Vector3(a[0], a[1], a[2]);
export const hinges = rig.joints.map((j) => ({ ...j, axis: v3(j.axis).normalize(), point: v3(j.point) }));
const jaws = new Map(rig.jaws.map((j) => [j.node, { axis: v3(j.axis).normalize(), point: v3(j.point), open: j.open }]));
const M = new T.Matrix4(), S = new T.Vector3();
function turn(m: T.Matrix4, axis: T.Vector3, point: T.Vector3, deg: number) {
  M.makeRotationAxis(axis, (deg * Math.PI) / 180);
  S.copy(point).applyMatrix4(M);
  return m.multiply(M.setPosition(point.x - S.x, point.y - S.y, point.z - S.z));
}
export const links = () => Array.from({ length: hinges.length + 1 }, () => new T.Matrix4());
/** out[k] is where everything carried by the first k joints sits. The base itself is out[0]: it never moves. */
export function chain(at: Record<string, number>, to: T.Matrix4[]) {
  hinges.forEach((h, k) => turn(to[k + 1].copy(to[k]), h.axis, h.point, h.max - h.min >= 360 ? at[h.id] : clamp(at[h.id], h.min, h.max)));
}
/** Where a part sits when everything carried by the first k joints is at now[k], and the jaws are open by `grip`. */
export function posed(q: Part, now: T.Matrix4[], grip: number, to: T.Matrix4) {
  to.copy(now[q.depth]);
  const jaw = jaws.get(q.name);
  return jaw ? turn(to, jaw.axis, jaw.point, jaw.open * grip) : to;
}
