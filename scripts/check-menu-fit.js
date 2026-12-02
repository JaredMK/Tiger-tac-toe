#!/usr/bin/env node
'use strict';
// The main menu fits every iPhone in the app (December 2026): with and without "Continue match" (a local match left part
// way: the page reloaded mid-match), at each iPhone's size with its safe areas (the app's WKWebView runs full screen with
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
      try { localStorage.setItem('tiger-tac-toe.v4.onboard', JSON.stringify({ done: true, quiet: true, n: 9, speed: true })); } catch (e) { /* (none) */ }
      document.addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = `:root { --sat: ${t}px !important; --sab: ${b}px !important; }`; document.head.appendChild(s); });
    }, [sat, sab]);
    const p = await ctx.newPage();
    for (const [cont, find] of [[false, false], [true, false], [true, true]]) {
      await p.goto(url); await p.waitForSelector('[data-act="cpu-go"]', { timeout: 20000 });
      if (cont && !(await p.$('[data-act="continue"]'))) {
        await p.click('[data-act=\"cpu-go\"]'); await p.waitForSelector('[data-act="start"]'); await p.click('[data-act="start"]');
        await p.waitForTimeout(800);
        await p.reload(); await p.waitForSelector('[data-act="continue"]', { timeout: 20000 });
      }
      await p.waitForTimeout(1200);                                   // (the panels' entrances)
      if (find && !(await p.$('main.menu [data-act="find-go"]'))) await p.evaluate(() => {   // (the fullest menu: logged in with Daily games, and an online match in progress elsewhere: Back to your match; stood in by copies of Play a Friend)
        const f = document.querySelector('main.menu [data-act="friend-go"]'), c = f.cloneNode(true);
        c.dataset.act = 'find-go'; c.querySelector('b').textContent = 'Back to your match'; c.style.animation = 'none'; f.after(c);
        if (!document.querySelector('main.menu [data-act="games"]')) { const d = f.cloneNode(true); d.dataset.act = 'games'; d.querySelector('b').innerHTML = 'Daily games<i class="sobadge">3</i>'; d.style.animation = 'none'; f.after(d); }   // (logged in: Daily games too)
        dispatchEvent(new Event('resize'));   // (no entrance; measured at once: a later draw of the menu would drop the copy)
      });
      const r = await p.evaluate(([sat, sab]) => {
        const H = innerHeight, W = innerWidth, out = [];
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
      console.log(`${r.out.length ? 'FAIL' : 'ok  '} ${name} ${w}x${h} ${cont ? 'with Continue' : 'plain'}${find ? ' + Find Match' : ''} (fit ${r.fit})${r.out.length ? ': ' + r.out.join('; ') : ''}`);
      if (r.out.length) bad++;
      if ((r.out.length || process.env.MENU_ALL) && process.env.MENU_SHOTS) { await p.screenshot({ path: path.join(process.env.MENU_SHOTS, `${name.replace(/\W+/g, '_')}-${cont ? 'cont' : 'plain'}${find ? '-find' : ''}.png`) }); }
    }
    await ctx.close();
  }
  await browser.close(); srv.close();
  if (bad) { console.error(`${bad} layout(s) failed`); process.exit(1); }
});
