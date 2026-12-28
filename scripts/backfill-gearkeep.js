'use strict';
// Once, just before every accessory got a challenge (28 December 2026, src/ui/gearlocks.js): what each player is wearing
// at that moment is theirs for good (gearKeep/{uid}/{piece}: true), challenge done or not. The deploy workflow runs it
// before deploying (both environments), so nobody meets a lock on a piece they have on; it does nothing once done
// (--force runs it again: it only ever adds). It prints only counts.
//
//   node scripts/backfill-gearkeep.js [--force]      (GOOGLE_APPLICATION_CREDENTIALS: a service-account key)
const path = require('node:path');

const MARK = 'meta/backfill/gearKeep1';
// Every look as { 'gearKeep/<uid>/<piece>': true } (pure).
function keepOf(gear) {
  const up = {};
  for (const [uid, look] of Object.entries(gear || {}))
    for (const id of Object.values(look && typeof look === 'object' ? look : {})) if (typeof id === 'string' && /^[a-z]{2,20}$/.test(id)) up[`gearKeep/${uid}/${id}`] = true;
  return up;
}
module.exports = { keepOf, MARK };

if (require.main === module) (async () => {
  const admin = require(path.join(__dirname, '..', 'functions', 'node_modules', 'firebase-admin'));
  const PROJECT = process.env.TTC_PROJECT || 'tic-tac-chaos';
  admin.initializeApp({ projectId: PROJECT, databaseURL: `https://${PROJECT}-default-rtdb.firebaseio.com` });
  const db = admin.database();
  if ((await db.ref(MARK).get()).val() && !process.argv.includes('--force')) { console.log('Worn accessories were kept already: nothing to do.'); await admin.app().delete(); return; }
  const up = keepOf((await db.ref('gear').get()).val());
  const pieces = Object.keys(up).length, players = new Set(Object.keys(up).map(k => k.split('/')[1])).size;
  await db.ref().update({ ...up, [MARK]: { at: Date.now(), players, pieces }, 'config/gearLocks': null });   // (config/gearLocks: the first version's list, read by nothing now)
  console.log(`Kept ${pieces} worn piece${pieces === 1 ? '' : 's'} for ${players} player${players === 1 ? '' : 's'}.`);
  await admin.app().delete();
})().catch(e => { console.log('::error::' + e.message); process.exit(1); });
