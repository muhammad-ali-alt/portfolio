// Builds the portfolio PDF from portfolio.html (run prep.py first for the images).
//   python3 tools/portfolio-pdf/prep.py && node tools/portfolio-pdf/build.cjs [out.pdf]
// Default output: public/files/muhammad-ali-portfolio.pdf
// PREVIEW=<dir> also saves a PNG of each page for checking.
const { chromium } = require('playwright');
const path = require('path');
const out = process.argv[2] || path.join(__dirname, '../../public/files/muhammad-ali-portfolio.pdf');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  await p.goto('file://' + path.join(__dirname, 'portfolio.html'), { waitUntil: 'networkidle' });
  await p.evaluate(() => document.fonts.ready);
  const over = await p.evaluate(() => [...document.querySelectorAll('.page')].map((s, i) => [i + 1, s.scrollHeight - s.clientHeight]).filter(([, d]) => d > 1));
  if (over.length) console.log('WARNING content overflows page(s):', JSON.stringify(over));
  await p.pdf({ path: out, preferCSSPageSize: true, printBackground: true });
  if (process.env.PREVIEW) {
    const pages = await p.$$('.page');
    for (let i = 0; i < pages.length; i++) await pages[i].screenshot({ path: path.join(process.env.PREVIEW, `page-${i + 1}.png`) });
  }
  await b.close();
  console.log('wrote', out);
})();
