const { chromium } = require('playwright');
(async () => { const b = await chromium.launch(); const p = await b.newPage();
  for (const [h, o] of [['apply.html','Muhammad-Ali-Resume-Mechanical.pdf'],['web.html','web.pdf']]) {
    await p.goto('file://' + process.cwd() + '/' + h); await p.pdf({ path: o, format: 'Letter', printBackground: true, preferCSSPageSize: true });
  } await b.close(); })();
