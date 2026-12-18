'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const PUSH = require('../../functions/push.js');
const token = 'ios-phone-123456789012345';
const install = 'a'.repeat(32);
const phone = seq => ({ token, p: 'ios', install, seq });

// Just the RTDB operations used by push.js. Force each transaction to start with a cold cache.
function fixture(old = {}, prefs = {}) {
  const data = { prefs, pushTokens: old, pushOwners: {} };
  class Ref {
    constructor(path = '') { this.path = path; }
    orderByChild(k) { assert.equal(k, 'uid'); return this; }
    startAt(lower) { this.include = row => row.uid >= lower; return this; }
    equalTo(uid) { this.include = row => row.uid === uid; return this; }
    async get() {
      let value = this.path.split('/').reduce((v, k) => v?.[k], data);
      if (this.include) value = Object.fromEntries(Object.entries(value).filter(([, row]) => this.include(row)));
      return { val: () => structuredClone(value ?? null) };
    }
    async transaction(update) {
      const [root, key] = this.path.split('/');
      assert.equal(root, 'pushOwners');
      const first = update(null);
      assert.notEqual(first, undefined);
      const result = data[root][key] = update(data[root][key] || null);
      return { snapshot: { val: () => result } };
    }
    async update(changes) {
      for (const [path, value] of Object.entries(changes)) {
        assert.equal(value, null);
        const [root, uid, key] = path.split('/');
        delete data[root][uid][key];
      }
    }
  }
  return PUSH.store({ ref: path => new Ref(path) });
}

test('legacy news fan-out drops ambiguous phones before opt-outs, preserves single owners, and deduplicates', async () => {
  const s = fixture({
    ann: { one: { t: token, at: 9, p: 'ios' }, two: { t: token + 'a', p: 'ios' }, copy: { t: token + 'a' } },
    ben: { shared: { t: token, at: 1 }, other: { t: token + 'b' } },
  }, { ben: { notify: { news: false } } });
  assert.deepEqual((await s.newsTargets()).map(v => v.t), [token + 'a']);
  assert.equal((await s.list()).length, 2);
  assert.deepEqual((await s.list('ann', 'ios')).map(v => v.t), [token + 'a']);
  await s.register('ben', phone(1));
  assert.equal((await s.list('ben')).length, 2);
  assert.deepEqual((await s.list('ben', 'ios')).map(v => v.t), [token], 'badge only on the current iOS account');
  assert.deepEqual((await s.newsTargets()).map(v => v.t), [token + 'a'], 'news stays off after registration');
  await s.removeAccount('ben');
  assert.deepEqual((await s.list()).map(v => v.t), [token + 'a'], 'no legacy fallback after deletion');
});

test('old clients transfer one token and keep other phones, late FCM failure cannot remove a new owner', async () => {
  const s = fixture({ ann: { old: { t: token, p: 'ios' } } });
  const before = await s.list('ann');
  await s.register('ann', { token: token + 'other' });
  await s.register('ben', { token, p: 'ios' });
  await s.unregister('ann', { token });
  await s.failures(before, [{ success: false, error: { code: 'messaging/registration-token-not-registered' } }]);
  assert.deepEqual(await s.current(before), []);
  assert.deepEqual((await s.list('ann')).map(v => v.t), [token + 'other']);
  assert.deepEqual((await s.list('ben')).map(v => v.t), [token]);
  await s.unregister('ben', { token });
  assert.deepEqual(await s.list('ben'), []);
});

test('out-of-order registration, cleanup and errors cannot steal or remove a newer registration', async () => {
  const s = fixture();
  await s.register('ann', phone(1));
  const [first] = await s.list('ann');
  await s.register('ben', phone(3));
  assert.equal(await s.register('ann', phone(2)), false);
  await s.unregister('ben', phone(1));
  await s.unregister('guest', { ...phone(3), install: 'b'.repeat(32) });
  await s.unregister('ann', { token });
  assert.equal((await s.list('ben')).length, 1);
  await s.register('ann', phone(4));
  await s.discard(first);
  await s.unregister('guest', phone(1));
  assert.equal((await s.list('ann')).length, 1);
  await s.unregister('guest', phone(4));
  assert.equal(await s.register('ann', phone(4)), false, 'no resurrection after logout');
  assert.deepEqual(await s.list(), []);
});

test('logout before the first registration and the per-player device limit', async () => {
  const s = fixture();
  await s.unregister('guest', phone(1));
  assert.equal(await s.register('ann', phone(1)), false);
  for (let i = 0; i < 12; i++) await s.register('ann', { token: token + i });
  assert.equal((await s.list('ann')).length, 10);
});

test('a delayed old app cannot reclaim an upgraded token or undo revocation, a reinstall can register', async () => {
  const s = fixture();
  await s.register('ann', { token, p: 'ios' });
  const alerts = await s.list('ann'), badges = await s.list('ann', 'ios');
  assert.equal(await s.register('ben', phone(3)), true);
  assert.deepEqual(await s.current(alerts), []);
  assert.deepEqual(await s.current(badges), []);
  assert.equal(await s.register('ann', { token, p: 'ios' }), false);
  assert.equal((await s.list('ben')).length, 1);
  await s.unregister('guest', phone(3));
  assert.equal(await s.register('ann', { token, p: 'ios' }), false);
  assert.equal(await s.register('cal', { ...phone(1), install: 'c'.repeat(32) }), true);
  await s.unregister('guest', phone(3));
  assert.equal((await s.list('cal')).length, 1);
});
