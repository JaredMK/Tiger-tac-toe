#!/usr/bin/env node
'use strict';
// The main menu fits every iPhone in the app (December 2026): Play Computer, Play Human, Active Games (greyed out with
// nothing under way, live with a game held: the page reloaded mid-match; with badges on both), How to Play, Settings, at each iPhone's size with its safe areas (the app's WKWebView runs full screen with
// viewport-fit=cover, so --sat/--sab are the notch's and the home bar's). Every control of the menu must lie inside the
// screen less its safe areas, none over another, and nothing may scroll. Run: node scripts/check-menu-fit.js
const path = require('path'), fs = require('fs'), http = require('http');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
// name, width, height, safe top, safe bottom (portrait)
const PHONES = [['iPhone SE', 320, 568, 20, 0], ['iPhone SE (3rd)', 375, 667, 20, 0], ['iPhone 8 Plus', 414, 736, 20, 0], ['iPhone 13 mini', 375, 812, 50, 34],
  ['iPhone 15', 393, 852, 59, 34], ['iPhone 15 Plus', 430, 932, 59, 34], ['iPhone 16 Pro Max', 440, 956, 62, 34]];
const srv = http.createServer((req, res) => { let p = decodeURIComponent(new URL(req.url, 'http://x').pathname); if (p === '/') p = '/index.html'; let f = path.join(ROOT, p); if (p === '/matter.min.js') f = path.join(ROOT, 'node_modules/matter-js/build/matter.min.js'); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res); });
srv.listen(0, '127.0.0.1', async () => {
  const url = `http://127.0.0.1:${srv.address().port}/`;
  const browser = await chromium.launch();
  let bad = 0;
  for (const [name, w, h, sat, sab] of PHONES) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
    await ctx.addInitScript(([t, b]) => {
      document.addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = `:root { --sat: ${t}px !important; --sab: ${b}px !important; }`; document.head.appendChild(s); });
    }, [sat, sab]);
    const p = await ctx.newPage();
    for (const [cont, find, first] of [[false, false, true], [false, false], [true, false], [true, true]]) {
      if (!first) await p.evaluate(() => localStorage.setItem('tiger-tac-toe.v4.onboard', JSON.stringify({ done: true, quiet: true, n: 9, speed: true })));
      await p.goto(url); await p.waitForSelector(first ? '[data-act="first-go"]' : '[data-act="cpu-go"]', { timeout: 20000 });
      if (cont && !(await p.$('main.menu [data-act="games"]:not([disabled])'))) {
        await p.click('[data-act=\"cpu-go\"]'); await p.waitForSelector('[data-act="start"]'); await p.click('[data-act="start"]');
        await p.waitForTimeout(800);
        await p.reload(); await p.waitForSelector('main.menu [data-act="games"]:not([disabled])', { timeout: 20000 });
      }
      await p.waitForTimeout(1200);                                   // (the panels' entrances)
      if (find) await p.evaluate(async () => {                        // (the fullest: signed in, a daily game on this player's turn (the Your turn card), counts on Play Human and Active Games)
        const A = await import('/src/net/accounts.js'), D = await import('/src/net/daily.js'), R = await import('/src/ui/render.js');
        A.acct.user = A.acct.user || { uid: 'me' }; A.acct.profile = Object.assign(A.acct.profile || {}, { username: 'Maximilian_Long' });
        D.setDaily({ g1: { opp: 'u1', oppName: 'Maximilian_Longname', side: 'X', turn: 'me', dl: Date.now() + 6 * 3600000, sq: 'X...O....', seq: 3, upd: Date.now() }, g2: { opp: 'u2', oppName: 'Bea', side: 'O', turn: 'me', dl: Date.now() + 9 * 3600000, sq: '.........', seq: 1, upd: Date.now() } });
        R.render(); await new Promise(ok => setTimeout(ok, 900));
        for (const a of ['human-go', 'games']) { const b = document.querySelector(`main.menu [data-act="${a}"] b`); if (b && !b.querySelector('.sobadge')) b.insertAdjacentHTML('beforeend', '<i class="sobadge">3</i>'); }
        dispatchEvent(new Event('resize'));
      });
      const r = await p.evaluate(([sat, sab]) => {
        const H = innerHeight, W = innerWidth, out = [];
        if (document.querySelector('.firstgo')) {
          const bubble = document.querySelector('.ccpals .bub')?.getBoundingClientRect();
          if (!bubble?.height || bubble.left < 0 || bubble.right > W) out.push('missing or clipped first match instructions');
          else if (bubble.bottom >= document.querySelector('.firstgo .ptag').getBoundingClientRect().top) out.push('Play tag over instructions');
        }
        const els = [...document.querySelectorAll('main.menu [data-act], main.menu .menu-foot a')].filter(e => e.offsetParent);
        const rs = els.map(e => ({ e: e.dataset.act || e.className, r: e.getBoundingClientRect() }));
        for (const { e, r } of rs) if (r.top < sat - 0.5 || r.bottom > H - sab + 0.5 || r.left < -0.5 || r.right > W + 0.5) out.push(`${e} outside (${Math.round(r.top)}-${Math.round(r.bottom)} of ${sat}-${H - sab})`);
        for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) { const a = rs[i].r, b = rs[j].r; if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) out.push(`${rs[i].e} over ${rs[j].e}`); }
        for (const e of document.querySelectorAll('main.menu .pn b, main.menu .pn span')) if (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflow !== 'visible') out.push(`text cut: ${e.textContent.trim()}`);
        const sc = [...document.querySelectorAll('#app, #app *')].filter(e => e.scrollHeight > e.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(e).overflowY));
        if (sc.length) out.push('scrolls: ' + sc.map(e => e.className || e.id).join(', '));
        if (document.scrollingElement.scrollHeight > H + 1) out.push('the page scrolls');
        return { out, acts: rs.map(x => x.e).join(' '), fit: (document.querySelector('main.menu') || {}).dataset.fit || 0 };
      }, [sat, sab]);
      console.log(`${r.out.length ? 'FAIL' : 'ok  '} ${name} ${w}x${h} ${first ? 'first visit' : cont ? 'a game held' : 'nothing held'}${find ? ' + counts' : ''} (fit ${r.fit})${r.out.length ? ': ' + r.out.join('; ') : ''}`);
      if (r.out.length) bad++;
      if ((r.out.length || process.env.MENU_ALL) && process.env.MENU_SHOTS) { await p.screenshot({ path: path.join(process.env.MENU_SHOTS, `${name.replace(/\W+/g, '_')}-${first ? 'first' : cont ? 'held' : 'plain'}${find ? '-counts' : ''}.png`) }); }
    }
    await ctx.close();
  }
  await browser.close(); srv.close();
  if (bad) { console.error(`${bad} layout(s) failed`); process.exit(1); }
});
