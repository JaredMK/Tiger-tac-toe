#!/usr/bin/env node
'use strict';
// The offline demo, tested as it will be served (npm run check:demo; builds dist-demo.zip first unless --no-build): the zip
// unpacked and served by a plain static server, opened four ways (on its own; in an iframe sandboxed with allow-scripts,
// allow-same-origin and allow-popups, the usual portal's; in an iframe sandboxed with allow-scripts alone, an opaque origin
// with no storage and no popups; from file://), every way with the network blocked: nothing may leave the page (every
// request is recorded, any not for the two documents fails the run), and no script error or security-policy refusal may
// appear. In each: the menu has only what applies (Play Computer, How to Play, Settings, the App Store button), Settings and
// the setup hide what needs an account, the board is the fixed one of nine (and the same after a rematch), every square opens,
// a square is played against the computer, and the win and loss screens carry "Get the full game on iPhone" (a link that opens
// a new tab where the frame allows popups) and fit a short phone. Screenshots go to _shots/demo (or the first argument).
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const zlib = require('node:zlib');
const { execFileSync } = require('node:child_process');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..');
const ZIP = path.join(ROOT, 'dist-demo.zip'), SHOTS = path.resolve(process.argv.find((a, i) => i > 1 && !a.startsWith('--')) || path.join(ROOT, '_shots', 'demo'));
const STORE = 'https://apps.apple.com/app/apple-store/id6841026107?pt=129342784&ct=share&mt=8';
const BOARD = ['Tic-Tac-Toe', 'Coin Flip', 'Candy Race', 'Higher/Lower', 'Four in a Row', 'Claw Machine', 'Shape Split', 'Bump', 'Hangman'];
const TYPES = ['ttt', 'coins', 'candy', 'hilo', 'c4', 'claw', 'split', 'bump', 'hangman'];

// A zip's files (the zip build-demo.js writes: deflate, sizes in the central directory).
function unzip(buf) {
  const out = {}; let e = buf.length - 22;
  while (e >= 0 && buf.readUInt32LE(e) !== 0x06054b50) e--;
  if (e < 0) throw new Error('not a zip');
  let p = buf.readUInt32LE(e + 16);
  for (let n = buf.readUInt16LE(e + 10); n > 0; n--) {
    const method = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20), nl = buf.readUInt16LE(p + 28), xl = buf.readUInt16LE(p + 30), cl = buf.readUInt16LE(p + 32), lo = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nl), ds = lo + 30 + buf.readUInt16LE(lo + 26) + buf.readUInt16LE(lo + 28), data = buf.subarray(ds, ds + csize);
    out[name] = method === 8 ? zlib.inflateRawSync(data) : data;
    p += 46 + nl + xl + cl;
  }
  return out;
}
let failed = 0;
const ok = (cond, what, detail) => { if (!cond) failed++; console.log(`  ${cond ? 'ok  ' : 'FAIL'} ${what}${!cond && detail != null ? ' — ' + detail : ''}`); };
const wait = ms => new Promise(r => setTimeout(r, ms));

async function variant(browser, v, base, files) {
  console.log(`\n${v.name}`);
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  await ctx.addInitScript(() => {
    window.TTC_DEMO_TEST = true;                                // (the page hands its match state to this script: src/demo/main.js)
    window.__workers = { made: 0, errors: 0 };                  // (every Worker the page makes: the computer's thinking runs in one, from a blob)
    const W = window.Worker;
    if (W) window.Worker = new Proxy(W, { construct(t, a) { const w = new t(...a); window.__workers.made++; w.addEventListener('error', () => { window.__workers.errors++; }); return w; } });
  });
  const seen = [], external = [], errors = [], popups = [], popupNav = [];
  let page = null, popupPage = false;
  await ctx.route('**/*', r => {                              // the network blocked: only this machine's server (and file://) answers
    const u = new URL(r.request().url());
    const req = r.request();
    const away = u.hostname !== '127.0.0.1' && u.protocol !== 'file:';
    let popup = false; try { popup = away && req.isNavigationRequest() && !page.frames().includes(req.frame()); } catch (e) { popup = away && req.isNavigationRequest(); }   // (a new tab the player opened: a navigation in no frame of the page)
    if (popup) { popupNav.push(u.href); return r.abort(); }   // (a new tab the player opened: they left the page; nothing of the page's own)
    seen.push(u.href);
    if (u.hostname === '127.0.0.1' || u.protocol === 'file:') r.continue(); else { external.push(u.href); r.abort(); }
  });
  ctx.on('page', pg => { popups.push(pg); });
  page = await ctx.newPage(); popupPage = true;
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { const t = m.text(); if ((m.type() === 'error' || /Refused to|Content Security Policy/i.test(t)) && !(!v.popups && /Blocked opening .* sandboxed frame/.test(t))) errors.push('console: ' + t.slice(0, 200)); });   // (the one refusal expected: the store link in a frame with no allow-popups)
  try {
  await page.goto(v.url(base));
  const frame = () => (v.iframe ? page.frames().find(f => f !== page.mainFrame()) : page.mainFrame());
  let f = frame();
  const act = async sel => { await f.waitForSelector(sel, { timeout: 15000 }); await f.click(sel); };
  const shot = n => page.screenshot({ path: path.join(SHOTS, `${v.id}-${n}.png`) });
  const has = async sel => !!(await f.$(sel)) && (await f.isVisible(sel));
  const dbg = fn => f.evaluate(fn);
  // on load: straight into a match against the computer on Easy, you as X (no menu, no setup)
  await f.waitForSelector('.board .sq', { timeout: 20000 });
  ok(!(await has('[data-act="cpu-go"]')) && !(await has('[data-act="start"]')) && !(await has('[data-act="howto"]')), 'on load there is no menu and no setup: the board is up');
  try { await f.click('.vsintro', { timeout: 2500 }); } catch (e) { /* (gone already) */ }
  await wait(900);
  const first = await dbg(() => { const s = window.TTC_DEMO_DEBUG.state; return { screen: s.screen, cpu: s.cpu, level: s.cpuLevel, vs: s.setup.vs, types: s.squares.map(q => q.mini.type), moves: s.moves }; });
  ok(first.screen === 'board' && first.cpu === 'O' && first.level === 'easy' && first.vs === 'cpu', 'the match is you (X) against the computer on Easy', JSON.stringify(first));
  ok(JSON.stringify(first.types) === JSON.stringify(TYPES), 'and its board is the fixed one of nine');
  await shot('board');
  // the menu is reached from in the match: Menu, Main menu, Yes
  await act('[data-act="pause"]'); await wait(500);
  ok(await has('[data-act="pause-resume"]') && await has('[data-act="pause-main"]') && await has('[data-act="pause-settings"]') && !(await has('.repbtn')), 'the in-game menu: Resume, Main menu, Settings (no Report a problem)');
  await shot('pause');
  await act('[data-act="pause-main"]'); await wait(400); await act('[data-act="pause-leave"]');
  await f.waitForSelector('[data-act="cpu-go"]', { timeout: 20000 });
  await wait(1500);                                           // (the panels' entrances)
  ok(await has('[data-act="cpu-go"]') && await has('[data-act="howto"]') && await has('[data-act="settings"]'), 'the menu: Play Computer, How to play, Settings');
  for (const gone of ['[data-act="friend-go"]', '[data-act="find-go"]', '[data-act="login"]', '[data-act="profile"]', '.lucard', '.menu-foot .privacy', '[data-act="resume"]']) ok(!(await f.$(gone)), `the menu has no ${gone}`);
  const store = await f.$('main.menu a.demostore');
  ok(!!store && (await store.getAttribute('href')) === STORE && (await store.getAttribute('target')) === '_blank' && /noopener/.test(await store.getAttribute('rel')), 'the menu has "Get the full game on iPhone" as a link to the App Store that opens a new tab');
  ok(/Get the full game on iPhone/.test(store ? await store.textContent() : ''), 'its words');
  await shot('menu');
  // the App Store button's words whole (never cut with an ellipsis), and the menu fitting, at the phone sizes the game keeps to
  const whole = sel => f.evaluate(sel => {
    const a = document.querySelector(sel); if (!a) return false;
    const A = a.getBoundingClientRect(), r = document.createRange(); r.selectNodeContents(a.querySelector('b'));
    const rs = [...r.getClientRects()];
    return rs.length > 0 && rs.every(x => x.left >= A.left - 1 && x.right <= A.right + 1 && x.top >= A.top - 1 && x.bottom <= A.bottom + 1) && A.left >= 0 && A.right <= innerWidth && A.top >= 0 && A.bottom <= innerHeight;
  }, sel);
  for (const [w, h] of [[360, 640], [390, 660], [390, 844], [430, 932]]) {
    await page.setViewportSize({ width: w, height: h }); await wait(500);
    const fit = await f.evaluate(() => { const m = document.querySelector('main.menu'), foot = m.querySelector('.menu-foot').getBoundingClientRect(); return { over: foot.bottom - innerHeight, fit: m.dataset.fit || 0, scroll: document.scrollingElement.scrollHeight - innerHeight }; });
    ok(fit.over <= 1 && fit.scroll <= 1, `the menu fits ${w}x${h}`, JSON.stringify(fit));
    ok(await whole('main.menu a.demostore'), `the App Store button's words are whole at ${w}x${h}`);
  }
  await page.setViewportSize({ width: 390, height: 844 }); await wait(400);

  await act('[data-act="settings"]'); await wait(500);
  ok(await has('[data-act="set-sound"]') && !(await has('.sethelp')) && !(await has('.acctrow')) && !(await has('.settings .build')), 'Settings: sound and animation only (no support, report, account or build line)');
  await shot('settings'); await act('[data-act="menu"]'); await wait(400);
  await act('[data-act="howto"]'); await wait(700);
  const how = await f.$$eval('main .games .pn.gt, main .howlist .pn.gt', els => els.map(e => e.textContent.replace(/­/g, '').replace(/\s+/g, ' ').trim()));
  ok(how.length === 9, 'How to Play lists the nine games and no others', JSON.stringify(how));
  await shot('howto'); await act('[data-act="menu"]'); await wait(400);

  // the menu's "New match": a new match at once, no setup screen
  ok(/New match/.test(await f.textContent('[data-act="cpu-go"]')), 'the menu\'s button is "New match"');
  await act('[data-act="cpu-go"]');
  await f.waitForSelector('.board .sq', { timeout: 15000 });
  ok(!(await has('[data-act="start"]')), 'New match goes straight to the board (no setup screen)');
  try { await f.click('.vsintro', { timeout: 2500 }); } catch (e) { /* (gone already) */ }
  await wait(900);
  const names = await f.$$eval('.board .sq .lnm', els => els.map(e => e.textContent.replace(/­/g, '').trim()));
  ok(JSON.stringify(names) === JSON.stringify(BOARD), 'the board is the fixed one of nine, in order', JSON.stringify(names));
  const again = await dbg(() => { const s = window.TTC_DEMO_DEBUG.state; return { cpu: s.cpu, level: s.cpuLevel, types: s.squares.map(q => q.mini.type).join() }; });
  ok(again.cpu === 'O' && again.level === 'easy' && again.types === TYPES.join(), 'a new match is again you (X) against the computer on Easy', JSON.stringify(again));

  // a square played for real against the computer: Tic-Tac-Toe, square 0
  await dbg(() => { window.TTC_DEMO_DEBUG.state.cpuLevel = 'normal'; });                    // (Easy never searches, so never needs its worker: Normal for this match, to prove the worker runs from its blob)
  const me = await dbg(() => (window.TTC_DEMO_DEBUG.state.cpu === 'X' ? 'O' : 'X'));
  const mineNow = () => f.evaluate(([me]) => { const s = window.TTC_DEMO_DEBUG.state; return s.turn === me && !s.flash && !s.done && !s.spot; }, [me]);
  for (let i = 0; i < 80 && !(await mineNow()); i++) await wait(250);                      // (the computer's own opening move, if it has the first turn)
  await f.click('.board .sq >> nth=0'); await wait(1200);
  ok(await has('[data-act="explain-close"]'), 'the first time a game opens, its rules card opens by itself');
  await shot('rules'); await f.click('[data-act="explain-close"]'); await wait(600);
  const cells = await f.$$('main.mini [data-m]:not([disabled])');
  ok(cells.length >= 8, 'Tic-Tac-Toe opens with its cells', String(cells.length));
  await shot('ttt');
  const before = await dbg(() => window.TTC_DEMO_DEBUG.state.moves);
  if (cells.length) { await cells[0].click(); }
  let after = before;
  for (let i = 0; i < 40 && after === before; i++) { await wait(250); after = await dbg(() => window.TTC_DEMO_DEBUG.state.moves); }
  ok(after > before, 'a move is made', `${before} -> ${after}`);
  let answered = false;
  for (let i = 0; i < 80 && !answered; i++) { await wait(250); answered = (await dbg(() => window.TTC_DEMO_DEBUG.state.moves)) >= after + 1 && await mineNow(); }
  ok(answered, 'the computer answers and the turn comes back to this player', `moves ${await dbg(() => window.TTC_DEMO_DEBUG.state.moves)}`);

  // every square opens
  for (let i = 0; i < 9; i++) {
    await dbg(([i]) => { const s = window.TTC_DEMO_DEBUG; s.state.flash = null; s.state.done = null; s.state.spot = null; s.state.screen = 'mini'; s.state.zoom = i; s.render(); }, [i]).catch(() => {});
    await f.evaluate(i => { const s = window.TTC_DEMO_DEBUG; s.state.flash = null; s.state.done = null; s.state.spot = null; s.state.screen = 'mini'; s.state.zoom = i; s.render(); }, i);
    await wait(900);
    const open = await f.evaluate(() => { const m = document.querySelector('main.mini'); return m ? { h: m.scrollHeight - m.clientHeight, w: document.scrollingElement.scrollWidth - innerWidth, g: !!m.querySelector('.gwrap') } : null; });
    ok(!!open && open.g && open.h <= 1 && open.w <= 1, `square ${i + 1} (${BOARD[i]}) opens and fits`, JSON.stringify(open));
    if (i === 3 || i === 4 || i === 5 || i === 6) await shot(`sq${i + 1}`);
  }

  // the results: a win and a loss
  for (const [kind, winner, line] of [['win', me, [0, 1, 2]], ['loss', me === 'X' ? 'O' : 'X', [0, 3, 6]]]) {   // (this player's side was drawn: a win is theirs, a loss the computer's)
    for (const [w, h] of [[390, 844], [390, 660], [360, 640], [430, 932]]) {
      await page.setViewportSize({ width: w, height: h }); await wait(250);
      await f.evaluate(([winner, line]) => {
        const s = window.TTC_DEMO_DEBUG.state;
        for (const q of s.squares) q.owner = null;
        for (const k of line) s.squares[k].owner = winner;
        Object.assign(s, { winner, winLine: line, winReason: 'line', counts: { X: winner === 'X' ? 3 : 0, O: winner === 'O' ? 3 : 0 }, screen: 'win', zoom: null, flash: null, done: null, spot: null, lock: null });
        window.TTC_DEMO_DEBUG.render();
      }, [winner, line]);
      await wait(1200);
      const r = await f.evaluate(() => {
        const a = document.querySelector('.win-scr a.demostore'), b = a && a.getBoundingClientRect(), sm = document.querySelector('.win-scr .endsmall'), s = sm && sm.getBoundingClientRect(), m = document.querySelector('.win-scr');
        const all = [...document.querySelectorAll('.win-scr [data-act], .win-scr a.demostore')].filter(e => e.offsetParent).map(e => e.getBoundingClientRect());
        return { has: !!a, href: a && a.href, target: a && a.target, inside: !!b && b.top >= 0 && b.bottom <= innerHeight, small: !!s && s.bottom <= innerHeight, over: [...document.querySelectorAll('#app, #app *')].filter(e => /auto|scroll/.test(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight + 1).length + (document.scrollingElement.scrollHeight > innerHeight + 1 ? 1 : 0), low: Math.max(...all.map(x => x.bottom)), H: innerHeight, share: !!document.querySelector('.win-scr [data-act="share-result"]') && document.querySelector('.win-scr [data-act="share-result"]').offsetParent !== null };
      });
      ok(r.has && r.href === STORE && r.target === '_blank', `${kind} screen ${w}x${h}: "Get the full game on iPhone" links to the App Store in a new tab`, JSON.stringify(r));
      ok(r.inside && r.small && r.over === 0 && r.low <= r.H, `${kind} screen ${w}x${h}: everything fits, nothing scrolls`, JSON.stringify(r));
      ok(!r.share, `${kind} screen: no share button`);
      ok(await whole('.win-scr a.demostore'), `${kind} screen ${w}x${h}: the App Store button's words are whole`);
      if (w === 390 && h === 844) await shot(kind);
    }
    await page.setViewportSize({ width: 390, height: 844 }); await wait(250);
    if (kind === 'win') {
      // the link opens a new tab where the frame allows it
      const n = popups.length;
      await f.click('.win-scr a.demostore'); await wait(1200);
      if (v.popups) ok(popups.length > n && popupNav.includes(STORE), 'the button opens the App Store page in a new tab', popupNav.join(' '));
      else console.log('  (this frame has no allow-popups: the browser refuses new tabs from it; the link is still a plain target=_blank link)');
      // "Play again!": a new match at once (you X, Easy), the same fixed board, no best-of-3 anywhere
      ok(/Play again/.test(await f.textContent('.win-scr [data-act="rematch"]')) && !(await has('.win-scr .series')), 'the results\' big button is "Play again!" (no best-of-3 badge)');
      await act('[data-act="rematch"]');
      await f.waitForSelector('.board .sq', { timeout: 15000 });
      ok(!(await has('[data-act="start"]')) && !(await has('[data-act="cpu-go"]')), 'Play again starts the match directly (no menu, no setup)');
      try { await f.click('.vsintro', { timeout: 2500 }); } catch (e) { /* (gone) */ }
      await wait(600);
      const replay = await f.$$eval('.board .sq .lnm', els => els.map(e => e.textContent.replace(/­/g, '').trim()));
      ok(JSON.stringify(replay) === JSON.stringify(BOARD), 'after Play again the board is the same', JSON.stringify(replay));
      const lv = await dbg(() => { const s = window.TTC_DEMO_DEBUG.state; return s.cpu + ' ' + s.cpuLevel; });
      ok(lv === 'O easy', 'and it is again you (X) against the computer on Easy', lv);
    }
  }
  // a drawn square deals the same game again (the fixed board)
  const kept = await f.evaluate(() => {
    const E = window.TTC_DEMO_DEBUG; return E.state.squares.map(s => s.mini.type).join();
  });
  ok(kept === TYPES.join(), 'the match still holds the nine games', kept);

  await wait(500);
  const workers = await f.evaluate(() => window.__workers);
  ok(workers.made >= 1 && workers.errors === 0, "the computer thinks in its worker (a blob made from the page's own copy)", JSON.stringify(workers));
  ok(external.length === 0, 'nothing tried to leave the page', external.join(' '));
  const other = seen.filter(u => !/^http:\/\/127\.0\.0\.1:\d+\/(host-\w+\.html|demo\/index\.html)$/.test(u) && !/^file:/.test(u) && !/favicon/.test(u));
  ok(other.length === 0, 'the only requests were the two documents (every request recorded)', other.join(' '));
  ok(errors.length === 0, 'no script error and no security-policy refusal', errors.join(' | '));
  } catch (e) { e.page = page; throw e; }
  await ctx.close();
}

(async () => {
  if (!process.argv.includes('--no-build')) execFileSync(process.execPath, [path.join(__dirname, 'build-demo.js')], { stdio: 'inherit', cwd: ROOT });
  const zip = fs.readFileSync(ZIP), files = unzip(zip);
  console.log(`dist-demo.zip: ${(zip.length / 1024).toFixed(0)} KB, ${Object.keys(files).join(', ')}`);
  ok(zip.length < 50 * 1024 * 1024, 'the zip is under 50 MB');
  ok(Object.keys(files).join() === 'index.html', 'the zip holds index.html alone');
  fs.mkdirSync(SHOTS, { recursive: true });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ttc-demo-'));
  fs.writeFileSync(path.join(dir, 'index.html'), files['index.html']);
  const host = sb => `<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><style>html,body{margin:0;height:100%}iframe{border:0;width:100vw;height:100vh;display:block}</style><iframe sandbox="${sb}" src="/demo/index.html"></iframe>`;
  const srv = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x').pathname;
    if (u === '/demo/index.html') { res.setHeader('content-type', 'text/html'); return res.end(files['index.html']); }
    const m = u.match(/^\/host-(\w+)\.html$/);
    if (m) { res.setHeader('content-type', 'text/html'); return res.end(host(m[1] === 'same' ? 'allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-forms' : 'allow-scripts')); }
    res.statusCode = 404; res.end();
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${srv.address().port}`;
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const V = [
    { id: 'direct', name: 'on its own (static server)', url: b => b + '/demo/index.html', popups: true },
    { id: 'iframe', name: 'in an iframe: sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-forms"', url: b => b + '/host-same.html', iframe: true, popups: true },
    { id: 'opaque', name: 'in an iframe: sandbox="allow-scripts" (opaque origin: no storage, no popups)', url: b => b + '/host-opaque.html', iframe: true, popups: false },
    { id: 'file', name: 'from file:// (opened from disk)', url: () => 'file://' + path.join(dir, 'index.html'), popups: true },
  ];
  const only = (process.argv.find(a => a.startsWith('--only=')) || '').slice(7);
  for (const v of V.filter(v => !only || v.id === only)) {
    try { await variant(browser, v, base, files); } catch (e) { failed++; console.log(`  FAIL ${v.name}: ${(e && e.message || e).split('\n')[0]}`); if (e && e.page) { try { await e.page.screenshot({ path: path.join(SHOTS, `${v.id}-FAILED.png`) }); } catch (x) { /* (gone) */ } } }
  }
  await browser.close(); srv.close();
  console.log(failed ? `\n${failed} check(s) failed. Screenshots: ${SHOTS}` : `\nAll checks passed. Screenshots: ${SHOTS}`);
  process.exit(failed ? 1 : 0);
})();
