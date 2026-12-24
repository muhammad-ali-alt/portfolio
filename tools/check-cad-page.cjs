// Uses the CAD library like a person would, opens every part, and prints ok or FAIL. Build first and serve dist on port 4321.
const { chromium } = require('playwright'), fs = require('fs'), U = 'http://localhost:4321/cad/', say = (n, ok, x = '') => { console.log(ok ? 'ok  ' : 'FAIL', n, x); if (!ok) process.exitCode = 1; };
const ALL = fs.readdirSync('src/content/cad').map((f) => ({ id: f.slice(0, -3), size: (/envelope: (.*) mm/.exec(fs.readFileSync('src/content/cad/' + f, 'utf8')) ?? [, ''])[1].replace('about ', '').split(' × ').map(Number) }));
// a clock that only moves when told to, a count of what is drawn, and the words written on the blueprint
const clock = () => {
  let now = 0, id = 0, draws = 0; const q = new Map(), P = WebGL2RenderingContext.prototype, C = CanvasRenderingContext2D.prototype, write = C.fillText; window.__words = [];
  performance.now = () => now; window.requestAnimationFrame = (f) => { q.set(++id, f); return id; }; window.cancelAnimationFrame = (i) => q.delete(i);
  for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) P[k] = () => { draws++; };
  C.fillText = function (w, ...a) { window.__words.push(w); return write.call(this, w, ...a); };
  window.__draws = () => { const d = draws; draws = 0; return d; };
  window.__tick = (n) => { for (let i = 0; i < n; i++) { now += 1000 / 60; const f = [...q.values()]; q.clear(); f.forEach((g) => g(now)); } };
};
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const open = async (path, o = {}, init = clock) => {
    const c = await b.newContext({ viewport: { width: 1440, height: 800 }, ...o }), p = await c.newPage(); p.er = [];
    p.on('pageerror', (x) => p.er.push(String(x))); p.on('console', (x) => x.type() === 'error' && p.er.push(x.text()));
    if (init) await p.addInitScript(init);
    await p.goto(U + path);
    p.tick = (s) => p.evaluate((n) => __tick(n), Math.round(s * 60)); p.drew = () => p.evaluate(() => __draws());
    p.flat = () => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
    p.done = async () => { say(path + ' no errors', !p.er.length, p.er.join(' | ')); await c.close(); };
    return p;
  };
  const live = (p) => p.waitForSelector('.part.is-live', { timeout: 45000 }), down = (p) => p.evaluate(() => document.querySelector('.part').classList.contains('is-down'));
  const swipe = async (p, dx, dy) => { await p.mouse.move(900, 350); await p.mouse.down(); await p.mouse.move(900 + dx, 350 + dy, { steps: 6 }); await p.mouse.up(); };
  const part = async ({ id, size }) => {
    const p = await open(id + '/'); await live(p); await p.tick(0.5); const early = await down(p); await p.tick(3);
    say(id + ' falls and stands still', !early && await down(p));
    // what the drawing says has to be the size in the content file
    const words = await p.evaluate(() => __words.filter((w) => / mm$/.test(w)).map(parseFloat));
    say(id + ' drawing matches its size', words.length === 2 && words.every((n) => size.some((s) => Math.abs(s - n) < 0.6)), words.join(' and ') + ' of ' + size.join(' × '));
    await p.drew(); await p.tick(1); say(id + ' draws nothing while still', await p.drew() === 0); await p.done();
  };
  const jobs = [
    async () => {
      const p = await open('', {}, null);
      for (const i of await p.$$('main img')) { await i.scrollIntoViewIfNeeded(); await i.evaluate((e) => e.decode()); }
      say('library: every part has a tile and a picture', await p.evaluate(() => [...document.querySelectorAll('.tile img')].filter((i) => i.naturalWidth > 100).length) === ALL.length);
      say('library: every link opens', (await Promise.all((await p.$$eval('.tile', (a) => a.map((e) => e.href))).map((u) => p.request.get(u)))).every((r) => r.ok()));
      say('library: both CAD credits are there', await p.evaluate(() => /Sierra Stamper/.test(document.body.innerText) && /CADelics/.test(document.body.innerText)));
      say('library: no placeholder text', !(await p.evaluate(() => document.body.innerText)).includes('PLACEHOLDER'));
      for (const width of [1920, 1440, 1100, 820, 390, 360]) { await p.setViewportSize({ width, height: 800 }); say(`library: ${width} wide, nothing sticks out`, await p.flat() && await p.evaluate(() => [...document.querySelectorAll('.group, .group h2, .tile')].every((e) => e.scrollWidth <= e.clientWidth + 1))); }
      await p.done();
    },
    async () => {
      const p = await open('base/'); await live(p); await p.tick(4); await p.drew();
      await swipe(p, 200, 0); await p.tick(0.1); say('a drag turns it', await p.drew() > 0); await p.tick(1); await p.drew(); await p.tick(1); say('and it stays there', await p.drew() === 0);
      await swipe(p, 0, 300); await swipe(p, 0, -300);
      await p.click('.pt-zoom'); await p.tick(0.2); say('zoom moves', await p.drew() > 0 && await p.textContent('.pt-zoom') === 'Zoom out'); await p.tick(3); await p.drew(); await p.tick(1); say('zoom settles', await p.drew() === 0);
      await p.click('.pt-zoom'); say('zoom goes back', await p.textContent('.pt-zoom') === 'Zoom in');
      await p.focus('canvas'); await p.tick(3); await p.drew(); await p.keyboard.press('ArrowLeft'); await p.tick(0.1); say('arrow keys turn it', await p.drew() > 0);
      await p.setViewportSize({ width: 900, height: 700 }); await p.waitForTimeout(100); await p.tick(0.5); say('resize, nothing sticks out', await p.flat() && await down(p)); await p.done();
    },
    async () => { const p = await open('gripper/', { reducedMotion: 'reduce', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }, null); await p.waitForSelector('.part.is-live.is-down', { timeout: 45000 }); say('phone and reduced motion: already standing', await p.flat()); await p.done(); },
    async () => { const p = await open('wrist-module/', {}, null); await p.waitForSelector('.part.is-down', { timeout: 45000 }); say('real time: it lands', true); await p.done(); },
    async () => {
      const p = await open('otv-assembly/', {}, () => { HTMLCanvasElement.prototype.getContext = ((o) => function (t, ...a) { return /webgl/.test(t) ? null : o.call(this, t, ...a); })(HTMLCanvasElement.prototype.getContext); });
      await p.waitForSelector('.part.is-still', { timeout: 30000 }); await p.locator('.pt-still').scrollIntoViewIfNeeded(); await p.waitForFunction(() => document.querySelector('.pt-still').naturalWidth > 0, null, { timeout: 10000 });
      say('no 3D: the picture and the credit show', await p.evaluate(() => document.querySelector('.pt-still').offsetHeight > 100 && /CAD by Sierra Stamper/.test(document.body.innerText))); await p.context().close();
    },
    ...ALL.map((x) => () => part(x)),
  ];
  await Promise.all(Array.from({ length: 4 }, async () => { while (jobs.length) await jobs.shift()(); }));
  await b.close();
})().catch((e) => { console.log('FATAL', String(e).slice(0, 400)); process.exit(1); });
