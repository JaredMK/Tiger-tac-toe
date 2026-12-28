// The page's redraws in a real browser (Chromium, Playwright; ui/render.js, December 2026's speed pass):
//   - a screen drawn again keeps every element that did not change (only what changed is made anew), a canvas is
//     always made anew, and a redraw with nothing changed restyles next to nothing;
//   - a small change (a line of text, a button going disabled) never restyles the whole page (the browser's own
//     count: the stylesheet rules that caused it are held by tests/ui/css-has.test.mjs);
//   - the board stays under its open square: out of sight, not to be pressed, its animations stopped, and it is the
//     very same board again on the way back; never with reduced motion, never left behind on another screen;
//   - a tap after a drag is not lost (a redraw from inside a finger's press swallows nothing).
// Run by npm run test:flows.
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
async function boardPage(browser, base, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: opts.reduced ? 'reduce' : 'no-preference' });
  await ctx.route('**/src/env.js', r => r.fulfill({ contentType: 'application/javascript', body: 'window.TTC_ENV={};' }));
  await ctx.route(/gstatic|firebase|cdnjs|googleapis|recaptcha/, r => r.abort());
  await ctx.addInitScript(() => { try { localStorage.setItem('tiger-tac-toe.v4.onboard', JSON.stringify({ done: true, quiet: true, n: 9, speed: true, seen: {} })); } catch (e) { /* (none) */ } });
  const p = await ctx.newPage(), errors = [];
  p.on('pageerror', e => errors.push(String(e.message)));
  await p.goto(base + '/', { waitUntil: 'load' });
  await p.waitForSelector('[data-act="cpu-go"]', { timeout: 20000 });
  await p.tap('[data-act="cpu-go"]'); await p.tap('[data-act="cside"][data-side="X"]'); await p.tap('[data-act="start"]');
  await p.waitForFunction(() => window.state.screen === 'board' && !document.querySelector('.vsintro'), null, { timeout: 15000 });
  await p.evaluate(async () => { await (await import('/src/ui/views.js')).loadViews(window.TYPES); await document.fonts.ready; });
  return { ctx, p, errors };
}
const skip = !chromium && !process.env.CI && 'Playwright is not installed';
const NINE = ['ttt', 'dash', 'c4', 'hilo', 'coins', 'hangman', 'bs', 'snakes', 'pig'];
// You are X, to move, on the board; the squares the test's own games; squares 4 and 8 already claimed (their marks blink).
const lay = p => p.evaluate(types => {
  const s = window.state;
  s.cpu = 'O'; s.turn = 'X'; s.setup.human = 'X'; s.screen = 'menu'; window.render();
  s.screen = 'board'; s.zoom = null; s.flash = s.done = s.spot = null; s.lock = null; s.winner = null;
  types.forEach((t, i) => { s.squares[i].owner = i === 4 ? 'X' : i === 8 ? 'O' : null; s.squares[i].mini = window.newMini(t, window.makeRng('rip' + i)); });
  window.render();
}, NINE);
const square = i => `.board > .sq:nth-child(${i + 1})`;
// How many elements the browser worked the look out for, over `code` (Chromium's own trace).
async function restyled(p, cdp, code) {
  const events = [], onData = e => events.push(...e.value);
  cdp.on('Tracing.dataCollected', onData);
  await cdp.send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { includedCategories: ['devtools.timeline', 'blink.user_timing'] } });
  await p.evaluate(`(() => { void document.body.offsetHeight; performance.mark('R0'); ${code}; void document.body.offsetHeight; getComputedStyle(document.body).color; performance.mark('R1'); })()`);
  const done = new Promise(ok => cdp.once('Tracing.tracingComplete', ok));
  await cdp.send('Tracing.end'); await done; cdp.off('Tracing.dataCollected', onData);
  const m0 = events.find(e => e.name === 'R0'), m1 = events.find(e => e.name === 'R1');
  if (!m0 || !m1) return null;
  return events.filter(e => e.tid === m0.tid && e.ph === 'X' && e.ts >= m0.ts && e.ts <= m1.ts && e.name === 'UpdateLayoutTree').reduce((a, e) => a + ((e.args && e.args.elementCount) || 0), 0);
}

test('a screen drawn again keeps what did not change; a canvas is made anew; small changes stay small', { skip }, async () => {
  const srv = await serve(), base = `http://127.0.0.1:${srv.address().port}`, browser = await chromium.launch();
  try {
    const { ctx, p, errors } = await boardPage(browser, base);
    const cdp = await ctx.newCDPSession(p);
    await lay(p); await p.waitForTimeout(500);
    const all = await p.evaluate(() => document.querySelectorAll('#app *').length);
    assert.ok(all > 300, `the board is a big page (${all} elements)`);

    // the same board again: every element stays
    let r = await p.evaluate(() => {
      const was = [...document.querySelectorAll('#app *')];
      window.render();
      return { n: was.length, gone: was.filter(e => !e.isConnected).length, now: document.querySelectorAll('#app *').length };
    });
    assert.equal(r.gone, 0, 'nothing is made anew when nothing changed');
    assert.equal(r.now, r.n);

    // one square changes: the others stay
    r = await p.evaluate(() => {
      const sq = [...document.querySelectorAll('.board > .sq')], hdr = document.querySelector('.hdr');
      window.state.squares[3].mini = window.newMini('wordle', window.makeRng('other'));
      window.render();
      const now = [...document.querySelectorAll('.board > .sq')];
      return { same: sq.map((e, i) => e === now[i]), hdr: hdr === document.querySelector('.hdr'), name: now[3].textContent.replace(/\u00ad/g, '') };
    });
    assert.deepEqual(r.same, [true, true, true, true, true, true, true, true, true], 'the nine squares are the same elements');
    assert.match(r.name, /Five Letters/i, 'and the changed one shows its new game');
    assert.equal(r.hdr, true);

    // the page comes out as a page made anew would: the same markup either way
    r = await p.evaluate(() => {
      const strip = h => h.replace(/ data-fx="[^"]*"/g, '').replace(/ style="[^"]*"/g, '');
      window.state.squares[5].owner = 'O'; window.render();
      const a = strip(document.querySelector('#app').innerHTML);
      window.setMorph(false); window.render();
      const b = strip(document.querySelector('#app').innerHTML);
      window.setMorph(true); window.state.squares[5].owner = null; window.render();
      return { same: a === b, a: a.length, b: b.length };
    });
    assert.equal(r.same, true, `drawn in place and made anew are the same page (${r.a} against ${r.b} characters)`);

    // the browser's own count: nothing changed, next to nothing worked out; a small change stays small
    const budget = async (what, code, most) => { const n = await restyled(p, cdp, code); if (process.env.REDRAW_LOG) console.log(`# ${what}: ${n} of ${all}`); assert.ok(n != null && n <= most, `${what}: ${n} elements restyled (at most ${most}; the page has ${all})`); };
    await budget('the board drawn again, nothing changed', 'render()', 40);
    await budget('a line of text swapped in the top bar', `const t = document.querySelector('.hdr .turn'); t.appendChild(document.createElement('i')); void t.offsetHeight; t.lastChild.remove()`, 40);
    await budget('every square disabled', `document.querySelectorAll('.board .sq').forEach(b => { b.disabled = true; })`, 120);
    await budget('every square enabled again', `document.querySelectorAll('.board .sq').forEach(b => { b.disabled = false; })`, 120);
    await budget('an element added to the board\'s foot', `document.querySelector('.foot').appendChild(document.createElement('i'))`, 40);
    await budget('the top bar taken away and put back', `const h = document.querySelector('.hdr'), n = h.nextSibling; h.remove(); void document.body.offsetHeight; document.querySelector('#app').insertBefore(h, n)`, 200);

    // inside a square with a canvas: the canvas is always a new one (what is drawn on one is not in its markup), the rest stays
    await p.tap(square(1));
    await p.waitForFunction(() => window.state.screen === 'mini' && !!document.querySelector('main.mini canvas'), null, { timeout: 8000 });
    await p.waitForTimeout(600);
    r = await p.evaluate(() => {
      const cv = document.querySelector('main.mini canvas'), bar = document.querySelector('main.mini > .bar'), wrap = document.querySelector('main.mini .gwrap');
      window.render();
      return { cv: cv === document.querySelector('main.mini canvas'), cvGone: !cv.isConnected, bar: bar === document.querySelector('main.mini > .bar'), wrap: wrap === document.querySelector('main.mini .gwrap') };
    });
    assert.equal(r.cv, false, 'a canvas is made anew');
    assert.equal(r.cvGone, true);
    assert.equal(r.bar && r.wrap, true, 'what is around it stays');
    await p.tap('main.mini .back');
    await p.waitForFunction(() => window.state.screen === 'board', null, { timeout: 8000 });
    await p.waitForTimeout(500);

    // inside a square without one (Higher/Lower): a redraw with nothing changed restyles next to nothing
    await p.tap(square(3));
    await p.waitForFunction(() => window.state.screen === 'mini' && window.state.zoom === 3, null, { timeout: 8000 });
    await p.waitForTimeout(700);
    await budget('a square drawn again, nothing changed', 'render()', 60);
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally { await browser.close(); srv.close(); }
});

test('the board stays under its open square, out of sight, and is the same board on the way back', { skip }, async () => {
  const srv = await serve(), base = `http://127.0.0.1:${srv.address().port}`, browser = await chromium.launch();
  try {
    const { ctx, p, errors } = await boardPage(browser, base);
    await lay(p); await p.waitForTimeout(700);
    await p.evaluate(() => { window.__sq = [...document.querySelectorAll('.board > .sq')]; window.__board = document.querySelector('.board'); });
    const look = () => p.evaluate(() => {
      const parked = document.querySelector('#app > main.zstay'), live = document.querySelector('#app > main.scr:not(.zstay)');
      const inBoard = document.getAnimations().filter(a => a.effect && a.effect.target && a.effect.target.closest && a.effect.target.closest('main.board-scr'));
      let hits = 0;
      for (let y = 3; y < innerHeight; y += 11) for (let x = 3; x < innerWidth; x += 11) { const e = document.elementFromPoint(x, y); if (e && e.closest('main.zstay')) hits++; }
      return {
        screen: window.state.screen, parked: !!parked, out: !!parked && parked.classList.contains('zpark'), order: [...document.querySelectorAll('#app > main')].map(m => (m.classList.contains('zstay') ? 'board under' : m.classList.contains('mini') ? 'square' : 'board')).join(', '),
        shown: !!document.querySelector('#app > main:not(.zstay) .board'), seen: parked && parked.querySelector('.sq').checkVisibility ? parked.querySelector('.sq').checkVisibility() : null,
        hits, running: inBoard.filter(a => a.playState === 'running').length, stopped: inBoard.filter(a => a.playState === 'paused').length,
        sameBoard: window.__board === document.querySelector('.board'), sameSq: window.__sq.map(e => e.isConnected && !!live && live.contains(e)), hidden: parked ? parked.getAttribute('aria-hidden') : null,
      };
    });
    let s = await look();
    assert.equal(s.parked, false);
    assert.ok(s.running >= 2, `the board's own animations run (a claimed square's blink: ${s.running})`);

    await p.tap(square(0));                                         // Tic-Tac-Toe
    await p.waitForFunction(() => window.state.screen === 'mini', null, { timeout: 8000 });
    await p.evaluate(() => window.render());                         // a redraw part way through the zoom (a clock, the server)
    s = await look();
    assert.equal(s.parked, true, 'the board is still on the page as the zoom goes in');
    assert.ok(await p.evaluate(() => document.querySelector('#app > main.zstay').getAnimations().length > 0), 'its fade is not cut off by a redraw part way');
    await p.waitForTimeout(900);
    s = await look();
    assert.equal(s.order, 'square, board under', 'the square\'s screen first, the board after it');
    assert.equal(s.out, true, 'out of sight once the zoom has landed');
    assert.equal(s.shown, false, 'no board on show');
    assert.equal(s.hidden, 'true');
    if (s.seen != null) assert.equal(s.seen, false, 'nothing of it is drawn');
    assert.equal(s.hits, 0, 'no point of the screen presses it');
    assert.equal(s.running, 0, 'its animations are stopped while it is out of sight');
    assert.equal(s.sameBoard, true, 'it is the very board that was on show');
    await p.evaluate(() => { window.render(); window.render(); });   // redraws of the open square leave it be
    s = await look();
    assert.equal(s.order, 'square, board under');
    assert.equal(s.running, 0);

    await p.tap('main.mini .gwrap [data-act="move"]:not(:disabled) >> nth=4');   // a move in the square
    await p.waitForFunction(() => window.state.screen === 'board', null, { timeout: 15000 });
    await p.waitForTimeout(150);
    s = await look();
    assert.equal(s.parked, false, 'back on the board: nothing under it');
    assert.equal(s.sameBoard, true, 'and it is the same board, never built again');
    assert.deepEqual(s.sameSq.slice(1), [true, true, true, true, true, true, true, true], 'the squares that did not change are the same elements');
    assert.equal(s.stopped, 0, 'its animations are going again');
    assert.ok(s.running >= 2);
    const mark = await p.evaluate(() => document.querySelector('.board > .sq:nth-child(1) .thumb, .board > .sq:nth-child(1)').innerHTML.length);
    assert.ok(mark > 0, 'the square just played is drawn');

    // leaving a square for another screen leaves no board behind
    await p.waitForFunction(() => window.state.screen === 'board' && window.state.turn === 'X' && !window.state.flash && !window.state.spot && !window.state.done, null, { timeout: 30000 });
    await p.waitForTimeout(500);
    const open = await p.evaluate(() => window.state.squares.findIndex(q => q && !q.owner));
    await p.tap(square(open));
    await p.waitForFunction(() => window.state.screen === 'mini', null, { timeout: 8000 });
    await p.waitForTimeout(700);
    assert.equal((await look()).out, true);
    await p.evaluate(() => { window.state.screen = 'menu'; window.state.zoom = null; window.render(); });
    await p.waitForTimeout(100);
    assert.equal(await p.evaluate(() => document.querySelectorAll('#app main.zstay, #app .board').length), 0, 'the menu: no board left on the page');
    assert.deepEqual(errors, []);
    await ctx.close();

    // reduced motion: no zoom, so no board kept
    const q = await boardPage(browser, base, { reduced: true });
    await lay(q.p); await q.p.waitForTimeout(400);
    await q.p.tap(square(0));
    await q.p.waitForFunction(() => window.state.screen === 'mini', null, { timeout: 8000 });
    await q.p.waitForTimeout(300);
    assert.equal(await q.p.evaluate(() => document.querySelectorAll('#app .board').length), 0, 'reduced motion: the board is not kept');
    assert.deepEqual(q.errors, []);
    await q.ctx.close();
  } finally { await browser.close(); srv.close(); }
});

test('a tap right after a drag is not lost; a mouse press that redraws sends no second click', { skip }, async () => {
  const srv = await serve(), base = `http://127.0.0.1:${srv.address().port}`, browser = await chromium.launch();
  try {
    const { ctx, p, errors } = await boardPage(browser, base);
    await lay(p); await p.waitForTimeout(400);
    // a redraw from inside a finger's press, then a tap at once on another control: the tap counts
    const r = await p.evaluate(async () => {
      const out = {};
      const press = (el, type, pointerType) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerType, pointerId: 7, isPrimary: true, button: 0 }));
      const app = document.querySelector('#app');
      const once = fn => { const h = e => { app.removeEventListener('pointerup', h, true); fn(e); }; app.addEventListener('pointerup', h, true); };
      // a finger: pointerup redraws the page (as a drag's end does), then the click on a square
      once(() => window.render());
      press(app, 'pointerup', 'touch');
      document.querySelector('.board > .sq:nth-child(3)').click();
      out.touch = window.state.screen + ':' + window.state.zoom;
      window.state.screen = 'board'; window.state.zoom = null; window.render();
      await new Promise(ok => setTimeout(ok, 50));
      // a mouse: the press redraws; the click that follows on the pressed element is the old page's, and is let go
      const sq = document.querySelector('.board > .sq:nth-child(3)');
      const h = () => { app.removeEventListener('pointerdown', h, true); window.render(); };
      app.addEventListener('pointerdown', h, true);
      press(sq, 'pointerdown', 'mouse');
      sq.click();
      out.mouse = window.state.screen + ':' + window.state.zoom;
      // and the next press is its own: its click counts
      press(sq, 'pointerdown', 'mouse');
      sq.click();
      out.next = window.state.screen + ':' + window.state.zoom;
      return out;
    });
    assert.equal(r.touch, 'mini:2', 'a finger\'s tap after a redraw inside its press opens the square');
    assert.equal(r.mouse, 'board:null', 'a mouse press that redrew the page: no click follows, as when the pressed element was replaced');
    assert.equal(r.next, 'mini:2', 'the next press and click count');
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally { await browser.close(); srv.close(); }
});

// What a script animates (a hand sowing, a jump, a piece's hops) is started by its view on the element it finds new;
// some views remember the element they started. A redraw part way through a move must leave each one going.
test('a redraw part way through a move leaves what a script is animating going', { skip }, async () => {
  const srv = await serve(), base = `http://127.0.0.1:${srv.address().port}`, browser = await chromium.launch();
  try {
    const { ctx, p, errors } = await boardPage(browser, base);
    for (const [type, sel] of [['mancala', '.mchand'], ['bridge', '.gbj'], ['snakes', '.track .tok'], ['candy', '.track .tok']]) {
      await p.evaluate(t => {
        const s = window.state;
        s.screen = 'menu'; window.render();
        s.cpu = null; s.turn = 'X'; s.winner = null; s.lock = null; s.flash = s.done = s.spot = null;
        s.squares.forEach((q, i) => { q.owner = null; q.mini = window.newMini(i === 0 ? t : 'ttt', window.makeRng('mid' + t + i)); });
        s.screen = 'mini'; s.zoom = 0; window.render();
      }, type);
      await p.waitForTimeout(250);
      await p.evaluate(() => { const s = window.state; window.attemptMove(window.randomLegalMove(s.squares[0].mini, 'X', window.RNG)); });
      // wait for the move's own animation to be under way
      const scripted = `(sel => [...document.querySelectorAll(sel)].reduce((n, e) => n + e.getAnimations().filter(a => !a.animationName && a.transitionProperty == null && a.playState !== 'idle').length, 0))`;
      await p.waitForFunction(`${scripted}(${JSON.stringify(sel)}) > 0`, null, { timeout: 8000 }).catch(() => {});
      const before = await p.evaluate(`${scripted}(${JSON.stringify(sel)})`);
      assert.ok(before > 0, `${type}: a script animates ${sel} during the move`);
      const r = await p.evaluate(async ([sel, fn]) => {
        const count = (0, eval)(fn), frame = () => new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(ok)));
        const els = [...document.querySelectorAll(sel)];
        const where = () => [...document.querySelectorAll(sel)].map(e => { const b = e.getBoundingClientRect(); return Math.round(b.left) + ',' + Math.round(b.top); }).join(' ');
        window.render(); await frame();
        const a1 = count(sel), w1 = where();
        window.render(); window.render(); await frame();
        const a2 = count(sel);
        await new Promise(ok => setTimeout(ok, 260));
        return { a1, a2, moved: where() !== w1, fresh: [...document.querySelectorAll(sel)].some(e => !els.includes(e)), flash: !!window.state.flash };
      }, [sel, scripted]);
      assert.ok(r.a1 > 0, `${type}: still animated after a redraw part way`);
      assert.ok(r.a2 > 0, `${type}: and after two more`);
      if (r.flash && (type === 'mancala' || type === 'bridge')) assert.equal(r.moved, true, `${type}: and it goes on moving`);   // (a track's piece waits for its die first)
      await p.waitForFunction(() => !window.state.flash, null, { timeout: 20000 });
    }
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally { await browser.close(); srv.close(); }
});
