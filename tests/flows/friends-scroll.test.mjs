// Challenge a friend lists every friend: more than three scroll in their own box, on the real page at phone widths.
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

test('every friend can be scrolled to, the page and the list keep their place, and three or fewer stay a plain list', { skip: !chromium && !process.env.CI && 'Playwright is not installed' }, async () => {
  const srv = await serve(), base = `http://127.0.0.1:${srv.address().port}`, browser = await chromium.launch();
  const SHOTS = process.env.SHOTS;                                   // (a folder: a picture at each size)
  try {
    for (const [width, height] of [[320, 568], [360, 640], [390, 660], [390, 844], [430, 932]]) {
      const ctx = await browser.newContext({ viewport: { width, height }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
      await ctx.route('**/src/env.js', r => r.fulfill({ contentType: 'application/javascript', body: 'window.TTC_ENV={};' }));
      await ctx.route(/gstatic|firebase|cdnjs|googleapis|recaptcha/, r => r.abort());
      await ctx.addInitScript(() => localStorage.setItem('tiger-tac-toe.v4.onboard', JSON.stringify({ done: true, quiet: true, n: 9, speed: true, seen: {} })));
      const p = await ctx.newPage(); await p.goto(base); await p.waitForSelector('[data-act="cpu-go"]');
      const show = n => p.evaluate(async n => {
        const A = await import('/src/net/accounts.js'), S = await import('/src/net/social.js');
        A.setAcct({ user: { uid: 'me', email: '' }, profile: { username: 'Jared' }, active: null, ready: true, admin: false });
        const names = ['alec', 'BigTimeGamer', 'Casey', 'drbeth', 'Ellis', 'Hank', 'Jordan', 'mycash94', 'Priya', 'Riley', 'WWWWWWWWWWWW'].slice(0, n);
        const T = Date.now();
        S.setSocial({ friends: Object.fromEntries(names.map((name, i) => ['f' + i, { name }])), reqs: {}, out: {}, blocks: {}, chIn: {}, chOut: { k: { to: 'z', name: 'ajs414', at: T, exp: T + 8e7, status: 'pending', kind: 'daily' } } });
        window.state.screen = 'friend'; window.render();
      }, n);
      await show(11); await p.waitForTimeout(500);
      const at = `${width}x${height}`;
      const look = () => p.evaluate(() => {
        const l = document.querySelector('.frlist'), v = l.getBoundingClientRect(), box = document.querySelector('.setup-box');
        const whole = [...l.querySelectorAll('.sorow')].filter(r => { const b = r.getBoundingClientRect(); return b.top >= v.top - 1 && b.bottom <= v.bottom + 1; }).map(r => r.querySelector('.sonm').textContent);
        const cue = d => { const c = l.querySelector('.tplcue.' + d); return !c || c.classList.contains('off') ? null : c.textContent.trim(); };
        return { rows: l.querySelectorAll('.sorow').length, whole, up: cue('up'), dn: cue('dn'), top: l.scrollTop, h: v.height, wide: box.scrollWidth > box.clientWidth || l.scrollWidth > l.clientWidth, search: document.getElementById('sosearch').getBoundingClientRect().bottom };
      });
      const a = await look();
      if (SHOTS) await p.screenshot({ path: `${SHOTS}/friends-${at}.png` });
      assert.equal(a.rows, 11, at); assert.equal(a.whole.length, 3, at + ': three whole rows'); assert.equal(a.dn, '8 more', at); assert.equal(a.up, null, at);
      assert.ok(!a.wide, at + ': nothing past the sides'); assert.ok(a.search <= height, at + ': the search is still on the screen');
      await p.tap('.frlist .tplcue.dn button'); await p.waitForTimeout(700);
      const b = await look(); assert.ok(b.top > 100, at + ': N more goes on'); assert.ok(b.up && b.dn, at);
      await p.evaluate(() => window.render()); assert.equal((await look()).top, b.top, at + ': a redraw keeps the place');
      await p.evaluate(() => { document.querySelector('.frlist').scrollTop = 9999; }); await p.waitForTimeout(200);
      const c = await look(); assert.equal(c.dn, null, at); assert.equal(c.whole.at(-1).startsWith('WWWW'), true, at + ': the last friend is reached');
      if (SHOTS) await p.screenshot({ path: `${SHOTS}/friends-${at}-end.png` });
      await show(3); await p.waitForTimeout(100);
      assert.equal(await p.locator('.frlist.long').count(), 0, at); assert.equal(await p.locator('.frlist .sorow').count(), 3, at);
      await ctx.close();
    }
  } finally { await browser.close(); srv.close(); }
});
