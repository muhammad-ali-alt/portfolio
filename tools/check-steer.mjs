// Puts the pylon in 3000 random places, some while the vehicle is still moving, and checks that it always gets there. node tools/check-steer.mjs
import { follow, stop, clear, fetchIt, HOLD, REACH, PYLON } from '../src/scripts/steer.ts';
let seed = 7; const rnd = (a, b) => a + (b - a) * ((seed = (seed * 16807) % 2147483647) / 2147483647);
const p = { x: 0, y: 0, z: 0, a: 0 }, q = { ...p }, bad = { miss: 0, hit: 0, off: 0, jump: 0, fast: 0 }; let car = { x: -0.5, y: 0, z: 0.16, a: 1 }, v = 0, w = 0, longest = 0;
for (let i = 0; i < 3000; i++) {
  const halt = stop(car, v, w), at = follow(halt, halt.T, { ...p }), [x, z] = clear(rnd(-0.9, 0.9), rnd(-0.6, 0.6), at), plan = fetchIt(halt, x, z, 0.465), end = i % 3 ? plan.T : rnd(0.2, plan.T);
  longest = Math.max(longest, plan.T); follow(plan, 0, q);
  if (Math.hypot(q.x - car.x, q.z - car.z) > 1e-9) bad.jump++;
  for (let t = 1 / 60; t < end; t += 1 / 60) {
    follow(plan, t, p); const turned = Math.abs(p.a - q.a), went = Math.hypot(p.x - q.x, p.z - q.z), d = Math.hypot(x - p.x, z - p.z);
    if (turned > 1e-6 && t > halt.T + 0.05 && d < REACH + PYLON) bad.hit++;       // the index would sweep it away
    if (went > 0.47 / 60) bad.fast++;
    for (const [f, s] of [[-0.18, 0.114], [-0.18, -0.114], [0, 0.114], [0, -0.114]]) if (Math.abs(p.x + Math.cos(p.a) * f + Math.sin(p.a) * s) > 0.8 || Math.abs(p.z - Math.sin(p.a) * f + Math.cos(p.a) * s) > 0.5) bad.off++;
    v = (went * 60) * Math.sign((p.x - q.x) * Math.cos(p.a) - (p.z - q.z) * Math.sin(p.a)); w = (p.a - q.a) * 60; Object.assign(q, p);
  }
  if (end === plan.T) { follow(plan, end, p); v = w = 0; if (Math.hypot(p.x + Math.cos(p.a) * HOLD - x, p.z - Math.sin(p.a) * HOLD - z) > 1e-6) bad.miss++; }
  car = { ...p };
}
const say = (n, k) => console.log(k ? 'FAIL' : 'ok  ', n, k || '');
say('the index ends around the pylon', bad.miss); say('never turns into the pylon', bad.hit); say('all four wheels stay on the sheet', bad.off); say('starts where it was', bad.jump); say('never faster than the real 46.5 cm/s', bad.fast);
console.log('     longest trip', longest.toFixed(1), 's');
