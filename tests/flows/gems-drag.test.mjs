// Gem Swap under a real finger (Chromium, Playwright, touch): the gem moves with it and its neighbour the other way; past
// a good part of a cell the swap is made and slides on from there with no jump back, its burst straight after; let go
// short, or a swap that makes no line, both gems are home again and nothing is played.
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

test('Gem Swap: the gems follow the finger, a swap slides on from there, a short drag or a swap with no line goes home', { skip: !chromium && !process.env.CI && 'Playwright is not installed (npm i --no-save playwright && npx playwright install chromium)' }, async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true });
    await ctx.route('**/src/env.js', r => r.fulfill({ contentType: 'application/javascript', body: 'window.TTC_ENV={};' }));
    await ctx.route(/gstatic|firebase|cdnjs|googleapis|recaptcha/, r => r.abort());
    await ctx.addInitScript(() => { try { localStorage.setItem('tiger-tac-toe.v4.onboard', JSON.stringify({ done: true, quiet: true, n: 9, speed: true })); } catch (e) { /* (none) */ } });
    const p = await ctx.newPage(), errors = [];
    p.on('pageerror', e => errors.push(String(e.message)));
    await p.goto(`http://127.0.0.1:${srv.address().port}/`, { waitUntil: 'load' });
    await p.waitForSelector('[data-act="howto"]', { timeout: 20000 }); p.setDefaultTimeout(8000);
    await p.tap('[data-act="howto"]'); await p.tap('[data-act="explain"][data-t="mastermind"]'); await p.tap('[data-act="practice"]');
    await p.waitForSelector('.mmslot', { timeout: 10000 });
    await p.waitForFunction(() => !window.state.intro && !document.querySelector('.vsintro'), null, { timeout: 10000 }).catch(() => {});
    await p.waitForTimeout(400);
    const at = await p.evaluate(async () => {                          // (Admin only until released: put in a practice square of a released game)
      const { newMini } = await import('/src/core/minis.js'), { makeRng } = await import('/src/core/random.js'), R = await import('/src/games/gems/rules.js');
      Object.assign(window.state, { turn: 'X', flash: null, done: null, lock: 4 }); window.state.squares[4].mini = newMini('gems', makeRng('gg4')); window.render();
      for (let k = 0; k < 100 && !document.querySelector('.gsgrid.live'); k++) await new Promise(ok => setTimeout(ok, 50));
      const m = window.state.squares[4].mini, g = R.gemsArr(m.b), n = m.n, yes = R.gemsMoves(g, n).find(q => q[1] - q[0] === 1);
      let no = null; for (let i = 0; i < n * n - 1 && !no; i++) if (i % n < n - 1 && !R.gemsValid(g, n, i, i + 1)) no = [i, i + 1];
      const mid = i => { const r = document.querySelector(`.gsgrid [data-i="${i}"]`).getBoundingClientRect(); return { i, x: r.x + r.width / 2, y: r.y + r.height / 2, u: r.width }; };
      return { yes: yes.map(mid), no: no.map(mid) };
    });
    const cdp = await ctx.newCDPSession(p), touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: x == null ? [] : [{ x, y }] });
    const off = q => p.evaluate(({ i, x, u }) => { const e = document.querySelector(`.gsgrid [data-i="${i}"]`); if (!e) return null; const r = e.getBoundingClientRect(); return (r.x + r.width / 2 - x) / u; }, q);
    const near = (v, w, why) => assert.ok(v != null && Math.abs(v - w) < 0.04, `${why}: ${v}`);
    const moves = () => p.evaluate(() => [window.state.squares[4].mini.pts.X, !!window.state.flash]);
    const drag = async (q, part) => { await touch('touchStart', q[0].x, q[0].y); for (let k = 1; k <= 5; k++) await touch('touchMove', q[0].x + q[0].u * part * k / 5, q[0].y); };
    // with the finger, then let go short (slowly: no flick): home, nothing played
    await drag(at.yes, 0.3); near(await off(at.yes[0]), 0.3, 'the gem under the finger'); near(await off(at.yes[1]), -0.3, 'its neighbour the other way');
    await p.waitForTimeout(260); await touch('touchEnd'); await p.waitForTimeout(300); near(await off(at.yes[0]), 0, 'home'); near(await off(at.yes[1]), 0, 'home');
    assert.deepEqual(await moves(), [0, false]); assert.equal(await p.$('.gsc.pick'), null, 'the end of a drag is no tap');
    // no line: a lean and home
    await drag(at.no, 0.5); await touch('touchEnd'); await p.waitForTimeout(400); near(await off(at.no[0]), 0, 'home'); assert.deepEqual(await moves(), [0, false]);
    // a swap: from where the finger had it on to its place, never back; then the burst, the points in
    await p.evaluate(({ i }) => { const el = document.querySelector(`.gsgrid [data-i="${i}"]`), x0 = el.getBoundingClientRect().x; window.__way = []; const step = () => { if (el.isConnected) { window.__way.push(el.getBoundingClientRect().x - x0); requestAnimationFrame(step); } }; step(); }, at.yes[0]);
    await drag(at.yes, 0.5); await touch('touchEnd'); await p.waitForFunction(() => !!window.state.flash);
    const way = await p.evaluate(() => window.__way); assert.ok(way.length > 4); assert.ok(way.every((v, k) => !k || v >= way[k - 1] - 1), `never back: ${way.map(v => v.toFixed(0))}`); assert.ok(way[way.length - 1] > at.yes[0].u * 0.9, 'in its place before the board is drawn anew');
    assert.ok((await moves())[0] >= 3); assert.equal(await p.$('.gsc.swap'), null, 'the swap is not played twice'); assert.ok(await p.$('.gsc.pop'));
    assert.deepEqual(errors, []);
  } finally { await browser.close(); srv.close(); }
});
