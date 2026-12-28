// Diagnosis only: how often a tap does nothing. node diag/probe.mjs <root of a checkout> <minutes>
import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = path.resolve(process.argv[2]), MIN = +process.argv[3];
const MIME = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
const srv = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname); if (p === '/') p = '/index.html';
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
});
await new Promise(ok => srv.listen(0, '127.0.0.1', ok));
const base = `http://127.0.0.1:${srv.address().port}`, browser = await chromium.launch();
const n = {}, lost = {}, late = {}, until = Date.now() + MIN * 60000;
async function tap(p, name, sel, ok) {
  n[name] = (n[name] || 0) + 1;
  await p.evaluate(() => { window.__log.length = 0; window.__mark = true; });
  const at = await p.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round); }, sel);
  await p.tap(sel, { timeout: 8000 });
  const t = Date.now(); let good = false;
  while (Date.now() - t < 5000 && !(good = await p.evaluate(ok))) await p.waitForTimeout(25);
  if (good) { if (Date.now() - t > 500) late[name] = (late[name] || 0) + 1; return true; }
  lost[name] = (lost[name] || 0) + 1;
  console.log('LOST', name, JSON.stringify({ at, ...(await p.evaluate(() => ({ same: !!window.__mark, now: Math.round(performance.now()), scr: window.state && window.state.screen, zoom: window.state && window.state.zoom, log: window.__log }))) }));
  return false;
}
async function one([w, h]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true });
  try {
    await ctx.route('**/src/env.js', r => r.fulfill({ contentType: 'application/javascript', body: 'window.TTC_ENV={};' }));
    await ctx.route(/gstatic|firebase|cdnjs|googleapis|recaptcha/, r => r.abort());
    await ctx.addInitScript(() => {
      try { localStorage.setItem('tiger-tac-toe.v4.onboard', JSON.stringify({ done: true, quiet: true, n: 9, speed: true, seen: {} })); } catch (e) { /* none */ }
      window.__log = [];
      const say = (k, e) => window.__log.push([Math.round(performance.now()), k, e.pointerType || '', e.target.closest ? (e.target.closest('[data-act]') || { dataset: {} }).dataset.act || e.target.className || e.target.tagName : '', e.clientX | 0, e.clientY | 0]);
      for (const t of ['pointerdown', 'pointerup', 'pointercancel', 'touchstart', 'touchend', 'touchcancel', 'mousedown', 'mouseup', 'contextmenu', 'click']) window.addEventListener(t, e => say(t, e), true);
      window.addEventListener('click', e => { if (e.defaultPrevented) say('click-prevented', e); });
    });
    const p = await ctx.newPage(); await p.goto(base + '/', { waitUntil: 'load' });
    await p.waitForSelector('[data-act="cpu-go"]', { timeout: 20000 });
    if (!await tap(p, 'menu', '[data-act="cpu-go"]', () => !!document.querySelector('[data-act="cside"]'))) return;
    await p.tap('[data-act="cside"][data-side="X"]');
    if (!await tap(p, 'start', '[data-act="start"]', () => window.state.screen === 'board')) return;
    await p.waitForFunction(() => !document.querySelector('.vsintro'), null, { timeout: 15000 });
    for (let k = 0; k < 12; k++) {
      await p.evaluate(() => { const s = window.state; s.cpu = 'O'; s.turn = 'X'; s.screen = 'board'; s.zoom = null; s.flash = s.done = s.spot = null; s.lock = null; window.render(); });
      await p.waitForTimeout(k % 3 ? 0 : 600);
      if (!await tap(p, 'square', '.board > .sq:nth-child(3)', () => window.state.screen === 'mini')) return;
    }
  } catch (e) { console.log('err', String(e.message).slice(0, 200).replace(/\n/g, ' ')); } finally { await ctx.close(); }
}
while (Date.now() < until) await Promise.all([[951, 585], [669, 867], [1180, 820], [820, 1180], [1366, 1024], [390, 844], [466, 678]].map(one));
console.log('TOTAL', JSON.stringify({ n, lost, late }));
await browser.close(); srv.close();
