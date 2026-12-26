// Checks the front page: the picture on the button you click jumps onto the blueprint, becomes a vehicle and drives out the other side, then its page opens. Dragging the arm around never breaks that.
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
    p.pan = () => p.evaluate(() => parseFloat(document.querySelector('.stage').style.getPropertyValue('--pan')) || 0);
    p.to = async (n) => { const r = await p.evaluate((n) => { const r = document.querySelectorAll('.st-link')[n].getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, n); await p.mouse.move(...r); await p.tick(0.1); };
    await p.tick(2.5);
    return p;
  };
  /** Drags from the right to the left in 0.8 s, the arm turns with it. */
  const drag = async (p, by = 400) => { await p.mouse.move(850, 500); await p.tick(0.3); await p.mouse.down(); for (let i = 1; i <= 8; i++) { await p.mouse.move(850 - (by * i) / 8, 500); await p.tick(0.1); } await p.tick(0.5); };
  await Promise.all([
    // the page opens on a real timer, so that part is checked in real time. 204 keeps the browser on the front page, a blocked page would not
    ...[['Work', '/work/'], ['CAD', '/cad/'], ['Resume', '.pdf'], ['About', '/about/']].map(async ([word, to], n) => {
      const p = await open({ width: 1280, height: 800 }), asked = []; await p.route('**/*', (r) => { if (r.request().isNavigationRequest()) asked.push(r.request().url()); return r.request().isNavigationRequest() ? r.fulfill({ status: 204 }) : r.continue(); });
      ok(word + ' is the word on its button', (await p.locator('.st-link').nth(n).textContent()) === word);
      if (n === 0) await drag(p).then(() => p.mouse.up()); // even while it is turned away
      await p.to(n); const from = Date.now(); await p.mouse.down(); await p.mouse.up(); 
      const way = []; for (let k = 0; k < 23; k++) { await p.tick(0.1); way.push(await p.pan()); if (k === 3) {
        const lifted = await p.evaluate(async (n) => { // the icon fades by the real clock, so give a slow computer time
          const props = [...document.querySelectorAll('.st-prop')], icon = document.querySelectorAll('.st-link .ic')[n]; for (let i = 0; i < 40 && getComputedStyle(icon).opacity !== '0'; i++) await new Promise((go) => setTimeout(go, 50));
          return { alone: props.every((q, i) => q.hidden === (i !== n)), clear: [...props[n].querySelectorAll('svg')].reduce((sum, q) => sum + +q.style.opacity, 0), icon: getComputedStyle(icon).opacity };
        }, n);
        ok(word + ' lifts its picture off the button', lifted.alone && lifted.clear > 0.9 && lifted.icon === '0', JSON.stringify(lifted));
      } }
      if (n !== 2) ok(word + ' drives over the blueprint and off it', way.every((x, k) => !k || x >= way[k - 1]) && way[9] > 1200 && way[14] < 1500 && way[22] > 2400, way.join(' '));
      ok(word + ' is written on the blueprint', (await p.locator('.st-cap').textContent()) === word);
      for (let k = 0; k < 30 && !asked.length; k++) await p.waitForTimeout(100);
      ok(word + ' opens its page', asked[0]?.endsWith(to), `${asked[0]} after ${Date.now() - from} ms`);
      if (n === 1) { await p.evaluate(() => dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))); await p.tick(3); ok('the back button brings everything back', await p.evaluate(() => !document.querySelector('.is-leaving') && !document.querySelector('.stage').style.getPropertyValue('--pan') && /^Eight parts/.test(document.querySelector('.st-cap').textContent) && [...document.querySelectorAll('.st-prop')].every((q) => q.hidden) && !document.querySelector('.is-gone') && [...document.querySelectorAll('.st-link')].every((a) => getComputedStyle(a).visibility === 'visible'))); }
      if (n === 2) { await p.waitForTimeout(100); await p.tick(1); ok('a resume that downloads leaves the page as it was', await p.evaluate(() => !document.querySelector('.is-leaving') && !document.querySelector('.is-gone'))); }
      ok(word + ' no errors', !p.errors.length, p.errors.join('; '));
    }),
    (async () => {
      const p = await open({ width: 1280, height: 800 }), asked = []; await p.route('**/work/', (r) => { asked.push(Date.now()); return r.fulfill({ status: 204 }); });
      await p.to(0); const from = Date.now(); await p.mouse.down(); await p.mouse.up(); await p.tick(0.4); await p.mouse.move(900, 300); await p.mouse.down(); await p.mouse.up(); await p.waitForTimeout(300);
      ok('a second click anywhere does not wait', asked.length > 0 && asked[0] - from < 700, `${asked[0] - from} ms`);
    })(),
    (async () => {
      const q = await open({ width: 1280, height: 800 }, { reducedMotion: 'reduce' });
      await drag(q); await q.mouse.up();
      await q.to(3); await q.mouse.down(); await q.mouse.up(); await q.waitForURL('**/about/', { timeout: 5000 }).catch(() => {}); ok('with reduced motion a click opens the page right away', q.url().endsWith('/about/'), q.url());
    })(),
  ]);
  await b.close(); console.log(bad ? `${bad} failed` : 'all good'); process.exitCode = bad ? 1 : 0;
})();
