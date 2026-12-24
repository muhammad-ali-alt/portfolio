// Pictures of the robotic arm, its parts and the vehicle for the site, drawn by the same code as the 3D scenes (src/scripts/arm-model.ts),
// so the pictures and the live arm always match.
// 1. npm run build
// 2. serve dist on port 4321 (python3 -m http.server 4321 --directory dist)
// 3. node tools/render-parts.cjs [outDir] [name]   writes transparent PNGs, already cropped, into src/content/projects/robotic-arm/ (all of them, or just one)
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const out = process.argv[2] || 'src/content/projects/robotic-arm';
// file name, part in the assembly (none = the whole arm), camera angle around, camera angle down
const JOBS = [
  ['assembly', '', 62, 74], ['cover', 'grip-1', 35, 62], ['grip-iso', 'grip-1', 130, 55], ['actuator', 'Gripper Actuator', 35, 65], ['wrist', 'Wrist Modul', 35, 65],
  ['yoke', 'Rotary Yoke Joint', 35, 65], ['shoulder', 'Shoulder Drive Unit', 35, 65], ['upper-arm', 'Upper Arm Link', 35, 65], ['lower-arm', 'Lower Arm Link', 35, 65], ['base', 'Base', 35, 65],
  ['../enes100-otv/cad', 'otv', 20, 62],
].filter(([name]) => !process.argv[3] || name.endsWith(process.argv[3]));
const ENTRY = `
import * as T from 'three';
import { loadArm } from ${JSON.stringify(path.resolve('src/scripts/arm-model.ts'))};
const SIZE = 2000, canvas = Object.assign(document.createElement('canvas'), { width: SIZE, height: SIZE });
canvas.dataset.src = '/models/robotic-arm-assembly.glb';
window.arm = loadArm(canvas, document.documentElement, ['/models/otv.glb']).then((a) => {
  const otv = a.others[0]; otv.node.rotation.x = -Math.PI / 2; otv.node.updateMatrixWorld(true); // the same turn as modelOrientation in its content file
  otv.verts.forEach((v) => v.applyMatrix4(otv.node.matrixWorld)); otv.lines.color.copy(a.INK); otv.lines.opacity = 0.7; otv.lines.linewidth = 3; otv.rim.value.copy(a.INK).convertLinearToSRGB();
  a.scan.value.set(-9, -9); a.fill.value = a.ink.value = 99; a.renderer.setSize(SIZE, SIZE, false);
  const cam = new T.PerspectiveCamera(18, 1, 0.01, 20);
  return (part, az, pol) => {
    // the whole arm stands as built, a part alone is turned the way it was modeled
    otv.node.visible = part === 'otv';
    const points = otv.node.visible ? otv.verts : a.parts.filter((q) => !part || (q.name === part || q.name === part + '-1')).flatMap((q) => {
      q.node.matrix.copy(q.rest);
      if (part) q.node.matrix.makeTranslation(0, 0, 0);
      const inv = part ? q.rest.clone().invert() : new T.Matrix4();
      return q.verts.map((v) => v.clone().applyMatrix4(inv));
    });
    a.parts.forEach((q) => { q.node.visible = !part || q.name === part || q.name === part + '-1'; q.lines.color.copy(a.INK); q.lines.opacity = 0.7; q.lines.linewidth = 3; q.rim.value.copy(a.INK).convertLinearToSRGB(); });
    a.assembly.updateMatrixWorld(true);
    const ball = new T.Box3().setFromPoints(points).getBoundingSphere(new T.Sphere()), r = Math.PI / 180;
    const dir = new T.Vector3(Math.sin(pol * r) * Math.sin(az * r), Math.cos(pol * r), Math.sin(pol * r) * Math.cos(az * r));
    cam.position.copy(ball.center).addScaledVector(dir, (ball.radius * 1.04) / Math.sin(9 * r)); cam.lookAt(ball.center);
    a.sun.position.copy(ball.center).add(new T.Vector3(-0.35, 1, 0.25).applyAxisAngle(new T.Vector3(0, 1, 0), az * r)); a.sun.target.position.copy(ball.center);
    a.px.value.set(6 / SIZE, 6 / SIZE);
    a.renderer.render(a.scene, cam);
    const flat = new OffscreenCanvas(SIZE, SIZE).getContext('2d'); flat.drawImage(canvas, 0, 0);
    const px = flat.getImageData(0, 0, SIZE, SIZE).data; let x0 = SIZE, y0 = SIZE, x1 = 0, y1 = 0;
    for (let i = 3; i < px.length; i += 4) if (px[i] > 8) { const n = i >> 2, x = n % SIZE, y = (n / SIZE) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const m = Math.round(Math.max(x1 - x0, y1 - y0) * 0.04), cut = Object.assign(document.createElement('canvas'), { width: x1 - x0 + 2 * m, height: y1 - y0 + 2 * m });
    cut.getContext('2d').drawImage(canvas, m - x0, m - y0);
    return cut.toDataURL('image/png');
  };
});`;
(async () => {
  const { build } = await import('rolldown');
  const id = 'arm-pictures', { output } = await build({ input: id, write: false, logLevel: 'silent', output: { format: 'iife', codeSplitting: false },
    plugins: [{ name: id, resolveId: (s) => (s === id ? path.resolve(id + '.js') : null), load: (s) => (s === path.resolve(id + '.js') ? ENTRY : null) }] });
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage();
  await p.goto('http://localhost:4321/about/');
  await p.addScriptTag({ content: output[0].code });
  for (const [name, ...job] of JOBS) {
    const url = await p.evaluate(async (j) => (await window.arm)(...j), job);
    fs.writeFileSync(path.join(out, name + '.png'), Buffer.from(url.split(',')[1], 'base64'));
    console.log(name);
  }
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
