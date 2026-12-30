'use strict';
// Two real phones on the emulators: a friend match played through the page itself (Chromium, Playwright), the real
// functions, database and auth running locally. For every released mini-game: the host opens a room, the friend joins
// with the code, the host taps Start game, and the player on the move opens a square and makes one real move in it;
// the move must show on the mover's phone, the server's record must carry it, and the other phone must play it back.
// Tic-tac-toe, Four in a Row and Hex (the instant moves, net/moves.js PREDICT) are played with a real tap on the
// control; the other games through the page's own attemptMove (their controls differ game by game).
//   npm run smoke:emulator            (firebase emulators:exec runs this script with auth, database and functions)
//   node scripts/smoke-emulator.js ttt,c4     (inside emulators:exec, or with the emulators already running: one or more games)
// Options: SMOKE_GAMES=ttt,c4 (the games), SMOKE_PORT (the page's port, 8788), SMOKE_SHOTS=dir (screenshots on a failure),
// SMOKE_HEADFUL=1, SMOKE_MOVES=n (moves a game), SMOKE_LAG=ms (every callable's answer held back that long: a slow server),
// SMOKE_BAD_LINE=1 (a weak connection: of every three requests to `move`, one never arrives and one loses its answer; no move may be lost or played twice),
// SMOKE_NO_CSP=1 (the page without the live site's Content Security Policy, which is sent by default). Part of the release checks (scripts/release.js) and of the Deploy workflow's tests.
// It also times Start game (the tap to "Starting…", to the server's answer, to both boards) and reports them.
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const ROOT = path.join(__dirname, '..');
const PROJECT = 'demo-tic-tac-chaos', NS = `${PROJECT}-default-rtdb`;
const PORT = Number(process.env.SMOKE_PORT || 8788);
const DB = (process.env.FIREBASE_DATABASE_EMULATOR_HOST || '127.0.0.1:9000').split(':');
const AUTH = process.env.FIREBASE_AUTH_EMULATOR_HOST || '127.0.0.1:9099';
const FNS = '127.0.0.1:5001';
const ONLY = (process.argv[2] || process.env.SMOKE_GAMES || '').split(',').map(s => s.trim()).filter(Boolean);
const SHOTS = process.env.SMOKE_SHOTS || '';
const LAG = Number(process.env.SMOKE_LAG || 0);              // ms added to every callable's answer (a cold start, a slow network: the record then lands before the answer, as it does live)
const HOOK = { config: { apiKey: 'demo-key', authDomain: 'localhost', projectId: PROJECT, databaseURL: `https://${NS}.firebaseio.com`, appId: '1:1:web:demo' },
  emulator: { host: DB[0], port: Number(DB[1]) }, auth: `http://${AUTH}`, functions: { host: FNS.split(':')[0], port: Number(FNS.split(':')[1]) }, cdn: `http://127.0.0.1:${PORT}/vendor/firebase/` };
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.woff': 'font/woff', '.txt': 'text/plain' };
const SDK = ['firebase-app.js', 'firebase-database.js', 'firebase-auth.js', 'firebase-functions.js', 'firebase-app-check.js'];
const sleep = ms => new Promise(r => setTimeout(r, ms));
const log = (...a) => console.log(...a);

// The page, served from this checkout as Firebase Hosting serves it, with the emulators' hook before the page's own scripts,
// and the Firebase SDK from node_modules (the CDN's layout: the bundles import each other by their CDN address, pointed here).
function serveSite() {
  const sdk = {};
  for (const f of SDK) {
    const p = path.join(ROOT, 'node_modules', 'firebase', f);
    if (!fs.existsSync(p)) continue;
    sdk[f] = fs.readFileSync(p, 'utf8').replace(/https:\/\/www\.gstatic\.com\/firebasejs\/[\d.]+\//g, `http://127.0.0.1:${PORT}/vendor/firebase/`);
  }
  const srv = http.createServer((req, res) => {
    const u = decodeURIComponent(req.url.split('?')[0]);
    if (u.startsWith('/vendor/firebase/')) {
      const f = u.slice('/vendor/firebase/'.length);
      if (!sdk[f]) { res.writeHead(404); res.end(); return; }
      res.writeHead(200, { 'content-type': MIME['.js'], 'cache-control': 'no-cache' }); res.end(sdk[f]); return;
    }
    if (u === '/smoke-hook.js') { res.writeHead(200, { 'content-type': MIME['.js'], 'cache-control': 'no-cache' }); res.end(`window.TTT_FIREBASE = ${JSON.stringify(HOOK)};`); return; }
    let file = path.join(ROOT, u === '/' ? 'index.html' : u);
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end('not found'); return; }
    let body = fs.readFileSync(file);
    if (path.basename(file) === 'index.html') body = Buffer.from(body.toString('utf8').replace('<head>', '<head><script src="/smoke-hook.js"></script>'));   // (a script of its own: the live policy allows no inline script)
    const h = { 'content-type': MIME[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-cache' };
    if (CSP && /\.html$/.test(file)) h['content-security-policy'] = CSP;                     // the live site's policy, with the emulators allowed (firebase.json)
    res.writeHead(200, h);
    res.end(body);
  });
  return new Promise(ok => srv.listen(PORT, '127.0.0.1', () => ok(srv)));
}
const SITE = `http://127.0.0.1:${PORT}`;
// The live site's Content Security Policy (firebase.json), so a tap that needs something the policy forbids fails here too;
// the emulators' addresses are added to connect-src (the SDK itself comes from this origin: 'self').
const CSP = (() => {
  if (process.env.SMOKE_NO_CSP) return '';
  const fj = JSON.parse(fs.readFileSync(path.join(ROOT, 'firebase.json'), 'utf8'));
  const h = (fj.hosting.headers || []).flatMap(x => x.headers || []).find(x => x.key === 'Content-Security-Policy');
  if (!h) return '';
  const emu = `http://${DB[0]}:${DB[1]} ws://${DB[0]}:${DB[1]} http://${AUTH} http://${FNS}`;
  return h.value.replace(/connect-src ([^;]*)/, (m, v) => `connect-src ${v} ${emu}`);
})();

// A phone: a browser context at a phone's size, its page errors and console errors kept.
async function phone(browser, name) {
  const [w, h] = (name === 'host' && process.env.SMOKE_HOST_SIZE || '390x844').split('x').map(Number);   // (SMOKE_HOST_SIZE=1180x820: the host on an iPad, two panels, against a phone)
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: Number(process.env.SMOKE_SCALE || 1), hasTouch: true, isMobile: true });
  await ctx.addInitScript(() => { try { localStorage.setItem('tiger-tac-toe.v4.onboard', JSON.stringify({ done: true, quiet: true, n: 9, speed: true })); } catch (e) { /* (none) */ } });   // (no first-visit menu, tips or offers: src/ui/onboard.js ONBOARD_QUIET)
  const page = await ctx.newPage(), errors = [], calls = [];
  page.on('pageerror', e => errors.push(`${name}: ${String(e.message).slice(0, 200)}`));
  page.on('console', m => { if (m.type() === 'error' && !/favicon|net::ERR|403|404/.test(m.text())) errors.push(`${name} console: ${m.text().slice(0, 200)}`); });
  const started = new Map();
  page.on('request', req => { const u = req.url(); if (u.includes('/us-central1/')) started.set(req, Date.now()); });   // every callable's round trip, timed from the page
  page.on('requestfinished', req => { const t0 = started.get(req); if (t0 == null) return; started.delete(req); calls.push({ fn: req.url().split('/').pop().split('?')[0], ms: Date.now() - t0, at: t0 }); });
  page.on('requestfailed', req => { const t0 = started.get(req); if (t0 == null) return; started.delete(req); calls.push({ fn: req.url().split('/').pop().split('?')[0] + '!failed', ms: Date.now() - t0, at: t0 }); });
  if (process.env.SMOKE_BAD_LINE) {                              // (net/sendmove.js sends it again)
    let n = 0;
    await page.route(/us-central1\/(move|chatSend)$/, async route => {   // (a chat message the same: net/sendchat.js)
      const d = route.request().method() === 'POST' ? (route.request().postDataJSON() || {}).data || {} : {};
      if (d.move === undefined && d.text === undefined) return route.continue();
      const k = n++ % 3;
      if (k < 2) log(`  bad line: ${name}'s ${d.text === undefined ? 'move' : 'message'} ${k ? 'lost its answer' : 'never arrived'}`);
      if (k === 0) return route.abort('internetdisconnected');
      if (k === 1) { await route.fetch().catch(() => {}); return route.abort('connectionreset'); }
      return route.continue();
    });
  }
  if (LAG) await page.route('**/us-central1/**', async route => { await sleep(LAG); await route.continue(); });   // (a slow server: every callable's answer held back, the record arriving first as it does live)
  await page.goto(SITE + '/', { waitUntil: 'load', timeout: 30000 });
  await page.waitForFunction(() => typeof window.state === 'object' && document.querySelector('[data-act="cpu-go"]'), null, { timeout: 20000 }).catch(e => { throw new Error(`${name}: the page did not boot (${e.message.split('\n')[0]}); errors: ${errors.join(' | ') || 'none'}`); });
  return { name, ctx, page, errors, calls, ev: (fn, arg) => page.evaluate(fn, arg) };
}
// Wait for a condition on the page (a function of the page's names), a plain string of why not when it does not come.
async function until(p, fn, ms, what) {
  try { await p.page.waitForFunction(fn, null, { timeout: ms, polling: 50 }); return null; } catch (e) { return `${p.name}: ${what} (not within ${ms} ms; ${await where(p)})`; }
}
// Where a phone is, for a failure's line: its screen, its online state and the connection's status (ui/debug.js puts the names on window).
const where = p => p.ev(() => { const s = window.state, o = s.online || {}; return `screen=${s.screen} online=${o.kind || o.role || '-'} code=${o.code || '-'} me=${o.me || '-'} joined=${!!o.joined} turn=${s.turn} moves=${s.moves} zoom=${s.zoom} flash=${!!s.flash} done=${!!s.done} lock=${s.lock} net=${window.net && window.net.status}:${window.net && window.net.msg} conn=${window.connected} notice=${s.notice || ''}`; }).catch(e => 'no page: ' + e.message);
async function shot(p, tag) { if (!SHOTS) return; await sleep(1400); fs.mkdirSync(SHOTS, { recursive: true }); await p.page.screenshot({ path: path.join(SHOTS, `${tag}-${p.name}.png`) }).catch(() => {}); }

// The account: created through the page's own sign-in screen (the auth emulator takes any address), then back on the menu.
async function login(p, email, uname) {
  await p.page.click('[data-act="login"]');
  await p.page.waitForSelector('#lemail', { timeout: 10000 });
  await p.page.fill('#lemail', email); await p.page.fill('#lpass', 'secret-password-1');
  await p.page.click('[data-act="login-create"]');
  const bad = await until(p, () => window.acct && window.acct.user && !window.acct.user.isAnonymous, 20000, 'the account signed in');
  if (bad) return bad;
  // the username (hosting needs an account with one: net/accounts.js loggedIn), then the menu
  await p.page.waitForSelector('#uname', { timeout: 15000 }).catch(() => {});
  if (await p.page.$('#uname')) { await p.page.fill('#uname', uname); await p.page.click('[data-act="uname-save"]'); }
  const named = await until(p, () => window.acct && window.acct.profile && window.acct.profile.username, 20000, 'the username saved');
  if (named) return named;
  for (let k = 0; k < 40 && !(await p.ev(() => document.querySelector('[data-act="cpu-go"]'))); k++) {
    const back = await p.page.$('[data-act="menu"], [data-act="back"]');
    if (back) await back.click().catch(() => {});
    await sleep(250);
  }
  return (await p.ev(() => !!document.querySelector('[data-act="cpu-go"]'))) ? null : `${p.name}: no main menu after signing in (screen ${await p.ev(() => window.state.screen)})`;
}

// A challenge (December 2026, net/social.js): the host finds the guest by the start of their username on Play a Friend,
// adds them as a friend and challenges them; the guest, on the main menu, sees the banner and Play's count (the challenge
// and the request), accepts, and both phones land in the same friend-room match; then the guest leaves it (a resignation),
// both back to the menu for the games after. The host's friend set is nine games (the Mini-games row): the guest's
// challenge says so and the match deals those nine alone; the set is put back to every game for the flows after.
// SMOKE_SHOTS saves each step (c1-c6).
async function challengeFlow(host, guest) {
  const fails = [];
  const gname = await guest.ev(() => window.acct.profile.username);
  await host.page.click('[data-act="human-go"]');                 // Play Human: Live, then Challenge a friend (December 2026)
  await host.page.click('[data-act="so-kind"][data-v="live"]');
  await shot(host, 'c0-human');
  const pick = await host.ev(() => import('/src/net/releases.js').then(m => { const all = m.friendTypes(false), on = all.slice(0, 9); window.state.setup.foff = all.slice(9); return on; }));
  await host.page.click('[data-act=\"friend-go\"]');
  await host.page.waitForSelector('#sosearch', { timeout: 10000 });
  const row9 = await host.ev(() => (document.querySelector('.sopick .gsum small') || {}).textContent || '');
  if (!/^9 of \d+$/.test(row9)) fails.push(`host: the Mini-games row reads "${row9}", not 9 of N`);
  await shot(host, 'c0b-friend');
  await host.page.fill('#sosearch', gname.slice(0, 6));
  const row = `.sores [data-act="so-ch"][data-name="${gname}"]`;
  try { await host.page.waitForSelector(row, { timeout: 10000 }); } catch (e) { return [`host: ${gname} not found by search`]; }
  await host.page.click(`.sores [data-act="so-add"][data-name="${gname}"]`);
  await host.page.waitForSelector(`.sores [data-name="${gname}"] ~ .sotag, .sorow:has([data-name="${gname}"]) .sotag`, { timeout: 10000 }).catch(() => fails.push('host: the friend request did not show as Requested'));
  await shot(host, 'c1-search');
  await host.page.click(row);
  const sentOk = await until(host, () => window.state.screen === 'challenge' && /Waiting for/.test(document.body.textContent), 10000, 'the challenge sent: its waiting screen');
  if (sentOk) return fails.concat(sentOk);
  await shot(host, 'c2-waiting');
  const ban = await until(guest, () => !!document.querySelector('.chban [data-act="so-yes"]'), 10000, 'the challenge banner on the guest\'s menu');
  if (ban) return fails.concat(ban);
  const badge = await guest.ev(() => [(document.querySelector('[data-act="games"] .sobadge') || {}).textContent || '', (document.querySelector('.menu-top [data-act="profile"] .sobadge') || {}).textContent || '', (document.querySelector('[data-act="human-go"] .sobadge') || {}).textContent || '']);
  if (badge[0] !== '1' || badge[1] !== '1' || badge[2]) fails.push(`guest: the counts read Active Games "${badge[0]}", the name "${badge[1]}" and Play Human "${badge[2]}", not 1, 1 and none (the challenge on Active Games, the friend request on the name)`);
  await shot(guest, 'c3-banner');
  await guest.page.click('main.menu [data-act="games"]');                 // (the challenges to answer are on Active Games, December 2026)
  await guest.page.waitForSelector('.soin [data-act="so-yes"]', { timeout: 10000 }).catch(() => fails.push('guest: the challenge not listed on Active Games'));
  const said = await guest.ev(() => (document.querySelector('.soin') || {}).textContent || '');
  if (!/9 mini-games/.test(said)) fails.push('guest: the challenge does not say 9 mini-games');
  await shot(guest, 'c4-inbox');
  await guest.page.click('.soin [data-act="so-yes"]');
  for (const p of [guest, host]) { const bad = await until(p, () => window.state.online && window.state.online.kind === 'mm' && window.state.online.game && ['board', 'mini'].includes(window.state.screen), 20000, 'in the challenge\'s match'); if (bad) fails.push(bad); }
  if (fails.length) return fails;
  const [g1, g2] = [await host.ev(() => window.state.online.game), await guest.ev(() => window.state.online.game)];
  if (g1 !== g2) fails.push(`the two phones are in different matches (${g1}, ${g2})`);
  const [r1, r2] = [await host.ev(() => window.state.online.role), await guest.ev(() => window.state.online.role)];
  if (r1 !== 'host' || r2 !== 'guest') fails.push(`roles ${r1}/${r2}, not host/guest`);
  for (const p of [host, guest]) {
    const dealt = await p.ev(() => (window.state.games || []).slice());
    if (dealt.slice().sort().join() !== pick.slice().sort().join() || !(await p.ev(() => window.state.squares.every(sq => !sq.mini || window.state.games.includes(sq.mini.type))))) fails.push(`${p.name}: the match deals ${dealt.join(' ')}, not the nine picked (${pick.join(' ')})`);
  }
  await host.ev(() => { window.state.setup.foff = []; });
  await sleep(3500);
  await shot(host, 'c5-match'); await shot(guest, 'c5-match');
  // out of the match (the guest resigns: the room closes), both back to the main menu for the games after
  await guest.ev(() => import('/src/net/room.js').then(m => m.quitMatch()));   // (the page's own Leave: the served checkout is unbundled)
  for (const p of [guest, host]) {
    for (let k = 0; k < 40 && !(await p.ev(() => !!document.querySelector('[data-act="cpu-go"]'))); k++) {
      const b = await p.page.$('[data-act="menu"], [data-act="leave"], [data-act="ask-leave"]');
      if (b) await b.click().catch(() => {});
      await sleep(300);
    }
    if (!(await p.ev(() => !!document.querySelector('[data-act="cpu-go"]')))) fails.push(`${p.name}: not back on the main menu after the challenge's match (${await where(p)})`);
  }
  await shot(host, 'c6-menu');
  return fails;
}

// A daily game (December 2026): the host challenges the guest to a daily game (the chooser's Daily); the guest accepts from
// the banner and is in the game at once; the player on the move sees the day's clock, the other "Their turn" with Your
// games; both lists show it; the player on the move leaves it for Your games (nothing lost). SMOKE_SHOTS saves d1-d6.
async function dailyFlow(host, guest) {
  const fails = [];
  const gname = await guest.ev(() => window.acct.profile.username);
  for (const p of [host, guest]) for (let k = 0; k < 20 && !(await p.ev(() => !!document.querySelector('[data-act="cpu-go"]'))); k++) { const b = await p.page.$('[data-act="menu"], [data-act="leave"]'); if (b) await b.click().catch(() => {}); await sleep(300); }
  await host.page.click('[data-act="human-go"]');
  await shot(host, 'd1-daily-switch');
  await host.page.click('[data-act=\"friend-go\"]');
  await host.page.waitForSelector('#sosearch', { timeout: 10000 });
  await host.page.fill('#sosearch', gname.slice(0, 6));
  const row = `.sores [data-act="so-ch"][data-name="${gname}"]`;
  try { await host.page.waitForSelector(row, { timeout: 10000 }); } catch (e) { return [`host: ${gname} not found by search`]; }
  await host.page.click(row);
  const sent = await until(host, () => !!document.querySelector('.sosent'), 10000, 'the daily challenge sent');
  if (sent) return [sent];
  const ban = await until(guest, () => /to a daily game/.test((document.querySelector('.chban') || {}).textContent || ''), 10000, 'the daily challenge\'s banner');
  if (ban) return [ban];
  await shot(guest, 'd2-banner');
  await guest.page.click('.chban [data-act="so-yes"]');
  const inGame = await until(guest, () => window.state.online && window.state.online.mode === 'daily' && ['board', 'mini'].includes(window.state.screen), 20000, 'the guest in the daily game');
  if (inGame) return [inGame];
  await sleep(3800);                                                // (the side reveal)
  const mine = await guest.ev(() => window.state.turn === window.state.online.me);
  const [onMove, waiting] = mine ? [guest, host] : [host, guest];
  // the host: the main menu's Daily games opens Your games, the game on it (its turn or theirs)
  await host.ev(() => { window.state.screen = 'menu'; window.render(); });
  await host.page.waitForSelector('main.menu [data-act="games"]', { timeout: 10000 }).catch(() => fails.push('host: no Active Games on the main menu'));
  await shot(host, 'd3-menu');
  await host.page.click('main.menu [data-act="games"]').catch(() => {});
  for (let k = 0; k < 20 && !(await host.ev(() => !!document.querySelector('[data-act="daily-open"]'))); k++) await sleep(300);
  if (!(await host.ev(() => !!document.querySelector('[data-act="daily-open"]')))) fails.push('host: the daily game not on Active Games');
  await shot(host, 'd3-games');
  if (onMove === host) { await host.page.click('[data-act="daily-open"]'); await until(host, () => window.state.online && window.state.online.mode === 'daily' && window.state.screen === 'board', 15000, 'the host in the game'); await sleep(3800); }
  const clock = await onMove.ev(() => (document.getElementById('clock') || document.querySelector('.pclk, .clock') || {}).textContent || document.body.textContent.match(/\d+h \d+m/) && document.body.textContent.match(/\d+h \d+m/)[0] || '');
  if (!/\d+h \d+m/.test(clock)) fails.push(`${onMove.name}: no day clock on the board (${clock})`);
  await shot(onMove, 'd4-yourturn');
  if (waiting === guest) await shot(guest, 'd5-theirturn');
  else { await host.page.click('[data-act="daily-open"]').catch(() => {}); await sleep(3800); await shot(host, 'd5-theirturn'); }
  // the player on the move: Menu, Your games (nothing lost)
  await onMove.page.click('[data-act="pause"]').catch(() => {});   // (the in-game menu's Go home, December 2026: the main menu, the game left as it is)
  await onMove.page.waitForSelector('[data-act="pause-games"]', { timeout: 5000 }).catch(() => {});
  await shot(onMove, 'd6-menu');
  await onMove.page.click('[data-act="pause-games"]').catch(() => {});
  let back = await until(onMove, () => window.state.screen === 'menu' && !!document.querySelector('main.menu [data-act="games"]'), 10000, 'Go home: the main menu');
  if (!back) { await onMove.page.click('main.menu [data-act="games"]').catch(() => {}); back = await until(onMove, () => window.state.screen === 'games' && !!document.querySelector('.dgrow.mine'), 10000, 'Active Games with the game waiting'); }
  if (back) fails.push(back);
  await shot(onMove, 'd7-games');
  return fails;
}

// The online audit's daily items (December 2026, docs/online-audit.md), on the game dailyFlow left running: a square opened
// on the other player's day never says "Waiting for"; the first-move push went to the challenger and said whose move it is;
// a resignation ends on a result whose big button is Rematch (a daily challenge, never a live search) with Back to Active
// Games; the player who was away finds it under Recent (the menu's Active Games open and counting it) until it is seen.
// SMOKE_SHOTS saves e1-e6.
const pushesOf = async uid => Object.values((await fetch(`http://${DB[0]}:${DB[1]}/pushTest/${uid}.json?ns=${NS}`, { headers: { Authorization: 'Bearer owner' } }).then(r => r.json()).catch(() => null)) || {});
async function dailyEndFlow(host, guest) {
  const fails = [];
  for (const p of [host, guest]) await toMenu(p);
  const info = p => p.ev(() => import('/src/net/daily.js').then(m => { const id = Object.keys(m.daily).find(k => !m.daily[k].over); return id ? { id, turn: m.daily[id].turn } : null; }));
  const hi = await info(host);
  if (!hi) return ['daily end: no daily game running on the host\'s list'];
  const [mover, waiter] = hi.turn === 'me' ? [host, guest] : [guest, host];
  const hostUid = await host.ev(() => window.acct.user.uid), ps = await pushesOf(hostUid);
  const start = ps.filter(x => x.kind === 'dstart');
  if (start.length !== 1 || !/accepted your challenge/.test(start[0].title) || !(hi.turn === 'me' ? /Your move\./ : /moves first\./).test(start[0].body)) fails.push(`the challenger's start push is wrong: ${JSON.stringify(start).slice(0, 200)}`);
  if (ps.some(x => x.kind === 'turn' && x.game === hi.id) && hi.turn !== 'me') fails.push('the challenger was pushed "Your move" on the other player\'s turn');
  // the waiting player opens the game and a square: whose turn it is, never "Waiting for"
  await waiter.page.click('main.menu [data-act="games"]');
  await waiter.page.click(`[data-act="daily-open"][data-id="${hi.id}"]`);
  let bad = await until(waiter, () => window.state.online && window.state.online.mode === 'daily' && window.state.screen === 'board' && !document.querySelector('.vsintro'), 20000, 'the waiting player in the daily game');
  if (bad) return fails.concat(bad);
  await sleep(600);
  await waiter.page.click('.board .sq').catch(() => {});
  bad = await until(waiter, () => window.state.screen === 'mini', 8000, 'a square open on the other player\'s day');
  if (bad) fails.push(bad);
  await sleep(700);
  const txt = await waiter.ev(() => document.querySelector('#app').textContent);
  if (/Waiting for/.test(txt)) fails.push(`daily: "Waiting for" inside a mini-game (${(txt.match(/Waiting for[^\n]*/) || [''])[0]})`);
  if (!/'s turn/.test(txt)) fails.push('daily: the open square does not say whose turn it is');
  if (!(await waiter.ev(() => !!document.querySelector('[data-act="react-open"]')))) fails.push('daily: the reactions dock is missing');
  await shot(waiter, 'e1-their-day-square');
  await toMenu(waiter);
  // the mover resigns from the game's menu: the result
  await mover.page.click('main.menu [data-act="games"]');
  await mover.page.click(`[data-act="daily-open"][data-id="${hi.id}"]`);
  bad = await until(mover, () => window.state.online && window.state.online.mode === 'daily' && window.state.screen === 'board' && !document.querySelector('.vsintro'), 20000, 'the mover in the daily game');
  if (bad) return fails.concat(bad);
  await mover.page.click('[data-act="pause"]'); await mover.page.click('[data-act="pause-main"]'); await mover.page.click('[data-act="pause-leave"]');
  bad = await until(mover, () => window.state.screen === 'win' && !!document.querySelector('.win-scr [data-act="rematch"]'), 20000, 'the daily result with Rematch');
  if (bad) return fails.concat(bad);
  const res = await mover.ev(() => ({ t: document.querySelector('.win-scr').textContent, find: !!document.querySelector('.win-scr [data-act="find-again"]'), back: (document.querySelector('.win-scr .endgo [data-act="leave"]') || {}).textContent || '', fit: document.documentElement.scrollHeight <= window.innerHeight + 1 }));
  if (res.find || /Find Match|Find opponent|Random opponent/.test(res.t)) fails.push('the daily result offers a live search');
  if (!/Back to Active Games/i.test(res.back)) fails.push(`the daily result's second button reads "${res.back}"`);
  if (/\d+-\d+-\d+/.test(res.t)) fails.push('the daily result shows a Find Match record');
  await shot(mover, 'e2-daily-result');
  // the one who was away: the menu's Active Games is open and counts the finished game; Recent has it with Rematch
  bad = await until(waiter, () => { const b = document.querySelector('main.menu [data-act="games"]'); return b && !b.disabled && /1 finished/i.test(b.textContent) && !!b.querySelector('.sobadge'); }, 15000, 'the away player\'s menu: Active Games open, "1 finished", a badge');
  if (bad) fails.push(bad);
  await shot(waiter, 'e3-menu-finished');
  await waiter.page.click('main.menu [data-act="games"]');
  bad = await until(waiter, () => !!document.querySelector('.games-scr .dgrecent') && !!document.querySelector('.games-scr [data-act="games-hist"]') && !!document.querySelector('.dgrow [data-act="so-rematch"]') && !!document.querySelector('.dgrow [data-act="daily-ack"]'), 10000, 'Recent: the finished game with Rematch and its dismiss');
  if (bad) fails.push(bad);
  await shot(waiter, 'e4-active-recent');
  await waiter.page.click(`[data-act="daily-open"][data-id="${hi.id}"]`);
  bad = await until(waiter, () => window.state.screen === 'win' && /wins? the match/i.test(document.querySelector('.win-scr').textContent) && !!document.querySelector('.win-scr [data-act="rematch"]'), 20000, 'the away player opens the result: You win, Rematch');
  if (bad) fails.push(bad);
  await shot(waiter, 'e5-result-winner');
  // Rematch: a daily challenge to the same player, then Active Games (the result seen: no longer under Recent)
  await waiter.page.click('.win-scr [data-act="rematch"]');
  bad = await until(waiter, () => window.state.screen === 'games' && /Challenge sent/.test(document.querySelector('.games-scr').textContent) && !document.querySelector('.games-scr .dgrecent'), 15000, 'Rematch: a daily challenge sent, back on Active Games, the seen result gone from Recent');
  if (bad) fails.push(bad);
  await mover.page.click('.win-scr .endgo [data-act="leave"]');
  bad = await until(mover, () => window.state.screen === 'games' && !!document.querySelector('.dgch [data-act="so-yes"]'), 15000, 'Back to Active Games, the rematch challenge there to answer');
  if (bad) fails.push(bad);
  await shot(mover, 'e6-rematch-challenge');
  await mover.page.click('.dgch [data-act="so-yes"]').catch(() => {});
  bad = await until(mover, () => window.state.online && window.state.online.mode === 'daily' && ['board', 'mini'].includes(window.state.screen), 20000, 'the rematch accepted: a new daily game');
  if (bad) fails.push(bad);
  bad = await until(waiter, () => /accepted\. Game on\./i.test(document.querySelector('#app').textContent), 10000, 'the challenger\'s line: accepted, game on');
  if (bad) fails.push(bad);
  return fails;
}

// Back to the main menu from wherever a phone is (a daily game's menu, a list, a result).
async function toMenu(p) {
  const there = () => p.ev(() => window.state.screen === 'menu' && !!document.querySelector('main.menu [data-act="cpu-go"]'));   // (the screen too: a menu just left is still in the page while it slides out)
  for (let k = 0; k < 20 && !(await there()); k++) {
    if (await p.ev(() => window.state.online && window.state.online.mode === 'daily')) {   // a daily game: its board's Active Games (or its menu's), nothing lost
      // (the in-game menu open: its Go home first; the board's own button is still in the page behind it, where no tap reaches)
      const tap = sel => p.page.click(sel, { timeout: 3000 }).catch(() => {}), has = async sel => !!(await p.page.$(sel));
      if (await has('[data-act="pause-games"]')) await tap('[data-act="pause-games"]');
      else if (await has('.wband [data-act="daily-back"]')) await tap('.wband [data-act="daily-back"]');
      else { await tap('[data-act="pause"]'); await tap('[data-act="pause-games"]'); }
      await sleep(300); continue;
    }
    const b = await p.page.$('[data-act="menu"], [data-act="leave"], [data-act="lobby-back"]'); if (b) await b.click().catch(() => {}); await sleep(300);
  }
  if (!(await there())) { log(`${p.name}: not back on the menu (screen ${await p.ev(() => window.state.screen)}, ${await p.ev(() => JSON.stringify(window.state.online && { mode: window.state.online.mode, kind: window.state.online.kind }))})`); await shot(p, 'tomenu-stuck'); }
}
// A daily code (December 2026): the host, on Play Human with Daily, invites with a code; the friend joins with it and both
// land in the daily game at once (no Start), which then sits on each one's Active Games.
async function dailyCodeFlow(host, guest) {
  const fails = [];
  for (const p of [host, guest]) await toMenu(p);
  await host.page.click('[data-act="human-go"]');
  await host.page.click('[data-act="friend-go"]');
  await host.page.waitForSelector('[data-act="host-share"]', { timeout: 10000 });
  await host.page.click('[data-act="host-share"]');
  const open = await until(host, () => window.state.online && window.state.online.code && /Waiting for friend/.test(document.body.textContent), 20000, 'the daily room opened');
  if (open) return [open];
  await shot(host, 'k1-daily-lobby');
  const code = await host.ev(() => window.state.online.code);
  // the host leaves the lobby (the audit's 3): the code stays open, listed on Active Games with Copy and Cancel
  const n0 = await host.ev(() => import('/src/net/daily.js').then(m => Object.keys(m.daily).length));
  await host.page.click('[data-act="lobby-back"]');
  let bad = await until(host, () => window.state.screen === 'games' && !!document.querySelector('.dgcode [data-act="dcode-cancel"]') && !!document.querySelector('.dgcode [data-act="dcode-copy"]'), 10000, 'the daily code still open on Active Games after Back');
  if (bad) return [bad];
  if (!(await host.ev(c => document.querySelector('.dgcode').textContent.includes(c), code))) fails.push('the open code\'s row does not name the code');
  await shot(host, 'k1b-code-open');
  await toMenu(host);
  await guest.page.click('[data-act="human-go"]');
  await guest.page.waitForSelector('#jcode', { timeout: 10000 });   // (the code is typed on Play Human itself, December 2026)
  await guest.page.fill('#jcode', code);
  await guest.page.waitForSelector('[data-act="join"]:not([hidden])', { timeout: 5000 }).catch(() => {});
  await guest.page.click('[data-act="join"]');
  bad = await until(guest, () => window.state.online && window.state.online.mode === 'daily' && ['board', 'mini'].includes(window.state.screen), 20000, 'the friend in the daily game from the code, the host away');
  if (bad) fails.push(bad);
  const gid = await guest.ev(() => window.state.online && window.state.online.game);
  await host.page.click('main.menu [data-act="games"]').catch(() => {});
  bad = await until(host, () => !document.querySelector('.dgcode') && document.querySelectorAll('[data-act="daily-open"]').length > 0, 15000, 'the host\'s Active Games: the game there, the code\'s row gone');
  if (bad) fails.push(bad);
  if (!fails.length && !(await host.ev(id => import('/src/net/daily.js').then(m => !!m.daily[id]), gid))) fails.push('daily code: the game is not on the host\'s list');
  const hp = (await pushesOf(await host.ev(() => window.acct.user.uid))).filter(x => x.kind === 'dstart' && x.game === gid);
  if (hp.length !== 1 || !/joined your daily game/.test(hp[0].title)) fails.push(`daily code: the host was not told the friend joined (${JSON.stringify(hp).slice(0, 160)})`);
  void n0;
  await sleep(3800); await shot(guest, 'k2-daily-board');
  if (!fails.length) {
    await host.page.click(`[data-act="daily-open"][data-id="${gid}"]`).catch(() => host.page.click('[data-act="daily-open"]'));
    fails.push(...await chatFlow(host, guest).catch(e => [`chat: threw ${e && e.message}`]));
    if (!fails.length) fails.push(...await movesFlow(host, guest).catch(e => [`moves: threw ${e && e.message}`]));
  }
  for (const p of [host, guest]) await toMenu(p);
  return fails;
}
// Moves in the daily game both phones are in: every attemptMove is one move on the server's record, never none and never
// two (SMOKE_BAD_LINE: with requests and answers lost too, net/sendmove.js), and the mover's controls come free after it.
async function movesFlow(host, guest) {
  let sent = 0;
  for (let k = 0; k < 24 && sent < 6; k++) {
    const st = JSON.parse(await host.ev(() => window.room.match.state));
    if (st.winner) break;
    const mover = (await host.ev(() => window.state.online.me)) === st.turn ? host : guest;
    for (const p of [host, guest]) await p.ev(() => { const b = document.querySelector('[data-act="intro-close"], [data-act="explain-close"]'); if (b) b.click(); });
    const bad = await until(mover, () => window.state.turn === window.state.online.me && !window.state.flash && !window.state.done && !window.state.spot && !window.moveWait && ['board', 'mini'].includes(window.state.screen), 30000, `move ${sent + 1}: the player on the move can play`);
    if (bad) return [bad];
    const r = await mover.ev(() => {
      const s = window.state, me = s.online.me, from = JSON.parse(window.room.match.state).seq;
      for (const i of s.lock != null ? [s.lock] : [...s.squares.keys()].filter(q => !s.squares[q].owner)) {
        if (!['ttt', 'c4', 'pig', 'coins', 'war', 'rps', 'snakes', 'candy', 'bump', 'hilo'].includes(s.squares[i].mini.type)) continue;   // (games whose plain moves need no Start and no draft)
        const m = window.randomLegalMove(s.squares[i].mini, me, window.RNG);
        if (m == null) continue;
        s.screen = 'mini'; s.zoom = i; window.attemptMove(m);
        return { from, type: s.squares[i].mini.type };
      }
      return null;
    });
    if (!r) { log('  (no plain game left to move in)'); break; }
    sent++;
    for (const p of [host, guest]) {
      await p.ev(v => { window.smokeFrom = v; }, r.from);
      const late = await until(p, () => JSON.parse(window.room.match.state).seq > window.smokeFrom, 30000, `move ${sent} (${r.type}) on the record at ${p.name}`);
      if (late) return [late];
    }
    await sleep(1500);                                            // (a repeat of it would have landed by now)
    const now = JSON.parse(await host.ev(() => window.room.match.state)).seq;
    if (now !== r.from + 1) return [`move ${sent} (${r.type}): the record went from ${r.from} to ${now}, not one move on`];
  }
  log(`  ${sent} moves, each saved once`);
  return sent ? [] : ['no move was made'];
}
// Typed chat (December 2026), both phones in the same match: one writes, the other sees the bubble and the count, opens
// the panel and answers; a refused message comes back with its reason. SMOKE_SHOTS saves t1-t4.
// An invited friend with no account (December 2026, the growth plan): a fresh phone opens the host's daily code link and is
// in the game at once as a guest; the game is on its Active Games with the line into the sign-up; signing up from there
// keeps the game, now under the new username (net/accounts.js guestKeepNow, functions guestKeep).
async function guestInviteFlow(host) {
  const fails = [];
  await toMenu(host);
  await host.page.click('[data-act="human-go"]');
  await host.page.click('[data-act="friend-go"]');
  await host.page.waitForSelector('[data-act="host-share"]', { timeout: 10000 });
  await host.page.click('[data-act="host-share"]');
  const open = await until(host, () => window.state.online && window.state.online.code && /Waiting for friend/.test(document.body.textContent), 20000, 'the daily room opened');
  if (open) return [open];
  const code = await host.ev(() => window.state.online.code);
  await host.page.click('[data-act="lobby-back"]'); await toMenu(host);
  const ctx = await host.page.context().browser().newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await ctx.addInitScript(() => { try { localStorage.setItem('tiger-tac-toe.v4.onboard', JSON.stringify({ done: true, quiet: true, n: 9, speed: true })); } catch (e) { /* (none) */ } });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => errors.push(`friend: ${String(e.message).slice(0, 200)}`));
  const fr = { name: 'friend', ctx, page, errors, calls: [], ev: (fn, arg) => page.evaluate(fn, arg) };
  try {
    await page.goto(`${SITE}/?room=${code}`, { waitUntil: 'load', timeout: 30000 });
    let bad = await until(fr, () => window.state && window.state.screen === 'join' && !window.state.online && !!document.querySelector('[data-act="join-acct"]') && !!document.querySelector('#jname') && !document.querySelector('#jcode'), 30000, 'the link stops on the choice: log in or create an account, or play as a guest');   // (28 December 2026: nobody is seated as "Friend" unasked)
    if (bad) return [bad];
    await fr.page.fill('#jname', 'Robin'); await fr.page.click('[data-act="join"]');
    bad = await until(fr, () => window.state && window.state.online && window.state.online.mode === 'daily' && ['board', 'mini'].includes(window.state.screen), 30000, 'the guest in the daily game after Play as a guest');
    if (bad) return [bad];
    if (!(await host.ev(() => import('/src/net/daily.js').then(m => Object.values(m.daily).some(d => d.oppName === 'Robin'))))) fails.push('guest invite: the host does not see the guest under the name they typed');
    if (await fr.ev(() => !!(window.acct && window.acct.user))) fails.push('guest invite: the friend should have no account');
    const gid = await fr.ev(() => window.state.online.game);
    await sleep(3800); await shot(fr, 'g1-guest-board');
    await toMenu(fr);
    await fr.page.click('main.menu [data-act="games"]').catch(() => {});
    bad = await until(fr, () => window.state.screen === 'games' && !!document.querySelector('.guestkeep [data-act="guest-acct"]') && document.querySelectorAll('[data-act="daily-open"]').length > 0, 15000, 'the guest\'s Active Games: the game and the Create account line');
    if (bad) return [...fails, bad];
    await shot(fr, 'g2-guest-games');
    const stamp = Date.now().toString(36), uname = `gst${stamp}`.slice(0, 15);
    await fr.page.click('[data-act="guest-acct"]');
    await fr.page.waitForSelector('#lemail', { timeout: 10000 });
    await fr.page.fill('#lemail', `smoke-gst-${stamp}@example.com`); await fr.page.fill('#lpass', 'secret-password-1');
    await fr.page.click('[data-act="login-create"]');
    await fr.page.waitForSelector('#uname', { timeout: 20000 }).catch(() => {});
    if (await fr.page.$('#uname')) { await fr.page.fill('#uname', uname); await fr.page.click('[data-act="uname-save"]'); }
    bad = await until(fr, () => window.acct && window.acct.profile && window.acct.profile.username, 20000, 'the guest\'s new account');
    if (bad) return [...fails, bad];
    const kept = await (async () => { for (let k = 0; k < 100; k++) { if (await fr.ev(id => import('/src/net/daily.js').then(m => !!m.daily[id]), gid)) return true; await sleep(200); } return false; })();
    if (!kept) fails.push('guest invite: the game did not come along into the new account');
    await host.page.click('main.menu [data-act="games"]').catch(() => {});
    const named = await (async () => { for (let k = 0; k < 75; k++) { if (await host.ev(([id, n]) => import('/src/net/daily.js').then(m => !!m.daily[id] && m.daily[id].oppName === n), [gid, uname])) return true; await sleep(200); } return false; })();
    if (!named) fails.push('guest invite: the host does not see the new username');
    await shot(fr, 'g3-kept');
    fails.push(...errors);
  } finally { await ctx.close().catch(() => {}); }
  await toMenu(host);
  // The other choice (28 December 2026): a second invite, and this friend taps Log in or create account, signs up, and
  // lands straight in the game under the new username.
  await host.page.click('[data-act="human-go"]'); await host.page.click('[data-act="friend-go"]');
  await host.page.waitForSelector('[data-act="host-share"]', { timeout: 10000 }); await host.page.click('[data-act="host-share"]');
  const open2 = await host.page.waitForFunction(c => window.state.online && window.state.online.code && window.state.online.code !== c && /Waiting for friend/.test(document.body.textContent), code, { timeout: 20000, polling: 50 }).then(() => null, () => 'host: the second daily room did not open');
  if (open2) return [...fails, open2];
  const code2 = await host.ev(() => window.state.online.code);
  await host.page.click('[data-act="lobby-back"]'); await toMenu(host);
  const ctx2 = await host.page.context().browser().newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await ctx2.addInitScript(() => { try { localStorage.setItem('tiger-tac-toe.v4.onboard', JSON.stringify({ done: true, quiet: true, n: 9, speed: true })); } catch (e) { /* (none) */ } });
  const page2 = await ctx2.newPage(), errors2 = [];
  page2.on('pageerror', e => errors2.push(`friend 2: ${String(e.message).slice(0, 200)}`));
  const f2 = { name: 'friend2', ctx: ctx2, page: page2, errors: errors2, calls: [], ev: (fn, arg) => page2.evaluate(fn, arg) };
  try {
    await page2.goto(`${SITE}/?room=${code2}`, { waitUntil: 'load', timeout: 30000 });
    await page2.waitForSelector('[data-act="join-acct"]', { timeout: 30000 });
    await page2.click('[data-act="join-acct"]');
    const stamp = Date.now().toString(36), uname = `acc${stamp}`.slice(0, 15);
    await page2.waitForSelector('#lemail', { timeout: 10000 });
    await page2.fill('#lemail', `smoke-acc-${stamp}@example.com`); await page2.fill('#lpass', 'secret-password-1');
    await page2.click('[data-act="login-create"]');
    await page2.waitForSelector('#uname', { timeout: 20000 }).catch(() => {});
    if (await page2.$('#uname')) { await page2.fill('#uname', uname); await page2.click('[data-act="uname-save"]'); }
    const bad2 = await until(f2, () => window.state && window.state.online && window.state.online.mode === 'daily' && ['board', 'mini'].includes(window.state.screen) && window.acct && window.acct.profile && !!window.acct.profile.username, 40000, 'the invited friend in the game straight after signing up');
    if (bad2) fails.push(bad2);
    else {
      const gid2 = await f2.ev(() => window.state.online.game);
      const named2 = await (async () => { for (let k = 0; k < 75; k++) { if (await host.ev(([id, n]) => import('/src/net/daily.js').then(m => !!m.daily[id] && m.daily[id].oppName === n), [gid2, uname])) return true; await sleep(200); } return false; })();
      if (!named2) fails.push('guest invite: the host does not see the signed-up friend under their username');
      await shot(f2, 'g4-signed-up');
    }
    fails.push(...errors2);
  } finally { await ctx2.close().catch(() => {}); }
  await toMenu(host);
  return fails;
}
async function chatFlow(host, guest) {
  const fails = [], need = async (p, fn, what) => { const bad = await until(p, fn, 12000, what); if (bad) fails.push('chat: ' + bad); return !bad; };
  for (const p of [host, guest]) if (!await need(p, () => window.state.screen === 'board' && !!document.querySelector('[data-act="react-open"][aria-label^="Chat"]') && !document.querySelector('.vsintro'), 'the chat button on the board')) return fails;
  const say = async (p, text) => { await p.page.fill('.chroot.on .chin', text); await p.page.click('.chroot.on .chgo'); };
  await host.page.click('[data-act="react-open"]');
  if (!await need(host, () => !!document.querySelector('.chroot.on .chin'), 'the panel open')) return fails;
  await say(host, 'Nice opening! I did not see that one coming at all');
  if (!await need(guest, () => /Nice opening/.test((document.querySelector('.rbub.txt.on') || {}).textContent || '') && !!document.querySelector('.rxn'), 'the message in a bubble with the count')) return fails;
  await sleep(500); await shot(guest, 't1-chat-bubble');
  const lvl = await guest.ev(() => { const a = document.querySelector('.bkey').getBoundingClientRect(), b = document.querySelector('.rxdock .rbtn').getBoundingClientRect(); return Math.abs(a.top - b.top) > 8 ? `${a.top} v ${b.top}` : ''; });
  if (lvl) fails.push(`chat: the button is not level with the board's key (${lvl})`);
  await guest.page.click('[data-act="react-open"]');
  await need(guest, () => /Nice opening/.test(document.querySelector('.chroot.on .chlist').textContent) && !document.querySelector('.rxn'), 'the message in the panel, the count gone');
  await say(guest, 'Thanks! Your move');
  await need(host, () => /Your move/.test(document.querySelector('.chroot.on .chlist').textContent), 'the answer in the open panel');
  await need(guest, () => !document.querySelector('.chm.wait'), 'the answer taken by the server');
  await sleep(300); await shot(guest, 't2-chat-panel');
  const size = guest.page.viewportSize();
  for (const [w, h, kb, tag] of [[390, 844, 380, 't2a-keyboard'], [430, 932, 390, 't2a-keyboard-430'], [375, 667, 290, 't2a-keyboard-375'], [360, 640, 280, 't2b-keyboard-360']]) {   // (an iPhone's keyboard covers the page's foot and the page keeps its size: the panel and the game stay where they are)
    await guest.page.setViewportSize({ width: w, height: h }); await sleep(400);
    const bad = await guest.ev(kb => {
      const at = () => ['.board', '.chroot.on .chpanel'].map(q => { const r = document.querySelector(q).getBoundingClientRect(); return [r.top, r.height].map(Math.round).join('+'); }).join(' ');
      const vv = window.visualViewport, was = at(), top = document.querySelector('.hdr').getBoundingClientRect().bottom;
      Object.defineProperty(vv, 'height', { value: innerHeight - kb, configurable: true }); vv.dispatchEvent(new Event('resize'));
      const now = at(), r = document.querySelector('.chroot.on .chform').getBoundingClientRect(), p = document.querySelector('.chroot.on .chpanel').getBoundingClientRect();
      const out = [now !== was && `moved ${was} -> ${now}`, r.bottom > innerHeight - kb && `the message box is under the keyboard (${r.bottom})`, Math.abs(p.top - top) > 12 && `not at the top of the board (${p.top}, header ${top})`].filter(Boolean).join('; ');
      const k = document.createElement('div'); k.id = 'kbfake'; k.style.cssText = `position:fixed;left:0;right:0;bottom:0;height:${kb}px;background:#c9ccd3;z-index:99`; document.body.appendChild(k);
      return out;
    }, kb);
    if (bad) fails.push(`chat: keyboard on ${w}x${h}: ${bad}`);
    await shot(guest, tag);
    await guest.ev(() => { document.getElementById('kbfake').remove(); delete window.visualViewport.height; window.visualViewport.dispatchEvent(new Event('resize')); });
  }
  for (const [w, h, tag] of [[360, 640, 't2b-360x640'], [360, 340, 't2c-shrunk']]) {   // (a short phone; then a page its keyboard shrinks)
    await guest.page.setViewportSize({ width: w, height: h }); await sleep(400);
    const out = await guest.ev(() => ['.chx', '.chin', '.chgo'].filter(q => { const r = document.querySelector('.chroot.on ' + q).getBoundingClientRect(); return r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight; }).join(' '));
    if (out) fails.push(`chat: out of a ${w}x${h} screen: ${out}`);
    await shot(guest, tag);
  }
  await guest.page.setViewportSize(size);
  await say(host, 'go to evil.com');
  await need(host, () => /Links/.test((document.querySelector('.chfail') || {}).textContent || '') && /go to evil\.com/.test(document.querySelector('.chm.fail').textContent), 'a link refused, kept as not sent');
  await need(host, () => document.querySelector('.chemo').hidden && !document.querySelector('.chemo button') && !document.querySelector('.chform').hidden, 'no emoji buttons beside the message box');
  await shot(host, 't3-chat-refused');
  // The other player on a guest account (the server's 'nobody'): the emojis take the message box's place.
  await host.ev(async () => { (await import('/src/net/chat.js')).chat.emojis = true; (await import('/src/ui/render.js')).render(); });
  await need(host, () => document.querySelector('.chform').hidden && document.querySelectorAll('.chemo button').length > 0, 'the emojis where nothing can be typed');
  await shot(host, 't4-chat-emojis-only');
  await host.ev(async () => { (await import('/src/net/chat.js')).chat.emojis = false; (await import('/src/ui/render.js')).render(); });
  for (const p of [host, guest]) { await p.page.click('.chx'); await need(p, () => !document.querySelector('.chroot.on'), 'the panel shut'); }
  return fails;
}
// Daily Random (December 2026): the first player waits (back on Active Games, the search with Cancel); the second is
// paired with them at once and lands in the game; the first finds it on Active Games.
async function dailyRandomFlow(host, guest) {
  const fails = [];
  for (const p of [host, guest]) await toMenu(p);
  await shot(host, 'q0-menu');                                    // (Random is on the main menu itself: the hub menu, December 2026)
  await host.page.click('main.menu [data-act="rand-go"]');
  let wait = await until(host, () => window.state.screen === 'dseek', 15000, 'Daily Random: its search screen');   // (Find opponent's own screen, December 2026)
  if (wait) return [wait];
  await host.page.click('.dseek-scr [data-act="play-go"]').catch(() => {});
  await toMenu(host);
  await host.page.click('main.menu [data-act="games"]').catch(() => {});
  wait = await until(host, () => window.state.screen === 'games' && !!document.querySelector('.dgseek [data-act="daily-unseek"]'), 15000, 'Daily Random: the search on Active Games with Cancel');
  if (wait) return [wait];
  await sleep(1200);                                              // (the rows' entrance played out)
  const clip = await host.ev(() => { const b = document.querySelector('.dgseek [data-act="daily-unseek"]').getBoundingClientRect(), box = document.querySelector('.games-scr .setup-box').getBoundingClientRect(); return b.right + 4 > box.right ? `${Math.round(b.right)} against ${Math.round(box.right)}` : ''; });
  if (clip) fails.push(`Daily Random: the search's Cancel runs past the list's edge (${clip})`);
  await shot(host, 'q1-seeking');
  await guest.page.click('main.menu [data-act="rand-go"]');
  const paired = await until(guest, () => window.state.online && window.state.online.mode === 'daily' && ['board', 'mini'].includes(window.state.screen), 20000, 'Daily Random: the second player in the game');
  if (paired) fails.push(paired);
  const listed = await until(host, () => !document.querySelector('.dgseek') && document.querySelectorAll('[data-act="daily-open"]').length > 0, 15000, 'Daily Random: the game on the first player\'s Active Games');
  if (listed) fails.push(listed);
  await shot(host, 'q2-active');
  for (const p of [host, guest]) await toMenu(p);
  return fails;
}

// One game: a fresh room, the friend in it, the mini-games set to this one, Start game, the first move.
async function playOne(host, guest, type, out) {
  const fails = [], t = {};
  const fail = s => { if (s) fails.push(s); return !!s; };
  // the host opens a room (Play Human, Live, Challenge a friend, Invite someone new: December 2026, no options, it starts as the friend joins)
  for (const p of [host, guest]) if (await p.ev(() => !!document.querySelector('main.menu [data-act="human-go"]'))) await p.page.click('[data-act="human-go"]');
  await host.page.waitForSelector('[data-act="friend-go"]', { timeout: 10000 });
  await host.page.click('[data-act="so-kind"][data-v="live"]').catch(() => {});
  await host.page.click('[data-act="friend-go"]');
  await host.page.waitForSelector('[data-act="host-share"]', { timeout: 10000 });
  await host.page.click('[data-act="host-share"]');
  if (fail(await until(host, () => window.state.online && window.state.online.code && window.state.online.code.length === 5 && /Waiting for friend/.test(document.body.textContent), 20000, 'the room opened'))) return fails;
  const code = await host.ev(() => window.state.online.code);
  // this game alone (the room's own setup, as an admin's tools would: the page itself deals every released mini-game)
  await host.ev(async t => {                                       // (this game alone: every other one the room has turned off, as an admin's checklist would)
    const r = window.roomRef('setup/games'), cur = (await window.fb.m.get(r)).val() || {};
    await window.fb.m.set(r, Object.assign(Object.fromEntries(Object.keys(cur).map(k => [k, false])), { [t]: true }));
  }, type);
  if (!out.length) await shot(host, 'r1-lobby');
  // the friend joins with the code: the match starts at once
  await guest.page.waitForSelector('[data-act="join-go"]', { timeout: 10000 });
  await guest.page.click('[data-act="join-go"]'); await guest.page.waitForSelector('#jcode', { timeout: 10000 });
  await guest.page.fill('#jcode', code);
  if (!out.length) await shot(guest, 'r2-join');
  const t0 = Date.now();
  const startedAt = host.calls.length;
  await guest.page.click('[data-act="join"]');
  t.busy = 0;
  const onBoard = async p => {                                                        // the match reached (its board, or the side reveal over it)
    for (let k = 0; ; k++) {
      const ok = await p.ev(() => !!(window.state.online && window.state.online.kind === 'mm' && window.state.squares && window.state.squares.length === 9 && (window.state.screen === 'board' || document.querySelector('.vsintro'))));
      if (ok) { t[p.name + 'Board'] = Date.now() - t0; return null; }
      if (Date.now() - t0 > 45000) return `${p.name}: on the board (not within 45 s; ${await where(p)})`;
      if (process.env.SMOKE_TRACE && k % 4 === 0) log(`      +${Date.now() - t0}ms ${await where(p)}`);
      await sleep(250);
    }
  };
  const bothIn = await Promise.all([host, guest].map(onBoard));
  t.boards = Date.now() - t0;
  log(`    ${type}: joined; host on the board after ${t.hostBoard} ms, guest after ${t.guestBoard} ms; calls: ${host.calls.slice(startedAt).map(c => c.fn + ' ' + c.ms + 'ms').join(', ') || 'none seen'}`);
  if (bothIn.some(Boolean)) { bothIn.filter(Boolean).forEach(fail); await shot(host, type + '-start'); await shot(guest, type + '-start'); return fails; }
  const sc = guest.calls.slice(0).reverse().find(c => c.fn === 'joinRoom'); t.server = sc ? sc.ms : null;
  const games = await host.ev(() => window.state.online.game); const gamesG = await guest.ev(() => window.state.online.game);
  if (games !== gamesG) fails.push(`${type}: the two phones are in different matches (${games} / ${gamesG})`);
  for (const p of [host, guest]) { const b = await p.page.$('[data-act="intro-close"]'); if (b) await b.click().catch(() => {}); }   // the side reveal
  await sleep(300);
  const dealt = await host.ev(() => window.state.squares.map(q => q.mini.type));
  if (!dealt.every(x => x === type)) fails.push(`${type}: dealt ${dealt.join(',')}`);
  // the moves: the phone on the move opens a square and plays; the server's record carries it, the other phone plays it
  // back and takes the turn. Several in a row (both phones move, through a replay each), a real tap on the control for
  // the instant-move games (tic-tac-toe, Four in a Row, Hex: the mark must show at once); the others through attemptMove.
  const tap = ['ttt', 'c4', 'hex', 'hexapawn'].includes(type);
  const rounds = Number(process.env.SMOKE_MOVES || (tap ? 5 : 2));
  for (let k = 0; k < rounds; k++) {
    const turn = await host.ev(() => JSON.parse(window.room.match.state).turn);     // (the server's record: a phone's own board may still be playing the last move back)
    const mover = (await host.ev(() => window.state.online.me)) === turn ? host : guest, other = mover === host ? guest : host;
    const ready = await mover.page.waitForFunction(() => window.state.turn === window.state.online.me && !window.state.flash && !window.state.done && !window.moveWait && (window.state.screen === 'board' || window.state.screen === 'mini') && !document.querySelector('.vsintro, .rskip'), null, { timeout: 20000, polling: 100 }).then(() => null, async () => `${mover.name}: never free to move (round ${k + 1}; ${await where(mover)})`);
    if (fail(ready)) { await shot(mover, `${type}-${k}-ready`); break; }
    if (await mover.ev(() => window.state.screen !== 'mini')) {
      const sqi = await mover.ev(() => (window.state.lock != null ? window.state.lock : window.state.squares.findIndex(q => !q.owner)));
      if (sqi < 0) break;
      await mover.page.click(`[data-act="zoom"][data-i="${sqi}"]`);
      if (fail(await until(mover, () => window.state.screen === 'mini', 5000, `the square opened (round ${k + 1})`))) { await shot(mover, `${type}-${k}-zoom`); break; }
      await sleep(400);                                                               // (the zoom)
    }
    const seq0 = await mover.ev(() => JSON.parse(window.room.match.state).seq), moves0 = await mover.ev(() => window.state.moves);
    if (tap) {                                                                        // a real tap on the control: the mark shows at once (net/moves.js PREDICT)
      const sel = 'main.mini [data-act="move"]:not([disabled])';
      if (!(await mover.page.$(sel))) { fails.push(`${type}: no control to tap (round ${k + 1}; ${await where(mover)})`); await shot(mover, `${type}-${k}-notap`); break; }
      if (type === 'hex') {                                                           // Hex places a draft stone first, then Confirm sends it
        await mover.page.click('main.mini [data-act="hx-pick"]:not([disabled])', { timeout: 4000 });
        await mover.page.waitForSelector(sel, { timeout: 2000 }).catch(() => {});
      }
      const tapAt = Date.now();
      for (let q = 0; q < 4; q++) { try { await mover.page.click(sel, { timeout: 4000 }); break; } catch (e) { if (q === 3) throw e; await sleep(250); } }   // (the page may redraw the control between the lookup and the tap: look it up again)
      const shown = await until(mover, () => window.state.moves > 0 && (window.state.flash || window.state.done || window.state.screen === 'board' || window.state.turn !== window.state.online.me), 1500, `the mark showed at once after the tap (round ${k + 1})`);
      if (shown) { fails.push(shown); await shot(mover, `${type}-${k}-tap`); break; }
      t.tapShown = Math.max(t.tapShown || 0, Date.now() - tapAt);
    } else {
      const r = await mover.ev(() => { const i = window.state.zoom, me = window.state.online.me; const m = window.randomLegalMove(window.state.squares[i].mini, me, window.RNG); if (m == null) return 'no move'; return window.attemptMove(m) ? 'sent' : 'not sent'; });
      if (r !== 'sent') { fails.push(`${type}: ${r} (round ${k + 1})`); break; }
    }
    const recorded = await mover.page.waitForFunction(s0 => JSON.parse(window.room.match.state).seq > s0, seq0, { timeout: 15000, polling: 50 }).then(() => null, async () => `${mover.name}: the server's record never carried the move (round ${k + 1}, seq ${seq0}; ${await where(mover)})`);
    if (fail(recorded)) { await shot(mover, `${type}-${k}-rec`); break; }
    const over = await mover.ev(() => !!window.state.winner);
    if (over) break;
    const again = await mover.ev(() => window.state.turn === window.state.online.me);   // (a move that keeps the turn: Sea Battle's hit, a card game's deal)
    if (again) continue;
    const played = await other.page.waitForFunction(m0 => window.state.moves > m0 && window.state.turn === window.state.online.me && !window.state.flash && window.state.screen === 'board' && !document.querySelector('.rskip'), moves0, { timeout: 25000, polling: 100 }).then(() => null, async () => `${other.name}: the other phone never played the move back to its board (${type}, round ${k + 1}; ${await where(other)})`);
    if (fail(played)) { await shot(other, `${type}-${k}-replay`); break; }
    const settled = await mover.page.waitForFunction(() => window.state.turn !== window.state.online.me && !window.state.flash && !window.moveWait, null, { timeout: 15000, polling: 100 }).then(() => null, async () => `${mover.name}: the mover's own move never settled (${type}, round ${k + 1}; ${await where(mover)})`);
    if (fail(settled)) { await shot(mover, `${type}-${k}-settle`); break; }
  }
  out.push(Object.assign({ type }, t));
  // out of the match: one phone leaves through the in-game menu (a loss for it, the room over, "resigned" for the other),
  // both pass the result screen to the main menu, ready for the next room
  for (const p of [host, guest]) await p.ev(() => { if (window.state.screen === 'mini') { window.state.screen = 'board'; window.state.zoom = null; window.commit(); } });
  const leaver = host;
  for (const act of ['pause', 'pause-main', 'pause-leave']) { await leaver.page.click(`[data-act="${act}"]`, { timeout: 5000 }).catch(() => {}); await sleep(200); }
  for (const p of [host, guest]) {
    const back = await p.page.waitForFunction(() => window.state.screen === 'win' || !!document.querySelector('[data-act="cpu-go"]'), null, { timeout: 20000 }).then(() => null, async () => `${p.name}: no result screen after leaving (${await where(p)})`);
    if (fail(back)) { await shot(p, `${type}-leave`); continue; }
    // Menu, tapped until the main menu is up (a tap while the result's panels are still coming in can land on nothing)
    for (let k = 0; k < 12 && !(await p.ev(() => !!document.querySelector('[data-act="cpu-go"]'))); k++) {
      await sleep(500);
      await p.page.locator('main.win-scr [data-act="leave"], main.win-scr [data-act="menu"]').first().click({ timeout: 3000 }).catch(() => {});
    }
    const home = await p.page.waitForFunction(() => !!document.querySelector('[data-act="cpu-go"]'), null, { timeout: 15000 }).then(() => null, async () => `${p.name}: not back on the main menu (${await where(p)})`);
    if (fail(home)) await shot(p, `${type}-home`);
  }
  return fails;
}

// One computer game at a time (December 2026): a computer match left for the menu is in Active Games, and Play Computer
// asks first (Continue or New game). SMOKE_SHOTS saves the menu, the question and Active Games (g1-g3).
async function cpuHeldFlow(host) {
  const fails = [], fail = m => m && fails.push(m);
  await toMenu(host);
  await host.page.click('[data-act="cpu-go"]'); await sleep(600);
  await host.page.click('[data-act="start"]');
  if (fail(await until(host, () => window.state.screen === 'board' && Array.isArray(window.state.squares), 10000, 'the computer match'))) return fails;
  await sleep(4000);                                              // (the side reveal)
  await host.ev(() => { window.state.screen = 'menu'; window.commit(); });
  await sleep(800); await shot(host, 'g1-menu-held');
  await host.page.click('[data-act="cpu-go"]');
  if (fail(await until(host, () => !!document.querySelector('[data-act="new-keep"]'), 5000, 'the Continue / New game question'))) return fails;
  await shot(host, 'g2-cpu-ask');
  await host.page.click('[data-act="new-keep"]');
  if (fail(await until(host, () => window.state.screen === 'board', 5000, 'Continue back into the match'))) return fails;
  await host.ev(() => { window.state.screen = 'games'; window.commit(); });
  if (fail(await until(host, () => !!document.querySelector('[data-act="continue"]'), 5000, 'the computer game in Active Games'))) return fails;
  await shot(host, 'g3-active-cpu');
  await toMenu(host);
  return fails;
}
async function main() {
  const { chromium } = require('playwright');
  const srv = await serveSite();
  for (const [k, v] of [['features/findMatch', true], ['features/findMatchAdmin', false], ['features/textChat', true]]) {   // (Random, Live and Daily, open to everyone as on staging: the emulator's database starts empty)
    await fetch(`http://${DB[0]}:${DB[1]}/${k}.json?ns=${NS}`, { method: 'PUT', headers: { Authorization: 'Bearer owner' }, body: JSON.stringify(v) }).catch(e => log(`could not set ${k}: ${e.message}`));
  }
  const E = require(path.join(ROOT, 'tests', 'engine.js'));
  const G = require(path.join(ROOT, 'src', 'games', 'index.js'));
  const released = E.TYPES.filter(t => G.GAMES[t].meta.release === 'released');
  const types = ONLY.length ? ONLY : released;
  const browser = await chromium.launch({ headless: !process.env.SMOKE_HEADFUL });
  const fails = [], timings = [];
  try {
    const host = await phone(browser, 'host'), guest = await phone(browser, 'guest');
    const stamp = Date.now().toString(36);
    for (const [p, who] of [[host, 'host'], [guest, 'guest']]) { const bad = await login(p, `smoke-${who}-${stamp}@example.com`, `smk${who}${stamp}`.slice(0, 15)); if (bad) { fails.push(bad); await shot(p, 'login'); } }
    // Daily only (December 2026, net/social.js challengeKind): no live games are offered, so the live challenge and the
    // per-game live rooms (playOne) are skipped; they run again once Play Human offers Live (its so-kind switch).
    const live = await host.ev(() => import('/src/net/social.js').then(m => m.challengeKind !== 'daily'));
    if (!live) log('(Daily only: the live challenge and the per-game live rooms are skipped.)');
    if (live && !fails.length && !process.env.SMOKE_NO_CHALLENGE) {
      const f = await challengeFlow(host, guest).catch(e => [`challenge: threw ${e && e.message}`]);
      log(`${f.length ? 'FAIL' : 'ok  '} challenge${f.length ? ': ' + f.join('; ') : ''}`);
      fails.push(...f);
    }
    const flow1 = process.env.SMOKE_FLOW || '';                   // (one online flow alone, by its name below: SMOKE_FLOW='daily code')
    if (!flow1 && !fails.length && !process.env.SMOKE_NO_CHALLENGE) {
      const f = await dailyFlow(host, guest).catch(e => [`daily: threw ${e && e.message}`]);
      log(`${f.length ? 'FAIL' : 'ok  '} daily game${f.length ? ': ' + f.join('; ') : ''}`);
      fails.push(...f);
    }
    for (const [name, flow] of [['daily result, Recent, rematch', dailyEndFlow], ['daily code', dailyCodeFlow], ['guest invite', guestInviteFlow], ['daily random', dailyRandomFlow]]) {
      if (fails.length || process.env.SMOKE_NO_CHALLENGE) break;
      if (flow1 && name !== flow1) continue;
      const f = await flow(host, guest).catch(e => [`${name}: threw ${e && e.message}`]);
      log(`${f.length ? 'FAIL' : 'ok  '} ${name}${f.length ? ': ' + f.join('; ') : ''}`);
      fails.push(...f);
    }
    if (!live || (!fails.length && process.env.SMOKE_CHALLENGE_ONLY)) { /* (the challenge alone; or daily only) */ } else if (!fails.length) {
      for (const type of types) {
        const f = await playOne(host, guest, type, timings).catch(e => [`${type}: threw ${e && e.message}`]);
        log(`${f.length ? 'FAIL' : 'ok  '} ${type}${f.length ? ': ' + f.join('; ') : ''}`);
        fails.push(...f);
      }
    }
    if (!fails.length && !process.env.SMOKE_NO_CHALLENGE) {
      const f = await cpuHeldFlow(host).catch(e => [`computer held: threw ${e && e.message}`]);
      log(`${f.length ? 'FAIL' : 'ok  '} one computer game at a time${f.length ? ': ' + f.join('; ') : ''}`);
      fails.push(...f);
    }
    for (const p of [host, guest]) fails.push(...p.errors);
  } finally { await browser.close(); srv.close(); }
  if (timings.length) {
    const ms = k => timings.map(x => x[k]).filter(v => typeof v === 'number' && v >= 0);
    const med = a => (a.length ? a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)] : null), max = a => (a.length ? Math.max(...a) : null);
    log(`Join to match: joinRoom (with its start) ${med(ms('server'))} ms median (max ${max(ms('server'))}); to both boards ${med(ms('boards'))} ms median (max ${max(ms('boards'))}); instant tap shown ${med(ms('tapShown'))} ms (${timings.length} rooms)`);
  }
  if (fails.length) { log(`\n${fails.length} problem(s):`); fails.forEach(f => log(' - ' + f)); process.exitCode = 1; }
  else log(timings.length ? `OK: one real move in each of ${types.length} games through the live emulators` : 'OK: the daily flows and the computer game through the live emulators');
}
main().catch(e => { console.error(e); process.exit(1); });
