'use strict';
// Real Firebase handlers and membership reducer with an in-memory database. The first
// tests exercise Apple's installed verifier. For event sequences only its three
// signature-checking methods are replaced, with no alternate mode in the server.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createHash, X509Certificate, randomUUID } = require('node:crypto');
const admin = require('../../functions/node_modules/firebase-admin');
const logger = require('node:module').createRequire(require.resolve('../../functions/package.json'))('firebase-functions/logger');
const { SignedDataVerifier, VerificationException, VerificationStatus } = require('../../functions/node_modules/@apple/app-store-server-library');
const { handlers, environment } = require('../../functions/apple-premium');
const { premiumOn } = require('../../functions/premium');
const SALE_AT = Date.parse('2027-01-08T17:00:00Z');   // (paid Premium opened)
const { appId: bundleId } = require('../../capacitor.config.json');
const { projects } = JSON.parse(require('node:fs').readFileSync(require('node:path').join(__dirname, '../../.firebaserc')));
const hash = s => createHash('sha256').update(s).digest('hex');
const now = Date.now(), end = now + 300000;
const req = (uid = 'me', data = {}, isAdmin = false) => ({ auth: { uid, token: { admin: isAdmin } }, data });
const buy = (uid, isAdmin) => req(uid, { purchase: true }, isAdmin);
const monthly = token => ({
  bundleId, environment: 'Sandbox', type: 'Auto-Renewable Subscription', productId: bundleId + '.premium.monthly',
  purchaseDate: now - 30000, signedDate: now - 20000, expiresDate: end, transactionId: '12345678001',
  originalTransactionId: '12345678000', appAccountToken: token, inAppOwnershipType: 'PURCHASED'
});
function lifetime(token) {
  const t = monthly(token);
  delete t.expiresDate;
  return { ...t, type: 'Non-Consumable', productId: bundleId + '.premium.lifetime', transactionId: '9876543210', originalTransactionId: '9876543210' };
}

const testers = new Set();   // accounts with the premiumTester claim
function setup(t, live = true, mode = 'staging') {
  const app = admin.initializeApp({ projectId: 'demo-apple-premium' });
  const before = process.env.TTC_ENV;
  process.env.TTC_ENV = mode;
  t.after(() => {
    if (before == null) delete process.env.TTC_ENV;
    else process.env.TTC_ENV = before;
    return app.delete();
  });
  t.mock.method(admin.auth(), 'getUser', async uid => ({
    uid, providerData: [{ providerId: 'password' }], customClaims: testers.has(uid) ? { premiumTester: true } : undefined,
    metadata: { creationTime: new Date(SALE_AT - (uid === 'early' ? 1000 : 0)).toISOString() }
  }));
  const values = { 'features/premium': live, 'config/premiumSale': SALE_AT };
  const db = { ref(path) {
    const val = () => values[path] ?? null;
    const set = async v => { values[path] = v; };
    const get = async () => ({ val });
    const transaction = async fn => {
      const next = fn(val());
      if (next !== undefined) await set(next);
      return { committed: next !== undefined, snapshot: await get() };
    };
    const orderByChild = field => ({ equalTo: key => ({ limitToFirst: n => ({ get: async () => {
      const items = Object.entries(values).filter(([p, v]) => p.startsWith(path + '/') && v?.[field] === key);
      return { val: () => items.length ? Object.fromEntries(items.slice(0, n).map(([p, v]) => [p.split('/').at(-1), v])) : null };
    } }) }) });
    return { get, set, transaction, orderByChild, remove: () => set(null) };
  } };
  const api = handlers({ db, projectId: projects[mode],
    needAccount: async r => { if (!r.auth?.uid) throw new Error('no login'); return r.auth.uid; },
    rateOk: async (_, uid) => uid !== 'blocked' });
  const post = async (signedPayload, method = 'POST') => {
    const res = { status: code => ({ end: () => code }) };
    return api.notifications({ method, body: { signedPayload } }, res);
  };
  return { ...api, post, values, member: () => values['premium/me'] };
}

function apple(t, live, mode = 'staging', sandbox = false) {
  const api = setup(t, live, mode);
  const data = new Map();
  const wire = (kind, payload) => {
    const key = kind + '.' + (sandbox ? Buffer.from(JSON.stringify({ n: data.size, environment: payload.environment, data: { environment: payload.data?.environment } })).toString('base64url') : data.size) + '.signed';
    data.set(key, payload);
    return key;
  };
  for (const kind of ['Notification', 'Transaction', 'RenewalInfo']) {
    t.mock.method(SignedDataVerifier.prototype, 'verifyAndDecode' + kind, async function (jws) {
      assert.equal(this.enableOnlineChecks, true);
      assert.equal(this.bundleId, bundleId);
      assert.equal(this.environment, sandbox || mode === 'staging' ? 'Sandbox' : 'Production');
      assert.equal(this.appAppleId, 6841026107);
      assert.equal(this.rootCertificates[0].subject.split('\n')[0], 'CN=Apple Root CA - G3');
      if (!jws.startsWith(kind + '.') || !data.has(jws)) throw new VerificationException(VerificationStatus.VERIFICATION_FAILURE);
      return data.get(jws);
    });
  }
  const verify = (tx, uid) => api.verify(req(uid, { signedTransaction: wire('Transaction', tx), uid: 'somebody', plan: 'lifetime', until: end * 2 }));
  const notify = (notificationType, tx, extra = {}, renewal) => {
    const body = { bundleId, environment: 'Sandbox', appAppleId: 6841026107, signedTransactionInfo: wire('Transaction', tx) };
    if (renewal) body.signedRenewalInfo = wire('RenewalInfo', renewal);
    return api.post(wire('Notification', { notificationType, version: '2.0', signedDate: now - 10000,
      ...extra, data: { ...body, ...extra.data } }));
  };
  const token = async (uid, isAdmin) => (await api.account(buy(uid, isAdmin))).appAccountToken;
  return { ...api, token, verify, notify };
}

test('the Apple G3 trust anchor and Firebase environment pair are pinned', () => {
  const root = require('../../functions/apple-premium-root');
  assert.equal(hash(root), '63343abfb89a6a03ebb57e9b3f5fa7be7c4f5c756f3017b3a8c488c3653e9179');
  const ca = new X509Certificate(root);
  assert.ok(ca.ca && ca.verify(ca.publicKey));
  assert.equal(environment(projects.production, 'production'), 'Production');
  assert.equal(environment(projects.staging, 'staging'), 'Sandbox');
  for (const [p, mode] of [[projects.production, 'staging'], [projects.staging, 'production'], ['demo-app', 'staging'], [projects.production]]) {
    assert.throws(() => environment(p, mode), { code: 'failed-precondition' });
  }
});

test('the installed verifier refuses fabricated phone and webhook signatures with no writes', async t => {
  const api = setup(t);
  const part = v => Buffer.from(JSON.stringify(v)).toString('base64url');
  const fake = part({ alg: 'ES256' }) + '.' + part(monthly(randomUUID())) + '.signature';
  for (const signedTransaction of [undefined, 'not a JWS', 'a'.repeat(65537), fake]) {
    await assert.rejects(api.verify(req('me', { signedTransaction })), { code: 'invalid-argument' });
    assert.equal(await api.post(signedTransaction), 400);
  }
  assert.equal(await api.post(fake, 'GET'), 405);
  assert.deepEqual(api.values, { 'features/premium': true, 'config/premiumSale': SALE_AT });
});

test('production rejects Sandbox transactions, even for a matching account token', async t => {
  const api = apple(t, true, 'production'), tx = monthly(await api.token());
  await assert.rejects(api.verify(tx), { code: 'invalid-argument' });
  assert.equal(await api.notify('SUBSCRIBED', tx), 400);
  assert.equal(api.member(), undefined);
  assert.equal((await api.verify({ ...tx, environment: 'Production' })).active, true);
});

test('production takes a Sandbox purchase from the App Review account alone, while it holds the claim', async t => {
  t.after(() => testers.clear());
  testers.add('review');
  const api = apple(t, true, 'production', true);
  const other = lifetime(await api.token('me'));
  await assert.rejects(api.verify(other, 'me'), { code: 'invalid-argument' });
  assert.equal(await api.notify('ONE_TIME_CHARGE', other), 400);
  assert.equal(api.member(), undefined);
  assert.ok(!Object.keys(api.values).some(k => k.startsWith('applePremium/owners/')), 'a refused purchase binds nothing');

  const tx = monthly(await api.token('review'));
  await assert.rejects(api.verify(tx, 'me'), { code: 'permission-denied' });
  assert.equal((await api.verify(tx, 'review')).active, true);
  assert.equal(premiumOn(api.values['premium/review']), true);
  assert.equal(await api.notify('REFUND', { ...tx, revocationDate: now - 10000 }), 200);
  assert.equal(premiumOn(api.values['premium/review']), false);

  testers.clear();
  await assert.rejects(api.verify(lifetime(tx.appAccountToken), 'review'), { code: 'invalid-argument' });
  assert.equal(premiumOn(api.values['premium/review']), false);
});

test('staging never takes a Production purchase, even from a test account', async t => {
  t.after(() => testers.clear());
  testers.add('me');
  const api = apple(t, true), tx = monthly(await api.token());
  await assert.rejects(api.verify({ ...tx, environment: 'Production' }), { code: 'invalid-argument' });
  assert.equal(api.member(), undefined);
});

test('a temporary Apple verification failure requests redelivery without persisting or logging a receipt', async t => {
  const api = setup(t);
  const down = async () => { throw new VerificationException(VerificationStatus.RETRYABLE_VERIFICATION_FAILURE); };
  const log = t.mock.method(logger, 'error', () => {});
  t.mock.method(SignedDataVerifier.prototype, 'verifyAndDecodeTransaction', down);
  t.mock.method(SignedDataVerifier.prototype, 'verifyAndDecodeNotification', down);
  const signedTransaction = 'test.receipt.signature';
  await assert.rejects(api.verify(req('me', { signedTransaction })), { code: 'unavailable' });
  assert.equal(await api.post(signedTransaction), 503);
  assert.equal(JSON.stringify(log.mock.calls).includes(signedTransaction), false);
  assert.deepEqual(api.values, { 'features/premium': true, 'config/premiumSale': SALE_AT });
});

test('preflight removes its token if the account was deleted during eligibility checks', async t => {
  const api = apple(t), auth = admin.auth();
  let reads = 0;
  auth.getUser.mock.mockImplementation(async uid => {
    if (++reads === 1) return { uid, providerData: [{ providerId: 'password' }], metadata: { creationTime: new Date(SALE_AT).toISOString() } };
    throw Object.assign(new Error('deleted'), { code: 'auth/user-not-found' });
  });
  await assert.rejects(api.token(), { code: 'unauthenticated' });
  assert.equal(api.values['applePremium/accounts/me'], null);
});

test('checkout requires login, visibility and a fresh eligibility check, restore never creates a token', async t => {
  const api = apple(t, false);
  await assert.rejects(api.account({}), /no login/);
  await assert.rejects(api.verify(monthly(randomUUID()), 'blocked'), { code: 'resource-exhausted' });
  assert.deepEqual(await api.account(req()), { appAccountToken: null });
  await assert.rejects(api.token(), { code: 'permission-denied' });
  const tester = { auth: { uid: 'tester', token: { premiumTester: true } }, data: { purchase: true } };   // a sandbox account: checkout while hidden, never admin
  assert.equal(typeof (await api.account(tester)).appAccountToken, 'string');
  Object.assign(api.values, { 'features/premium': true, 'config/premiumSale': null });   // Premium launched, nothing for sale
  await assert.rejects(api.token(), { code: 'permission-denied' });
  await assert.rejects(api.token('me', true), { code: 'permission-denied' }, 'the admin neither');
  assert.equal(typeof (await api.account(tester)).appAccountToken, 'string', 'a purchase tester still may');
  Object.assign(api.values, { 'features/premium': false, 'config/premiumSale': SALE_AT });
  api.values['admin/config/premium/early'] = true;   // the admin's early-account switch (held by default)
  await assert.rejects(api.token('early', true), { code: 'already-exists' });
  assert.equal(api.values['premium/early'].via, 'early');
  assert.equal(api.values['applePremium/accounts/early'], undefined);
  api.values['premium/granted'] = { on: true, via: 'admin', at: 1 };
  await assert.rejects(api.token('granted', true), { code: 'already-exists' });
  api.values['premium/paused'] = { on: false, suspended: true };
  await assert.rejects(api.token('paused', true), { code: 'permission-denied' });
  assert.equal(api.values['applePremium/accounts/paused'], undefined);
  const a = await api.token('me', true);
  assert.equal(a, await api.token('me', true));
  assert.match(a, /^[0-9a-f-]{36}$/);
  assert.equal((await api.account(req())).appAccountToken, a);
  assert.equal((await api.verify(monthly(a))).active, true);
  await assert.rejects(api.token('me', true), { code: 'already-exists' });
});

test('reject a mismatched app, environment, ownership, product type, dates, id or account token', async t => {
  const api = apple(t), tx = monthly(await api.token());
  for (const changes of [
    { environment: 'Production' }, { environment: 'Xcode' }, { bundleId: 'wrong' }, { type: 'Consumable' },
    { productId: bundleId + '.premium.lifetime' }, { productId: 'unknown' }, { inAppOwnershipType: 'FAMILY_SHARED' },
    { quantity: 2 }, { originalTransactionId: '' }, { transactionId: null }, { signedDate: end }, { signedDate: undefined },
    { expiresDate: null }, { expiresDate: tx.purchaseDate }, { appAccountToken: '' }, { appAccountToken: undefined }
  ]) await assert.rejects(api.verify({ ...tx, ...changes }), { code: 'invalid-argument' });
  await assert.rejects(api.verify({ ...tx, appAccountToken: randomUUID() }), { code: 'permission-denied' });
  assert.equal(api.member(), undefined);
});

test('notification before phone binds a purchase once, later claims and forged nested data are refused', async t => {
  const api = apple(t), me = await api.token(), other = await api.token('other');
  const tx = monthly(me.toUpperCase());
  assert.equal(await api.notify('TEST', null), 200);
  assert.equal(await api.notify('SUBSCRIBED', tx, { data: { signedTransactionInfo: 'bad.bad.bad' } }), 400);
  assert.equal(await api.notify('SUBSCRIBED', tx, { data: { signedRenewalInfo: 'bad.bad.bad' } }), 400);
  assert.equal(await api.notify('SUBSCRIBED', tx, { data: { environment: 'Production' } }), 400);
  assert.equal(await api.notify('SUBSCRIBED', tx, { data: { appAppleId: 1 } }), 400);
  assert.equal(await api.notify('SUBSCRIBED', { ...tx, appAccountToken: undefined }), 200);
  assert.equal(api.member(), undefined);
  assert.equal(await api.notify('SUBSCRIBED', tx), 200);
  assert.equal(api.member().until, end);
  const before = structuredClone(api.member());
  assert.deepEqual(await api.verify(tx), { ok: true, active: true, plan: 'monthly', until: end });
  assert.equal(await api.notify('SUBSCRIBED', tx), 200);
  assert.deepEqual(api.member(), before);
  assert.equal(api.values['applePremium/owners/' + hash(tx.originalTransactionId)], hash(me));
  assert.equal(api.values['pro/me'], end);
  assert.doesNotMatch(JSON.stringify(before), new RegExp([me, tx.transactionId, tx.originalTransactionId].join('|')));
  await assert.rejects(api.verify(tx, 'other'), { code: 'permission-denied' });
  const swapped = { ...tx, appAccountToken: other };
  await assert.rejects(api.verify(swapped, 'other'), { code: 'permission-denied' });
  assert.equal(await api.notify('DID_RENEW', swapped), 400);
  assert.equal(await api.notify('DID_RENEW', { ...tx, appAccountToken: randomUUID() }), 400);
  assert.equal(api.values['premium/other'], undefined);
  assert.equal(await api.notify('REFUND', { ...tx, appAccountToken: undefined }), 200);
  assert.equal(api.member().on, false);
  assert.equal((await api.verify(tx)).active, false);
  api.values['applePremium/accounts/me'] = null;
  api.values['premium/me'] = null;
  assert.equal(await api.notify('DID_RENEW', tx), 200);
  assert.equal(api.member(), null);
});

test('renewals supersede old periods, cancellation keeps paid time, only signed grace extends it', async t => {
  const api = apple(t), first = monthly(await api.token());
  first.expiresDate = now - 15000;
  assert.equal((await api.verify(first)).active, false);
  const tx = { ...first, transactionId: '12345678002', purchaseDate: first.expiresDate, expiresDate: end, signedDate: now - 11000 };
  assert.equal(await api.notify('DID_RENEW', tx), 200);
  assert.equal(api.member().on, true);
  assert.equal(await api.notify('DID_CHANGE_RENEWAL_STATUS', tx, { subtype: 'AUTO_RENEW_DISABLED' }), 200);
  assert.equal(await api.notify('REFUND', first, { signedDate: now }), 200);
  assert.equal(api.member().until, end);
  assert.equal(premiumOn(api.member(), end), false);
  const grace = { environment: 'Sandbox', signedDate: now - 5000, productId: tx.productId, originalTransactionId: tx.originalTransactionId, gracePeriodExpiresDate: end + 300000 };
  const failed = { signedDate: now - 5000, data: { status: 4 } };
  assert.equal(await api.notify('DID_FAIL_TO_RENEW', tx, failed), 400);
  assert.equal(await api.notify('DID_FAIL_TO_RENEW', tx, failed, { ...grace, originalTransactionId: 'other' }), 400);
  assert.equal(await api.notify('DID_FAIL_TO_RENEW', tx, failed, grace), 200);
  assert.equal((await api.verify({ ...tx, signedDate: now - 2000 })).until, grace.gracePeriodExpiresDate);
  assert.equal(await api.notify('GRACE_PERIOD_EXPIRED', tx, { signedDate: now }), 200);
  assert.equal((await api.verify({ ...tx, signedDate: now + 1 })).active, false);
  assert.equal(api.values['pro/me'], null);
});

test('lifetime, monthly, admin and early grants coexist, only Apple can reverse refunds', async t => {
  const api = apple(t), token = await api.token(), sub = monthly(token), life = lifetime(token);
  await api.verify(sub);
  assert.equal(await api.notify('ONE_TIME_CHARGE', life), 200);
  assert.equal(api.member().until, undefined);
  assert.equal(api.values['pro/me'], true);
  assert.equal(await api.notify('REFUND', life), 200);
  assert.equal((await api.verify({ ...life, signedDate: now })).active, false);
  assert.equal(api.member().until, end);
  assert.equal(await api.notify('REFUND_REVERSED', life, { signedDate: now - 5000 }), 200);
  assert.equal(await api.notify('REFUND', life), 200);
  assert.equal(api.member().until, undefined);
  assert.equal((await api.verify({ ...life, revocationDate: now, signedDate: now })).active, false);
  assert.equal(api.member().until, end);
  assert.equal(await api.notify('EXPIRED', sub), 200);
  assert.equal(api.member().on, false);
  for (const via of ['admin', 'early']) {
    api.values['premium/me'] = { on: true, via, at: 1 };
    assert.equal(await api.notify('REVOKE', life), 200);
    assert.equal(api.member().via, via);
    assert.equal(api.values['pro/me'], true);
  }
});
