// Pictures of the egg holder for its page, drawn by the same code as the 3D scene (src/scripts/load.ts), so they always match.
// 1. npm run build   2. serve dist on port 4321 (python3 -m http.server 4321 --directory dist)
// 3. node tools/render-eggs.cjs [outDir]   writes transparent PNGs into src/content/projects/egg-holder/
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const out = process.argv[2] || 'src/content/projects/egg-holder';
const ENTRY = `
import * as T from 'three';
import { loadArm } from ${JSON.stringify(path.resolve('src/scripts/arm-model.ts'))};
import { seeIn, cutFaces, solid, inkOf, filling } from ${JSON.stringify(path.resolve('src/scripts/load.ts'))};
const W = 1500, H = 2000, canvas = Object.assign(document.createElement('canvas'), { width: W, height: H }), r = Math.PI / 180;
const FILES = ['light', 'full', 'tall', '5', '5', '5', '5'], LOW = [0.03175, 0.03175, 0.0832, 0.0832, 0.0832, 0.0832, 0.0832];
window.eggs = loadArm(canvas, document.documentElement, FILES.map((f, i) => '/models/egg-holder-' + f + '.glb?' + i)).then((a) => {
  a.scan.value.set(-9, -9); a.fill.value = a.ink.value = 99; a.renderer.shadowMap.enabled = true;
  a.sun.castShadow = true; a.sun.shadow.mapSize.setScalar(4096); a.sun.shadow.radius = 5; a.sun.shadow.bias = -0.0003; a.sun.shadow.normalBias = 0.0004; Object.assign(a.sun.shadow.camera, { left: -0.4, right: 0.4, top: 0.4, bottom: -0.4, near: 0.05, far: 3 });
  const make = solid(inkOf(a.others[0].node)), groups = a.others.map((o, i) => { const g = new T.Group(); o.node.position.y = LOW[i]; g.add(o.node); a.scene.add(g); o.lines.color.copy(a.INK); o.lines.opacity = 0.6; o.lines.linewidth = 2.4; o.rim.value.copy(a.INK).convertLinearToSRGB(); o.node.traverse((m) => { if (m.isMesh && m.material.isMeshStandardMaterial) m.castShadow = m.receiveShadow = true; }); return g; });
  const wall = { value: 0.0277 - 0.0832 }, half = { value: -1 };
  [3].forEach((i) => seeIn(a.others[i].node, { value: 1 })); [4].forEach((i) => seeIn(a.others[i].node, wall)); [5, 6].forEach((i) => seeIn(a.others[i].node, half, 90 * r, 0));
  groups[4].add(cutFaces());
  a.others[6].rim.value.copy(a.pen('--c2')).convertLinearToSRGB(); // the upper carrier's cut face, so the two can be told apart
  const eggs = filling(make); a.scene.add(eggs.all);
  const cam = new T.PerspectiveCamera(16, W / H, 0.01, 20);
  // show: which carriers, lift: how high each stands, look: the middle of the picture, tall: how much height it shows (meters)
  return ({ show, lift = [], fill = 0, skip, az, pol, look, tall, size = [W, H] }) => {
    groups.forEach((g, i) => { const k = show.indexOf(i); g.visible = k >= 0; g.position.y = lift[k] ?? 0; });
    eggs.all.visible = fill > 0; eggs.eggs.forEach((e, i) => { e.visible = i < fill && i !== skip; }); eggs.foams.forEach((f) => { f.visible = fill > 4; });
    const [w, h] = size, dir = new T.Vector3(Math.sin(pol * r) * Math.sin(az * r), Math.cos(pol * r), Math.sin(pol * r) * Math.cos(az * r)), at = new T.Vector3(...look);
    a.renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); cam.position.copy(at).addScaledVector(dir, tall / 2 / Math.tan(8 * r)); cam.lookAt(at);
    a.sun.position.copy(at).add(new T.Vector3(-0.35, 0.85, 0.5).applyAxisAngle(new T.Vector3(0, 1, 0), az * r)); a.sun.target.position.copy(at);
    a.px.value.set(4.5 / w, 4.5 / h); a.renderer.render(a.scene, cam);
    return canvas.toDataURL('image/png');
  };
});`;
// the four versions share one camera, so their sizes compare
const SAME = { az: 30, pol: 66, look: [0, 0.082, 0], tall: 0.225, size: [1300, 1950] };
const JOBS = {
  lightweight: { ...SAME, show: [0] }, full: { ...SAME, show: [1] }, tall: { ...SAME, show: [2] }, newest: { ...SAME, show: [3] },
  loaded: { show: [4], fill: 12, az: 44.5, pol: 68, look: [0, 0.083, 0], tall: 0.215, size: [1500, 1950] },
  seat: { show: [5], fill: 4, skip: 1, az: 0, pol: 85, look: [0.032, 0.0305, 0], tall: 0.07, size: [2000, 1500] },
  lip: { show: [5, 6], lift: [0, 0.1626], az: 0, pol: 86, look: [0.052, 0.1655, 0], tall: 0.027, size: [2000, 1500] },
};
(async () => {
  const { build } = await import('rolldown');
  const id = 'egg-pictures', { output } = await build({ input: id, write: false, logLevel: 'silent', output: { format: 'iife', codeSplitting: false },
    plugins: [{ name: id, resolveId: (s) => (s === id ? path.resolve(id + '.js') : null), load: (s) => (s === path.resolve(id + '.js') ? ENTRY : null) }] });
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage();
  p.on('pageerror', (e) => console.log('ERR', e.message));
  await p.goto('http://localhost:4321/about/');
  await p.addScriptTag({ content: output[0].code });
  for (const [name, job] of Object.entries(JOBS)) { const url = await p.evaluate(async (j) => (await window.eggs)(j), job); fs.writeFileSync(path.join(out, name + '.png'), Buffer.from(url.split(',')[1], 'base64')); console.log(name); }
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
