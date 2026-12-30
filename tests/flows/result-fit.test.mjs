// The results screen fits the phone (30 December 2026, Jared: the "It's a tie!" burst ran up under the status bar), in a
// real browser (Chromium, Playwright): the fullest results (a rated daily draw, the four facts; a friend room waiting on a
// rematch; a guest asked to make an account) at each iPhone's size with its safe areas: the burst, the facts and every
// control inside the screen less its safe areas, nothing over another (ui/screens/win.js fitEnd). Run by npm run test:flows.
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
const skip = !chromium && !process.env.CI && 'Playwright is not installed (npm i --no-save playwright)';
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
// width, height, safe top, safe bottom
const PHONES = [[320, 568, 20, 0], [375, 667, 20, 0], [375, 812, 50, 34], [390, 844, 47, 34], [402, 874, 62, 34], [440, 956, 62, 34], [390, 660, 0, 0]];

test('every result fits the phone: the burst whole, the facts and the buttons clear of the edges and of each other', { skip }, async () => {
  const srv = await serve(), base = `http://127.0.0.1:${srv.address().port}`, browser = await chromium.launch(), bad = [];
  const one = async ([w, h, sat, sab]) => {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true, reducedMotion: 'reduce', deviceScaleFactor: process.env.FIT_SHOTS ? 2 : 1 });
    await ctx.route('**/src/env.js', r => r.fulfill({ contentType: 'application/javascript', body: 'window.TTC_ENV={};' }));
    await ctx.route(/gstatic|firebase|cdnjs|googleapis|recaptcha/, r => r.abort());
    await ctx.addInitScript(([t, b]) => {
      try { localStorage.setItem('tiger-tac-toe.v4.onboard', JSON.stringify({ done: true, quiet: true, n: 9, speed: true, seen: {} })); } catch (e) { /* (none) */ }
      document.addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = `.noapp .getapp { display: none !important; } :root { --sat: ${t}px !important; --sab: ${b}px !important; }`; document.head.appendChild(s); });
    }, [sat, sab]);
    const p = await ctx.newPage();
    await p.goto(base + '/', { waitUntil: 'load' });
    await p.waitForSelector('[data-act="cpu-go"]', { timeout: 20000 });
    await p.tap('[data-act="cpu-go"]'); await p.tap('[data-act="start"]');
    await p.waitForFunction(() => window.state.screen === 'board' && !document.querySelector('.vsintro'), null, { timeout: 15000 });
    for (const kind of ['daily-draw', 'daily-draw-app', 'daily-long', 'daily-timeout', 'room-win', 'room-asked', 'cpu-draw', 'cpu-loss']) {
      const out = await p.evaluate(async ([kind, sat, sab]) => {
        const RM = await import('/src/net/room.js'), REL = await import('/src/net/releases.js'), D = await import('/src/net/daily.js'), A = await import('/src/net/accounts.js'), SC = await import('/src/net/statscache.js');
        const s = window.state, daily = kind.startsWith('daily'), online = daily || kind.startsWith('room');
        REL.setLbLive(true);
        s.cpu = online ? null : 'O'; s.practice = null; s.endPick = { list: '', i: 0 };
        s.squares.forEach((q, i) => { q.owner = 'OXOXOXXOX'[i]; });
        s.winner = /draw|long/.test(kind) ? 'draw' : kind === 'cpu-loss' ? 'O' : 'X';
        s.winReason = s.winner === 'draw' ? 'line-none' : kind === 'daily-timeout' ? 'timeout' : 'line'; s.winLine = null;
        const opp = kind === 'daily-long' || kind === 'daily-timeout' ? 'Maximilian_Long' : 'Hank';
        A.acct.user = online ? { uid: 'me' } : null; A.acct.profile = online ? { username: 'Jared' } : null;
        s.online = online ? { kind: 'mm', mode: daily ? 'daily' : 'friend', game: 'gamegame1', me: 'X', ...(daily ? {} : { room: 'ABCD' }) } : null;
        const rec = { wins: 9, losses: 5, draws: 1 };
        RM.setRoom(online ? { pub: { created: 5, players: { X: { uid: 'me', name: 'Jared' }, O: { uid: 'u2', name: opp } }, result: kind === 'daily-long' ? { unrated: true } : { rated: { X: { delta: 1, after: 1064 } } } } } : null);
        RM.setLobby(kind.startsWith('room') ? { status: 'done', rematch: kind === 'room-asked' ? { O: true } : { X: true } } : null);
        D.setDaily(daily ? { gamegame1: { opp: 'u2', oppName: opp, side: 'X', turn: 'done' } } : {});
        if (online) SC.setH2H('u2', '5:u2', rec);
        document.documentElement.classList.toggle('noapp', kind.endsWith('-app'));   // (the iPhone app: no App Store link)
        s.screen = 'win'; window.render();
        await document.fonts.ready; window.render();
        await new Promise(ok => setTimeout(ok, 2700));                  // (the facts' longest wait)
        const m = document.querySelector('main.win-scr'), H = innerHeight, W = innerWidth, off = [];
        const box = e => e.getBoundingClientRect(), nm = e => e.dataset.act || e.getAttribute('class');
        const els = [...m.querySelectorAll('.winburst .bst, .endhero .pc, .endttl .bub, .endboard, .bbadge, [data-act], .acctask, .rmbub, .getapp')].filter(e => box(e).width);
        for (const e of els) { const r = box(e); if (r.top < sat || r.bottom > H - sab || r.left < -0.5 || r.right > W + 0.5) off.push(`${nm(e)} outside (${Math.round(r.left)}-${Math.round(r.right)}, ${Math.round(r.top)}-${Math.round(r.bottom)} of ${sat}-${H - sab})`); }
        const row = [...m.querySelectorAll('.endttl, .endmid, .endgo .pn, .rmline, .acctask, .endsmall')].filter(e => box(e).height).map(e => ({ e, r: box(e) }));
        for (let k = 1; k < row.length; k++) if (row[k].r.top < row[k - 1].r.bottom - 1.5) off.push(`${nm(row[k].e)} over ${nm(row[k - 1].e)}`);
        const T = box(m.querySelector('.endttl .bub'));
        for (const e of m.querySelectorAll('.endhero .pc')) if (box(e).bottom > T.top + 6) off.push('the characters over the headline');
        for (const e of m.querySelectorAll('.bbadge > span')) if (box(e).height > box(e.parentNode).height - 14) off.push(`"${e.textContent}" spills out of its burst`);
        return { off, fit: m.dataset.fit || '0', n: m.querySelectorAll('.bbadge').length, h: Math.round(box(m.querySelector('.win-card')).height), room: Math.round(box(m).height) };
      }, [kind, sat, sab]);
      if (process.env.FIT_SHOTS) { await p.screenshot({ path: `${process.env.FIT_SHOTS}/${w}x${h}-${kind}.png` }); console.log(w, h, kind, JSON.stringify(out)); }
      if (kind === 'daily-draw' && out.n !== 4) bad.push(`${w}x${h}: ${out.n} facts, not the four`);
      bad.push(...out.off.map(t => `${w}x${h} ${kind}: ${t}`));
    }
    await ctx.close();
  };
  try {
    for (let k = 0; k < PHONES.length; k += 4) await Promise.all(PHONES.slice(k, k + 4).map(one));
    assert.deepEqual(bad, []);
  } finally { await browser.close(); srv.close(); }
});
