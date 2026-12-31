#!/usr/bin/env node
'use strict';
// The turns people took in the online matches played before the server counted them (mfacts/{day}/{id}/td: { New York day:
// { X, O } }), from the matches' logs (matchLogs/m<id>, kept 30 days), once per environment (the Deploy workflow runs it;
// meta/backfill/turns1 marks it done). A match with a log gets every day's count afresh, the days already counted included, so
// one under way as the server changed over is whole; a match with no log is left as it is.
//   node scripts/backfill-turns.js [--force] [--dry]     (GOOGLE_APPLICATION_CREDENTIALS: a service-account key; TTC_PROJECT)
const path = require('node:path');
const S = require(path.join(__dirname, '..', 'functions', 'statsRules.js'));

const PROJECT = process.env.TTC_PROJECT || 'tic-tac-chaos';
const MARK = 'meta/backfill/turns1';

// One match's log and row → its td, or null where it has no turn. The server's own events alone (a phone's notes repeat them).
function tdOf(events, row) {
  const bots = Object.values((row && row.who) || {}).filter(w => w && w.bot).map(w => w.s), out = {};
  for (const e of events || []) {
    if (!e || e.src !== 'srv' || bots.includes(e.s) || !Number.isFinite(e.t)) continue;
    const n = S.turnsTaken([e]), day = S.periodKeys(e.t).d;
    for (const s of ['X', 'O']) if (n[s]) { out[day] = out[day] || {}; out[day][s] = (out[day][s] || 0) + n[s]; }
  }
  return Object.keys(out).length ? out : null;
}
module.exports = { tdOf };

if (require.main === module) (async () => {
  const admin = require(path.join(__dirname, '..', 'functions', 'node_modules', 'firebase-admin'));
  admin.initializeApp({ projectId: PROJECT, databaseURL: `https://${PROJECT}-default-rtdb.firebaseio.com` });
  const db = admin.database(), dry = process.argv.includes('--dry');
  if ((await db.ref(MARK).get()).val() && !process.argv.includes('--force')) { console.log('Turns were counted from the logs already: nothing to do.'); await admin.app().delete(); return; }
  const rows = (await db.ref('mfacts').get()).val() || {};
  let matches = 0, turns = 0;
  for (const [day, byId] of Object.entries(rows)) for (const [id, row] of Object.entries(byId || {})) {
    if (id.startsWith('l_') || !row || !Number.isFinite(row.t0)) continue;
    const td = tdOf(Object.values((await db.ref(`matchLogs/m${id}`).get()).val() || {}), row);   // (read one at a time, just before its write)
    if (!td) continue;
    matches++; for (const n of Object.values(td)) turns += (n.X || 0) + (n.O || 0);
    if (!dry) await db.ref(`mfacts/${day}/${id}/td`).set(td);
  }
  console.log(`Turns: ${turns} in ${matches} online matches, from their logs${dry ? ', dry run: nothing written' : ''}.`);
  if (!dry) await db.ref(MARK).set({ at: Date.now(), matches, turns });
  await admin.app().delete();
})().catch(e => { console.log('::error::' + e.message); process.exit(1); });
