// Bingo's warning in a real browser (Chromium, Playwright): a practice square with a set draw, one number on the other
// card alone. The first tap calls nothing and says so on one whole line, nothing moving; a fast double tap is not a yes;
// a second tap calls it; with the warning up, another ball is called as ever.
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

test('Bingo: a number only on the other card warns on the first tap and is called on the second; another ball drops the warning', { skip: !chromium && !process.env.CI && 'Playwright is not installed (npm i --no-save playwright && npx playwright install chromium)' }, async () => {
  const srv = await serve(), base = `http://127.0.0.1:${srv.address().port}`;
  const browser = await chromium.launch();
  try {
    await Promise.all([{ width: 390, height: 844 }, { width: 360, height: 640 }, { width: 320, height: 568 }].map(async vp => {
      const ctx = await browser.newContext({ viewport: vp, hasTouch: true, isMobile: true });
      await ctx.route('**/src/env.js', r => r.fulfill({ contentType: 'application/javascript', body: 'window.TTC_ENV={};' }));
      await ctx.route(/gstatic|firebase|cdnjs|googleapis|recaptcha/, r => r.abort());
      await ctx.addInitScript(() => { try { localStorage.setItem('tiger-tac-toe.v4.onboard', JSON.stringify({ done: true, quiet: true, n: 9, speed: true })); } catch (e) { /* (none) */ } });
      const p = await ctx.newPage(), errors = [];
      p.on('pageerror', e => errors.push(String(e.message)));
      await p.goto(base + '/', { waitUntil: 'load' });
      await p.waitForSelector('[data-act="howto"]', { timeout: 20000 }); p.setDefaultTimeout(8000);
      await p.tap('[data-act="howto"]');
      await p.tap('[data-act="explain"][data-t="mastermind"]');
      await p.tap('[data-act="practice"]');
      await p.waitForSelector('.mmslot', { timeout: 10000 });
      await p.waitForFunction(() => !window.state.intro && !document.querySelector('.vsintro'), null, { timeout: 10000 }).catch(() => {});
      if (await p.$('.vsintro')) await p.tap('.vsintro');
      await p.waitForTimeout(400);
      const deal = () => p.evaluate(async () => {      // (Bingo is Admin only until released: put in a practice square of a released game)
        const { newMini } = await import('/src/core/minis.js'), m = newMini('bingo', Math.random); window.state.squares[4].mini = m; window.state.turn = 'X'; window.state.flash = null; window.state.done = null; window.state.lock = 4;
        Object.assign(m, { offer: [17, 2, 20], called: [], callBy: [], last: null, win: null });
        m.cards.X = [1, 2, 3, 4, 5, 6, 7, 8, 9]; m.cards.O = [1, 11, 12, 13, 14, 15, 16, 17, 18]; window.render();
      });
      const look = () => p.evaluate(() => { const l = document.querySelector('.g-bingo > p:last-child'), b = document.querySelector('.bgballs').getBoundingClientRect(); return { txt: l.textContent, cut: l.scrollWidth > l.clientWidth, y: b.y, h: b.height, called: window.state.squares[4].mini.called.slice() }; });
      await deal();
      await p.waitForSelector('.bgballs');                                  // (the games' views load in the background)
      const before = await look();
      await p.evaluate(() => { const q = '.bgball[aria-label^="Call 17,"]'; document.querySelector(q).click(); document.querySelector(q).click(); });   // (twice at once: one warning. Both in the page: two taps from here could come more than the double tap's 350 ms apart on a busy machine, and the test failed now and then)
      const warned = await look();
      if (process.env.SHOTS) { await p.waitForTimeout(400); await p.screenshot({ path: `${process.env.SHOTS}/bingo-${vp.width}.png` }); }
      assert.deepEqual(warned.called, [], 'nothing called yet');
      assert.equal(warned.txt, '17 is only on their card. Tap again to call');
      assert.equal(warned.cut, false, `the warning is whole at ${vp.width}`);
      assert.deepEqual([warned.y, warned.h], [before.y, before.h], 'nothing moved');
      await p.waitForTimeout(400);
      await p.tap('.bgball[aria-label^="Call 17,"]');
      assert.deepEqual((await look()).called, [17], 'the second tap calls it');
      await deal();
      await p.tap('.bgball[aria-label^="Call 17,"]'); await p.tap('.bgball[aria-label^="Call 2,"]');
      assert.deepEqual((await look()).called, [2], 'another ball is called at once');
      assert.deepEqual(errors, []);
      await ctx.close();
    }));
  } finally { await browser.close(); srv.close(); }
});
