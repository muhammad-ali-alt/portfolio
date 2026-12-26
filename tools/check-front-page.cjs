// Checks the front page: turned away the arm gets lost, let go it finds the visitor, and the buttons work through all of it.
// Build first, serve dist on port 4321 (python3 -m http.server 4321 -d dist), then: node tools/check-front-page.cjs
const { chromium } = require('playwright');
const URL = process.env.URL || 'http://localhost:4321/';
let bad = 0;
const ok = (what, yes, more = '') => { if (!yes) bad++; console.log(yes ? 'ok  ' : 'FAIL', what, more); };
// a clock the test turns by hand, and nothing is drawn, so it is quick and does not depend on this machine
const clock = () => { let now = 0, id = 0; const q = new Map(); for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) WebGL2RenderingContext.prototype[k] = () => {}; performance.now = () => now; window.requestAnimationFrame = (f) => { q.set(++id, f); return id; }; window.cancelAnimationFrame = (i) => q.delete(i); window.tick = (s) => { for (let i = 0; i < s * 60; i++) { now += 1000 / 60; const r = [...q.values()]; q.clear(); r.forEach((f) => f(now)); } }; };
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const open = async (size, more = {}) => {
    const p = await (await b.newContext({ viewport: size, ...more })).newPage(); p.errors = [];
    p.on('pageerror', (e) => p.errors.push(e.message)); p.on('console', (m) => m.type() === 'error' && p.errors.push(m.text()));
    await p.addInitScript(clock); await p.goto(URL); await p.waitForSelector('.is-live', { timeout: 40000 });
    p.tick = (s) => p.evaluate((s) => window.tick(s), s);
    p.mood = () => p.evaluate(() => document.querySelector('.st-layer').className.match(/is-(lost|found)/)?.[1] || 'calm');
    p.work = async () => { const r = await p.evaluate(() => { const r = document.querySelector('.st-link').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }); await p.mouse.move(...r); await p.tick(0.1); };
    await p.tick(2.5);
    return p;
  };
  /** Drags from the right to the left in 0.8 s, the arm turns with it. */
  const drag = async (p, by = 400) => { await p.mouse.move(850, 500); await p.tick(0.3); await p.mouse.down(); for (let i = 1; i <= 8; i++) { await p.mouse.move(850 - (by * i) / 8, 500); await p.tick(0.1); } await p.tick(0.5); };
  await Promise.all([
    (async () => {
      const p = await open({ width: 1280, height: 800 });
      await drag(p, 60); ok('a small drag does not confuse it', (await p.mood()) === 'calm'); await p.mouse.up(); await p.tick(2);
      await drag(p); ok('turned away it is lost', (await p.mood()) === 'lost');
      await p.tick(6); ok('and stays lost while it is held', (await p.mood()) === 'lost');
      await p.mouse.up(); await p.tick(0.2); ok('let go it finds the visitor', (await p.mood()) === 'found');
      await p.tick(2.5); ok('and calms down', (await p.mood()) === 'calm');
      await drag(p); await p.mouse.up(); await p.tick(0.1); ok('let go early it still plays the whole joke', (await p.mood()) === 'lost');
      for (let i = 0; i < 40 && (await p.mood()) !== 'found'; i++) await p.tick(0.1);
      await p.tick(0.7); await drag(p); ok('grabbed again while it celebrates, it gets lost again', (await p.mood()) === 'lost');
      await p.mouse.up(); await p.work(); await p.tick(0.3); ok('pointing at a button ends it', (await p.mood()) === 'calm' && await p.evaluate(() => document.querySelector('.st-link').classList.contains('is-on')));
      ok('no errors', !p.errors.length, p.errors.join('; '));
    })(),
    (async () => {
      const p = await open({ width: 1280, height: 800 });
      await drag(p); await p.mouse.up(); await p.work(); await p.mouse.down(); await p.mouse.up(); await p.tick(0.8); await p.waitForURL('**/work/', { timeout: 8000 }).catch(() => {}); ok('a button works while it is lost', p.url().endsWith('/work/'), p.url());
      const q = await open({ width: 1280, height: 800 }, { reducedMotion: 'reduce' });
      await drag(q); ok('with reduced motion it never gets lost', (await q.mood()) === 'calm');
    })(),
  ]);
  await b.close(); console.log(bad ? `${bad} failed` : 'all good'); process.exitCode = bad ? 1 : 0;
})();
