// The online presenter keeps done and flash together. A done result must not stop the replay frames.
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

test('Red Light replay walks, freezes, wakes and catches while the online done result is present', { skip: !chromium && !process.env.CI && 'Playwright is not installed' }, async () => {
  const srv = await serve(), base = `http://127.0.0.1:${srv.address().port}`, browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 660 }, hasTouch: true, isMobile: true });
    await ctx.route('**/src/env.js', r => r.fulfill({ contentType: 'application/javascript', body: 'window.TTC_ENV={};' }));
    await ctx.route(/gstatic|firebase|cdnjs|googleapis|recaptcha/, r => r.abort());
    await ctx.addInitScript(() => localStorage.setItem('tiger-tac-toe.v4.onboard', JSON.stringify({ done: true, quiet: true, n: 9, speed: true, seen: {} })));
    const p = await ctx.newPage(), errors = [];
    p.on('pageerror', e => errors.push(e.message));
    await p.goto(base);
    await p.waitForSelector('[data-act="cpu-go"]');
    await p.evaluate(async () => {
      const E = await import('/src/core/engine.js'), A = await import('/src/ui/app.js');
      const V = await import('/src/games/redlight/view.js'), R = await import('/src/games/redlight/rules.js'), F = await import('/src/ui/fx.js');
      const mini = E.newMini('redlight', E.makeRng('red-replay'));
      const last = R.redResult(mini, 'X', [0, 600, 900], { wake: 1300, open: 1600, fakes: [] });
      mini.pos.X = last.to; mini.last = last;
      const flash = { type: 'redlight', by: 'X', redlight: last };
      Object.assign(A.state, { screen: 'mini', online: { me: 'O', game: 'replaygame' }, zoom: 0, flash, done: flash, winner: null });
      A.state.squares[0] = { mini, owner: null };
      F.startFx('move', flash, performance.now());
      A.app.innerHTML = V.screen(A.state.squares[0], flash, flash, mini, false, true, flash, null, null, null, false, 'X');
      window.redReplay = { F, flash };
    });
    const sample = async ms => {
      await p.evaluate(ms => redReplay.F.startFx('move', redReplay.flash, performance.now() - ms), ms);
      await p.waitForTimeout(60);
      return p.evaluate(() => {
        const get = (name, attr) => document.querySelector(`[data-rl="${name}"]`).getAttribute(attr);
        return { runner: get('X', 'transform'), feet: get('stepX', 'transform'), eye: get('eye1', 'transform'), sleep: get('sleep', 'opacity'), percent: document.querySelector('.rl-X').textContent };
      });
    };
    const walking = await sample(100), walked = await sample(450), frozen = await sample(700), resumed = await sample(1100), waking = await sample(1450), caught = await sample(1650), reset = await sample(2200);
    assert.notEqual(walking.runner, walked.runner, 'the walking replay moves beyond its first frame');
    assert.notEqual(frozen.runner, resumed.runner, 'the replay carries on after its release and second hold');
    assert.equal(frozen.feet.includes('rotate(0)'), true, 'release freezes the footsteps');
    assert.notEqual(waking.eye, walking.eye, 'eyes open during the real wake');
    assert.equal(caught.sleep, '0', 'the monster is awake when the player is caught');
    assert.notEqual(caught.runner, reset.runner, 'the caught player visibly returns to start');
    assert.equal(reset.percent, '0%');
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally { await browser.close(); await new Promise(ok => srv.close(ok)); }
});

test('finishers escape behind the monster in replay and stay hidden on the next turn', { skip: !chromium && !process.env.CI && 'Playwright is not installed' }, async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    for (const reducedMotion of ['no-preference', 'reduce']) {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 660 }, reducedMotion });
      await ctx.route('**/src/env.js', r => r.fulfill({ contentType: 'application/javascript', body: 'window.TTC_ENV={};' }));
      await ctx.route(/gstatic|firebase|cdnjs|googleapis|recaptcha/, r => r.abort());
      await ctx.addInitScript(() => localStorage.setItem('tiger-tac-toe.v4.onboard', JSON.stringify({ done: true, quiet: true, n: 9, speed: true, seen: {} })));
      const p = await ctx.newPage(), errors = [];
      p.on('pageerror', e => errors.push(e.message));
      await p.goto(`http://127.0.0.1:${srv.address().port}`);
      await p.waitForSelector('[data-act="cpu-go"]');
      for (const by of ['X', 'O']) {
        const end = await p.evaluate(async by => {
          const E = await import('/src/core/engine.js'), A = await import('/src/ui/app.js');
          const V = await import('/src/games/redlight/view.js'), R = await import('/src/games/redlight/rules.js'), F = await import('/src/ui/fx.js');
          const mini = E.newMini('redlight', E.makeRng('red-escape'));
          mini.pos[by] = R.redCfg(mini).length - 1;
          const last = R.redResult(mini, by, [0], { wake: 2000, open: 2300, fakes: [] });
          mini.pos[by] = last.to; mini.last = last;
          const flash = { type: 'redlight', by, redlight: last };
          Object.assign(A.state, { screen: 'mini', online: { me: by === 'X' ? 'O' : 'X', game: 'escapeReplay' }, zoom: 0, flash, done: flash, winner: null });
          A.state.squares[0] = { mini, owner: null };
          F.startFx('move', flash, performance.now());
          A.app.innerHTML = '<main class="scr mini"><div class="gwrap">' + V.screen(A.state.squares[0], flash, flash, mini, false, true, flash, null, null, null, false, by) + '</div></main>';
          window.escapeReplay = { F, flash, A, V, mini, by, node: document.querySelector(`[data-rl="${by}"]`) };
          return last.end;
        }, by);
        const sample = async ms => {
          await p.evaluate(ms => escapeReplay.F.startFx('move', escapeReplay.flash, performance.now() - ms), ms);
          await p.waitForTimeout(60);
          return p.evaluate(() => { const n = document.querySelector(`[data-rl="${escapeReplay.by}"]`); return { layer: n.parentElement.dataset.rl, opacity: Number(n.getAttribute('opacity')), transform: n.getAttribute('transform'), same: n === escapeReplay.node }; });
        };
        const before = await sample(end - 100);
        assert.equal(before.layer, 'runners', 'replay stays visible before the finish');
        const mid = await sample(end + 800);
        assert.equal(mid.layer, 'behind');
        assert.equal(mid.same, true, 'the same equipped character moves behind the monster');
        if (reducedMotion === 'no-preference') {
          assert.notEqual(mid.transform, before.transform);
          assert.equal(mid.opacity, 1);
          if (by === 'X') await p.screenshot({ path: '/tmp/redlight-escape-mid.png' });
        } else assert.equal(mid.opacity, 0, 'reduced motion goes straight to escaped');
        assert.equal((await sample(end + 1600)).opacity, 0);
        await p.evaluate(() => {
          const { A, V, mini, by } = escapeReplay, other = by === 'X' ? 'O' : 'X';
          Object.assign(A.state, { flash: null, done: null });
          A.app.innerHTML = V.screen(A.state.squares[0], null, null, mini, false, true, null, null, null, null, false, other);
        });
        await p.waitForTimeout(60);
        assert.equal(await p.locator(`[data-rl="${by}"]`).getAttribute('opacity'), '0', 'a previous finisher stays escaped on the next turn');
      }
      assert.deepEqual(errors, []);
      await ctx.close();
    }
  } finally { await browser.close(); await new Promise(ok => srv.close(ok)); }
});
