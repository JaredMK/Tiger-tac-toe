#!/usr/bin/env node
'use strict';
// Simulated players for the leaderboard, on STAGING only (December 2026, Jared's ask: "see if they show up on the
// leaderboards correctly"). Run by hand from the Actions tab ("Simulate leaderboard (staging)") or here:
//   TTC_PROJECT=<staging project> GOOGLE_APPLICATION_CREDENTIALS=<staging key> node scripts/sim-leaderboard.js add [--players 60] [--games 600] [--weeks 6] [--real 4] [--seed 1]
//   ... node scripts/sim-leaderboard.js remove        every simulated account and everything it left behind
//   ... node scripts/sim-leaderboard.js status        what the boards should show now (the page's own ranking), to compare with the screen
// add: accounts sim-NN (usernames Sim01…, each with a hidden strength) play games among themselves over the past weeks and
// this one, played into the ratings with the server's own rules (functions/serverRules.js skillUpdate, src/core/leaderboard.js
// lbMineAfter/lbRows, the weekly cap) and written where the server keeps them (skill/, lbMine/, lbAll/, lbWeek/, lbPair/),
// with a record and public profile so a name opens. Six accounts test the rules: SimFew (4 games: on both boards now that one game lists a player),
// SimIdle (last game 31 days ago: off All time), SimHidden ("Show me" off: on neither board), SimTieA/SimTieB (level on
// both boards: one rank), SimNew (games only this week). Then --real matches between two simulated accounts go through
// the live server (a code room opened and joined, then resigned: the server's finishGame and rateGame score it), each
// checked against the rating the rules expect. Every uid starts "sim-"; meta/sim/leaderboard lists what was made.
// It refuses production (the project id, and the data never leaves staging: nothing here is copied by copy-settings).
const fs = require('node:fs');
const path = require('node:path');
let admin;                                                   // loaded by main() alone, so the tests need no functions install
const R = require(path.join(__dirname, '..', 'functions', 'serverRules.js'));
const { PRODUCTION_PROJECT } = require('./build-site.js');
const CFG = require('./env-config.js').CONFIGS.staging;

const DAY = 86400000;
const SIM_CAP = 3;                                           // the plan's own weekly limit between two, to show the rule (the server's is the admin's: admin/config/lb/cap)
const MARK = 'meta/sim/leaderboard';
const PREFIX = 'sim-';
const isSim = uid => typeof uid === 'string' && uid.startsWith(PREFIX);

// A seeded rng (mulberry32), so a run can be repeated.
function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// The plan, pure: the accounts and their games, oldest first. { players: [{ uid, name, str, hide }], games: [{ a, b, res, at }] }
// res is a's result ('win' | 'loss' | 'draw'). The edge accounts' games are placed so each tests its rule.
function plan({ players = 60, games = 600, weeks = 6, seed = 1, t = Date.now() }) {
  const r = rng(seed);
  const pad = n => String(n).padStart(2, '0');
  const list = [];
  for (let i = 1; i <= players; i++) list.push({ uid: `${PREFIX}${pad(i)}`, name: `Sim${pad(i)}`, str: 700 + Math.round(r() * 700) });
  const edge = {
    few: { uid: `${PREFIX}few`, name: 'SimFew', str: 1000 },
    idle: { uid: `${PREFIX}idle`, name: 'SimIdle', str: 1300 },
    hidden: { uid: `${PREFIX}hidden`, name: 'SimHidden', str: 1350, hide: true },
    tieA: { uid: `${PREFIX}tiea`, name: 'SimTieA', str: 1000 },
    tieB: { uid: `${PREFIX}tieb`, name: 'SimTieB', str: 1000 },
    fresh: { uid: `${PREFIX}new`, name: 'SimNew', str: 1200 },
  };
  const all = list.concat(Object.values(edge));
  const out = [];
  const pick = () => list[Math.floor(r() * list.length)];
  const outcome = (a, b) => {                                // by the hidden strengths (Elo's expected score), a draw now and then
    const ea = 1 / (1 + 10 ** ((b.str - a.str) / 400));
    if (r() < 0.06) return 'draw';
    return r() < ea ? 'win' : 'loss';
  };
  const span = weeks * 7 * DAY;
  for (let i = 0; i < games; i++) {
    const a = pick(); let b = pick();
    while (b === a) b = pick();
    out.push({ a: a.uid, b: b.uid, res: outcome(a, b), at: t - Math.floor(r() * span) - 60000, sa: a.str, sb: b.str });
  }
  const vs = (e, n, from, to) => { for (let i = 0; i < n; i++) { const b = list[(i * 7) % list.length]; out.push({ a: e.uid, b: b.uid, res: outcome(e, b), at: from + Math.floor((to - from) * (i + 0.5) / n) }); } };
  vs(edge.few, 4, t - 5 * DAY, t - 3600000);                 // 4 rated games: listed on both (one game is enough)
  vs(edge.idle, 8, t - 45 * DAY, t - 31 * DAY);              // last game 31 days ago: off All time (rating kept)
  vs(edge.hidden, 10, t - 14 * DAY, t - 3600000);            // "Show me" off: on neither board
  vs(edge.fresh, 6, t - 2 * 3600000 * 6, t - 3600000);       // all this week (within the last 12 hours)
  for (let i = 0; i < 5; i++) out.push({ a: list[0].uid, b: list[1].uid, res: 'win', at: t - 3600000 * (2 + i) });   // 5 this week between Sim01 and Sim02: the last 2 past the weekly cap don't count
  for (let i = 0; i < 6; i++) out.push({ a: edge.tieA.uid, b: edge.tieB.uid, res: 'draw', at: t - (i < 3 ? 9 : 1) * DAY - i * 3600000 });   // level: 1000 each, 6 games, the same week's draws
  out.sort((x, y) => x.at - y.at);
  return { players: all, games: out };
}

// The plan played into the server's nodes, pure: what the database should hold. The weekly cap drops games past 3 a pair a week.
function play(p, L, t = Date.now()) {
  const skill = {}, mine = {}, pairs = {}, record = {}, weeks = {}, counted = [];
  const wkNow = L.lbWeek(t);
  for (const g of p.games) {
    const wk = L.lbWeek(g.at), key = `${wk}/${L.lbPairKey(g.a, g.b)}`;
    if ((pairs[key] || 0) >= SIM_CAP) continue;
    pairs[key] = (pairs[key] || 0) + 1;
    counted.push(g);
    const n = R.skillUpdate(skill[g.a], skill[g.b], g.res === 'win' ? 1 : g.res === 'loss' ? 0 : 0.5);
    skill[g.a] = n.X; skill[g.b] = n.O;
    const back = { win: 'loss', loss: 'win', draw: 'draw' }[g.res];
    mine[g.a] = L.lbMineAfter(mine[g.a], g.res, n.X, g.at);
    mine[g.b] = L.lbMineAfter(mine[g.b], back, n.O, g.at);
    for (const [u, res] of [[g.a, g.res], [g.b, back]]) {
      const rc = record[u] || (record[u] = { wins: 0, losses: 0, draws: 0, games: 0 });
      rc[{ win: 'wins', loss: 'losses', draw: 'draws' }[res]]++; rc.games++;
      const wr = (weeks[wk] || (weeks[wk] = {}))[u] || (weeks[wk][u] = { w: 0, l: 0, d: 0 });
      wr[{ win: 'w', loss: 'l', draw: 'd' }[res]]++;
    }
  }
  const up = {};
  for (const pl of p.players) {
    const m = mine[pl.uid];
    up[`skill/${pl.uid}`] = Number.isFinite(skill[pl.uid]) ? skill[pl.uid] : null;
    up[`lbMine/${pl.uid}`] = m || null;
    const rows = L.lbRows(pl.name, m, !pl.hide, t);
    up[`lbAll/${pl.uid}`] = rows.all;
    for (const [wk, rowsOf] of Object.entries(weeks)) {      // each week's board as the server left it (a past week's: kept 8 weeks, never shown)
      const w = rowsOf[pl.uid];
      up[`lbWeek/${wk}/${pl.uid}`] = w && !pl.hide && (wk !== wkNow || rows.week) ? Object.assign({ name: pl.name }, w) : null;
    }
  }
  for (const [k, v] of Object.entries(pairs)) if (k.startsWith(wkNow + '/')) up[`lbPair/${k}`] = v;
  return { up, skill, mine, record, counted };
}

async function main() {
  const cmd = process.argv[2];
  const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? Number(process.argv[i + 1]) : d; };
  const project = process.env.TTC_PROJECT;
  if (!project || project === PRODUCTION_PROJECT || project !== CFG.projectId) throw new Error(`Refusing to run on "${project || '(no project)'}": this is for staging (${CFG.projectId}) only.`);
  if (!['add', 'remove', 'status'].includes(cmd)) throw new Error('Usage: node scripts/sim-leaderboard.js add|remove|status');
  admin = require(path.join(__dirname, '..', 'functions', 'node_modules', 'firebase-admin'));
  const key = process.env.GOOGLE_APPLICATION_CREDENTIALS;
  admin.initializeApp(Object.assign({ projectId: project, databaseURL: CFG.databaseURL }, key ? { credential: admin.credential.cert(JSON.parse(fs.readFileSync(key, 'utf8'))) } : {}));
  const db = admin.database();
  const L = await import(path.join(__dirname, '..', 'src', 'core', 'leaderboard.js'));
  if (cmd === 'remove') await remove(db);
  if (cmd === 'add') {
    await remove(db, true);
    await add(db, L, { players: arg('players', 60), games: arg('games', 600), weeks: arg('weeks', 6), seed: arg('seed', 1) });
    const real = arg('real', 4);
    if (real > 0) await realGames(db, L, real);
  }
  if (cmd === 'add' || cmd === 'status') await status(db, L);
  await admin.app().delete();
}

async function add(db, L, opts) {
  const t = Date.now(), p = plan(Object.assign({ t }, opts));
  for (const pl of p.players) {                               // the accounts: uid sim-…, no email or password (nobody signs in as them)
    try { await admin.auth().getUser(pl.uid); } catch (e) { await admin.auth().createUser({ uid: pl.uid, displayName: pl.name }); }
    await admin.auth().setCustomUserClaims(pl.uid, { staging: true, sim: true });
    const lower = pl.name.toLowerCase();
    const got = await db.ref(`usernames/${lower}`).transaction(cur => (cur === null || cur === pl.uid ? pl.uid : undefined));
    if (!got.committed) throw new Error(`The username ${pl.name} is taken on staging by a real account: pick another --seed or rename.`);
  }
  const { up, record, counted } = play(p, L, t);
  for (const pl of p.players) {
    const rec = record[pl.uid] || { wins: 0, losses: 0, draws: 0, games: 0 };
    const user = Object.assign({ username: pl.name, rating: R.START_RATING, joined: t - 60 * DAY, sim: true }, rec, { friend: rec });
    up[`users/${pl.uid}`] = user;
    up[`profiles/${pl.uid}`] = R.publicProfile(user, null);
    if (pl.hide) up[`prefs/${pl.uid}/lb`] = false;
  }
  await db.ref().update(up);
  await db.ref(MARK).set({ at: t, players: p.players.map(x => x.uid), games: [], rooms: [], simulated: counted.length });
  console.log(`Added ${p.players.length} simulated players and ${counted.length} rated games (${p.games.length - counted.length} more dropped by the 3-a-week cap).`);
}

// Real matches through the live server: a code room opened by one simulated account, joined by another (that starts it),
// then resigned by the guest: the server finishes it and rates it. Each checked against the rating the rules expect.
async function realGames(db, L, n) {
  const ID = 'https://identitytoolkit.googleapis.com/v1/accounts';
  const FN = `https://us-central1-${CFG.projectId}.cloudfunctions.net`;
  const VERSION = (fs.readFileSync(path.join(__dirname, '..', 'src', 'core', 'client.js'), 'utf8').match(/CLIENT_VERSION = '([^']+)'/) || [])[1];
  const json = { 'content-type': 'application/json' };
  const session = async uid => {
    const token = await admin.auth().createCustomToken(uid, { staging: true, sim: true });
    const r = await (await fetch(`${ID}:signInWithCustomToken?key=${CFG.apiKey}`, { method: 'POST', headers: json, body: JSON.stringify({ token, returnSecureToken: true }) })).json();
    if (!r.idToken) throw new Error(`could not sign ${uid} in: ${JSON.stringify(r.error || r).slice(0, 160)}`);
    return r.idToken;
  };
  const call = async (tok, name, data) => {
    const r = await fetch(`${FN}/${name}`, { method: 'POST', headers: Object.assign({ authorization: 'Bearer ' + tok }, json), body: JSON.stringify({ data: Object.assign({}, data, { client: { v: VERSION, p: 'web' } }) }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(`${name}: HTTP ${r.status} ${JSON.stringify(j.error || j).slice(0, 200)}`);
    return j.result;
  };
  const read = async p => (await db.ref(p).get()).val();
  const pairs = [['sim-01', 'sim-02'], ['sim-03', 'sim-04'], ['sim-05', 'sim-06'], ['sim-07', 'sim-08'], ['sim-09', 'sim-10'], ['sim-11', 'sim-12']].slice(0, n);
  let bad = 0;
  for (const [h, g] of pairs) {
    const [sh, sg, mh, mg] = await Promise.all([read(`skill/${h}`), read(`skill/${g}`), read(`lbMine/${h}`), read(`lbMine/${g}`)]);
    const wk = L.lbWeek(Date.now()), cap = (await read(`lbPair/${wk}/${L.lbPairKey(h, g)}`)) || 0, limit = L.lbCapOf(await read('admin/config/lb/cap')), under = !limit || cap < limit;
    const host = await session(h), guest = await session(g);
    const open = await call(host, 'openRoom', { setup: {} });
    const code = open && open.code;
    if (!code) throw new Error(`openRoom gave no code: ${JSON.stringify(open).slice(0, 160)}`);
    await db.ref(MARK + '/rooms').transaction(a => (a || []).concat(code));
    if (open.side) await db.ref(`presence/${code}/${open.side}`).set({ online: true, away: false, at: Date.now() });
    const join = await call(guest, 'joinRoom', { code });
    let game = join && join.game;
    for (let i = 0; !game && i < 20; i++) { await new Promise(r => setTimeout(r, 500)); game = await read(`rooms/${code}/game`); }
    if (!game) throw new Error(`the room ${code} never started a match: ${JSON.stringify(join).slice(0, 160)}`);
    await db.ref(MARK + '/games').transaction(a => (a || []).concat(game));
    await call(guest, 'resign', { game });
    let after = null;
    for (let i = 0; i < (under ? 40 : 6); i++) {   // (over the cap nothing changes: a short look is enough)                              // finishGame runs inside the call; give it a moment either way
      const m = await read(`lbMine/${h}`);
      if (m && m.n !== (mh && mh.n)) { after = m; break; }
      await new Promise(r => setTimeout(r, 500));
    }
    const expect = under ? R.skillUpdate(sh, sg, 1) : null;
    const [nh, ng] = await Promise.all([read(`skill/${h}`), read(`skill/${g}`)]);
    const ok = expect ? after && Math.abs(nh - expect.X) < 1e-9 && Math.abs(ng - expect.O) < 1e-9 && after.n === (mh ? mh.n : 0) + 1 : nh === sh;
    if (!ok) bad++;
    console.log(`${ok ? 'ok  ' : 'FAIL'} real match ${h} beat ${g} by resignation (game ${game}): ${h} ${Math.round(sh)} → ${Math.round(nh)}, ${g} ${Math.round(sg)} → ${Math.round(ng)}${expect ? `, expected ${Math.round(expect.X)}/${Math.round(expect.O)}` : ' (over the weekly cap: unchanged)'}`);
    void mg;
  }
  if (bad) throw new Error(`${bad} of ${pairs.length} real matches were not scored as the rules expect.`);
}

// What the boards should show now, from the database, ranked by the page's own code.
async function status(db, L) {
  const t = Date.now(), wk = L.lbWeek(t);
  const all = L.lbRank((await db.ref('lbAll').get()).val() || {}, 'all', t);
  const week = L.lbRank((await db.ref(`lbWeek/${wk}`).get()).val() || {}, 'week', t);
  const line = (r, f) => `${String(r.rank).padStart(3)}. ${r.name.padEnd(16)} ${f(r)}`;
  console.log(`\nAll time (${all.length} listed; the top ${L.LB_TOP} show):`);
  for (const r of all.slice(0, 15)) console.log(line(r, x => `${Math.round(x.elo)}  (${x.n} games)`));
  console.log(`\nThis week, ${wk} (${week.length} listed):`);
  for (const r of week.slice(0, 15)) console.log(line(r, x => `${x.w}-${x.l}${x.d ? '-' + x.d : ''}`));
  const where = name => [all.find(r => r.name === name), week.find(r => r.name === name)];
  console.log('\nThe rule checks (All time / This week):');
  for (const [name, want] of [['SimFew', 'listed / listed'], ['SimIdle', 'not listed / not listed'], ['SimHidden', 'not listed / not listed'], ['SimTieA', 'same rank as SimTieB on both'], ['SimNew', 'listed / listed']]) {
    const [a, w] = where(name);
    console.log(`  ${name.padEnd(10)} ${a ? '#' + a.rank : 'not listed'} / ${w ? '#' + w.rank : 'not listed'}   (should be: ${want})`);
  }
  const [ta, tw] = where('SimTieB');
  console.log(`  SimTieB    ${ta ? '#' + ta.rank : 'not listed'} / ${tw ? '#' + tw.rank : 'not listed'}`);
}

// Every simulated account and what it left: the per-account nodes, its rows on every week's board, its weekly caps,
// its username, the real matches' rooms, games and logs, its Auth user. (quiet: before an add.)
async function remove(db, quiet) {
  const users = (await db.ref('users').orderByKey().startAt(PREFIX).endAt(PREFIX + '').get()).val() || {};
  const meta = (await db.ref(MARK).get()).val() || {};
  const uids = new Set([...Object.keys(users), ...(meta.players || [])].filter(isSim));
  const up = {};
  for (const uid of uids) {
    const u = users[uid];
    if (u && u.username && (await db.ref(`usernames/${u.username.toLowerCase()}`).get()).val() === uid) up[`usernames/${u.username.toLowerCase()}`] = null;
    for (const node of ['users', 'profiles', 'history', 'oppStats', 'localStats', 'localHistory', 'lastSeen', 'active', 'prefs', 'skill', 'daily', 'dailyQueue', 'lbMine', 'lbAll', 'lastDev', 'friends', 'friendReqs', 'friendOut', 'challenges', 'challengesOut', 'blocks', 'pushTokens']) up[`${node}/${uid}`] = null;
  }
  const weeks = (await db.ref('lbWeek').get()).val() || {};
  for (const [wk, rows] of Object.entries(weeks)) for (const uid of Object.keys(rows || {})) if (isSim(uid)) up[`lbWeek/${wk}/${uid}`] = null;
  const caps = (await db.ref('lbPair').get()).val() || {};
  for (const [wk, rows] of Object.entries(caps)) for (const k of Object.keys(rows || {})) if (k.split('_').some(isSim)) up[`lbPair/${wk}/${k}`] = null;
  for (const code of meta.rooms || []) { up[`rooms/${code}`] = null; up[`presence/${code}`] = null; up[`reacts/${code}`] = null; }
  for (const g of meta.games || []) {
    for (const p of [`games/${g}`, `gpresence/${g}`, `glive/${g}`, `dailyDue/${g}`, `matchLogs/m${g}`, `matchLogIndex/m${g}`, `matchLogs/${g}`, `matchLogIndex/${g}`]) up[p] = null;
    for (let d = 0; d < 3; d++) up[`mfacts/${new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date(Date.now() - d * DAY))}/${g}`] = null;
  }
  up[MARK] = null;
  await db.ref().update(up);
  let gone = 0;
  for (const uid of uids) { await admin.auth().deleteUser(uid).then(() => gone++, e => { if (e.code !== 'auth/user-not-found') throw e; }); }
  if (!quiet || uids.size) console.log(`Removed ${uids.size} simulated players (${gone} sign-ins), ${(meta.games || []).length} real matches and their rows.`);
}

module.exports = { plan, play };
if (require.main === module) main().catch(e => { console.log('::error::' + e.message); process.exit(1); });
