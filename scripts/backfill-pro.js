'use strict';
// Once, when the premium tag arrived (pro/{uid}: who is a premium member, public so others see the "★ PRO" tag; kept by
// the proSync trigger on every write to premium/{uid} from then on): every member from before the trigger gets theirs,
// and a pro/ entry whose membership is gone is removed. The deploy workflow runs it after deploying (both environments);
// it does nothing once done (--force runs it again). It prints only counts.
//
//   node scripts/backfill-pro.js [--force]      (GOOGLE_APPLICATION_CREDENTIALS: a service-account key)
const path = require('node:path');
const admin = require(path.join(__dirname, '..', 'functions', 'node_modules', 'firebase-admin'));

const PROJECT = process.env.TTC_PROJECT || 'tic-tac-chaos';
const MARK = 'meta/backfill/pro1';
const proOf = v => (v && v.on === true ? (typeof v.until === 'number' ? v.until : true) : null);   // (functions/index.js proOf)
(async () => {
  admin.initializeApp({ projectId: PROJECT, databaseURL: `https://${PROJECT}-default-rtdb.firebaseio.com` });
  const db = admin.database();
  if ((await db.ref(MARK).get()).val() && !process.argv.includes('--force')) { console.log('Premium tags were back-filled already: nothing to do.'); await admin.app().delete(); return; }
  const prem = (await db.ref('premium').get()).val() || {};
  const have = (await db.ref('pro').get()).val() || {};
  const up = {};
  let written = 0, removed = 0;
  for (const [uid, v] of Object.entries(prem)) { const p = proOf(v); if (p != null) { up[`pro/${uid}`] = p; written++; } }
  for (const uid of Object.keys(have)) if (proOf(prem[uid]) == null) { up[`pro/${uid}`] = null; removed++; }
  if (Object.keys(up).length) await db.ref().update(up);
  await db.ref(MARK).set({ at: Date.now(), written, removed });
  console.log(`Wrote the premium tag of ${written} member${written === 1 ? '' : 's'}${removed ? `, removed ${removed} without a membership` : ''}.`);
  await admin.app().delete();
})().catch(e => { console.log('::error::' + e.message); process.exit(1); });
