// StoreKit is device-only. These tests exercise the real UI, account checks and delivery logic
// with a stand-in for the Capacitor plugin and Firebase callable transport.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const stub = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === 'length' ? 0 : stub()), apply: () => stub(), construct: () => stub(), set: () => true });
for (const k of ['document', 'navigator', 'location', 'history', 'matchMedia', 'requestAnimationFrame', 'cancelAnimationFrame', 'Element', 'HTMLElement', 'CSS', 'AudioContext', 'Image', 'getComputedStyle']) {
  Object.defineProperty(globalThis, k, { value: stub(), configurable: true, writable: true });
}
globalThis.localStorage = globalThis.sessionStorage = { getItem() { return null; }, setItem() {}, removeItem() {} };
const token = '40926aa2-2945-4518-9205-0024b399ee24';
const item = { signedTransaction: 'apple.signed.transaction', appAccountToken: token.toUpperCase(), receipt: 'r1' };
const calls = [], listeners = {};
let transactions = [], next, approved = true, preflight;
const store = {
  addListener(event, fn) { listeners[event] = fn; },
  async products() { return { prices: { monthly: '€1,29', lifetime: '€13,99' } }; },
  async purchase(options) { calls.push(['purchase', options]); return next; },
  async transactions({ restore }) { calls.push(['transactions', restore]); return { transactions }; },
  async finish({ receipt }) { calls.push(['finish', receipt]); },
  async sandboxRefund(options) { calls.push(['sandboxRefund', options]); return { status: 'submitted' }; },
  async manage() { calls.push(['manage']); }
};
globalThis.window = { addEventListener() {}, Capacitor: { getPlatform: () => 'ios', isNativePlatform: () => true, Plugins: { ApplePremium: store } } };
const A = await import('../../src/net/accounts.js');
const { state } = await import('../../src/ui/app.js');
const { setFb } = await import('../../src/net/connect.js');
const { setPremiumLive, setPremiumSale } = await import('../../src/net/releases.js');
const P = await import('../../src/ui/premium.js');
const { APPLE_IDS, watchApplePremium, purchaseApplePremium } = await import('../../src/net/apple-premium.js');
const auth = {};
setFb({ auth, fnM: { httpsCallable: (_, name) => async data => {
  calls.push([name, data]);
  if (name === 'applePremiumAccount') return { data: preflight ? await preflight() : { appAccountToken: token } };
  if (name === 'applePremiumVerify') return { data: { ok: approved, active: true } };
  throw Error(name);
} } });
const tick = () => new Promise(resolve => setImmediate(resolve));
const html = () => P.renderPremiumAsk(state.screen);
async function reset() {
  state.screen = 'settings';
  P.premiumAskClose();
  auth.currentUser = { uid: 'me' };
  A.setAcct({ user: { uid: 'me' }, profile: { username: 'player' }, ready: true, premiumReady: true, admin: true });
  setPremiumLive(false); setPremiumSale(1);
  transactions = []; preflight = null; approved = true;
  next = { status: 'purchased', transaction: item };
  watchApplePremium();
  P.premiumAsk();
  await tick();
  calls.length = 0;
}

test('iOS products, localized prices and disclosures are reachable for a staging admin only while hidden', async () => {
  await reset();
  const native = readFileSync(new URL('../../ios/App/App/PremiumPlugin.swift', import.meta.url), 'utf8');
  for (const id of Object.values(APPLE_IDS)) assert.ok(native.includes('"' + id + '"'));
  for (const label of ['Monthly', '€1,29 / month', 'Lifetime', '€13,99', 'auto-renews', 'Restore Purchases', 'privacy.html', 'dev/stdeula/']) assert.ok(html().includes(label), label);
  A.acct.admin = false;
  assert.equal(html(), '');
  assert.equal(await purchaseApplePremium('monthly', () => true), 'failed');
  setPremiumLive(true);
  A.acct.user = null;
  P.premiumAsk();
  assert.match(html(), /Log in to buy or restore/);
  assert.doesNotMatch(html(), /prem-buy/);
  assert.deepEqual(calls, []);
});

test('nothing for sale: no price, no Restore, no Apple call; someone who has bought keeps Restore', async () => {
  await reset();
  setPremiumLive(true); setPremiumSale(null);
  P.premiumAskClose(); P.premiumAsk();
  await tick();
  assert.doesNotMatch(html(), /prem-buy|prem-restore|prem-go|€|Go premium/);
  assert.match(html(), /available on this account yet/);
  assert.equal(await purchaseApplePremium('monthly', () => true), 'failed');
  assert.deepEqual(calls, []);
  P.premiumAskClose(); P.premiumAsk('vote');
  assert.match(html(), /Voting comes with Premium/);
  assert.doesNotMatch(html(), /prem-buy|prem-go/);
  A.acct.user = null;
  P.premiumAskClose(); P.premiumAsk('test');
  assert.match(html(), /data-act="(login|found-join)"/);
});

test('both products use the server token, submit the Apple JWS and finish after acceptance only', async () => {
  for (const plan of ['monthly', 'lifetime']) {
    await reset();
    await P.premiumAction('prem-buy', plan);
    assert.deepEqual(calls.map(c => c[0]), ['applePremiumAccount', 'purchase', 'applePremiumVerify', 'finish']);
    assert.equal(calls[0][1].purchase, true);
    assert.deepEqual(calls[1][1], { productID: APPLE_IDS[plan], appAccountToken: token });
    assert.equal(calls[2][1].signedTransaction, item.signedTransaction);
    assert.equal(calls[3][1], 'r1');
    assert.equal(A.isPremium(), false, 'only the server account listener grants Premium');
    assert.doesNotMatch(html(), /prem-buy/);
  }
});

test('cancel, pending and preflight failure never finish or grant a purchase', async () => {
  for (const status of ['cancelled', 'pending']) {
    await reset();
    next = { status };
    await P.premiumAction('prem-buy', 'monthly');
    assert.deepEqual(calls.map(c => c[0]), ['applePremiumAccount', 'purchase']);
    assert.match(html(), status === 'cancelled' ? /Cancelled/ : /Waiting for Apple/);
    if (status === 'pending') {
      A.acct.premium = { via: 'apple', until: Date.now() + 86400000 };
      assert.doesNotMatch(html(), /Waiting for Apple/);
      assert.match(html(), /Premium confirmed/);
    }
  }
  await reset();
  preflight = () => ({ appAccountToken: 'bad-token' });
  await P.premiumAction('prem-buy', 'lifetime');
  assert.deepEqual(calls.map(c => c[0]), ['applePremiumAccount']);
});

test('an account switch while waiting prevents checkout, delivery and stale dialog feedback', async () => {
  await reset();
  preflight = () => { auth.currentUser = { uid: 'other' }; return { appAccountToken: token }; };
  await P.premiumAction('prem-buy', 'monthly');
  assert.deepEqual(calls.map(c => c[0]), ['applePremiumAccount']);
  await reset();
  let done;
  next = new Promise(resolve => { done = resolve; });
  const buying = P.premiumAction('prem-buy', 'lifetime');
  await tick();
  A.setAcct({ user: { uid: 'other' }, profile: { username: 'other' }, admin: true });
  done({ status: 'purchased', transaction: item });
  await buying;
  assert.equal(html(), '');
  assert.deepEqual(calls.map(c => c[0]), ['applePremiumAccount', 'purchase']);
});

test('a failed verification is redelivered on a StoreKit update, no prompts on automatic refresh', async () => {
  await reset();
  approved = false;
  await P.premiumAction('prem-buy', 'monthly');
  assert.equal(calls.some(c => c[0] === 'finish'), false);
  approved = true; transactions = [item]; calls.length = 0;
  await listeners.changed();
  assert.deepEqual(calls.map(c => c[0]), ['transactions', 'applePremiumAccount', 'applePremiumVerify', 'finish']);
  assert.equal(calls[0][1], false);
  watchApplePremium(); watchApplePremium();
  assert.equal(calls.length, 4);
  await reset();
});

test('explicit restore accepts a current entitlement but not another account’s purchase', async () => {
  await reset();
  transactions = [{ ...item, appAccountToken: 'other' }];
  await P.premiumAction('prem-restore');
  assert.deepEqual(calls.map(c => c[0]), ['transactions', 'applePremiumAccount']);
  assert.equal(calls[0][1], true);
  assert.match(html(), /game account you used/);
  transactions = [{ ...item, receipt: undefined }];
  calls.length = 0;
  await P.premiumAction('prem-restore');
  assert.deepEqual(calls.map(c => c[0]), ['transactions', 'applePremiumAccount', 'applePremiumVerify']);
  assert.match(html(), /Premium confirmed/);
});

test('early, admin, lifetime and monthly members can restore without another purchase', async () => {
  for (const [via, until] of [['early'], ['admin'], ['apple'], ['apple', Date.now() + 86400000]]) {
    await reset();
    A.acct.premium = { via, until };
    P.premiumAsk();
    assert.doesNotMatch(html(), /prem-buy/);
    assert.match(html(), /Restore Purchases/);
    if (via === 'early') assert.match(html(), /Premium is included/);
    if (until) {
      assert.match(html(), /Manage subscription/);
      await P.premiumAction('prem-manage');
      assert.deepEqual(calls, [['manage']]);
    }
  }
});

test('sandbox refund opens only on staging, for any account with an active Apple plan and never changes access', async () => {
  await reset();
  A.acct.premium = { via: 'apple', at: 1, until: null };
  window.TTC_ENV = { staging: false };
  assert.doesNotMatch(html(), /prem-refund/);
  await P.premiumAction('prem-refund');
  window.TTC_ENV.staging = true;
  setPremiumLive(true);
  A.acct.admin = false;                              // (the purchase tests' accounts are ordinary ones)
  A.acct.premium = { via: 'early', at: 1 };
  assert.doesNotMatch(html(), /prem-refund/);
  A.acct.premium = { via: 'apple', at: 1, until: null };
  assert.match(html(), /Request sandbox refund/);
  assert.deepEqual(calls, []);
  await P.premiumAction('prem-refund');
  assert.equal(calls[0][0], 'applePremiumAccount');
  assert.equal(calls[0][1].purchase, undefined);
  assert.deepEqual(calls[1], ['sandboxRefund', { productID: APPLE_IDS.lifetime, appAccountToken: token }]);
  assert.match(html(), /Waiting for Apple/);
  assert.equal(A.isPremium(), true);
  A.acct.premium = { via: 'admin', at: 1, until: null };
  A.acct.applePremium = { via: 'apple', at: 2, until: Date.now() + 60000 };
  assert.match(html(), /Manage subscription/);
  assert.match(html(), /Request sandbox refund/);
  await P.premiumAction('prem-refund');
  assert.deepEqual(calls.at(-1), ['sandboxRefund', { productID: APPLE_IDS.monthly, appAccountToken: token }]);
  A.acct.applePremium.until = Date.now() - 1;
  assert.doesNotMatch(html(), /Manage subscription|Request sandbox refund/);
  const native = readFileSync(new URL('../../ios/App/App/PremiumPlugin.swift', import.meta.url), 'utf8');
  assert.match(native, /tic-tac-chaos-staging[\s\S]*\.verified\(tx\)[\s\S]*tx\.appAccountToken == token[\s\S]*tx\.environment == \.sandbox[\s\S]*"Sandbox"[\s\S]*tx\.beginRefundRequest\(in: scene\)/);
  delete window.TTC_ENV;
});

test('a suspension blocks even an already open checkout and keeps subscription management', async () => {
  await reset();
  A.acct.premiumSuspended = true;
  A.acct.applePremium = { via: 'apple', until: Date.now() + 60000 };
  assert.match(html(), /access is suspended/);
  assert.match(html(), /Manage subscription/);
  assert.doesNotMatch(html(), /prem-buy/);
  await P.premiumAction('prem-buy', 'monthly');
  assert.equal(await purchaseApplePremium('lifetime', () => true), 'failed');
  assert.deepEqual(calls, []);
});

test('deleting an account tells a monthly subscriber that Apple keeps billing, and nobody else', async () => {
  await reset();
  const { deleteDialog } = await import('../../src/ui/screens/account-row.js');
  A.askDelete();
  A.acct.premium = { via: 'apple', at: 1, until: null };
  assert.doesNotMatch(deleteDialog(), /Apple will keep charging/, 'lifetime: nothing more is charged');
  A.acct.premium = { via: 'early', at: 1 };
  A.acct.applePremium = { via: 'apple', at: 2, until: Date.now() + 60000 };
  assert.match(deleteDialog(), /Apple will keep charging[\s\S]*account\/subscriptions/);
  A.cancelDelete();
});
