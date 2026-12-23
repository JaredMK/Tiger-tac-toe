#!/usr/bin/env node
'use strict';
// Back-fill the Rating history line (lbTrend/{uid}/{New York day}, the last rating of each day) from the game history, once
// per environment (the Deploy workflow runs it; meta/backfill/trend1 marks it done). The server has kept it only since daily
// tracking shipped (functions/index.js rateGame), so a player's earlier days were missing and the chart began as one dot.
// The same replay as the leaderboard's back-fill (every finished online game between two accounts, oldest first, from 1000).
// Only days before a player's first recorded day are written: a recorded rating is never changed. Where the replay does not
// land on the player's real rating (an opponent's account deleted since), their line is moved by the difference so it joins it.
//   node scripts/backfill-trend.js [--force] [--dry]     (GOOGLE_APPLICATION_CREDENTIALS: a service-account key; TTC_PROJECT)
const path = require('node:path');
const admin = require(path.join(__dirname, '..', 'functions', 'node_modules', 'firebase-admin'));
const S = require(path.join(__dirname, '..', 'functions', 'statsRules.js'));
const { gamesOf, replay } = require('./backfill-leaderboard.js');

const PROJECT = process.env.TTC_PROJECT || 'tic-tac-chaos';
const MARK = 'meta/backfill/trend1';
const dayOf = t => { const d = S.localDate(t); return `${d.y}-${String(d.m).padStart(2, '0')}-${String(d.d).padStart(2, '0')}`; };

// The days to add, { uid: { day: rating } }. steps: replay()'s ratings game by game; skill, mine, trend: as the database has them.
function trendOf(steps, skill, mine, trend) {
  const by = {}, out = {};
  for (const s of steps) (by[s.uid] = by[s.uid] || []).push(s);
  for (const [uid, all] of Object.entries(by)) {
    if (!Number.isFinite(skill[uid])) continue;
    const until = mine[uid] && mine[uid].at;                 // (a game that ended while this ran is not in the rating read)
    const list = Number.isFinite(until) ? all.filter(s => s.at <= until) : all;
    if (!list.length) continue;
    const off = skill[uid] - list[list.length - 1].elo, first = Object.keys(trend[uid] || {}).sort()[0], days = {};
    for (const s of list) { const d = dayOf(s.at); if (!first || d < first) days[d] = s.elo + off; }
    if (Object.keys(days).length) out[uid] = days;
  }
  return out;
}
module.exports = { trendOf };

if (require.main === module) (async () => {
  const L = await import(path.join(__dirname, '..', 'src', 'core', 'leaderboard.js'));
  admin.initializeApp({ projectId: PROJECT, databaseURL: `https://${PROJECT}-default-rtdb.firebaseio.com` });
  const db = admin.database(), read = async p => (await db.ref(p).get()).val() || {};
  const dry = process.argv.includes('--dry');
  if ((await db.ref(MARK).get()).val() && !process.argv.includes('--force')) { console.log('Rating history was back-filled already: nothing to do.'); await admin.app().delete(); return; }
  const [skill, mine, trend] = await Promise.all([read('skill'), read('lbMine'), read('lbTrend')]);
  const users = await read('users'), named = new Set(Object.keys(users).filter(uid => users[uid] && users[uid].username));
  const bots = new Set(Object.keys(await read('botGames'))), histories = {};
  for (const uid of named) histories[uid] = await read(`history/${uid}`);
  const cap = L.lbCapOf((await db.ref('admin/config/lb/cap').get()).val());
  const { steps, skill: end } = replay(gamesOf(histories, named, bots), L, Date.now(), cap);
  const add = trendOf(steps, skill, mine, trend);
  let days = 0;
  for (const [uid, all] of Object.entries(add)) for (const [day, elo] of Object.entries(all)) {
    days++;
    if (!dry) await db.ref(`lbTrend/${uid}/${day}`).transaction(was => (was === null ? elo : undefined));   // (never over a recorded one)
  }
  const moved = Object.keys(add).filter(uid => end[uid] !== skill[uid]).length;
  console.log(`Rating history: ${days} days added for ${Object.keys(add).length} players from ${steps.length / 2} games (${moved} lines moved to join the real rating)${dry ? ', dry run: nothing written' : ''}.`);
  if (!dry) await db.ref(MARK).set({ at: Date.now(), players: Object.keys(add).length, days });
  await admin.app().delete();
})().catch(e => { console.log('::error::' + e.message); process.exit(1); });
