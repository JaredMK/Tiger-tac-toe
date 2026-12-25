// Push to production on a game's admin page (Chromium, Playwright): the real page with the server's two calls stood in for.
// Nothing is written before the confirm, only this game's settings are sent, unsaved edits stop it, and production's own
// admin page has no such button.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const ENV = require('../../functions/envRules.js');
let chromium = null;
try { ({ chromium } = require('playwright')); } catch (e) { /* below */ }
const MIME = { '.html': 'text/html', '.js': 'application/javascript', '.mjs': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
function serve() {
  const srv = http.createServer((req, res) => {
    const f = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' });
    fs.createReadStream(f).pipe(res);
  });
  return new Promise(ok => srv.listen(0, '127.0.0.1', () => ok(srv)));
}
const side = (env, values) => ({ env, values, times: { tune: {}, log: [] } });
const DATA = { roots: ENV.ROOTS,
  here: side('staging', { releases: { rps: true }, 'config/tune': { rps: { goal: 4 }, war: { goal: 5 } }, 'config/text': { rps: { play: 'Pick a throw.' } } }),
  peer: side('production', { releases: { rps: false }, 'config/tune': { rps: { goal: 3 }, war: { goal: 3 } } }) };

test('a game\'s page: Push to production shows the changes, asks, then sends that game\'s settings alone', { skip: !chromium && !process.env.CI && 'Playwright is not installed' }, async () => {
  const srv = await serve(), base = `http://127.0.0.1:${srv.address().port}`;
  const browser = await chromium.launch();
  const open = async (vp, staging) => {
    const ctx = await browser.newContext({ viewport: vp });
    await ctx.route('**/src/env.js', r => r.fulfill({ contentType: 'application/javascript', body: `window.TTC_ENV={config:{},staging:${staging}};window.TTT_FIREBASE={offline:true};` }));
    await ctx.route(/gstatic|firebase|googleapis/, r => r.abort());
    const p = await ctx.newPage(), errors = [];
    p.on('pageerror', e => errors.push(String(e.message)));
    await p.goto(base + '/admin.html#games/rps', { waitUntil: 'load' });
    await p.evaluate(async data => {
      const A = window.TTC_ADMIN; window.calls = []; window.data = data;
      await A.loadMetas(); A.ready();
      A.ctl = { config: {}, secretsSet: {}, bots: {}, botStats: {}, alertStats: {}, features: {}, releases: {}, runCfg: {}, bullsCfg: {}, wheelsCfg: {}, plinkoCfg: {}, pigCfg: {}, roadsCfg: {}, oddCfg: {}, attCfg: { headcount: {}, flash: {}, snapshot: {} }, fingCfg: { skyhop: {}, scoop: {}, bowling: {}, pinball: {} }, alertLog: [], tune: {}, ai: {}, anim: {}, timer: {}, clients: {}, allow: {} };
      A.fb = { fns: null, fnM: { httpsCallable: (_, name) => async d => { window.calls.push([name, d]); return { data: name === 'envCompare' ? window.data : window.answer || { ok: true, applied: d.items.length, same: 0, versions: { rps: 2 } } }; } } };
      A.draw();
    }, DATA);
    return { p, errors };
  };
  const names = p => p.evaluate(() => window.calls.map(c => c[0]));
  try {
    for (const vp of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
      const { p, errors } = await open(vp, true);
      await p.click('[data-gamepush="rps"]');
      await p.waitForSelector('#pushBox .envask');
      if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/push-${vp.width}.png` });
      const box = await p.locator('#pushBox .envconf').boundingBox();
      assert.ok(box.x >= 0 && box.x + box.width <= vp.width && box.y >= 0 && box.y + box.height <= vp.height, 'the whole question is on screen');
      await p.click('#pushBox [data-envno]');
      assert.equal(await p.locator('#pushBox .envask').count(), 0);
      assert.deepEqual(await names(p), ['envCompare'], 'Cancel writes nothing');
      await p.click('[data-gamepush="rps"]');
      await p.dblclick('#pushBox [data-envgo]', { timeout: 4000 }).catch(() => {});
      await p.waitForSelector('#pushBox .envres.ok');
      const sent = (await p.evaluate(() => window.calls)).filter(c => c[0] === 'envApply');
      assert.equal(sent.length, 1, 'sent once');
      assert.deepEqual(sent[0][1], { to: 'peer', items: [{ path: 'config/tune/rps/goal', from: 4, was: 3 }, { path: 'config/text/rps/play', from: 'Pick a throw.', was: null }].sort((a, b) => sent[0][1].items.findIndex(i => i.path === a.path) - sent[0][1].items.findIndex(i => i.path === b.path)) });
      if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/pushed-${vp.width}.png` });
      // An unsaved edit: refused, and the edit kept.
      const f = p.locator('#gamePage input[type="number"]').first();
      await f.fill('5'); await f.dispatchEvent('change');
      const n = (await names(p)).length;
      await p.click('[data-gamepush="rps"]');
      await p.waitForFunction(() => /Save first/.test(document.body.innerText));
      assert.equal((await names(p)).length, n, 'nothing asked of the server'); assert.equal(await f.inputValue(), '5');
      assert.deepEqual(errors, []);
    }
    const { p } = await open({ width: 1280, height: 800 }, false);
    assert.equal(await p.locator('[data-gamesave="rps"]').count(), 1); assert.equal(await p.locator('[data-gamepush]').count(), 0, 'production has no such button');
  } finally { await browser.close(); srv.close(); }
});
