// Touch gestures through the real page on a short phone. Keep the centre square deterministic
// so a drag lands exactly on Shape Split's 20/80 boundary. No account or server needed.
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

test('Shape Split: cancel a drag, redraw or confirm a cut; Split It: a misclick is let go, a hold cut short is a try', { skip: !chromium && !process.env.CI && 'Playwright is not installed (npm i --no-save playwright && npx playwright install chromium)' }, async () => {
  const browser = await chromium.launch(), srv = await serve();
  try {
    const ctx = await browser.newContext({ viewport: { width: 360, height: 640 }, isMobile: true, hasTouch: true });
    await ctx.route('**/src/env.js', r => r.fulfill({ contentType: 'application/javascript', body: 'window.TTC_ENV={};' }));
    await ctx.route(/gstatic|firebase|cdnjs|googleapis|recaptcha/, r => r.abort());
    await ctx.addInitScript(() => localStorage.setItem('tiger-tac-toe.v4.onboard', JSON.stringify({ done: true, quiet: true, n: 9, speed: true })));
    const p = await ctx.newPage(), errors = [];
    p.on('pageerror', e => errors.push(e.message));
    await p.goto(`http://127.0.0.1:${srv.address().port}/`);
    await p.waitForSelector('[data-act="howto"]');
    const open = async (type, selector) => {
      await p.evaluate(t => {
        Object.assign(state, newMatch(makeRng('gesture-check'), { games: [t] }), { turn: 'X', screen: 'mini', zoom: 4, cpu: null });
        if (t === 'split') state.squares[4].mini.seed = 361571966; // 20% along [5, 61.4] to [95, 62.8]
        render();
      }, type);
      await p.waitForSelector(selector);
      await p.evaluate(() => document.fonts.ready);
      return p.locator(selector).boundingBox();
    };
    const moves = () => p.evaluate(() => [state.moves, state.squares[4].mini.n.X]);
    const cdp = await ctx.newCDPSession(p);
    const touch = (type, point) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: point ? [point] : [] });
    const pad = await open('split', '.spsvg.live');
    async function cut(x1, y1, x2, y2) {
      const point = k => ({ x: pad.x + pad.width * (x1 + k * (x2 - x1)) / 100, y: pad.y + pad.height * (y1 + k * (y2 - y1)) / 100 });
      await touch('touchStart', point(0));
      for (let i = 1; i <= 8; i++) { await p.waitForTimeout(20); await touch('touchMove', point(i / 8)); }
      await p.waitForTimeout(100); // stop the finger before lifting so Chromium doesn't suppress the next tap as a fling
      await touch('touchEnd');
    }
    await cut(10, 45, 85, -5);
    assert.deepEqual(await moves(), [0, 0], 'released outside the mat');
    assert.equal(await p.locator('.spconfirm').count(), 0);
    await cut(5, 61.4, 95, 62.8);
    await p.waitForSelector('.spconfirm');
    assert.deepEqual(await moves(), [0, 0], '20/80 waits for confirmation');
    for (const button of await p.locator('.spconfirm button').all()) {
      const b = await button.boundingBox();
      assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.width <= 360 && b.y + b.height <= 640 && b.height >= 44);
    }
    await p.waitForTimeout(500);
    await p.tap('[data-act="split-redraw"]');
    await p.waitForSelector('.spsvg.live');
    assert.deepEqual(await moves(), [0, 0], 'redraw costs no move');
    await cut(95, 62.8, 5, 61.4);
    await p.waitForTimeout(500);
    await p.tap('[data-act="split-accept"]');
    await p.waitForFunction(() => state.moves === 1);
    assert.equal(await p.evaluate(() => state.squares[4].mini.last.pct), 80, 'the original cut in reverse');
    await p.waitForFunction(() => !state.flash);
    assert.deepEqual(await moves(), [1, 1]);

    const button = await open('pint', '.pntbtn');
    const at = { x: button.x + button.width / 2, y: button.y + button.height / 2 };
    await touch('touchStart', at);
    await p.waitForSelector('.pntbtn.held');
    await touch('touchMove', { x: at.x, y: 10 });                   // a quick swipe across: a misclick, no try
    await touch('touchEnd');
    await p.waitForTimeout(200);
    assert.equal(await p.evaluate(() => state.moves), 0, 'an obvious misclick (a quick swipe) is no try');
    assert.equal(await p.evaluate(() => !!document.querySelector('.pntbtn.held')), false, 'the glass is full again');
    await touch('touchStart', at);
    await p.waitForSelector('.pntbtn.held');
    await p.waitForTimeout(650);                                   // the drink has really started
    await touch('touchMove', { x: at.x, y: 10 });
    await touch('touchMove', at);
    await touch('touchEnd');
    await p.waitForFunction(() => state.moves === 1);
    assert.deepEqual(await moves(), [1, 1], 'leaving the game ends the hold as a try (no free retry), even if the finger comes back');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); srv.close(); }
});
