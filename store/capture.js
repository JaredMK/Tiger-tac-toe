'use strict';
// App Store screenshots, step 1: the real game UI, captured from this checkout's page in Playwright's Chromium at
// SIZE (default 402x874 @3 = 1206x2622). A clean guest session: src/env.js stubbed (no Firebase project, so no staging
// badge, nothing online, nothing reported), the launch lineup's release switches, the state set through the page's own
// names (src/ui/debug.js), as scripts/app-screenshots.js does. Writes store/raw/*.png (not committed).
//   node store/capture.js [name,…]     then: node store/compose.js
const fs = require('node:fs'), http = require('node:http'), path = require('node:path');
const [VW, VH] = (process.env.SIZE || '402x874').split('x').map(Number);   // the phone's CSS size, captured at 3x: 402x874 = 1206x2622, 393x852 = 1179x2556
const ROOT = path.join(__dirname, '..'), OUT = path.join(__dirname, 'raw', `${VW * 3}x${VH * 3}`);
const ONLY = process.argv[2] ? process.argv[2].split(',') : null;
const LAUNCH = ['bullseye', 'bump', 'candy', 'coins', 'wordle', 'ttt', 'c4', 'bs', 'hangman', 'hilo', 'pig', 'rl', 'plinko', 'snakes', 'rps', 'war', 'claw', 'mastermind'];
const MIME = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff2': 'font/woff2' };
const serve = () => new Promise(resolve => {
  const srv = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname); if (p === '/') p = '/index.html';
    let f = path.join(ROOT, p); if (p === '/matter.min.js') f = path.join(ROOT, 'node_modules', 'matter-js', 'build', 'matter.min.js');
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); fs.createReadStream(f).pipe(res);
  });
  srv.listen(0, '127.0.0.1', () => resolve({ srv, url: `http://127.0.0.1:${srv.address().port}/` }));
});
const sleep = ms => new Promise(r => setTimeout(r, ms));

// ---- in the page ----
// A match against the computer with these nine games, a few moves played into each open square by the engine's own
// random legal moves (so every miniature is a real position), then the owners set.
async function board([types, owners, plays, seed]) {
  const E = await import('/src/core/engine.js'), G = await import('/src/games/index.js');
  for (let k = 0; k < 150 && !G.VIEWS.ready; k++) await new Promise(r => setTimeout(r, 100));
  for (let k = 0; k < 80 && !physicsReady(); k++) await new Promise(r => setTimeout(r, 100));
  const rng = E.makeRng(seed);
  Object.assign(state, E.newMatch(rng, { games: types }), { screen: 'board', zoom: null, flash: null, done: null, spot: null, stamp: null, drawStamp: null, winner: null, stats: null });
  state.online = null; state.sc = null; state.practice = null; state.starter = null; state.guided = null;
  state.cpu = 'O'; state.cpuLevel = 'normal'; state.setup.human = 'X'; state.setup.vs = 'cpu';
  state.setup.names = { X: 'You', O: 'Computer' }; state.names = state.setup.names;
  types.forEach((t, i) => { state.squares[i].mini = E.newMini(t, E.makeRng(seed + ':' + i)); state.squares[i].owner = null; });
  const mrng = E.makeRng(seed + ':m');
  for (let i = 0; i < 9; i++) {
    let n = plays[i] || 0, guard = 0;
    while (n > 0 && guard++ < 60) {
      const sq = state.squares[i]; if (sq.owner) break;
      const keep = JSON.stringify(sq.mini);
      const m = E.randomLegalMove(sq.mini, state.turn, mrng); if (m == null) { state.turn = E.other(state.turn); continue; }
      const r = E.playMove(state, i, m, mrng);
      if (!r || !r.ok) { state.turn = E.other(state.turn); continue; }
      const again = state.flash && state.flash.kind === 'again';
      E.endFlash(state, false); state.flash = null; state.done = null; state.lock = null; state.winner = null;
      if (state.squares[i].owner || state.squares[i].mini.type !== types[i]) { state.squares[i].mini = JSON.parse(keep); state.squares[i].owner = null; continue; }   // (never a claim or a reset here: the owners are set below)
      if (!again) n--;
    }
  }
  for (const [i, s] of Object.entries(owners)) state.squares[i].owner = s;
  state.turn = 'X'; state.lock = null; state.flash = null; state.done = null; state.spot = null; state.stamp = null; state.winner = null; state.screen = 'board'; state.zoom = null;
  const last = Object.keys(owners).map(Number).filter(i => owners[i] === 'O').pop();
  if (last != null) { state.lastSquare = last; state.lastBy = 'O'; }
  state.moves = 14;
  render();
  return state.squares.map(s => s.mini.type + (s.owner ? ':' + s.owner : '')).join(' ');
}
async function openMini([i]) { state.screen = 'mini'; state.zoom = i; state.draft = ''; state.sel = []; state.notice = null; state.flash = null; state.done = null; render(); return state.squares[i].mini.type; }

async function main() {
  const { chromium } = require('playwright');
  const { srv, url } = await serve();
  const b = await chromium.launch();
  fs.mkdirSync(OUT, { recursive: true });
  const rel = {}; for (const t of fs.readdirSync(path.join(ROOT, 'src', 'games'))) if (!['shared', 'index.js'].includes(t)) rel[t] = LAUNCH.includes(t);
  const page = async () => {
    const ctx = await b.newContext({ viewport: { width: VW, height: VH }, deviceScaleFactor: 3, hasTouch: true, isMobile: true });
    await ctx.addInitScript(rel => { try { localStorage.setItem('tiger-tac-toe.v4.onboard', JSON.stringify({ done: true, quiet: true, n: 9, speed: false })); localStorage.setItem('tiger-tac-toe.v4.releases', JSON.stringify(rel)); } catch (e) { /* (none) */ } }, rel);
    await ctx.route('**/src/env.js', r => r.fulfill({ contentType: 'application/javascript', body: 'window.TTC_ENV={};' }));
    await ctx.route(/gstatic|firebase|cdnjs|googleapis|recaptcha/, r => r.abort());
    const p = await ctx.newPage(); p.on('pageerror', e => console.log('  page error:', e.message));
    await p.goto(url, { waitUntil: 'load' }); await p.waitForSelector('[data-act="cpu-go"]', { timeout: 20000 });
    return { ctx, p };
  };
  const shot = async (p, name, wait = 500) => { await p.evaluate(() => document.fonts.ready); await sleep(wait); await p.screenshot({ path: path.join(OUT, name + '.png') }); console.log('  ' + name + '.png'); };
  const want = n => !ONLY || ONLY.includes(n);
  const BOARD = [['candy', 'bullseye', 'c4', 'plinko', 'hangman', 'bs', 'snakes', 'rl', 'pig'], { 0: 'X', 2: 'O', 4: 'X', 7: 'O' }, [0, 3, 0, 3, 0, 5, 6, 0, 3], 'store'];
  module.exports.steps && await module.exports.steps({ page, shot, want, board, openMini, BOARD, sleep, url });
  await b.close(); srv.close();
}
module.exports = { board, openMini };
if (require.main === module) { module.exports.steps = require('./capture-steps.js'); main().catch(e => { console.error(e); process.exit(1); }); }
