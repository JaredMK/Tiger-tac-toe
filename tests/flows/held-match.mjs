// Shared by stops-held.test.mjs and rounds-held.test.mjs: the checkout served, and a match against the computer opened in Chromium.
import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
export let chromium = null;
try { ({ chromium } = require('playwright')); } catch (e) { /* below */ }
const MIME = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
export function serve() {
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

// A page in a match against the computer, two squares of the game dealt, the player's turn.
export async function openMatch(browser, base, type) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await ctx.route('**/src/env.js', r => r.fulfill({ contentType: 'application/javascript', body: 'window.TTC_ENV={};' }));
  await ctx.route('**/matter.min.js', r => r.fulfill({ contentType: 'application/javascript', body: fs.readFileSync(require.resolve('matter-js/build/matter.min.js'), 'utf8') }));   // (Bowling's physics: the site's own copy is staged by its build)
  await ctx.route(/gstatic|firebase|cdnjs|googleapis|recaptcha/, r => r.abort());
  await ctx.addInitScript(() => { try { localStorage.setItem('tiger-tac-toe.v4.onboard', JSON.stringify({ done: true, quiet: true, n: 9, speed: true })); } catch (e) { /* (none) */ } });
  const p = await ctx.newPage(), errors = [];
  p.on('pageerror', e => errors.push(String(e.message))); p.setDefaultTimeout(10000);
  await p.goto(base + '/', { waitUntil: 'load' });
  await p.waitForSelector('[data-act="cpu-go"]');
  await p.tap('[data-act="cpu-go"]'); await p.tap('[data-act="cpu-start"], [data-act="start"]');
  await p.waitForFunction(() => window.state.screen === 'board');
  if (await p.$('.vsintro')) await p.tap('.vsintro');
  await p.waitForFunction(() => !document.querySelector('.vsintro'));
  await p.evaluate(async type => {                              // two squares of the game, the player's turn
    const { newMini } = await import('/src/core/minis.js'), s = window.state;
    for (const i of [0, 4]) s.squares[i].mini = newMini(type, Math.random);
    s.turn = s.cpu === 'X' ? 'O' : 'X'; s.flash = s.done = s.spot = s.lock = null; s.screen = 'board'; s.zoom = null; window.render();
  }, type);
  return { p, errors };
}
