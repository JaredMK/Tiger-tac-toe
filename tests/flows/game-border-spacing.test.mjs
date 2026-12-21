// Real CSS and touch regression for the Playtest controls on flipped cards.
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

test('the mini-game frame clears header controls and held instructions without breaking phone fit', { skip: !chromium && !process.env.CI && 'Playwright is not installed' }, async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    for (const [width, height] of [[320,568],[360,640],[390,660],[430,932]]) {
      const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true });
      await ctx.route('**/src/env.js', r => r.fulfill({ contentType: 'application/javascript', body: 'window.TTC_ENV={};' }));
      await ctx.route(/gstatic|firebase|cdnjs|googleapis|recaptcha/, r => r.abort());
      await ctx.addInitScript(() => localStorage.setItem('tiger-tac-toe.v4.onboard', JSON.stringify({ done:true, quiet:true, n:9, speed:true, seen:{} })));
      const p = await ctx.newPage();
      await p.goto(`http://127.0.0.1:${srv.address().port}`);
      await p.waitForSelector('[data-act="cpu-go"]');
      await p.tap('[data-act="cpu-go"]'); await p.tap('[data-act="start"]');
      await p.waitForFunction(() => window.state.screen === 'board' && !document.querySelector('.vsintro'));
      for (const phase of ['keep', 'keepO', 'throw', 'blocks', 'replay']) {
        await p.evaluate(async phase => {
          const t = phase === 'blocks' ? 'blocks' : 'minusone';
          await (await import('/src/ui/views.js')).loadViews([t]);
          const E = await import('/src/core/engine.js'), rng = E.makeRng('border-spacing'), mini = E.newMini(t, rng);
          const side = phase === 'keepO' ? 'O' : 'X';
          if (phase === 'keep' || phase === 'keepO' || phase === 'replay') E.applyMove(mini, side, { hands: ['r','p'] }, rng);
          Object.assign(window.state, { screen:'mini', zoom:4, turn:side, cpu:side === 'X' ? 'O' : 'X', flash:null, done:null, spot:null, lock:phase === 'keep' || phase === 'keepO' || phase === 'replay' ? 4 : null });
          window.state.squares[4] = { mini, owner:null }; window.render();
          if (phase === 'replay') document.querySelector('main.mini').classList.add('repl','rep-X');
        }, phase);
        await p.waitForTimeout(700);
        const layout = await p.evaluate(() => {
          const main = document.querySelector('main.mini'), game = main.querySelector('.gwrap'), box = game.getBoundingClientRect();
          const shadows = getComputedStyle(game).boxShadow.split(/,(?![^()]*\))/).map(s => s.replace(/rgba?\([^)]*\)/g, '').trim().split(/\s+/).map(parseFloat));
          const spreadTop = Math.max(0,...shadows.map(s => (s[3] || 0) + (s[2] || 0) - (s[1] || 0)));
          const paintedBottom = e => { const r = e.getBoundingClientRect(), shadows = getComputedStyle(e).boxShadow; return r.bottom + (e.matches('.back,.qbtn') && shadows !== 'none' ? 4 : 0); };
          const headerBottom = Math.max(...[...main.querySelectorAll('.bar .back,.bar .qbtn,.bar .ttl small')].map(paintedBottom));
          const controls = [...game.querySelectorAll('button')].filter(e => e.getBoundingClientRect().height > 0).map(e => e.getBoundingClientRect().bottom);
          return { gap:box.top-spreadTop-headerBottom, gameHeight:box.height, innerHeight:innerHeight, controlsBottom:Math.max(0,...controls), scroll:document.documentElement.scrollWidth>innerWidth, text:main.querySelector('.bar .ttl small').textContent, frameClass:game.className, overflow:game.scrollHeight>game.clientHeight+1 };
        });
        assert.ok(layout.gap >= 1.5, `${width} ${phase}: header must clear the frame, ${JSON.stringify(layout)}`);
        assert.equal(layout.scroll, false);
        assert.equal(layout.overflow, false, `${width} ${phase}: no vertical scrolling in game area`);
        if (phase !== 'replay') assert.match(layout.frameClass, new RegExp('mine-' + (phase === 'keepO' ? 'O' : 'X')));
        assert.ok(layout.controlsBottom <= height+1, `${width} ${phase}: controls fit`);
        const heightMatch = await p.evaluate(() => { const el=document.querySelector('.gwrap'), child=el.firstElementChild; return !child || child.getBoundingClientRect().height<=el.getBoundingClientRect().height+1; });
        assert.ok(heightMatch, `${width} ${phase}: the game uses the reduced available height`);
        if (phase === 'keep' || phase === 'keepO') assert.match(layout.text, /Choose one hand to keep/);
        console.log('frame clearance', width,height,phase,layout.gap.toFixed(2)+'px');
        if (width === 390 && phase === 'keep') await p.screenshot({path:'/tmp/game-border-spacing-390.png'});
      }
      await ctx.close();
    }
  } finally { await browser.close(); await new Promise(ok => srv.close(ok)); }
});
