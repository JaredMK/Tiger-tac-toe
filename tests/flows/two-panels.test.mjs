// Two panels in a real browser (Chromium, Playwright; ui/duo.js): the board and the open square side by side wherever the
// window has the room (an unfolded phone both ways up, an iPad both ways up), one screen at a time on a phone; a square
// changed from the board; a move's result on the board only once the move has played; an attempt under way never ended by
// a tap on the board, and still going as the window folds and unfolds. Run by npm run test:flows.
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
async function boardPage(browser, base, w, h) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true });
  await ctx.route('**/src/env.js', r => r.fulfill({ contentType: 'application/javascript', body: 'window.TTC_ENV={};' }));
  await ctx.route(/gstatic|firebase|cdnjs|googleapis|recaptcha/, r => r.abort());
  await ctx.addInitScript(() => { try { localStorage.setItem('tiger-tac-toe.v4.onboard', JSON.stringify({ done: true, quiet: true, n: 9, speed: true, seen: {} })); } catch (e) { /* (none) */ } });
  const p = await ctx.newPage(), errors = [];
  p.on('pageerror', e => errors.push(String(e.message)));
  await p.goto(base + '/', { waitUntil: 'load' });
  await p.waitForSelector('[data-act="cpu-go"]', { timeout: 20000 });
  await p.tap('[data-act="cpu-go"]'); await p.tap('[data-act="cside"][data-side="X"]'); await p.tap('[data-act="start"]');
  await p.waitForFunction(() => window.state.screen === 'board' && !document.querySelector('.vsintro'), null, { timeout: 15000 });
  // This test injects every game, including admin-only views absent from the opening deal.
  await p.evaluate(async () => { await (await import('/src/ui/views.js')).loadViews(window.TYPES); await document.fonts.ready; });
  return { ctx, p, errors };
}

const skip = !chromium && !process.env.CI && 'Playwright is not installed';
// The boxes of the two halves, as they stand.
const boxes = p => p.evaluate(() => {
  const r = s => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom }; };
  return { board: r('#app > main:not(.zstay) .board'), mini: r('#app .gwrap'), rest: r('#app .duorest'), w: innerWidth, h: innerHeight, scroll: document.scrollingElement.scrollHeight > innerHeight + 1 || document.documentElement.scrollWidth > innerWidth + 1, screen: window.state.screen };
});
// You are X, to move; the squares the test's own games.
const lay = (p, types) => p.evaluate(types => {
  const s = window.state;
  s.cpu = 'O'; s.turn = 'X'; s.setup.human = 'X'; s.screen = 'board'; s.zoom = null; s.flash = s.done = s.spot = null; s.lock = null;
  types.forEach((t, i) => { s.squares[i].owner = null; s.squares[i].mini = window.newMini(t, window.makeRng('duo' + i)); });
  window.render();
}, types);
const NINE = ['ttt', 'dash', 'c4', 'hilo', 'coins', 'hangman', 'bs', 'snakes', 'pig'];
const square = i => `.board > .sq:nth-child(${i + 1})`;

test('both panels where there is room, one screen on a phone', { skip }, async () => {
  const srv = await serve(), base = `http://127.0.0.1:${srv.address().port}`, browser = await chromium.launch();
  try {
    await Promise.all([[951, 585], [669, 867], [1180, 820], [820, 1180], [1366, 1024], [390, 844], [466, 678]].map(async ([w, h]) => {
      const { ctx, p, errors } = await boardPage(browser, base, w, h), at = `${w}x${h}`, two = w > 600;
      await lay(p, NINE);
      let b = await boxes(p);
      assert.equal(!!b.rest, two, at + ': an empty half beside the board, or none');
      await p.evaluate(() => { window.tapLog = []; for (const t of ['touchstart', 'touchend', 'touchcancel', 'contextmenu', 'click']) document.addEventListener(t, e => window.tapLog.push(`${Math.round(performance.now())} ${t} ${e.target.className || e.target.tagName}`), true); });
      await p.tap(square(2)); await p.waitForTimeout(500);
      // One tap, never a second: a busy machine may show it late (28 December 2026: it failed once on GitHub, in a release,
      // and never again in 600 tries there), but a tap that is lost fails, and says what the page saw of it.
      await p.waitForSelector('#app .gwrap', { timeout: 5000 }).catch(() => {});
      b = await boxes(p);
      assert.ok(b.mini, at + ': the square is open ' + (b.mini ? '' : JSON.stringify(await p.evaluate(() => { const s = window.state; return { saw: window.tapLog, now: Math.round(performance.now()), screen: s.screen, zoom: s.zoom, turn: s.turn, lock: s.lock, flash: !!s.flash }; }))));
      assert.equal(!!b.board, two, at + ': the board beside it, or gone');
      assert.equal(b.scroll, false, at + ': nothing scrolls');
      if (two) {
        assert.ok(b.board.r <= w / 2 + 1 && b.board.l >= 0 && b.board.b <= h, at + ': the board in the left half ' + JSON.stringify(b.board));
        assert.ok(b.mini.l >= w / 2 - 1 && b.mini.r <= w && b.mini.b <= h, at + ': the game in the right half ' + JSON.stringify(b.mini));
        await p.tap(square(3)); await p.waitForTimeout(100);
        assert.equal(await p.evaluate(() => window.state.zoom), 3, at + ': another square, straight from the board');
      }
      assert.deepEqual(errors, [], at);
      await ctx.close();
    }));
  } finally { await browser.close(); srv.close(); }
});

test('a move plays in the square before the board shows what it did; then the computer plays, both still in view', { skip }, async () => {
  const srv = await serve(), base = `http://127.0.0.1:${srv.address().port}`, browser = await chromium.launch();
  try {
    const { ctx, p, errors } = await boardPage(browser, base, 1180, 820);
    await lay(p, NINE);
    await p.evaluate(() => { const c = window.state.squares[0].mini.cells; c[0] = c[1] = 'X'; c[3] = c[4] = 'O'; window.render(); });
    await p.tap(square(0)); await p.waitForTimeout(400);
    const seen = await p.evaluate(async () => {
      document.querySelectorAll('.g-ttt .cell')[2].click();
      const out = { during: [], gone: 0 }, end = performance.now() + 9000;
      let back = false;
      while (performance.now() < end) {
        await new Promise(r => requestAnimationFrame(r));
        const s = window.state, won = !!document.querySelector('.board > .sq:nth-child(1).own-X');
        if (!document.querySelector('.board')) out.gone++;
        if (s.flash && s.flash.by === 'X') out.during.push(won);
        if (won) out.after = true;
        if (s.turn === 'O') back = true;
        if (back && s.turn === 'X' && !s.flash && !s.done && s.screen === 'board') { out.round = true; break; }
      }
      return out;
    });
    assert.ok(seen.during.length > 5 && !seen.during.some(Boolean), 'the claim is not on the board while the move plays');
    assert.ok(seen.after, 'then it is');
    assert.ok(seen.round, 'the computer has moved and the turn is back');
    assert.equal(seen.gone, 0, 'the board never left the screen');
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally { await browser.close(); srv.close(); }
});

test('a run under way: a tap on the board leaves it alone, and it goes on as the phone folds and unfolds', { skip }, async () => {
  const srv = await serve(), base = `http://127.0.0.1:${srv.address().port}`, browser = await chromium.launch();
  try {
    const { ctx, p, errors } = await boardPage(browser, base, 951, 585);
    await lay(p, NINE);
    const run = () => p.evaluate(async () => { const { attemptIn } = await import('/src/ui/underway.js'); return [attemptIn(1), window.state.zoom, !!document.querySelector('.board'), document.querySelector('.gwrap canvas').getBoundingClientRect().width]; });
    await p.tap(square(1)); await p.waitForTimeout(300);
    await p.locator('.gwrap button', { hasText: 'Run' }).tap(); await p.waitForTimeout(150);
    await p.tap(square(4)); await p.waitForTimeout(100);
    const open = await run();
    assert.deepEqual(open.slice(0, 3), [true, 1, true], 'still in the run');
    await p.setViewportSize({ width: 466, height: 678 }); await p.waitForTimeout(200);
    const shut = await run();
    assert.deepEqual(shut.slice(0, 3), [true, 1, false], 'folded: the run alone, still going');
    await p.setViewportSize({ width: 951, height: 585 }); await p.waitForTimeout(200);
    assert.deepEqual((await run()).slice(0, 3), [true, 1, true], 'unfolded: both, still going');
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally { await browser.close(); srv.close(); }
});
