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

test('lineup and vote playtests appear on the back, accept taps, and keep cards in place on phones', { skip: !chromium && !process.env.CI && 'Playwright is not installed' }, async () => {
  const srv = await serve(), base = `http://127.0.0.1:${srv.address().port}`;
  const browser = await chromium.launch();
  try {
    for (const width of [320, 390, 430, 720]) for (const reducedMotion of ['no-preference', 'reduce']) {
      const ctx = await browser.newContext({ viewport: { width, height: width === 320 ? 568 : 844 }, hasTouch: true, isMobile: true, reducedMotion });
      await ctx.route('**/src/env.js', r => r.fulfill({ contentType: 'application/javascript', body: 'window.TTC_ENV={};' }));
      await ctx.route(/gstatic|firebase|cdnjs|googleapis|recaptcha/, r => r.abort());
      await ctx.addInitScript(() => localStorage.setItem('tiger-tac-toe.v4.onboard', JSON.stringify({ done: true, quiet: true, n: 9, speed: true, seen: {} })));
      const p = await ctx.newPage();
      await p.goto(base, { waitUntil: 'load' });
      await p.waitForSelector('[data-act="cpu-go"]');
      for (const kind of ['lineup', 'soon', 'vote']) {
        await p.evaluate(async kind => {
          const L = await import('/src/ui/lineup.js'), V = await import('/src/ui/votes.js'), R = await import('/src/net/releases.js');
          const { state } = await import('/src/ui/app.js');
          const { render } = await import('/src/ui/render.js');
          state.screen = 'menu';
          L.setLineupOpen(false); V.setVotesOpen(false);
          R.setReleases({ pig: true, war: true, ttt: true, c4: true });
          if (kind !== 'vote') {
            if (kind === 'soon') R.setReleases({ pig: false, war: true, ttt: true, c4: true, soon: { pig: '2099-01-05' } });
            L.setLineupOpen(true);
          }
          else {
            const N = await import('/src/net/votes.js'), W = await import('/src/core/votes.js');
            const { serverNow } = await import('/src/net/connect.js');
            const wk = W.voteWeeks(serverNow())[1];
            const at = W.voteTimes(wk, null).open + 60000;
            Date.now = () => at;
            R.setPremiumLive(true);
            N.vote.plans[wk] = { add: { a: 'pig', b: 'war' }, leave: { a: 'ttt', b: 'c4' } };
            V.setVotesOpen(true);
          }
          render();
        }, kind);
        const holder = p.locator(kind === 'lineup' ? '.lunowl .lunowc' : kind === 'soon' ? '.lusoonc' : '.vtcard').filter({ has: p.locator('[data-t="pig"].luplay') }).first();
        const flip = holder.locator('.luflip'), play = holder.locator('.luplay');
        await holder.waitFor();
        await p.waitForTimeout(1000);
        await flip.scrollIntoViewIfNeeded();
        await p.waitForTimeout(600);
        assert.equal(await play.isVisible(), false, `${kind} front at ${width} ${reducedMotion}`);
        const before = await holder.boundingBox();
        if (kind === 'soon') {
          // (the drawings and the widths: a game in rotation has thumbs under its name, so its height is its own, ui/rate.js)
          const art = await holder.locator('.lusm').boundingBox(), regular = await p.locator('.lunowl .lunowc').first().boundingBox(), regularArt = await p.locator('.lunowl .lunowc .lusm').first().boundingBox();
          assert.ok(Math.abs(before.width - regular.width) < 1 && Math.abs(art.height - regularArt.height) < 1, `Coming Soon card matches regular card size at ${width}: ${JSON.stringify({before, regular})}`);
        }
        await flip.tap();
        await p.waitForTimeout(500);
        assert.equal(await play.isVisible(), true, `${kind} back at ${width} ${reducedMotion}`);
        const after = await holder.boundingBox();
        // A vote card opens out when turned (Jared, 22 December 2026): it grows over its row, never moving off its place.
        if (kind === 'vote') assert.ok(after.y <= before.y + 1 && after.y + after.height >= before.y + before.height - 1 && after.x <= before.x + 1 && after.x + after.width >= before.x + before.width - 1 && after.x >= 0 && after.x + after.width <= width + 1, `vote flip opens out over its own place ${JSON.stringify({before, after})}`);
        else assert.ok(Math.abs(before.height - after.height) < 1 && Math.abs(before.y - after.y) < 1, `${kind} flip keeps card in place ${JSON.stringify({before, after})}`);
        assert.ok(await play.evaluate(el => { const r = el.getBoundingClientRect(); return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); }), `${kind} playtest receives touch`);
        // The tap goes through the app's real handler. Free voting opens its Premium prompt.
        await play.tap();
        await p.waitForFunction(kind => kind !== 'vote' ? !!window.state.practice : !!document.querySelector('[data-act="prem-no"]'), kind);
      }
      await ctx.close();
    }
  } finally { await browser.close(); await new Promise(ok => srv.close(ok)); }
});
