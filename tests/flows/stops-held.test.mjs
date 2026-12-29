// The first stop counts (Jared, December 2026: "You can make the first selection, if it's bad, go play a different game and it
// resets"): in Chromium, against the computer, in each game whose move is a few timed stops. The first one made holds the
// player to the square (no Board button), and going home and back, or reloading the page, opens the same square again with
// that stop as it was. The move that follows is made with it, and the next turn starts afresh.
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
const HELD = 'tiger-tac-toe.v4.stops';
// each game: its live field, its button, the stops kept before the last one, and the finished move's own record of the first
const GAMES = {
  bullseye: { btn: '[data-act="bulls"]', live: '.g-arc.bl-live', stops: 1, first: ['x', 'fx'] },
  cricket: { btn: '.ckbtn', live: '.ckfield.live', stops: 1, first: ['x', 'x'] },
  target: { btn: '.tpbtn', live: '.tpfield.live', stops: 2, first: ['x', 'x'] },
  longshot: { btn: '.lgsfire', live: '.lgsfield.live', stops: 1, first: ['a', 'a'] },
  bowling: { btn: '.phys.bowllive', live: '.phys.bowllive', stops: 2, first: ['aim', 'aim'] },
  ringking: { btn: '.rkgfield.live', live: '.rkgfield.live', stops: 2, first: ['a', 'x'] },
  keydrop: { btn: '.kydbtn', live: '.kydfield.live', stops: 1, first: ['x', 'x'], hold: true },
};

// A page in a match against the computer, two squares of the game dealt, the player's turn.
async function openMatch(browser, base, type) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await ctx.route('**/src/env.js', r => r.fulfill({ contentType: 'application/javascript', body: 'window.TTC_ENV={};' }));
  await ctx.route('**/matter.min.js', r => r.fulfill({ contentType: 'application/javascript', body: fs.readFileSync(require.resolve('matter-js/build/matter.min.js'), 'utf8') }));   // (Bowling's physics: the site's own copy is staged by its build)
  await ctx.route(/gstatic|firebase|cdnjs|googleapis|recaptcha/, r => r.abort());
  await ctx.addInitScript(() => { try { localStorage.setItem('tiger-tac-toe.v4.onboard', JSON.stringify({ done: true, quiet: true, n: 9, speed: true })); } catch (e) { /* (none) */ } });
  const p = await ctx.newPage(), errors = [];
  p.on('pageerror', e => errors.push(String(e.message))); p.setDefaultTimeout(10000);
  await p.goto(base + '/', { waitUntil: 'load' });
  await p.waitForSelector('[data-act="cpu-go"]');
  await p.tap('[data-act="cpu-go"]'); await p.tap('[data-act="cpu-start"], [data-act="start"]');
  await p.waitForFunction(() => window.state.screen === 'board');
  if (await p.$('.vsintro')) await p.tap('.vsintro');
  await p.waitForFunction(() => !document.querySelector('.vsintro'));
  await p.evaluate(async type => {                              // two squares of the game, the player's turn
    const { newMini } = await import('/src/core/minis.js'), s = window.state;
    for (const i of [0, 4]) s.squares[i].mini = newMini(type, Math.random);
    s.turn = s.cpu === 'X' ? 'O' : 'X'; s.flash = s.done = s.spot = s.lock = null; s.screen = 'board'; s.zoom = null; window.render();
  }, type);
  return { p, errors };
}
for (const [type, G] of Object.entries(GAMES)) test(`${type}: a stop made stays made through the board, the menu and a reload, until the move goes in`, { skip: !chromium && !process.env.CI && 'Playwright is not installed' }, async () => {
  const srv = await serve(), base = `http://127.0.0.1:${srv.address().port}`;
  const browser = await chromium.launch();
  try {
    const { p, errors } = await openMatch(browser, base, type);
    const at = () => p.evaluate(([k, b0]) => ({ screen: window.state.screen, zoom: window.state.zoom, turn: window.state.turn, kept: Object.values(JSON.parse(localStorage.getItem(k) || '{}')).pop() || null, back: (b => !b || b.disabled)(document.querySelector('main.mini [data-act="back"]')), shut: !!(document.querySelector(b0) || { disabled: true }).disabled }), [HELD, G.btn]);
    const stop = async () => { const b = await p.locator(G.btn).boundingBox(); if (!G.hold) return p.tap(G.btn); await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await p.mouse.down(); await p.waitForTimeout(350); await p.mouse.up(); };
    await p.tap('[data-act="zoom"][data-i="0"]');
    await p.waitForSelector(G.live); await p.waitForTimeout(500);
    assert.equal((await at()).back, false, 'nothing made yet: the board is a tap away');
    for (let k = 0; k < G.stops; k++) { await stop(); await p.waitForTimeout(250); }
    const one = await at(), [ours, theirs] = G.first;
    assert.ok(one.kept && one.kept.type === type && Number.isFinite(one.kept.v[ours]) && one.kept.sq === 0); assert.equal(Object.keys(one.kept.v).length, G.stops);
    assert.equal(one.back, true, 'the stop made: no way back to the board');
    await p.evaluate(() => { document.querySelector('main.mini [data-act="back"]').disabled = false; document.querySelector('main.mini [data-act="back"]').click(); });
    assert.equal((await at()).screen, 'mini', 'the tap is refused too');
    // home and back
    await p.tap('.hdr [data-act="pause"]'); await p.tap('[data-act="pause-games"]');
    await p.waitForFunction(() => window.state.screen === 'menu');
    const back = async () => { await p.tap('[data-act="games"]'); await p.tap('[data-act="continue"]'); await p.waitForSelector(G.live); };
    await back();
    const two = await at();
    assert.deepEqual([two.screen, two.zoom, two.shut, two.kept], ['mini', 0, false, one.kept], 'the same square, the stop as it was');
    // a reload
    await p.reload({ waitUntil: 'load' }); await p.waitForSelector('[data-act="games"]'); await back();
    const three = await at();
    assert.deepEqual([three.screen, three.zoom, three.shut, three.kept], ['mini', 0, false, one.kept]);
    // the throw, with the first stop
    await p.waitForTimeout(400); await stop();
    const l = await p.evaluate(() => window.state.squares[0].mini.last);
    assert.ok(l, 'one more stop and the move is made'); assert.equal(l[theirs], one.kept.v[ours], 'with the first stop as it was made');
    await p.waitForFunction(() => window.state.screen === 'board' && !window.state.flash && !window.state.done, null, { timeout: 30000 });   // (a lucky Long Shot throw bounces on for up to about 22 s; 1 in 25 runs past 9)
    // the next turn: a fresh try, the board free
    await p.waitForFunction(() => window.state.turn !== window.state.cpu && window.state.screen === 'board' && !window.state.flash && !window.state.done && !window.state.spot, null, { timeout: 30000 });
    const open = await p.evaluate(t => [0, 4].find(i => !window.state.squares[i].owner && window.state.squares[i].mini.type === t), type);
    await p.tap(`[data-act="zoom"][data-i="${open}"]`); await p.waitForSelector(G.live);
    assert.equal((await at()).back, false, 'nothing carried into the next turn');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); srv.close(); }
});

// A run or a round under way is finished where it is: no Board button, no Go home; a page put away or reloaded sends it in
// as it stands (the turn is spent), never a fresh try.
const ROUNDS = { dash: 'run-go', lane: 'run-go', flap: 'run-go', chopper: 'run-go', stopwatch: 'stw-go', pageturn: 'pt-open', tallorder: 'tall-go', homer: 'hr-go', pizza: 'pizza-go', moles: 'ml-go', slice: 'fs-go', rhythm: 'rt-go', rally: 'rr-go', roadhop: 'rh-go', hippo: 'hgb-go', shark: 'shk-go', frenzy: 'ff-go', snake: 'snk-start', bricks: 'brk-start', swarm: 'swarm-start', muncher: 'mun-start', marchband: 'ey-look', pusher: null };
test('a run or a round under way is never dropped for a fresh one', { skip: !chromium && !process.env.CI && 'Playwright is not installed' }, async t => {
  const srv = await serve(), base = `http://127.0.0.1:${srv.address().port}`;
  const browser = await chromium.launch();
  try {
    for (const [type, act] of Object.entries(ROUNDS)) await t.test(type, async () => {
      const { p, errors } = await openMatch(browser, base, type);
      await p.tap('[data-act="zoom"][data-i="0"]'); await p.waitForTimeout(700);
      await p.tap(act ? `main.mini [data-act="${act}"]` : 'main.mini canvas');
      await p.waitForTimeout(act === 'run-go' ? 3300 : 400);       // (a runner counts down first)
      const moves = await p.evaluate(() => window.state.moves);
      const on = await p.evaluate(async () => (await import('/src/ui/underway.js')).attemptIn(0));
      if (!on) { assert.equal(await p.evaluate(() => !!window.state.flash), true, 'over already: its result on show'); await p.context().close(); return; }
      await p.evaluate(() => { const b = document.querySelector('main.mini [data-act="back"]'); b.disabled = false; b.click(); });
      assert.equal(await p.evaluate(() => window.state.screen), 'mini', 'no way back to the board');
      await p.evaluate(() => document.querySelector('[data-act="pause"]').click()); await p.evaluate(() => { const b = document.querySelector('[data-act="pause-games"]'); if (b) b.click(); });
      assert.equal(await p.evaluate(() => window.state.screen), 'mini', 'nor home');
      if (!await p.evaluate(async () => (await import('/src/ui/underway.js')).attemptIn(0))) { await p.context().close(); return; }
      await p.reload({ waitUntil: 'load' }); await p.waitForSelector('[data-act="games"]');
      const after = await p.evaluate(() => { const m = JSON.parse(localStorage.getItem('tiger-tac-toe.v4')); return (m.state || m).moves; });
      assert.ok(after > moves, `the turn is spent (${moves}, then ${after})`);
      assert.deepEqual(errors, []); await p.context().close();
    });
  } finally { await browser.close(); srv.close(); }
});

test("Find the Pair: the first card turned up holds the player, and stays up", { skip: !chromium && !process.env.CI && 'Playwright is not installed' }, async () => {
  const srv = await serve(), base = `http://127.0.0.1:${srv.address().port}`;
  const browser = await chromium.launch();
  try {
    const { p, errors } = await openMatch(browser, base, 'memory');
    await p.tap('[data-act="zoom"][data-i="0"]'); await p.waitForSelector('main.mini [data-act="pick"]'); await p.waitForTimeout(400);
    const card = () => p.evaluate(() => [window.state.screen, window.state.zoom, window.state.pick]);
    await p.tap('main.mini [data-act="pick"][data-i="2"]'); assert.deepEqual(await card(), ['mini', 0, 2]);
    await p.evaluate(() => document.querySelector('main.mini [data-act="pick"][data-i="2"]').click()); assert.deepEqual(await card(), ['mini', 0, 2], 'not turned back down');
    await p.evaluate(() => { const b = document.querySelector('main.mini [data-act="back"]'); b.disabled = false; b.click(); }); assert.deepEqual(await card(), ['mini', 0, 2]);
    await p.tap('.hdr [data-act="pause"]'); await p.tap('[data-act="pause-games"]'); await p.waitForFunction(() => window.state.screen === 'menu');
    await p.reload({ waitUntil: 'load' }); await p.tap('[data-act="games"]'); await p.tap('[data-act="continue"]'); await p.waitForSelector('main.mini [data-act="pick"]');
    assert.deepEqual(await card(), ['mini', 0, 2], 'the same card up on the way back');
    await p.waitForTimeout(400); await p.tap('main.mini [data-act="pick"][data-i="5"]'); await p.waitForFunction(() => window.state.pick == null && window.state.moves > 0);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); srv.close(); }
});
