#!/usr/bin/env node
'use strict';
// The result card as PNGs, for a look before a change ships: the page's own ui/sharecard.js drawn in Chromium with the page's
// fonts and palette, for a win, a loss, a draw and a shared phone's result, each at full size (1080) and as a chat would
// show it small (240 px). Run: node scripts/share-card-shots.js [out dir] (default _shots/card).
const path = require('path'), fs = require('fs'), http = require('http');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..'), OUT = path.resolve(process.argv[2] || path.join(ROOT, '_shots/card'));
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
const srv = http.createServer((req, res) => { let p = decodeURIComponent(new URL(req.url, 'http://x').pathname); if (p === '/') p = '/index.html'; const f = path.join(ROOT, p); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res); });
const CASES = {
  win: { owners: 'XOXOX.O.X', winner: 'X', line: [0, 4, 8], me: 'X', names: { X: 'Jared', O: 'Sam' } },
  loss: { owners: 'XOXOX.O.X', winner: 'X', line: [0, 4, 8], me: 'O', names: { X: 'Sam', O: 'Jared' } },
  'win-cpu': { owners: 'OOOXX.X..', winner: 'O', line: [0, 1, 2], cpu: 'X', names: { X: 'Computer', O: 'You' } },
  'loss-long': { owners: 'OX.XO.X.O', winner: 'O', line: [0, 4, 8], me: 'X', names: { X: 'Bartholomew_Long', O: 'Maximilian_99' } },
  draw: { owners: 'XOXXOOOXX', winner: 'draw', line: [], me: 'X', names: { X: 'Jared', O: 'Sam' } },
  named: { owners: 'XXXO.O...', winner: 'X', line: [0, 1, 2], names: { X: 'Ann', O: 'Bo' } },
};
srv.listen(0, '127.0.0.1', async () => {
  const url = `http://127.0.0.1:${srv.address().port}/`;
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch(), p = await (await b.newContext({ viewport: { width: 390, height: 800 } })).newPage();
  p.on('pageerror', e => console.log('pageerror', e.message));
  await p.goto(url); await p.waitForSelector('#app main', { timeout: 20000 });
  for (const [name, c] of Object.entries(CASES)) {
    const r = await p.evaluate(async c => {
      const S = await import('/src/ui/sharecard.js');
      const st = { winner: c.winner, winLine: c.line, squares: c.owners.split('').map(o => ({ owner: o === 'X' || o === 'O' ? o : null })), counts: {}, setup: { names: c.names },
        online: c.me ? { kind: 'mm', me: c.me } : null, cpu: c.cpu || null };
      const d = S.cardData(st), cv = await S.renderCard(d);
      const sm = document.createElement('canvas'); sm.width = sm.height = 240; sm.getContext('2d').drawImage(cv, 0, 0, 240, 240);
      return { big: cv.toDataURL('image/png'), small: sm.toDataURL('image/png'), text: d.text };
    }, c);
    fs.writeFileSync(path.join(OUT, `${name}.png`), Buffer.from(r.big.split(',')[1], 'base64'));
    fs.writeFileSync(path.join(OUT, `${name}-240.png`), Buffer.from(r.small.split(',')[1], 'base64'));
    console.log(`${name}: ${r.text}`);
  }
  await b.close(); srv.close();
});
