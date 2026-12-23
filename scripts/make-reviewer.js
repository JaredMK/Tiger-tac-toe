'use strict';
// Gives (or takes back) the flag that lets App Review buy Premium with Apple's test purchases on production,
// a custom claim on one account (`premiumTester: true`: docs/premium-sandbox.md, "App Review's account").
// The account signs up in the game first; no email or password comes near this script.
//
//   node scripts/make-reviewer.js <username> [grant|revoke]
//
// It needs a service-account key in GOOGLE_APPLICATION_CREDENTIALS (the "Make review account" workflow).
const path = require('node:path');
const admin = require(path.join(__dirname, '..', 'functions', 'node_modules', 'firebase-admin'));
const premium = require(path.join(__dirname, '..', 'functions', 'premium.js'));

const PROJECT = process.env.TTC_PROJECT || 'tic-tac-chaos';
(async () => {
  const name = String(process.argv[2] || '').trim(), action = process.argv[3] || 'grant';
  if (!/^[A-Za-z0-9_]{3,16}$/.test(name)) throw new Error('Give the username: 3 to 16 letters, numbers or underscores.');
  if (!['grant', 'revoke'].includes(action)) throw new Error('The action is grant or revoke.');
  admin.initializeApp({ projectId: PROJECT, databaseURL: `https://${PROJECT}-default-rtdb.firebaseio.com` });
  const db = admin.database();
  const uid = (await db.ref(`usernames/${name.toLowerCase()}`).get()).val();
  if (!uid) throw new Error(`No player has the username ${name}. Sign up in the game and pick it first.`);
  const user = await admin.auth().getUser(uid);
  const claims = Object.assign({}, user.customClaims || {});
  if (action === 'grant') {
    if (claims.admin) throw new Error(`${name} is an admin. App Review gets the login, so use an ordinary account.`);
    // Signing up while the founding members' switch is Giving brings free Premium. With the claim it is not given again,
    // so taking that one grant back shows App Review the prices. (revoke: the account's next sign-in brings it back.)
    const held = Object.entries(premium.sourcesOf((await db.ref(`premium/${uid}`).get()).val()));
    if (held.some(([via, g]) => via !== 'early' && g.on !== false && (g.until == null || g.until > Date.now()))) throw new Error(`${name} already has Premium, so App Review would not see the prices. Use a new account.`);
    claims.premiumTester = true;
  } else delete claims.premiumTester;
  await admin.auth().setCustomUserClaims(uid, claims);
  if (action === 'grant') {
    await db.ref(`premium/${uid}`).transaction(cur => premium.change(cur, 'early', () => null, Date.now()), undefined, false);
    await premium.syncPro(db, uid);
  }
  console.log(action === 'grant'
    ? `${name} is now the review account. Log out and in again with it, then check that Settings, Premium shows the prices.`
    : `${name} is no longer the review account.`);
  await admin.app().delete();
})().catch(e => { console.log('::error::' + e.message); process.exit(1); });
