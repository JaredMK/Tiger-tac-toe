'use strict';
// Once, when voting became an outfit challenge (28 December 2026, src/ui/gearlocks.js): the weeks each player already voted
// in, from the weekly votes' ballots still kept (voteBallot/{week}/{uid}, 8 weeks), as the server notes them from then on
// (users/{uid}/voted/{week}: functions/index.js voteCast). The deploy workflow runs it after deploying (both
// environments); it does nothing once done (--force runs it again: it only ever adds). It prints only counts.
//
//   node scripts/backfill-voted.js [--force]      (GOOGLE_APPLICATION_CREDENTIALS: a service-account key)
const path = require('node:path');

const MARK = 'meta/backfill/voted1';
// Every ballot as { 'users/<uid>/voted/<week>': true }, for the accounts there are (pure).
function votedOf(ballots, has) {
  const up = {};
  for (const [wk, by] of Object.entries(ballots || {})) for (const [uid, b] of Object.entries(by || {})) if (b && has(uid)) up[`users/${uid}/voted/${wk}`] = true;
  return up;
}
module.exports = { votedOf, MARK };

if (require.main === module) (async () => {
  const admin = require(path.join(__dirname, '..', 'functions', 'node_modules', 'firebase-admin'));
  const PROJECT = process.env.TTC_PROJECT || 'tic-tac-chaos';
  admin.initializeApp({ projectId: PROJECT, databaseURL: `https://${PROJECT}-default-rtdb.firebaseio.com` });
  const db = admin.database();
  if ((await db.ref(MARK).get()).val() && !process.argv.includes('--force')) { console.log('Past votes were noted already: nothing to do.'); await admin.app().delete(); return; }
  const ballots = (await db.ref('voteBallot').get()).val() || {};
  const uids = [...new Set(Object.values(ballots).flatMap(by => Object.keys(by || {})))], known = new Set();
  await Promise.all(uids.map(async u => { if ((await db.ref(`users/${u}/username`).get()).exists()) known.add(u); }));
  const up = votedOf(ballots, u => known.has(u)), n = Object.keys(up).length;
  await db.ref().update({ ...up, [MARK]: { at: Date.now(), players: known.size, votes: n } });
  console.log(`Noted ${n} week${n === 1 ? '' : 's'} voted in for ${known.size} player${known.size === 1 ? '' : 's'}.`);
  await admin.app().delete();
})().catch(e => { console.log('::error::' + e.message); process.exit(1); });
