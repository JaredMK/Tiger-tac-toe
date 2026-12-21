'use strict';

// Creates a disposable staging account for Apple sandbox testing while Premium is hidden. It carries the
// premiumTester claim (Premium's screens and checkout while hidden), never admin: an admin could reach Compare environments.
const { randomBytes } = require('node:crypto');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const admin = require('../functions/node_modules/firebase-admin');
const { EARLY_CUTOFF } = require('../functions/premium');
const { projects } = JSON.parse(readFileSync(join(__dirname, '../.firebaserc'), 'utf8'));

async function main(email) {
  if (process.env.TTC_PROJECT !== projects.staging || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email || '')) {
    throw new Error(`Usage: TTC_PROJECT=${projects.staging} node scripts/seed-premium-sandbox.js <unused email you control>`);
  }
  admin.initializeApp({ projectId: projects.staging });
  const auth = admin.auth();
  const existing = await auth.getUserByEmail(email).catch(error => {
    if (error.code !== 'auth/user-not-found') throw error;
    return null;
  });
  if (existing) throw new Error('Use a fresh email address. Existing accounts are never changed.');

  const uid = `premiumSandbox${randomBytes(16).toString('hex')}`;
  const result = await auth.importUsers([{
    uid,
    email,
    disabled: true,
    metadata: { creationTime: new Date(EARLY_CUTOFF).toUTCString() },
  }]);
  if (result.failureCount) throw result.errors[0].error;
  const user = await auth.getUser(uid);
  if (Date.parse(user.metadata.creationTime) !== EARLY_CUTOFF) {
    throw new Error(`Firebase did not retain the cutoff timestamp. Test account ${uid} remains disabled.`);
  }
  await auth.setCustomUserClaims(uid, { premiumTester: true, staging: true });
  await auth.updateUser(uid, { disabled: false, password: randomBytes(32).toString('base64url') });
  console.log(`Staging test account ${uid} created. Use Forgot password on staging for ${email}, then choose a username.`);
}

if (require.main === module) {
  main(process.argv[2]).catch(error => { console.error(error.message); process.exitCode = 1; })
    .finally(() => Promise.all(admin.apps.map(app => app.delete())));
}
