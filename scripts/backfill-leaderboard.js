#!/usr/bin/env node
'use strict';
// Back-fill the leaderboard (src/core/leaderboard.js) from the game history, once per environment (the Deploy workflow runs
// it; meta/backfill/lb3 marks it done (lb3 writes every rated player's All time row now that one game lists them; lb1 was the first count, under a cap of 3; lb2 counts again under the admin's
// limit, none by default: Jared, 2026-12-15); the server keeps it from then on, a game at a time: functions/index.js rateGame).
// Every finished online game between two players with accounts (history/{uid}: Find Match, friend rooms, daily games; a
// game against a bot never), in the order they ended, is played into the Elo ratings from 1000, with the admin's weekly
// limit between two players if one is set (admin/config/lb/cap): skill/{uid} (so Find Match's pairing reads the same rating), lbMine/{uid}, lbAll/{uid} and this
// week's lbWeek row. Ratings kept before (Find Match's alone) are replaced by the count over every game.
//   node scripts/backfill-leaderboard.js [--force] [--dry]     (GOOGLE_APPLICATION_CREDENTIALS: a service-account key; TTC_PROJECT)
const path = require('node:path');
const admin = require(path.join(__dirname, '..', 'functions', 'node_modules', 'firebase-admin'));
const R = require(path.join(__dirname, '..', 'functions', 'serverRules.js'));

const PROJECT = process.env.TTC_PROJECT || 'tic-tac-chaos';
const MARK = 'meta/backfill/lb3';
const MODES = ['match', 'ranked', 'casual', 'friend', 'daily'];

// The games to replay from every player's history ({ uid: { id: entry } }): one per id, both players named, oldest first.
function gamesOf(histories, named, bots) {
  const games = new Map();
  for (const [uid, all] of Object.entries(histories)) {
    for (const [id, h] of Object.entries(all || {})) {
      if (!h || games.has(id) || bots.has(id) || !MODES.includes(h.mode)) continue;
      const opp = h.opponent && h.opponent.uid;
      if (!opp || opp === uid || !named.has(uid) || !named.has(opp) || (h.side !== 'X' && h.side !== 'O')) continue;
      if (!['win', 'loss', 'draw'].includes(h.result) || !Number.isFinite(h.date)) continue;
      games.set(id, { id, me: uid, opp, res: h.result, at: h.date });
    }
  }
  return [...games.values()].sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));
}
// Replays them: { skill, mine, pairs (this week's games a pair), steps (each player's rating after each game) }. cap: the limit a week between two (0: none).
function replay(games, L, t, cap = L.LB_CAP) {
  const skill = {}, mine = {}, pairs = {}, steps = [], wkNow = L.lbWeek(t);
  for (const g of games) {
    const wk = L.lbWeek(g.at), key = `${wk}/${L.lbPairKey(g.me, g.opp)}`;
    if (cap && (pairs[key] || 0) >= cap) continue;
    pairs[key] = (pairs[key] || 0) + 1;
    const n = R.skillUpdate(skill[g.me], skill[g.opp], g.res === 'win' ? 1 : g.res === 'loss' ? 0 : 0.5);
    skill[g.me] = n.X; skill[g.opp] = n.O;
    steps.push({ uid: g.me, at: g.at, elo: n.X }, { uid: g.opp, at: g.at, elo: n.O });
    const back = { win: 'loss', loss: 'win', draw: 'draw' }[g.res];
    mine[g.me] = L.lbMineAfter(mine[g.me], g.res, n.X, g.at);
    mine[g.opp] = L.lbMineAfter(mine[g.opp], back, n.O, g.at);
  }
  const thisWeek = {};
  for (const [k, v] of Object.entries(pairs)) if (k.startsWith(wkNow + '/')) thisWeek[k.slice(wkNow.length + 1)] = v;
  return { skill, mine, pairs: thisWeek, steps };
}
module.exports = { gamesOf, replay };

if (require.main === module) (async () => {
  const L = await import(path.join(__dirname, '..', 'src', 'core', 'leaderboard.js'));
  admin.initializeApp({ projectId: PROJECT, databaseURL: `https://${PROJECT}-default-rtdb.firebaseio.com` });
  const db = admin.database();
  const dry = process.argv.includes('--dry');
  if ((await db.ref(MARK).get()).val() && !process.argv.includes('--force')) { console.log('The leaderboard was back-filled already: nothing to do.'); await admin.app().delete(); return; }
  const users = (await db.ref('users').get()).val() || {};
  const names = {};
  for (const [uid, u] of Object.entries(users)) if (u && u.username) names[uid] = u.username;
  const bots = new Set(Object.keys((await db.ref('botGames').get()).val() || {}));
  const histories = {};
  for (const uid of Object.keys(names)) histories[uid] = (await db.ref(`history/${uid}`).get()).val() || {};
  const prefs = (await db.ref('prefs').get()).val() || {};
  const t = Date.now(), wk = L.lbWeek(t);
  const games = gamesOf(histories, new Set(Object.keys(names)), bots);
  const cap = L.lbCapOf((await db.ref('admin/config/lb/cap').get()).val());
  const { skill, mine, pairs } = replay(games, L, t, cap);
  const up = {};
  let listed = 0;
  for (const [uid, m] of Object.entries(mine)) {
    const rows = L.lbRows(names[uid], m, !(prefs[uid] && prefs[uid].lb === false), t);
    Object.assign(up, { [`skill/${uid}`]: skill[uid], [`lbMine/${uid}`]: m, [`lbAll/${uid}`]: rows.all, [`lbWeek/${wk}/${uid}`]: rows.week });
    if (rows.all) listed++;
  }
  for (const [k, v] of Object.entries(pairs)) up[`lbPair/${wk}/${k}`] = v;
  console.log(`Leaderboard (${cap ? `${cap} a pair a week` : 'no weekly limit'}): ${games.length} games replayed, ${Object.keys(mine).length} players rated, ${listed} with ${L.LB_MIN}+ games.`);
  if (!dry) { if (Object.keys(up).length) await db.ref().update(up); await db.ref(MARK).set({ at: t, games: games.length, players: Object.keys(mine).length }); }
  await admin.app().delete();
})().catch(e => { console.log('::error::' + e.message); process.exit(1); });
