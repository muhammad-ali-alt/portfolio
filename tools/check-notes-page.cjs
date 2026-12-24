// Uses the Notebook, every note and the Toolbox like a person would, and prints ok or FAIL. Build first and serve dist on port 4321.
const { chromium } = require('playwright'), fs = require('fs'), U = 'http://localhost:4321', say = (n, ok, x = '') => { console.log(ok ? 'ok  ' : 'FAIL', n, x); if (!ok) process.exitCode = 1; };
const NOTES = fs.readdirSync('src/content/notebook').map((f) => ({ url: `/notebook/${f.slice(0, -3)}/`, src: fs.readFileSync('src/content/notebook/' + f, 'utf8') })).filter((n) => !/^draft: true/m.test(n.src));
(async () => {
  const b = await chromium.launch();
  const open = async (path) => {
    const p = await b.newPage({ viewport: { width: 1440, height: 900 } }), er = [];
    p.on('pageerror', (x) => er.push(String(x))); p.on('console', (x) => x.type() === 'error' && er.push(x.text()));
    await p.goto(U + path); p.words = () => p.evaluate(() => document.querySelector('main').innerText);
    p.done = async () => {
      for (const i of await p.$$('main img')) { await i.scrollIntoViewIfNeeded(); await i.evaluate((e) => e.decode()); }
      for (const width of [1920, 1440, 1100, 820, 390, 360]) { await p.setViewportSize({ width, height: 800 }); const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (over > 0) say(`${path} ${width} wide`, false, `sticks out ${over} px`); }
      const links = await p.$$eval('main a', (a) => [...new Set(a.map((e) => e.href.split('#')[0]).filter((h) => h.startsWith(location.origin)))]), dead = (await Promise.all(links.map(async (u) => [(await p.request.get(u)).ok(), u]))).filter(([ok]) => !ok);
      say(path + ' links open, fits every width, no errors', !dead.length && !er.length, [...dead.map((d) => d[1]), ...er].join(' | ')); say(path + ' no placeholder text', !(await p.words()).includes('PLACEHOLDER')); await p.close();
    };
    return p;
  };
  await Promise.all([
    async () => {
      const p = await open('/notebook/'), rows = () => p.$$eval('#nb-log li', (l) => l.filter((e) => e.offsetHeight).length);
      say('every note has a row', await rows() === NOTES.length); say('pictures show', await p.locator('#nb-log img').count() === NOTES.filter((n) => /^cover:/m.test(n.src)).length);
      // the search only shows itself from 8 notes on, but it has to work by then
      await p.evaluate(() => document.querySelectorAll('.tools, .count').forEach((e) => { e.hidden = false; }));
      await p.fill('#nb-q', 'friction'); say('search finds one note', await rows() === 1); await p.fill('#nb-q', 'zzzz'); say('and says so when there is none', await rows() === 0 && await p.isVisible('#nb-empty')); await p.fill('#nb-q', '');
      await p.selectOption('#nb-proj', 'enes100-otv'); say('project filter', await rows() === 2); await p.selectOption('#nb-proj', ''); await p.selectOption('#nb-sort', 'old'); say('oldest first', (await p.textContent('#nb-log li b')).startsWith('Five prints')); await p.done();
    },
    async () => { const p = await open('/toolbox/'), names = JSON.parse(fs.readFileSync('src/data/skills.json', 'utf8')).groups.flatMap((g) => g.items.map((i) => i.name)), w = await p.words(); say('every tool is listed once', names.every((n) => w.includes(n)) && await p.$$eval('.shown li, .rest li', (l) => l.length) === names.length); await p.done(); },
    ...NOTES.map(({ url, src }) => async () => {
      const p = await open(url), w = await p.words();
      // a bold line of its own once vanished, and dollar amounts once turned into math
      const bold = [...src.matchAll(/^\*\*([^*]+)\*\*\s*$/gm)].map((m) => m[1]), money = src.match(/\$[\d.]+\d/g) ?? []; if (bold.length + money.length) say(url + ' says ' + [...bold, ...money].join(', '), [...bold, ...money].every((t) => w.includes(t)));
      if (/^figures: \[\w/m.test(src)) { await p.waitForTimeout(1500); const last = p.locator('.isx-seg button').last(), before = await p.innerHTML('.isx svg'); await last.click(); await p.waitForTimeout(600); say(url + ' the drawing moves', await last.getAttribute('aria-checked') === 'true' && before !== await p.innerHTML('.isx svg')); }
      await p.done();
    }),
  ].map((f) => f()));
  await b.close();
})().catch((e) => { console.log('FATAL', String(e).slice(0, 400)); process.exit(1); });
