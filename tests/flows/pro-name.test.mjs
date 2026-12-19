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

test('premium stars follow long player names and fit the match header at phone widths', { skip: !chromium && !process.env.CI && 'Playwright is not installed' }, async () => {
 const srv = await serve(), base = `http://127.0.0.1:${srv.address().port}`, browser = await chromium.launch();
 try { for (const width of [320,360,390]) {
  const ctx = await browser.newContext({viewport:{width,height:700},isMobile:true,hasTouch:true});
  await ctx.route('**/src/env.js', r => r.fulfill({contentType:'application/javascript',body:'window.TTC_ENV={};'}));
  await ctx.route(/gstatic|firebase|cdnjs|googleapis|recaptcha/, r => r.abort());
  await ctx.addInitScript(() => localStorage.setItem('tiger-tac-toe.v4.onboard', JSON.stringify({done:true,quiet:true,n:9,speed:true,seen:{}})));
  const p = await ctx.newPage(); await p.goto(base); await p.waitForSelector('[data-act="cpu-go"]');
  await p.tap('[data-act="cpu-go"]'); await p.tap('[data-act="start"]');
  await p.waitForFunction(() => window.state.screen === 'board' && !document.querySelector('.vsintro'));
  await p.evaluate(async () => {
   const A = await import('/src/net/accounts.js'), R = await import('/src/net/releases.js'), P = await import('/src/net/pro.js'), RM = await import('/src/net/room.js');
   R.setPremiumLive(true); A.acct.user={uid:'me'}; A.acct.premium=A.premiumOf({on:true,via:'admin',at:1}); P.proKnown('other',true);
   RM.setRoom({pub:{players:{X:{uid:'me',name:'AReallyLongPlayerName'},O:{uid:'other',name:'AnotherLongPlayerName'}}}});
   window.state.online={kind:'mm',me:'X'}; window.state.cpu=[]; window.state.setup.names={X:'AReallyLongPlayerName',O:'AnotherLongPlayerName'}; window.render();
  });
  await p.waitForTimeout(300);
  const errors = await p.evaluate(() => [...document.querySelectorAll('.hdr .tside')].flatMap(el => {
   const star=el.querySelector('.prostar'), n=el.querySelector('.nmt'), nm=el.querySelector('.nm');
   if(!star || !n || star.previousElementSibling !== n) return ['badge does not follow name'];
   const s=star.getBoundingClientRect(), r=n.getBoundingClientRect(), box=el.getBoundingClientRect(), toon=el.querySelector('.tg').getBoundingClientRect(), namebox=nm.getBoundingClientRect();
   return [s.right > namebox.right+1 && 'badge outside name width', s.left < toon.right && s.right > toon.left && 'badge overlaps character', s.left < r.right-1 && 'overlap', s.right > box.right+1 && 'badge outside side', s.bottom > box.bottom+1 && 'badge below side', getComputedStyle(star).position !== 'static' && 'badge is positioned'].filter(Boolean);
  }));
  assert.deepEqual(errors,[],`${width}px`); await ctx.close();
 }} finally {await browser.close();await new Promise(ok=>srv.close(ok));}
});
