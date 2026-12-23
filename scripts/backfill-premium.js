'use strict';
// node scripts/backfill-premium.js --project staging [--apply] [--once]
// With deployment credentials. No implicit project or writes. The deploy runs this once on
// staging, after the new functions are live. Run again without --once to reconcile. Counts only.
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const admin = require('../functions/node_modules/firebase-admin');
const premium = require('../functions/premium');
const MARK = 'meta/backfill/foundingPremium1';

async function backfill(auth, db, { apply, once }) {
  if (once && (await db.ref(MARK).get()).exists()) return { completed: true };
  if (apply && !await premium.earlyOn(db)) return { held: true };   // the admin's switch is off: nothing granted, no mark, so it runs once it is on
  const counts = { scanned: 0, eligible: 0, existing: 0, granted: 0 };
  const saleAt = await premium.saleAt(db);
  let cursor;
  do {
    const page = await auth.listUsers(1000, cursor);
    cursor = page.pageToken;
    counts.scanned += page.users.length;
    const users = page.users.filter(u => premium.earlyGrant(u, saleAt));
    counts.eligible += users.length;
    // Bound concurrent reads/writes and use the same transaction as signup and login.
    for (let i = 0; i < users.length; i += 10) {
      await Promise.all(users.slice(i, i + 10).map(async ({ uid }) => {
        if ((await db.ref(`premium/${uid}/sources/early`).get()).exists()) { counts.existing++; return; }
        if (!apply) return;
        try {
          const v = await premium.syncEarly(db, uid);
          if (v?.sources?.early) counts.granted++;
        } catch (e) {
          // The account could have been deleted since listUsers.
          if (e.code !== 'auth/user-not-found') throw e;
        }
      }));
    }
  } while (cursor);
  if (apply) await db.ref(MARK).set({ at: Date.now(), ...counts });
  return counts;
}

async function main(args) {
  const [option, target, ...flags] = args;
  if (option !== '--project' || !['staging', 'production'].includes(target) || flags.some(v => !['--apply', '--once'].includes(v))) {
    throw new Error('Expected --project staging|production [--apply] [--once]');
  }
  const projectId = JSON.parse(readFileSync(join(__dirname, '../.firebaserc'), 'utf8')).projects[target];
  if (!projectId || (process.env.TTC_PROJECT && process.env.TTC_PROJECT !== projectId)) throw new Error('Project mismatch.');
  const app = admin.initializeApp({ projectId, databaseURL: `https://${projectId}-default-rtdb.firebaseio.com` });
  const apply = flags.includes('--apply');
  try {
    const result = await backfill(admin.auth(), admin.database(), { apply, once: flags.includes('--once') });
    console.log('Lifetime Premium', projectId, apply ? 'apply' : 'dry run', result);
  } finally { await app.delete(); }
}
if (require.main === module) main(process.argv.slice(2)).catch(e => { console.error('Lifetime Premium migration failed', e.code || e.message); process.exitCode = 1; });
module.exports = { backfill };
