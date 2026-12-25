// Bin Shot in a real browser (Chromium, Playwright): the paper this phone threw is gone once its throw has played. It
// used to stay on the canvas, hanging in the air by the bin, for the whole wait before the computer's throw (December
// 2026, Jared): only a real swipe shows it, since the view keeps its own note of a throw made here.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
let chromium = null;
try { ({ chromium } = require('playwright')); } catch (e) { /* below */ }
const MIME = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
function serve() {
  const srv = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p === '/') p = '/index.html';
    const f = path.join(ROOT, p);
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' });
    fs.createReadStream(f).pipe(res);
  });
  return new Promise(ok => srv.listen(0, '127.0.0.1', () => ok(srv)));
}

test('Bin Shot: no paper hangs by the bin while the computer lines up its throw', { skip: !chromium && !process.env.CI && 'Playwright is not installed (npm i --no-save playwright && npx playwright install chromium)' }, async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 760 } });
    await ctx.route('**/src/env.js', r => r.fulfill({ contentType: 'application/javascript', body: 'window.TTC_ENV={};' }));
    await ctx.route(/gstatic|firebase|cdnjs|googleapis|recaptcha/, r => r.abort());
    await ctx.addInitScript(() => { try { localStorage.setItem('tiger-tac-toe.v4.onboard', JSON.stringify({ done: true, quiet: true, n: 9, speed: true })); } catch (e) { /* (none) */ } });
    const p = await ctx.newPage(), errors = [];
    p.on('pageerror', e => errors.push(String(e.message)));
    await p.goto(`http://127.0.0.1:${srv.address().port}/`, { waitUntil: 'load' });
    await p.waitForSelector('[data-act="cpu-go"]', { timeout: 20000 });
    await p.evaluate(async () => {                         // (a practice square; every place the canvas is moved to, frame by frame)
      const { startPractice } = await import('/src/core/match.js'), st = window.state;
      startPractice(st, Math.random, 'toss', 'You'); st.screen = 'mini'; st.zoom = 4; window.render();
      window.waits = []; let frame = [];
      const was = CanvasRenderingContext2D.prototype.translate;
      CanvasRenderingContext2D.prototype.translate = function (x, y) { if (this.canvas.className === 'tscv') frame.push([Math.round(x), Math.round(y)]); return was.call(this, x, y); };
      const step = () => { if (st.turn === 'O' && st.screen === 'mini' && !st.flash) window.waits.push(frame); frame = []; requestAnimationFrame(step); };
      requestAnimationFrame(step);
    });
    await p.waitForSelector('.tsfield.live', { timeout: 10000 });
    await p.waitForTimeout(600);
    const b = await p.locator('.tsfield.live').boundingBox(), x = b.x + b.width / 2, y = b.y + b.height * 0.85;
    await p.mouse.move(x, y); await p.mouse.down();
    for (let i = 1; i <= 6; i++) { await p.mouse.move(x + i, y - i * 20); await p.waitForTimeout(12); }
    await p.mouse.up();
    await p.waitForFunction(() => window.state.squares[4].mini.n.X === 1, null, { timeout: 4000 });
    await p.waitForFunction(() => window.state.squares[4].mini.n.O === 1, null, { timeout: 15000 });
    const { waits, inBin } = await p.evaluate(() => ({ waits: window.waits, inBin: window.state.squares[4].mini.in.X }));
    assert.ok(waits.length > 10, `the wait was seen (${waits.length} frames)`);
    // Each frame moves the canvas twice for the fan, and once for each paper already in the bin; anything more is a paper in the air.
    const hanging = waits.slice(2).filter(f => f.length > 2 + inBin);
    assert.equal(hanging.length, 0, `a paper hung on ${hanging.length} of ${waits.length} frames: ${JSON.stringify(hanging[0])}`);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); srv.close(); }
});
