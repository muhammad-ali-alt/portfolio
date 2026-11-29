// Renders transparent PNG pictures of the arm models, for cards and part panels.
// 1. npm run build
// 2. copy node_modules/@google/model-viewer/dist/model-viewer.min.js to dist/__mv.js
//    and tools/render-page.html to dist/__render.html
// 3. serve dist on port 4321 (python3 -m http.server 4321 from dist)
// 4. node tools/render-parts.cjs [outDir]   then crop and copy (see CLAUDE.md)
const { chromium } = require('playwright');
const out = process.argv[2] || 'tools/out/renders/';
require('fs').mkdirSync(out, { recursive: true });
const JOBS = [
  ['assembly', 'robotic-arm-assembly', '55deg 75deg 105%'],
  ['grip', 'grip', '35deg 65deg 100%'], ['grip-iso', 'grip', '130deg 55deg 100%'],
  ['actuator', 'gripper-actuator', '35deg 65deg 115%'], ['wrist', 'wrist-module', '35deg 65deg 100%'],
  ['yoke', 'rotary-yoke-joint', '35deg 65deg 105%'], ['shoulder', 'shoulder-drive-unit', '35deg 65deg 105%'],
  ['upper-arm', 'upper-arm-link', '35deg 65deg 105%'], ['lower-arm', 'lower-arm-link', '35deg 65deg 105%'], ['base', 'base', '35deg 65deg 105%'],
];
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader','--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1400, height: 1400 }, deviceScaleFactor: 2 });
  await p.goto('http://localhost:4321/__render.html');
  for (const [name, model, orbit] of JOBS) {
    await p.evaluate(([m, o]) => new Promise((res) => { const mv = document.getElementById('m'); mv.addEventListener('load', () => { mv.cameraOrbit = o; mv.cameraTarget = 'auto auto auto'; mv.jumpCameraToGoal(); res(); }, { once: true }); mv.src = `/models/${m}.glb?${Date.now()}`; }), [model, orbit]);
    await p.waitForTimeout(2500);
    await p.screenshot({ path: out + name + '.png', omitBackground: true });
    console.log(name);
  }
  await b.close();
})();
