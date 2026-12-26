// Challenge on the profile's Friends page with fewer than 9 mini-games picked: never a grey button with no reason; a tap opens
// Challenge a friend with its Mini-games list up, and Select all lets a challenge go again. On the real page in Chromium.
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

test('too few mini-games picked: Challenge on the Friends page opens the list that says so; Select all and Done, and every Challenge works', { skip: !chromium && !process.env.CI && 'Playwright is not installed' }, async () => {
  const srv = await serve(), browser = await chromium.launch(), SHOTS = process.env.SHOTS;
  try {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    await ctx.route('**/src/env.js', r => r.fulfill({ contentType: 'application/javascript', body: 'window.TTC_ENV={};' }));
    await ctx.route(/gstatic|firebase|cdnjs|googleapis|recaptcha/, r => r.abort());
    await ctx.addInitScript(() => localStorage.setItem('tiger-tac-toe.v4.onboard', JSON.stringify({ done: true, quiet: true, n: 9, speed: true, seen: {} })));
    const p = await ctx.newPage(); await p.goto(`http://127.0.0.1:${srv.address().port}`); await p.waitForSelector('[data-act="cpu-go"]');
    await p.evaluate(async () => {
      const A = await import('/src/net/accounts.js'), S = await import('/src/net/social.js'), P = await import('/src/ui/screens/profile.js'), R = await import('/src/net/releases.js');
      A.setAcct({ user: { uid: 'me', email: '' }, profile: { username: 'Jared' }, active: null, ready: true, admin: false });
      const T = Date.now();
      S.setSocial({ friends: { f1: { name: 'drbeth' }, f2: { name: 'mycash94' }, f3: { name: 'Priya' } }, reqs: {}, out: {}, blocks: {}, chIn: {}, chOut: { k: { to: 'f1', name: 'drbeth', at: T, exp: T + 8e7, status: 'pending', kind: 'daily' } } });
      P.setProf({ uid: 'me', own: true, user: { username: 'Jared' }, opps: [], oppsAll: [], hist: [] });
      window.state.setup.foff = R.friendTypes().slice(8);
      window.state.screen = 'proffriends'; window.render();
    });
    const btn = '.pfrow [data-act="so-ch"][data-name="Priya"]';
    assert.equal(await p.locator('.pfrow .sosent').count(), 1, 'the one already challenged says Sent');
    assert.equal(await p.locator('.pfrow [data-act="so-ch"]:disabled').count(), 0, 'the others are not grey');
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/pick-friends.png` });
    await p.tap(btn); await p.waitForTimeout(600);
    assert.equal(await p.locator('.gsheet .gsh-warn').textContent(), 'Pick at least 9', 'the list, open, saying why');
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/pick-sheet.png` });
    await p.tap('.gsheet [data-act="games-all"]'); await p.tap('.gsheet .gdone'); await p.waitForTimeout(400);
    assert.equal(await p.locator('.gsheet').count(), 0);
    assert.equal(await p.locator('.frlist [data-act="so-ch"]:disabled').count(), 0, 'every Challenge works again');
    assert.equal(await p.locator('.frlist [data-act="so-ch"]').count(), 2);
  } finally { await browser.close(); srv.close(); }
});
