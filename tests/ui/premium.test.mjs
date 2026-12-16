// Premium membership (December 2026, behind features/premium): the launch switch (net/releases.js premiumVisible) and
// the member's own entry (net/accounts.js premiumOf, isPremium). The admin's grants are the emulator's test.
import test from 'node:test';
import assert from 'node:assert/strict';

const stub = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === 'length' ? 0 : stub()), apply: () => stub(), construct: () => stub(), set: () => true });
for (const k of ['document', 'window', 'localStorage', 'sessionStorage', 'navigator', 'location', 'history', 'matchMedia', 'requestAnimationFrame', 'cancelAnimationFrame', 'Element', 'HTMLElement', 'CSS', 'AudioContext', 'Image', 'getComputedStyle']) {
  try { Object.defineProperty(globalThis, k, { value: stub(), configurable: true, writable: true }); } catch (e) { /* (kept) */ }
}
const A = await import('../../src/net/accounts.js');
const R = await import('../../src/net/releases.js');

test('premium is hidden from players until launched; the admin sees it either way', () => {
  R.setPremiumLive(false);
  A.acct.admin = false;
  assert.equal(R.premiumVisible(), false);
  A.acct.admin = true;
  assert.equal(R.premiumVisible(), true, 'the admin, to test');
  A.acct.admin = false;
  R.setPremiumLive(true);
  assert.equal(R.premiumVisible(), true, 'launched: everyone');
  R.setPremiumLive(false);
});

test('a member\'s entry: on, and not past its end', () => {
  assert.equal(A.premiumOf(null), null);
  assert.equal(A.premiumOf({ on: false }), null);
  assert.deepEqual(A.premiumOf({ on: true, via: 'admin', at: 5 }), { via: 'admin', at: 5, until: null });
  A.acct.premium = A.premiumOf({ on: true, via: 'admin', at: 5 });
  assert.equal(A.isPremium(), true, 'a grant has no end');
  A.acct.premium = A.premiumOf({ on: true, via: 'apple', at: 5, until: 1000 });
  assert.equal(A.isPremium(999), true);
  assert.equal(A.isPremium(1000), false, 'a subscription past its end');
  A.acct.premium = null;
  assert.equal(A.isPremium(), false);
});
