// Two panels in a real browser (Chromium, Playwright; ui/duo.js): the board and the open square side by side wherever the
// window has the room (an unfolded phone both ways up, an iPad both ways up), one screen at a time on a phone; a square
// changed from the board; a move's result on the board only once the move has played; an attempt under way never ended by
// a tap on the board, and still going as the window folds and unfolds. Run by npm run test:flows.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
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
async function boardPage(browser, base, w, h) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true });
  await ctx.route('**/src/env.js', r => r.fulfill({ contentType: 'application/javascript', body: 'window.TTC_ENV={};' }));
  await ctx.route(/gstatic|firebase|cdnjs|googleapis|recaptcha/, r => r.abort());
  await ctx.addInitScript(() => { try { localStorage.setItem('tiger-tac-toe.v4.onboard', JSON.stringify({ done: true, quiet: true, n: 9, speed: true, seen: {} })); } catch (e) { /* (none) */ } });
  const p = await ctx.newPage(), errors = [];
  p.on('pageerror', e => errors.push(String(e.message)));
  await p.goto(base + '/', { waitUntil: 'load' });
  await p.waitForSelector('[data-act="cpu-go"]', { timeout: 20000 });
  await p.tap('[data-act="cpu-go"]'); await p.tap('[data-act="cside"][data-side="X"]'); await p.tap('[data-act="start"]');
  await p.waitForFunction(() => window.state.screen === 'board' && !document.querySelector('.vsintro'), null, { timeout: 15000 });
  // This test injects every game, including admin-only views absent from the opening deal.
  await p.evaluate(async () => { await (await import('/src/ui/views.js')).loadViews(window.TYPES); await document.fonts.ready; });
  return { ctx, p, errors };
}

const skip = !chromium && !process.env.CI && 'Playwright is not installed';
// The boxes of the two halves, as they stand.
const boxes = p => p.evaluate(() => {
  const r = s => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom }; };
  return { board: r('#app > main:not(.zstay) .board'), mini: r('#app .gwrap'), rest: r('#app .duorest'), w: innerWidth, h: innerHeight, scroll: document.scrollingElement.scrollHeight > innerHeight + 1 || document.documentElement.scrollWidth > innerWidth + 1, screen: window.state.screen };
});
// You are X, to move; the squares the test's own games.
const lay = (p, types) => p.evaluate(types => {
  const s = window.state;
  s.cpu = 'O'; s.turn = 'X'; s.setup.human = 'X'; s.screen = 'board'; s.zoom = null; s.flash = s.done = s.spot = null; s.lock = null;
  types.forEach((t, i) => { s.squares[i].owner = null; s.squares[i].mini = window.newMini(t, window.makeRng('duo' + i)); });
  window.render();
}, types);
const NINE = ['ttt', 'dash', 'c4', 'hilo', 'coins', 'hangman', 'bs', 'snakes', 'pig'];
const square = i => `.board > .sq:nth-child(${i + 1})`;


const srv=await serve(),base=`http://127.0.0.1:${srv.address().port}`,browser=await chromium.launch();
let n=0,late=0,lost=0,max=0;const until=Date.now()+900000;
while(Date.now()<until&&n<3000){
 await Promise.all([[951,585],[669,867],[1180,820],[820,1180],[1366,1024],[390,844],[466,678]].map(async([w,h])=>{
  const {ctx,p}=await boardPage(browser,base,w,h);
  try{ const c=await ctx.newCDPSession(p); await c.send('Emulation.setCPUThrottlingRate',{rate:+process.argv[2]||1});
  await p.evaluate(()=>{window.__ev=[];for(const t of ['pointerdown','pointerup','pointercancel','click'])document.addEventListener(t,e=>window.__ev.push([t,e.target.closest&&(e.target.closest('.sq')||{}).className,Math.round(performance.now())]),true)});
  await lay(p,NINE); await p.tap(square(2)); const t=Date.now(); await p.waitForTimeout(500);
  n++; if(!(await boxes(p)).mini){ late++; let ok=false; while(Date.now()-t<6000){ if((await boxes(p)).mini){ok=true;break;} await p.waitForTimeout(50);} const d=Date.now()-t; if(!ok)lost++; else max=Math.max(max,d);
   console.log(w+'x'+h,ok?'late '+d:'LOST',JSON.stringify(await p.evaluate(()=>({ev:window.__ev,scr:window.state.screen,zoom:window.state.zoom,now:Math.round(performance.now())}))));}
  }catch(e){console.log('err',e.message.slice(0,150));} await ctx.close();
 }));}
console.log({n,late,lost,max}); await browser.close(); srv.close();
