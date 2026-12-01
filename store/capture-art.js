'use strict';
// Header / Search Results artwork, step 1: the real board (and a mini-game) cut out of the page at 6x, for store/key-art.js.
// Same clean guest page as store/capture.js. Writes store/raw/art-*.png (not committed).
const fs = require('node:fs'), http = require('node:http'), path = require('node:path');
const ROOT = path.join(__dirname, '..'), OUT = path.join(__dirname, 'raw', 'art');
const MIME = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff2': 'font/woff2' };
const LAUNCH = ['bullseye', 'bump', 'candy', 'coins', 'wordle', 'ttt', 'c4', 'bs', 'hangman', 'hilo', 'pig', 'rl', 'plinko', 'snakes', 'rps', 'war', 'claw', 'mastermind'];
const { board, openMini } = require('./capture.js');
(async () => {
  const srv = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname); if (p === '/') p = '/index.html';
    let f = path.join(ROOT, p); if (p === '/matter.min.js') f = path.join(ROOT, 'node_modules', 'matter-js', 'build', 'matter.min.js');
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); fs.createReadStream(f).pipe(res);
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${srv.address().port}/`;
  const { chromium } = require('playwright');
  const b = await chromium.launch();
  fs.mkdirSync(OUT, { recursive: true });
  const rel = {}; for (const t of fs.readdirSync(path.join(ROOT, 'src', 'games'))) if (!['shared', 'index.js'].includes(t)) rel[t] = LAUNCH.includes(t);
  const page = async () => {
    const ctx = await b.newContext({ viewport: { width: 402, height: 874 }, deviceScaleFactor: 6, hasTouch: true, isMobile: true });
    await ctx.addInitScript(rel => { try { localStorage.setItem('tiger-tac-toe.v4.onboard', JSON.stringify({ done: true, quiet: true, n: 9, speed: false })); localStorage.setItem('tiger-tac-toe.v4.releases', JSON.stringify(rel)); } catch (e) {} }, rel);
    await ctx.route('**/src/env.js', r => r.fulfill({ contentType: 'application/javascript', body: 'window.TTC_ENV={};' }));
    await ctx.route(/gstatic|firebase|cdnjs|googleapis|recaptcha/, r => r.abort());
    const p = await ctx.newPage(); p.on('pageerror', e => console.log('  page error:', e.message));
    await p.goto(url, { waitUntil: 'load' }); await p.waitForSelector('[data-act="cpu-go"]', { timeout: 20000 });
    return { ctx, p };
  };
  const TYPES = ['candy', 'bullseye', 'c4', 'plinko', 'hangman', 'bs', 'snakes', 'rl', 'pig'];
  {
    const { ctx, p } = await page();
    // a board with games in play and no claims, so every square shows its picture
    await p.evaluate(board, [TYPES, {}, [3, 5, 6, 3, 4, 5, 6, 4, 3], 'art']);
    await p.evaluate(() => { state.lastSquare = null; state.lastBy = null; render(); });
    await p.waitForTimeout(1200);
    const el = await p.$('.board'), bb = await el.boundingBox(); console.log('board box', JSON.stringify(bb));
    await p.screenshot({ path: path.join(OUT, 'board.png'), clip: { x: Math.max(0, bb.x - 4), y: bb.y - 4, width: Math.min(402, bb.width + 8), height: bb.height + 8 } });   // (a few px of the page's cream round it, so no miniature is cut at the edge)
    await ctx.close();
  }
  for (const [name, i, plays] of [['c4', 2, 16], ['snakes', 6, 7], ['candy', 0, 7]]) {
    const { ctx, p } = await page();
    await p.evaluate(board, [TYPES, {}, TYPES.map((t, k) => (k === i ? plays : 0)), 'art-' + name]);
    await p.evaluate(openMini, [i]); await p.waitForTimeout(1500);
    const el = await p.$('.gwrap') || await p.$('main.scr.mini');
    console.log(name, JSON.stringify(await el.boundingBox()));
    await el.screenshot({ path: path.join(OUT, name + '.png') });
    await ctx.close();
  }
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
