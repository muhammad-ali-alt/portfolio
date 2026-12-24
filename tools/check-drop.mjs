// Checks the fall in src/scripts/drop.ts on plain boxes the size of the three projects. Run: node tools/check-drop.mjs
import * as T from 'three';
import { drop } from '../src/scripts/drop.ts';
const at = new T.Vector3(), way = new T.Quaternion(), say = (n, ok, x = '') => { console.log(ok ? 'ok  ' : 'FAIL', n, x); if (!ok) process.exitCode = 1; };
for (const [name, w, h, d, lift, tilt, bounce] of [['vehicle', 0.355, 0.229, 0.233, 0.6, [0.07, 0.16], 0.24], ['arm', 0.16, 0.287, 0.16, 0.6, [0.05, -0.07], 0.12], ['egg holder', 0.12, 0.166, 0.12, 0.6, [-0.09, 0.14], 0.32]]) {
  const box = [-1, 1].flatMap((a) => [0, 1].flatMap((b) => [-1, 1].map((c) => new T.Vector3(a * w / 2, b * h, c * d / 2))));
  const t0 = performance.now(), f = drop(box, new T.Vector3(0, h * 0.4, 0), lift, tilt, bounce), ms = performance.now() - t0;
  f.pose(f.time, at, way); say(`${name} ends standing on its drawing`, at.length() < 1e-6 && Math.abs(way.w) > 0.999999);
  // height of the start over the end, and the same height a tenth of a second later: free fall is half g t squared
  f.pose(0, at, way); const y0 = at.y, slant = 2 * Math.acos(Math.min(1, Math.hypot(way.w, way.y))) * 57.3; f.pose(0.1, at, way);
  say(`${name} falls at real gravity`, Math.abs(y0 - at.y - 0.5 * 9.81 * 0.01) < 0.003, `${(200 * (y0 - at.y)).toFixed(2)} m/s²`);
  say(`${name} hangs crooked at the start`, slant > 1 && slant < Math.hypot(...tilt) * 57.3 + 0.5, `${slant.toFixed(1)}°`);
  let deep = 0, hits = 0, low = 1, was = 1, dir = -1;
  for (let t = 0; t <= f.time; t += 1 / 240) { f.pose(t, at, way); low = Math.min(...box.map((p) => p.clone().applyQuaternion(way).add(at).y)); deep = Math.min(deep, low); if (dir < 0 && at.y > was + 1e-5) { hits++; dir = 1; } else if (at.y < was - 1e-5) dir = -1; was = at.y; }
  say(`${name} never sinks into the mat`, deep > -0.004, `${(deep * 1000).toFixed(1)} mm`);
  say(`${name} bounces and settles`, hits >= 1 && f.time < 2.4, `${hits} bounces, ${f.time.toFixed(2)} s, worked out in ${ms.toFixed(0)} ms`);
}
