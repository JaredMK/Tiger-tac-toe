// Bullseye's guide (Jared, 28 December 2026: "the third button says throw so they don't realize they're making a throw
// decision with the precision circle"): the taps of the throw in order, the one to make now lit, what it does, and a button
// that names what it stops. Everything fits at each phone size and the wall never moves from one tap to the next.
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
// A page in a match against the computer, two squares of the game dealt, the player's turn.
async function openMatch(browser, base, type, aim, viewport) {
  const ctx = await browser.newContext({ viewport, hasTouch: true, isMobile: true });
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
  await p.evaluate(async ([type, aim]) => {                              // two squares of the game, the player's turn
    const { newMini } = await import('/src/core/minis.js'), T = await import('/src/core/tune.js'), s = window.state;
    T.setTunes({ [type]: { aim, goal: 9, pulseMs: 300 } });
    for (const i of [0, 4]) s.squares[i].mini = newMini(type, Math.random);
    s.turn = s.cpu === 'X' ? 'O' : 'X'; s.flash = s.done = s.spot = s.lock = null; s.screen = 'board'; s.zoom = null; window.render();
  }, [type, aim]);
  return { p, errors };
}
const read = p => p.evaluate(() => {
  const q = s => document.querySelector('main.mini ' + s), g = q('.blguide'), box = e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom].map(Math.round); };
  return { did: g ? g.querySelectorAll('li.did').length : null, now: g && g.querySelector('li.now') ? g.querySelector('li.now').lastChild.data : null, say: g ? g.querySelector('p').textContent : null,
    btn: q('[data-act="bulls"]').textContent, wall: box(q('canvas.bdcv')),
    out: g ? [...g.querySelectorAll('li, p'), q('[data-act="bulls"]')].filter(e => { const r = box(e); return r[0] < 0 || r[2] > innerWidth || r[3] > innerHeight || e.scrollWidth > e.clientWidth + 1; }).map(e => e.textContent) : [] };
});
const STEPS = {
  on: [['Across', 'Tap to stop the line going across.', 'Stop line'], ['Up & down', 'Now stop the line going up and down.', 'Stop line'], ['Accuracy', 'Tap while the circle is small for better aim.', 'Stop circle']],
  off: [['Across', 'Tap to stop the line going across.', 'Stop line'], ['Up & down', 'Stop the line going up and down to throw.', 'Stop line']],
};
const SHOTS = process.env.GUIDE_SHOTS;
for (const [aim, viewport] of [['on', { width: 390, height: 844 }], ['on', { width: 360, height: 640 }], ['on', { width: 320, height: 568 }], ['off', { width: 390, height: 844 }]]) test(`the guide goes tap by tap (accuracy circle ${aim}, ${viewport.width}x${viewport.height})`, { skip: !chromium && !process.env.CI && 'Playwright is not installed' }, async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const { p, errors } = await openMatch(browser, `http://127.0.0.1:${srv.address().port}`, 'bullseye', aim, viewport);
    await p.tap('[data-act="zoom"][data-i="0"]');
    await p.waitForSelector('.g-arc.bl-live'); await p.waitForTimeout(600);
    let wall = null;
    for (const [i, [now, say, btn]] of STEPS[aim].entries()) {
      const r = await read(p);
      assert.deepEqual([r.did, r.now, r.say, r.btn], [i, now, say, btn]);
      assert.deepEqual(r.out, [], 'all of it on the screen, nothing cut');
      if (wall) assert.deepEqual(r.wall, wall, 'the wall stays where it was'); wall = r.wall;
      if (SHOTS) await p.screenshot({ path: `${SHOTS}/${aim}-${viewport.width}-${i + 1}.png` });
      await p.tap('[data-act="bulls"]'); await p.waitForTimeout(200);
    }
    await p.waitForFunction(() => window.state.squares[0].mini.n === 1);
    await p.waitForFunction(() => !!document.querySelector('main.mini .bulls .arcres'));
    const r = await read(p);
    assert.equal(r.did, null, 'the result in its place'); assert.deepEqual(r.wall, wall, 'and the wall still where it was');
    if (SHOTS) { await p.waitForTimeout(500); await p.screenshot({ path: `${SHOTS}/${aim}-${viewport.width}-end.png` }); }
    assert.deepEqual(errors, []);
  } finally { await browser.close(); srv.close(); }
});
