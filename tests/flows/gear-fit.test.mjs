// A dressed character stays inside the square it wins (December 2026), in a real browser (Chromium, Playwright): the
// room each accessory paints (ui/gear.js GEAR_BOUNDS) measured again from its drawing, and a fully dressed X and O on a
// claimed square at 320, 360, 390 and 430 px, clear of the # lines in all nine places. Run by npm run test:flows.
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

test('a dressed character stays inside the square it wins: every piece measured, both sides, nine places, four widths', { skip }, async () => {
  const srv = await serve(), base = `http://127.0.0.1:${srv.address().port}`, browser = await chromium.launch();
  try {
    for (const [w, h] of [[320, 568], [360, 640], [390, 844], [430, 932]]) {
      const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' });
      await ctx.route('**/src/env.js', r => r.fulfill({ contentType: 'application/javascript', body: 'window.TTC_ENV={};' }));
      await ctx.route(/gstatic|firebase|cdnjs|googleapis|recaptcha/, r => r.abort());
      await ctx.addInitScript(() => { try { localStorage.setItem('tiger-tac-toe.v4.onboard', JSON.stringify({ done: true, quiet: true, n: 9, speed: true, seen: {} })); } catch (e) { /* (none) */ } });
      const p = await ctx.newPage();
      await p.goto(base + '/', { waitUntil: 'load' });
      if (w === 320) {
        const off = await p.evaluate(async () => {
          const G = await import('/src/ui/gear.js'), out = [], c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true });
          c.width = c.height = 880;                                 // (the grid with 60 round it, four pixels a unit)
          for (const id of Object.keys(G.GEAR_ITEMS)) for (const s of ['X', 'O']) {
            const img = new Image();
            img.src = 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-60 -60 220 220" width="880" height="880">${G.GEAR_ITEMS[id].draw(s)}</svg>`);
            await img.decode(); g.clearRect(0, 0, 880, 880); g.drawImage(img, 0, 0);
            const d = g.getImageData(0, 0, 880, 880).data, b = [880, 880, 0, 0];
            for (let y = 0; y < 880; y++) for (let x = 0; x < 880; x++) if (d[(y * 880 + x) * 4 + 3] > 20) { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x + 1); b[3] = Math.max(b[3], y + 1); }
            const real = b.map(v => v / 4 - 60), said = (G.GEAR_BOUNDS[id] || {})[s];
            if (!said || real.some((v, k) => Math.abs(v - said[k]) > 1.5)) out.push(`${id} ${s}: ${real} (GEAR_BOUNDS ${said})`);
          }
          return out;
        });
        assert.deepEqual(off, [], 'GEAR_BOUNDS matches the drawings');
      }
      await p.waitForSelector('[data-act="cpu-go"]', { timeout: 20000 });
      await p.tap('[data-act="cpu-go"]'); await p.tap('[data-act="start"]');
      await p.waitForFunction(() => window.state.screen === 'board' && !document.querySelector('.vsintro'), null, { timeout: 15000 });
      const bad = await p.evaluate(async () => {
        const G = await import('/src/ui/gear.js'), { toonFit } = await import('/src/ui/art.js'), out = [];
        window.state.cpu = []; window.state.squares.forEach((q, i) => { q.owner = i % 2 ? 'X' : 'O'; });
        window.render();
        const looks = [null, ...G.gearIds('head').flatMap(head => G.gearIds('hands').flatMap(hands => G.gearIds('feet').map(feet => ({ head, face: 'stars', neck: 'scarf', hands, feet }))))];
        document.querySelectorAll('.board .sq').forEach((sq, i) => {
          const box = sq.getBoundingClientRect(), cs = getComputedStyle(sq), pad = k => Math.max(0, parseFloat(cs['padding' + k]) || 0), host = sq.querySelector('.own-ov');
          const s = host.querySelector('.pc').getBoundingClientRect();
          for (const p of ['X', 'O']) for (const look of looks) {
            const [x, y, size] = G.fitBox(p, look), u = s.width / size, on = Object.values(look || {}).map(id => G.GEAR_BOUNDS[id][p]);
            on.push([5, 5, 95, 95]);
            const l = s.left + (Math.min(...on.map(b => b[0])) - x) * u, t = s.top + (Math.min(...on.map(b => b[1])) - y) * u;
            const r = s.left + (Math.max(...on.map(b => b[2])) - x) * u, b = s.top + (Math.max(...on.map(c => c[3])) - y) * u;
            if (l < box.left + pad('Left') || t < box.top + pad('Top') || r > box.right - pad('Right') || b > box.bottom - pad('Bottom')) out.push(`square ${i} ${p} ${JSON.stringify(look)}`);
          }
        });
        if (!toonFit('X').includes('viewBox="0 0 100 100"')) out.push('a bare character changed size');
        return out;
      });
      assert.deepEqual(bad.slice(0, 5), [], `${w}x${h}`);
      await ctx.close();
    }
  } finally { await browser.close(); srv.close(); }
});
