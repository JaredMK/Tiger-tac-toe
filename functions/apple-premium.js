'use strict';
// StoreKit 2 sends its signed transaction. App Store Server Notifications V2 can arrive
// first, or repeat it later. Only Apple's verified fields enter the ownership and grant
// transactions. No receipt, Apple transaction number or signing credential is stored.
const { createHash, randomUUID } = require('node:crypto');
const admin = require('firebase-admin');
const { HttpsError } = require('firebase-functions/v2/https');
const logger = require('firebase-functions/logger');
const { STAGE, PROD } = require('./envRules');
const premium = require('./premium');

const BUNDLE = 'com.jaredkrosser.tictacchaos', APP_ID = 6841026107;
const MONTHLY = BUNDLE + '.premium.monthly', LIFETIME = BUNDLE + '.premium.lifetime';
const EVENTS = new Set([
  'SUBSCRIBED', 'DID_RENEW', 'DID_FAIL_TO_RENEW', 'DID_CHANGE_RENEWAL_STATUS',
  'DID_CHANGE_RENEWAL_PREF', 'OFFER_REDEEMED', 'RENEWAL_EXTENDED', 'EXPIRED',
  'GRACE_PERIOD_EXPIRED', 'REFUND', 'REFUND_REVERSED', 'REVOKE', 'ONE_TIME_CHARGE'
]);
const hash = s => createHash('sha256').update(s).digest('hex');
const id = s => typeof s === 'string' && /^[\w-]{1,128}$/.test(s);
const date = n => Number.isSafeInteger(n) && n > 0;
const signed = n => date(n) && n <= Date.now() + 60000;
const uuid = s => typeof s === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(s);
const invalid = () => new HttpsError('invalid-argument', 'Could not verify the App Store purchase.');
const mismatch = () => new HttpsError('permission-denied', 'This purchase belongs to a different account.');

function environment(project, mode) {
  if (project === STAGE && mode === 'staging') return 'Sandbox';
  if (project === PROD && mode === 'production') return 'Production';
  // Never use the SDK's Xcode or LocalTesting modes. They bypass signature verification.
  throw new HttpsError('failed-precondition', 'App Store purchases are unavailable here.');
}

// App Review buys with Apple's sandbox, from the production app. Production therefore takes a Sandbox
// purchase as well, for an account with the premiumTester claim and for nobody else (reviewer below;
// scripts/make-reviewer.js gives the claim). Staging never takes a Production purchase.
const accepts = (env, got) => got === env || (env === 'Production' && got === 'Sandbox');
// Which of Apple's environments a message claims, read before its signature is checked: it only picks
// the verifier, which then holds the signed message to that same environment.
function claimed(jws, env) {
  try {
    const v = JSON.parse(Buffer.from(jws.split('.')[1], 'base64url').toString());
    const got = v.environment ?? v.data?.environment;
    return accepts(env, got) ? got : env;
  } catch { return env; }
}

// Keep the Apple SDK off the cold-start path of unrelated game functions. Use its
// certificate chain and online revocation checks for each layer of Apple's message.
function decoder(env) {
  const { SignedDataVerifier, VerificationException, VerificationStatus } = require('@apple/app-store-server-library');
  const verifiers = {};
  const verifier = got => verifiers[got] ??= new SignedDataVerifier([require('./apple-premium-root')], true, got, BUNDLE, APP_ID);
  return async (method, jws) => {
    if (typeof jws !== 'string' || jws.length > 65536 || !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(jws)) throw invalid();
    try { return await verifier(claimed(jws, env))[method](jws); }
    catch (e) {
      if (!(e instanceof VerificationException) || e.status === VerificationStatus.RETRYABLE_VERIFICATION_FAILURE) {
        throw new HttpsError('unavailable', 'Please try verifying the purchase again.');
      }
      throw invalid();
    }
  };
}

// Called only after signature verification. The SDK treats many fields as optional.
// Require the ones that determine this game's product, owner and paid period.
function purchase(tx, env, note, renewal) {
  const monthly = tx.productId === MONTHLY, event = note?.notificationType, status = note?.data.status;
  if (tx.bundleId !== BUNDLE || tx.environment !== env || !id(tx.transactionId) || !id(tx.originalTransactionId)
    || !signed(tx.signedDate) || !signed(tx.purchaseDate) || tx.inAppOwnershipType !== 'PURCHASED'
    || (tx.quantity != null && tx.quantity !== 1) || (tx.revocationDate != null && !signed(tx.revocationDate))) throw invalid();
  if (monthly) {
    if (tx.type !== 'Auto-Renewable Subscription' || !date(tx.expiresDate) || tx.expiresDate <= tx.purchaseDate
      || event === 'ONE_TIME_CHARGE') throw invalid();
  } else if (tx.productId !== LIFETIME || tx.type !== 'Non-Consumable' || tx.expiresDate != null || renewal
    || (event && !['ONE_TIME_CHARGE', 'REFUND', 'REVOKE', 'REFUND_REVERSED'].includes(event))) throw invalid();

  if (renewal && (renewal.environment !== env || renewal.originalTransactionId !== tx.originalTransactionId
    || renewal.productId !== tx.productId || !signed(renewal.signedDate))) throw invalid();
  const raw = tx.appAccountToken ?? renewal?.appAccountToken;
  if ((!note || raw != null) && !uuid(raw)) throw invalid();
  const token = raw?.toLowerCase();
  if (renewal?.appAccountToken != null && (!uuid(renewal.appAccountToken) || renewal.appAccountToken.toLowerCase() !== token)) throw invalid();

  const revoked = event === 'REFUND' || event === 'REVOKE' || status === 5 || tx.revocationDate != null || tx.isUpgraded === true;
  const expired = event === 'EXPIRED' || event === 'GRACE_PERIOD_EXPIRED' || status === 2 || status === 3;
  const grant = {
    plan: monthly ? 'monthly' : 'lifetime', at: tx.purchaseDate, transaction: hash(tx.transactionId),
    signedAt: note?.signedDate ?? tx.signedDate, on: !revoked && !expired
  };
  if (note) grant.event = event;
  if (revoked) grant.revoked = true;
  if (event === 'REFUND_REVERSED' && !revoked) grant.reversedAt = note.signedDate;
  if (monthly) {
    grant.until = tx.expiresDate;
    // Turning off auto-renew keeps the paid period. Billing retry alone grants
    // nothing extra. A grace period must have its own signed end date.
    if (grant.on && (status === 4 || note?.subtype === 'GRACE_PERIOD')) {
      if (!date(renewal?.gracePeriodExpiresDate)) throw invalid();
      grant.until = Math.max(grant.until, renewal.gracePeriodExpiresDate);
    }
  }
  return { token, original: hash(tx.originalTransactionId), grant, env };
}

// One revision per original purchase, including the last period after loss of access.
// Compare billing periods first. A late refund of last month cannot cancel this month.
// StoreKit restores of the same transaction cannot undo a refund or shrink a grace period.
function revision(old, next) {
  if (!old) return next;
  if (old.plan !== next.plan) throw invalid();
  if (next.plan === 'monthly') {
    if (next.at !== old.at) return next.at > old.at ? next : old;
    if (next.transaction !== old.transaction) return old;
  }
  if (next.revoked) {
    if (old.reversedAt > next.signedAt || (old.revoked && old.signedAt >= next.signedAt)) return old;
    return next;
  }
  if (old.revoked && !(next.reversedAt > old.signedAt)) return old;
  // A newly signed copy of the same transaction has no grace/expiry status.
  // Compare those statuses by notification date, regardless of phone delivery.
  if (old.event && !next.event) return old;
  if (!!next.event === !!old.event && next.signedAt < old.signedAt) return old;
  if (!old.on && !old.revoked && next.on && next.event !== 'RENEWAL_EXTENDED') return old;
  const current = { ...next };
  if (old.reversedAt && !next.reversedAt) current.reversedAt = old.reversedAt;
  if (current.on && old.on && old.until > current.until) current.until = old.until;
  return current;
}

function applyPurchase(apple, { original, grant }, now) {
  const chains = { ...apple?.chains };
  chains[original] = revision(chains[original], grant);
  // A separate lifetime purchase and a subscription can overlap. Losing one
  // leaves the other in place. The shared reducer also keeps early/admin grants.
  let best = null;
  for (const g of Object.values(chains)) {
    if (premium.premiumOn(g, now) && (!best || (g.until ?? Infinity) > (best.until ?? Infinity))) best = g;
  }
  if (!best) return { on: false, chains };
  const source = { on: true, plan: best.plan, at: best.at, chains };
  if (best.until) source.until = best.until;
  return source;
}

function handlers({ db, projectId, needAccount, rateOk }) {
  const accounts = 'applePremium/accounts';
  const env = () => environment(projectId, process.env.TTC_ENV);
  let decode;
  async function caller(req, what) {
    const uid = await needAccount(req);
    env();
    if (!await rateOk(what, uid, 30)) throw new HttpsError('resource-exhausted', 'Please try again later.');
    return uid;
  }
  async function account(req) {
    const uid = await caller(req, 'appleAccount'), ref = db.ref(accounts + '/' + uid);
    // Pending transactions and restores still sync if launch is switched off again.
    // Only an eligible checkout can create a token, before StoreKit takes payment.
    if (req.data?.purchase !== true) return { appAccountToken: (await ref.get()).val()?.token ?? null };
    // Nothing is sold until the admin opens paid Premium (config/premiumSale), to anyone but a purchase tester.
    const [live, saleAt] = await Promise.all([db.ref('features/premium').get(), premium.saleAt(db)]);
    if (req.auth.token.premiumTester !== true && (!saleAt || (req.auth.token.admin !== true && live.val() !== true))) {
      throw new HttpsError('permission-denied', 'Premium is not available yet.');
    }
    let membership;
    try { membership = await premium.syncEarly(db, uid); }
    catch (e) {
      if (e.code === 'auth/user-not-found' || e.code === 'auth/invalid-provider-id') throw new HttpsError('unauthenticated', 'Log in first.');
      throw e;
    }
    if (membership?.suspended) throw new HttpsError('permission-denied', 'PRO access is suspended.');
    if (premium.premiumOn(membership)) throw new HttpsError('already-exists', 'You already have Premium.');
    const token = randomUUID();
    const r = await ref.transaction(cur => cur || { token, hash: hash(token) }, undefined, false);
    // Deleting the account can race checkout after the eligibility read.
    try { await admin.auth().getUser(uid); }
    catch (e) {
      if (e.code !== 'auth/user-not-found') throw e;
      await ref.remove();
      throw new HttpsError('unauthenticated', 'Log in first.');
    }
    return { appAccountToken: r.snapshot.val().token };
  }

  // The claim as it stands now, never the caller's token: taking it away stops test purchases at once.
  async function reviewer(uid) {
    try { return (await admin.auth().getUser(uid)).customClaims?.premiumTester === true; }
    catch (e) {
      if (e.code === 'auth/user-not-found') return false;
      throw e;
    }
  }

  async function record(p, uid) {
    const owner = db.ref('applePremium/owners/' + p.original);
    // Only Apple notifications can omit a token, and then only for a purchase
    // already bound by a verified token. Never infer a new owner from a phone.
    const key = p.token ? hash(p.token) : (await owner.get()).val();
    if (!key) return null;
    if (uid) {
      if ((await db.ref(accounts + '/' + uid).get()).val()?.token !== p.token) throw mismatch();
    } else {
      const matches = (await db.ref(accounts).orderByChild('hash').equalTo(key).limitToFirst(2).get()).val();
      if (!matches) {
        const bound = (await owner.get()).val();
        if (bound && bound !== key) throw mismatch();
        return null;   // account removed
      }
      if (Object.keys(matches).length !== 1) throw mismatch();
      uid = Object.keys(matches)[0];
    }
    if (p.env !== env() && !await reviewer(uid)) throw invalid();
    // Atomically bind an original across all renewals, devices, deliveries and
    // accounts. Only two one-way hashes remain after account deletion.
    const r = await owner.transaction(cur => !cur || cur === key ? key : undefined, undefined, false);
    if (!r.committed) throw mismatch();
    const v = await premium.updateApple(db, uid, cur => applyPurchase(cur, p, Date.now()));
    return v?.sources?.apple?.chains?.[p.original] ?? null;
  }

  async function verify(req) {
    const uid = await caller(req, 'appleVerify');
    decode ??= decoder(env());
    const tx = await decode('verifyAndDecodeTransaction', req.data?.signedTransaction);
    if (!accepts(env(), tx.environment)) throw invalid();
    const p = purchase(tx, tx.environment);
    const result = await record(p, uid);
    if (!result) throw mismatch();
    const reply = { ok: true, active: premium.premiumOn(result), plan: result.plan };
    if (result.until) reply.until = result.until;
    return reply;
  }

  async function notifications(req, res) {
    if (req.method !== 'POST') return res.status(405).end();
    try {
      decode ??= decoder(env());
      const note = await decode('verifyAndDecodeNotification', req.body?.signedPayload);
      if (note.version !== '2.0' || !signed(note.signedDate)) throw invalid();
      // TEST and informational events have no entitlement to apply.
      if (!EVENTS.has(note.notificationType)) return res.status(200).end();
      const data = note.data;
      if (!data || data.bundleId !== BUNDLE || !accepts(env(), data.environment)
        || (data.appAppleId != null && data.appAppleId !== APP_ID)) throw invalid();
      const tx = await decode('verifyAndDecodeTransaction', data.signedTransactionInfo);
      const renewal = data.signedRenewalInfo == null ? null : await decode('verifyAndDecodeRenewalInfo', data.signedRenewalInfo);
      await record(purchase(tx, data.environment, note, renewal));
      return res.status(200).end();
    } catch (e) {
      // Apple retries transient failures. No signed payloads or account data in logs.
      if (e instanceof HttpsError && ['permission-denied', 'invalid-argument'].includes(e.code)) return res.status(400).end();
      logger.error('Apple Premium notification could not be processed');
      return res.status(503).end();
    }
  }
  return { account, verify, notifications };
}
module.exports = { handlers, environment };
