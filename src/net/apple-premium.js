// The StoreKit 2 bridge runs only in the app. Firebase verifies Apple's JWS and writes premium/{uid}.
// The account listener is the only way Premium turns on here. No receipt, token or grant in localStorage.
import { acct, appleMembership, isPremium, loggedIn } from './accounts.js';
import { fb, call } from './connect.js';
import { NATIVE } from './platform.js';
import { premiumVisible, salesOpen } from './releases.js';

export const appleStore = () => NATIVE && window.Capacitor?.Plugins?.ApplePremium;
export const APPLE_IDS = {
  monthly: 'com.jaredkrosser.tictacchaos.premium.monthly',
  lifetime: 'com.jaredkrosser.tictacchaos.premium.lifetime'
};
const sameUser = me => acct === me && loggedIn() && !me.user.isAnonymous && fb?.auth?.currentUser?.uid === me.user.uid;
const matches = (token, item) => !!token && token.toLowerCase() === item.appAccountToken?.toLowerCase();
const uuid = token => typeof token === 'string' && /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(token);

let watching, retry, delay = 5000, listening = false, purchasing = false;
const verifying = new Map();

// No overlapping delivery of the same transaction (e.g. foreground while leaving the Apple sheet).
async function deliver(me, item) {
  const { signedTransaction, receipt } = item;
  if (!sameUser(me) || !signedTransaction) return 'failed';
  const key = me.user.uid + '|' + (receipt || '') + '|' + signedTransaction;
  if (verifying.has(key)) return verifying.get(key);
  const job = (async () => {
    const result = await call('applePremiumVerify', { signedTransaction });
    if (result?.ok !== true || !sameUser(me)) return 'failed';
    if (receipt) await appleStore().finish({ receipt });
    return result.active ? 'active' : 'inactive';
  })().catch(() => 'failed');
  verifying.set(key, job);
  try { return await job; }
  finally { verifying.delete(key); }
}

// StoreKit redelivers unfinished purchases on launch. Also retry transient errors in this session,
// with backoff. A different game account never gets to send or acknowledge someone else's purchase.
function retryLater(me) {
  if (!sameUser(me) || retry) return;
  retry = setTimeout(() => { retry = null; refresh(); }, delay);
  delay = Math.min(delay * 2, 300000);
}
async function reconcile(me, restore) {
  if (!appleStore() || !sameUser(me)) return 'failed';
  try {
    const { transactions, unverified } = await appleStore().transactions({ restore });
    if (!sameUser(me)) return 'failed';
    if (!transactions.length) return unverified ? 'unverified' : 'empty';
    const { appAccountToken } = await call('applePremiumAccount', {});
    if (!sameUser(me)) return 'failed';
    const mine = transactions.filter(item => matches(appAccountToken, item));
    if (!mine.length) return 'other';
    const results = [];
    for (const item of mine) results.push(await deliver(me, item));
    if (results.includes('failed')) retryLater(me);
    else delay = 5000;
    return results.includes('active') ? 'active' : results.includes('failed') ? 'failed' : 'inactive';
  } catch (e) {
    if (e?.code === 'cancelled') return 'cancelled';
    retryLater(me);
    return 'failed';
  }
}
const refresh = () => reconcile(acct, false);
export function watchApplePremium() {
  const store = appleStore();
  if (!store) return;
  if (!listening) {
    listening = true;
    store.addListener('changed', refresh);
    window.addEventListener('online', refresh);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
  }
  const me = sameUser(acct) ? acct : null;
  if (me === watching) return;
  clearTimeout(retry); retry = null; delay = 5000;
  watching = me;
  if (me) refresh();
}

export async function restoreApplePremium() {
  return premiumVisible() ? reconcile(acct, true) : 'failed';
}
// Any staging account that bought with Apple's sandbox: the purchase tests use ordinary accounts, never an admin.
export function canRefundSandbox() {
  return !!appleStore()?.sandboxRefund && window.TTC_ENV?.staging === true &&
    sameUser(acct) && !!appleMembership();
}
export async function requestSandboxRefund(stillOpen) {
  if (!canRefundSandbox()) return 'failed';
  const me = acct, productID = appleMembership().until ? APPLE_IDS.monthly : APPLE_IDS.lifetime;
  const { appAccountToken } = await call('applePremiumAccount', {});
  if (!sameUser(me) || !uuid(appAccountToken) || !canRefundSandbox() || !stillOpen()) return 'failed';
  const result = await appleStore().sandboxRefund({ productID, appAccountToken });
  return result.status;
}
export async function purchaseApplePremium(plan, stillOpen) {
  const me = acct, store = appleStore();
  const allowed = () => sameUser(me) && me.premiumReady && !me.premiumSuspended && premiumVisible() && salesOpen() && !isPremium() && stillOpen();
  if (!store || purchasing || !Object.hasOwn(APPLE_IDS, plan) || !allowed()) return 'failed';
  purchasing = true;
  try {
    // Includes a fresh server-side eligibility check, before Apple's purchase sheet.
    const { appAccountToken } = await call('applePremiumAccount', { purchase: true });
    if (!uuid(appAccountToken) || !allowed()) return 'failed';
    const { status, transaction } = await store.purchase({ productID: APPLE_IDS[plan], appAccountToken });
    if (!sameUser(me)) return 'failed';
    if (status === 'cancelled' || status === 'pending') return status;
    if (status === 'owned') return reconcile(me, false);
    if (status !== 'purchased' || !transaction) return 'failed';
    if (!matches(appAccountToken, transaction)) return 'other';
    const result = await deliver(me, transaction);
    if (result === 'failed') retryLater(me);
    return result;
  } catch (e) {
    return e?.code === 'unverified' ? 'unverified' : 'failed';
  } finally { purchasing = false; }
}
