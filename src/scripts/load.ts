// The egg holder's project page. The carrier fills by itself: three layers of four eggs with foam on each, then a second full carrier stacks on and the rocket's rod goes through.
// Then it stands still, and a drag turns it around. Everything is a function of the time `t`, so playing it again just runs it backwards first.
// The carrier is the CAD (egg-holder-5.glb). The eggs, the foam, the rod and its hole are drawn to fit, they are not from the CAD.
// The words are in LoadStage.astro, the colors in site.css, the sheet and the camera in blueprint.ts.
import * as T from 'three';
import { loadArm, Glide, clamp, mix, out, span } from './arm-model';
import { blueprint, Eye, RAD, type View } from './blueprint';

// measured in the CAD, in meters: the carrier's height, how far up the next one stands (the lip sits inside it), its radius, and the egg openings from the middle
const TALL = 0.1664, STACK = 0.1626, WIDE = 0.0603, OPENING = 0.033;
// a large egg is about 57 x 44 mm. SIT is how high its middle ends up in the 43 mm opening, blunt end down.
// LAYERS: how high each ring of four sits, how far it is turned (it sits between the eggs below), and the foam on it, from and to. The heights are from tools/egg-layers.py,
// they leave about 4 mm of foam between one layer and the next. The last ring stands pointed end down.
const EGG = [0.057, 0.044], SIT = 0.032, LAYERS = [[SIT, 0, 0.049, 0.067], [0.0839, 45, 0.0997, 0.1177], [0.1336, 0, 0.155, 0.1663]];
const ROD = 0.37, FRONT = 45.5 * RAD, SILL = 0.0277; // the side the wall opens on (degrees from x to z), and the bottom of the windows

const FIRST = 0.9, EACH = 1.9, COVER = 1.2, NEXT = 6.8, THROUGH = 8.2, END = 9.6; // a layer every 1.9 s, its foam 1.2 s after its first egg
const WORDS: [number, string][] = [[0, 'Four eggs in the plate, then foam.'], [FIRST + EACH, 'Four more eggs, then more foam.'], [FIRST + 2 * EACH, 'Four more on top. That is 12.'], [NEXT, 'The next carrier drops on with 12 more.'], [THROUGH, 'The rocket’s rod goes through the middle.'], [END, '24 eggs. Drag to turn it around.']];

/** Takes a slice out of a carrier, from the top down to `open` (a height in the model): its front wall, or with `wide` 0 the whole front half. The wall's outlines stay, faint. */
export function seeIn(node: T.Object3D, open: { value: number }, way = FRONT, wide = 0.5) {
  const cut = (at: string) => `${at}.y > uOpen && dot(normalize(${at}.xz), vec2(${Math.cos(way).toFixed(5)}, ${Math.sin(way).toFixed(5)})) > ${wide.toFixed(3)}`;
  const patch = (m: T.Material) => { m.customProgramCacheKey = () => cut(''); m.onBeforeCompile = (s) => {
    s.uniforms.uOpen = open;
    s.vertexShader = s.vertexShader.replace('void main() {', 'varying vec3 vIn;\nvoid main() {\nvIn = position;');
    s.fragmentShader = s.fragmentShader.replace('void main() {', `varying vec3 vIn; uniform float uOpen;\nvoid main() {\nif (${cut('vIn')}) discard;`);
  }; };
  const depth = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking }); // so the slice lets the light in too
  patch(depth);
  node.traverse((o) => {
    const mesh = o as T.Mesh, m = mesh.material as T.Material;
    if ((o as any).isLineSegments2) {
      const was = m.onBeforeCompile;
      if (!m.userData.cut) { m.userData.cut = true; m.customProgramCacheKey = () => cut(''); m.onBeforeCompile = (s, g) => {
        was.call(m, s, g); s.uniforms.uOpen = open;
        s.vertexShader = s.vertexShader.replace('void main() {', 'varying vec3 vIn;\nvoid main() {\nvIn = position.y < 0.5 ? instanceStart : instanceEnd;');
        s.fragmentShader = s.fragmentShader.replace('void main() {', 'varying vec3 vIn; uniform float uOpen;\nvoid main() {').replace('#include <premultiplied_alpha_fragment>', `if (${cut('vIn')}) gl_FragColor.a *= ${wide ? '0.45' : '0.0'};\n#include <premultiplied_alpha_fragment>`);
      }; }
    } else if (mesh.isMesh) { patch(m); if ((m as any).isMeshStandardMaterial) { mesh.castShadow = mesh.receiveShadow = true; mesh.customDepthMaterial = depth; } }
  });
}
/** Where the front wall was cut: the tops of two posts and the two ends of the ring above the windows. Without these you would look into a hollow model. */
export function cutFaces() {
  const look = new T.MeshStandardMaterial({ color: 0xcdb091, roughness: 0.62, side: T.DoubleSide }), all = new T.Group(), put = (g: T.BufferGeometry, turn = 0) => { const m = new T.Mesh(g, look); m.rotation.y = turn; m.receiveShadow = true; all.add(m); };
  const end = new T.ShapeGeometry(new T.Shape([[57.1, 114.7], [60.3, 112.4], [60.3, 162.6], [58.4, 162.6], [58.4, 166.4], [57.1, 166.4]].map(([x, y]) => new T.Vector2(x / 1000, y / 1000))));
  [-60, 60].forEach((a) => put(end, -FRONT - a * RAD));
  [30, 90].forEach((a) => put(new T.RingGeometry(0.0571, WIDE, 16, 1, -(a + 15.5) * RAD, 31 * RAD).rotateX(-Math.PI / 2).translate(0, SILL, 0)));
  return all;
}
/** Draws a plain shape in the same style as the CAD: solid, with the same ink outline. */
export const solid = (ink: T.ShaderMaterial) => {
  const rim = new T.ShaderMaterial({ side: T.BackSide, uniforms: ink.uniforms, vertexShader: ink.vertexShader, fragmentShader: ink.fragmentShader });
  return (shape: T.BufferGeometry, look: T.MeshStandardMaterialParameters) => { const m = new T.Mesh(shape, new T.MeshStandardMaterial(look)); m.castShadow = m.receiveShadow = true; m.add(new T.Mesh(shape, rim)); return m; };
};
const egg = () => new T.LatheGeometry(Array.from({ length: 41 }, (_, i) => { const a = (i / 40) * Math.PI, y = -Math.cos(a); return new T.Vector2(Math.max(1e-5, (EGG[1] / 2 / 1.0085) * Math.sin(a) * (1 - 0.13 * y)), (EGG[0] / 2) * y); }), 40);
export const inkOf = (node: T.Object3D) => { let m!: T.ShaderMaterial; node.traverse((o) => { if ((o as any).material?.isShaderMaterial && !(o as any).isLineSegments2) m = (o as any).material; }); return m; };
/** What goes into one carrier, sitting where it ends up. */
export function filling(make: ReturnType<typeof solid>) {
  const all = new T.Group(), shell = make(egg(), { color: 0xf1dfc6, roughness: 0.62 });
  const eggs = LAYERS.flatMap(([y, turn], n) => [0, 1, 2, 3].map((k) => { const e = shell.clone(), a = (k * 90 + turn) * RAD; e.position.set(Math.cos(a) * OPENING, y, Math.sin(a) * OPENING); if (n === 2) e.rotation.x = Math.PI; return e; }));
  const r = [0.0066, 0.0565]; // every corner twice, so it stays sharp
  const foams = LAYERS.map(([, , from, to]) => { const h = to - from, foam = make(new T.LatheGeometry([[r[0], 0], [r[1], 0], [r[1], 0], [r[1], h], [r[1], h], [r[0], h], [r[0], h], [r[0], 0]].map(([x, y]) => new T.Vector2(x, y)), 72), { color: 0x6f7780, roughness: 1 }); foam.position.y = from; return foam; });
  all.add(...eggs, ...foams);
  return { all, eggs, foams };
}

export async function startLoad(root: HTMLElement) {
  const $ = <E extends HTMLElement>(q: string) => root.querySelector<E>(q)!;
  const canvas = $<HTMLCanvasElement>('canvas'), play = $<HTMLButtonElement>('.ld-play'), bar = $('.ld-bar b'), said = $('.ld-bar p'), title = $('h1'), top = $('.ld-top'), foot = $('.ld-foot');
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const { renderer, scene, sun, others, pen, INK, scan, fill, ink, px } = await loadArm(canvas, root, [canvas.dataset.carrier!]);
  const eye = new Eye(new T.PerspectiveCamera(24, 1, 0.02, 20)), V = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
  scan.value.set(-9, -9); fill.value = ink.value = 99;
  renderer.shadowMap.enabled = true;
  sun.castShadow = true; sun.shadow.mapSize.setScalar(2048); sun.shadow.radius = 4; sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.0004;
  Object.assign(sun.shadow.camera, { left: -0.36, right: 0.36, top: 0.36, bottom: -0.36, near: 0.05, far: 2 });
  sun.position.set(-0.35, 0.85, 0.5); sun.target.position.set(0, 0.1, 0);

  // ── two carriers, what is in them, and the rod ────────────
  const cad = others[0], make = solid(inkOf(cad.node)), open = { value: 1 };
  cad.lines.color.copy(INK); cad.lines.linewidth = 0.9; cad.lines.opacity = 0.5; cad.rim.value.copy(INK).convertLinearToSRGB();
  cad.node.position.y = TALL / 2;
  const first = new T.Group(), second = new T.Group(), a = filling(make), twin = cad.node.clone(true);
  first.add(cad.node, a.all); second.add(twin, filling(make).all); scene.add(first, second);
  [cad.node, twin].forEach((n) => seeIn(n, open));
  first.add(cutFaces()); second.add(cutFaces());
  const rod = make(new T.CylinderGeometry(0.0062, 0.0062, ROD, 40).translate(0, ROD / 2, 0), { color: 0xb4b9be, roughness: 0.4, metalness: 0.35 });
  scene.add(rod);
  blueprint(scene, renderer, pen)(0.36, 0.3, 2048, ({ c, k, css, CHALK }) => { const m = 0.008 * k; c.strokeStyle = css(CHALK); c.lineWidth = 0.0012 * k; c.strokeRect(m, m, c.canvas.width - 2 * m, c.canvas.height - 2 * m); });

  /** Puts everything where it is at the time t. Things come from above the screen and are set down gently. */
  const come = (o: T.Object3D, rest: number, from: number, takes: number, lift: number) => { const u = clamp((t - from) / takes); o.visible = u > 0; o.position.y = rest + lift * (1 - out(u)); };
  function pose() {
    open.value = mix(TALL / 2 + 0.001, SILL - TALL / 2, span(t, 0.2, 1.1));
    a.eggs.forEach((e, i) => { const n = i >> 2; come(e, LAYERS[n][0], FIRST + n * EACH + (i % 4) * 0.18, 0.85, 0.42); });
    a.foams.forEach((f, n) => { const at = FIRST + n * EACH + COVER; come(f, LAYERS[n][2], at, 0.85, 0.42); f.scale.y = mix(1.18, 1, span(t, at + 0.55, at + 0.9)); });
    come(second, STACK, NEXT, 1.6, 0.5); come(rod, 0, THROUGH, 1.4, 0.55);
  }

  // ── layout ────────────────────────────────────────────────
  type Shot = View & { az: number };
  let W = 1, H = 1, stale = true, dirty = true, sharp = 1, near: Shot, far: Shot;
  const ring = (y: number) => Array.from({ length: 12 }, (_, i) => V(Math.cos(i * 30 * RAD) * WIDE, y, Math.sin(i * 30 * RAD) * WIDE));
  function layout() {
    W = root.clientWidth; H = root.clientHeight; eye.size(W, H);
    const o = root.getBoundingClientRect(), t0 = top.getBoundingClientRect(), tall = W < 820 || H > W;
    // on a phone the drawing starts under the words, on a wide screen beside them
    const y = tall ? t0.bottom - o.top : title.getBoundingClientRect().top - o.top + 8, low = foot.getBoundingClientRect().top - o.top - 22, area = { x: tall ? 34 : W * 0.36, y, w: tall ? W - 68 : W * 0.4, h: low - y };
    near = { ...eye.fit([...ring(0), ...ring(tall ? 0.19 : 0.2)], 30, 60, V(0, 0.08, 0), area), az: 30 };
    far = { ...eye.fit([...ring(0), V(0, ROD, 0)], 47, 72, V(0, 0.17, 0), area), az: 47 };
    stale = dirty = true;
  }

  // ── one frame ─────────────────────────────────────────────
  let t = 0, playing = true, back = false, jump = true, turn = 0, tilt = 0, drag: { x: number; y: number; turn: number; tilt: number } | null = null;
  const fly = { y: new Glide(3.4), dist: new Glide(3.4), pol: new Glide(3.4), az: new Glide(3.4), ox: new Glide(3.4), oy: new Glide(3.4) }, KEYS = Object.keys(fly) as (keyof typeof fly)[];
  const cam = { y: 0, dist: 0, pol: 0, az: 0, ox: 0, oy: 0 }, view: View = { pol: 0, look: V(0, 0, 0), dist: 1, x: 0, y: 0 };
  const tipped = () => clamp(fly.pol.b.x + tilt, 4, 88);

  function frame(dt: number) {
    if (stale) { stale = false; renderer.setPixelRatio(Math.min(devicePixelRatio, 2) * sharp); renderer.setSize(W, H, false); }
    if (playing) {
      t = clamp(t + (back ? -7 : 1) * dt, 0, END);
      if (back && !t) back = false; else if (!back && t === END) playing = false;
    }
    pose();
    const s = t > NEXT - 0.5 ? far : near;
    cam.y = s.look.y; cam.dist = Math.log(s.dist); cam.pol = s.pol; cam.az = s.az; cam.ox = s.x; cam.oy = s.y;
    let moving = false;
    KEYS.forEach((q) => { if (jump) fly[q].jump(cam[q]); else fly[q].to(cam[q], dt); moving ||= Math.abs(fly[q].b.x - cam[q]) > (q === 'ox' || q === 'oy' ? 0.2 : q === 'pol' || q === 'az' ? 0.02 : 0.0003); });
    jump = false;
    view.look.y = fly.y.b.x; view.dist = Math.exp(fly.dist.b.x); view.pol = tipped(); view.x = fly.ox.b.x; view.y = fly.oy.b.x;
    eye.shoot(fly.az.b.x + turn, view);
    px.value.set(1.9 / W, 1.9 / H);
    bar.style.transform = `scaleX(${(t / END).toFixed(4)})`;
    let words = ''; for (const [from, w] of WORDS) if (t >= from) words = w;
    if (said.textContent !== words) said.textContent = words;
    const word = playing ? 'Pause' : t === END ? 'Play again' : 'Play'; if (play.textContent !== word) play.textContent = word;
    renderer.render(scene, eye.cam);
    dirty = playing || moving;
  }

  // ── input ─────────────────────────────────────────────────
  play.addEventListener('click', () => {
    if (playing) playing = false;
    else {
      // from the top: the view the visitor turned glides home while it all goes back up
      if (t === END) { fly.az.a.x = fly.az.b.x = ((((fly.az.b.x + turn) % 360) + 540) % 360) - 180; fly.pol.a.x = fly.pol.b.x = tipped(); turn = tilt = 0; drag = null; back = true; }
      playing = true;
    }
    dirty = true;
  });
  const lean = (n: number) => { tilt = clamp(n, 4 - fly.pol.b.x, 88 - fly.pol.b.x); dirty = true; };
  canvas.addEventListener('pointerdown', (e) => { if (e.button === 0) { drag = { x: e.clientX, y: e.clientY, turn, tilt }; canvas.setPointerCapture(e.pointerId); } });
  canvas.addEventListener('pointermove', (e) => { if (drag) { turn = drag.turn - (e.clientX - drag.x) * 0.4; lean(drag.tilt - (e.clientY - drag.y) * 0.3); } });
  ['pointerup', 'pointercancel'].forEach((n) => canvas.addEventListener(n, () => { drag = null; }));
  const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-8, 0], ArrowRight: [8, 0], ArrowUp: [0, -5], ArrowDown: [0, 5] };
  canvas.addEventListener('keydown', (e) => { const n = ARROWS[e.key]; if (!n) return; e.preventDefault(); turn -= n[0]; lean(tilt - n[1]); });

  // ── before anyone sees it ─────────────────────────────────
  let seen = true;
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; dirty = true; }).observe(root);
  await document.fonts.ready;
  layout();
  new ResizeObserver(() => { layout(); jump = true; }).observe(root);
  // Send everything to the graphics card now, with all of it in view. A thing that first shows in the middle of the animation freezes it.
  t = END; pose(); eye.shoot(0, { pol: 60, look: V(0, 0.15, 0), dist: 3, x: 0, y: 0 });
  await renderer.compileAsync(scene, eye.cam);
  renderer.render(scene, eye.cam);
  // then pick the sharpness this machine can draw in time
  const gl = renderer.getContext(), pixel = new Uint8Array(4);
  const cost = () => { const a = performance.now(); frame(0); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel); return performance.now() - a; };
  playing = false; cost();
  while (cost() > 22 && Math.min(devicePixelRatio, 2) * sharp > 1.2) { sharp -= 0.15; stale = true; }
  t = calm ? END : 0; playing = !calm; jump = true;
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
