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
  keydrop: { btn: '.kydbtn', live: '.kydfield.live', stops: 1, first: ['x', 'x'], hold: true },
};

for (const [type, G] of Object.entries(GAMES)) test(`${type}: a stop made stays made through the board, the menu and a reload, until the move goes in`, { skip: !chromium && !process.env.CI && 'Playwright is not installed' }, async () => {
  const srv = await serve(), base = `http://127.0.0.1:${srv.address().port}`;
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    await ctx.route('**/src/env.js', r => r.fulfill({ contentType: 'application/javascript', body: 'window.TTC_ENV={};' }));
    await ctx.route(/gstatic|firebase|cdnjs|googleapis|recaptcha/, r => r.abort());
    await ctx.addInitScript(() => { try { localStorage.setItem('tiger-tac-toe.v4.onboard', JSON.stringify({ done: true, quiet: true, n: 9, speed: true })); } catch (e) { /* (none) */ } });
    const p = await ctx.newPage(), errors = [];
    p.on('pageerror', e => errors.push(String(e.message))); p.setDefaultTimeout(10000);
    const at = () => p.evaluate(([k, b0]) => ({ screen: window.state.screen, zoom: window.state.zoom, turn: window.state.turn, kept: Object.values(JSON.parse(localStorage.getItem(k) || '{}')).pop() || null, back: (b => !b || b.disabled)(document.querySelector('main.mini [data-act="back"]')), shut: (document.querySelector(b0) || {}).disabled }), [HELD, G.btn]);
    const stop = async () => { const b = await p.locator(G.btn).boundingBox(); if (!G.hold) return p.tap(G.btn); await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await p.mouse.down(); await p.waitForTimeout(350); await p.mouse.up(); };
    const start = async () => {
      await p.tap('[data-act="cpu-go"]'); await p.tap('[data-act="cpu-start"], [data-act="start"]');
      await p.waitForFunction(() => window.state.screen === 'board');
      if (await p.$('.vsintro')) await p.tap('.vsintro');
      await p.waitForFunction(() => !document.querySelector('.vsintro'));
      await p.evaluate(async type => {                              // two squares of the game, the player's turn
        const { newMini } = await import('/src/core/minis.js'), s = window.state;
        for (const i of [0, 4]) s.squares[i].mini = newMini(type, Math.random);
        s.turn = s.cpu === 'X' ? 'O' : 'X'; s.flash = s.done = s.spot = s.lock = null; s.screen = 'board'; s.zoom = null; window.render();
      }, type);
    };
    await p.goto(base + '/', { waitUntil: 'load' });
    await p.waitForSelector('[data-act="cpu-go"]');
    await start();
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
    await p.waitForFunction(() => window.state.screen === 'board' && !window.state.flash && !window.state.done);
    // the next turn: a fresh try, the board free
    await p.waitForFunction(() => window.state.turn !== window.state.cpu && window.state.screen === 'board' && !window.state.flash && !window.state.done && !window.state.spot, null, { timeout: 30000 });
    const open = await p.evaluate(t => [0, 4].find(i => !window.state.squares[i].owner && window.state.squares[i].mini.type === t), type);
    await p.tap(`[data-act="zoom"][data-i="${open}"]`); await p.waitForSelector(G.live);
    assert.equal((await at()).back, false, 'nothing carried into the next turn');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); srv.close(); }
});
