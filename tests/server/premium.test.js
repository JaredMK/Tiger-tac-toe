'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const admin = require('../../functions/node_modules/firebase-admin');
const P = require('../../functions/premium');
const { backfill } = require('../../scripts/backfill-premium');
const cutoff = Date.parse('2027-01-01T05:00:00Z');
const user = (uid, at, providerId = 'password') => ({
  uid, providerData: providerId ? [{ providerId }] : [],
  metadata: { creationTime: new Date(at).toISOString() },
});

test('only real Auth accounts created before New York midnight get lifetime Premium', () => {
  for (const id of ['password', 'apple.com', 'google.com']) {
    assert.deepEqual(P.earlyGrant(user('uid', cutoff - 1, id)), { at: cutoff - 1 });
    assert.equal(P.earlyGrant(user('uid', cutoff, id)), null);
    assert.equal(P.earlyGrant(user('uid', cutoff + 1, id)), null);
  }
  for (const id of [null, 'anonymous']) assert.equal(P.earlyGrant(user('uid', cutoff - 1, id)), null);
  assert.equal(P.earlyGrant({ uid: 'x', providerData: [{ providerId: 'password' }], joined: 1, creationTime: 1 }), null);
  assert.equal(P.earlyGrant({ ...user('uid', 1), metadata: { creationTime: 'invalid' } }), null);
});

test('admin, paid and early grants survive updates and withdrawal of independent sources', () => {
  const admin = { at: 3, by: 'boss' };
  const legacy = { on: true, via: 'admin', ...admin };
  const apple = { at: 7, until: 15 };
  const both = P.change(legacy, 'apple', () => apple, 10);
  assert.deepEqual(both.sources, { admin, apple });
  assert.equal(both.until, undefined);
  const paid = P.change(both, 'admin', () => null, 11);
  assert.equal(paid.via, 'apple');
  assert.equal(P.premiumOn(paid, 14), true);
  assert.equal(P.premiumOn(paid, 15), false);
  const renewed = P.change(paid, 'apple', old => ({ ...old, until: 20 }), 16);
  assert.equal(renewed.until, 20);
  const revoked = P.change(renewed, 'apple', old => ({ ...old, on: false }), 17);
  assert.equal(revoked.on, false);
  assert.equal(revoked.sources.apple.until, 20);
  assert.deepEqual(P.change(revoked, 'apple', () => undefined, 18), revoked);
  const early = P.change(both, 'early', () => ({ at: 1 }), 12);
  const lifetime = P.change(P.change(early, 'apple', () => null, 13), 'admin', () => null, 14);
  assert.deepEqual(lifetime, { on: true, at: 1, via: 'early', sources: { early: { at: 1 } } });
  assert.equal(P.change(legacy, 'admin', () => null, 11), null);
});

// Small in-memory implementation of the SDK calls used in login and migration.
function database() {
  const data = {};
  function ref(path) {
    const parts = path.split('/');
    const value = () => parts.reduce((v, key) => v?.[key], data) ?? null;
    const set = async v => {
      const parent = parts.slice(0, -1).reduce((o, key) => o[key] ??= {}, data);
      parent[parts.at(-1)] = v;
    };
    const get = async () => ({ val: value, exists: () => value() !== null });
    const transaction = async fn => { await set(fn(value())); return { snapshot: await get() }; };
    return { set, get, remove: () => set(null), transaction };
  }
  return { data, ref };
}

test('migration is paged, dry by default, resumable and idempotent across existing and newly signed-in users', async t => {
  const app = admin.initializeApp({ projectId: 'demo-premium' });
  t.after(() => app.delete());
  const db = database();
  const users = [user('one', cutoff - 1), user('guest', 100, null), user('late', cutoff), user('two', cutoff - 2000)];
  const auth = admin.auth();
  t.mock.method(auth, 'getUser', async uid => users.find(u => u.uid === uid));
  t.mock.method(auth, 'listUsers', async (_, cursor) => cursor ? { users: users.slice(2) } : { users: users.slice(0, 2), pageToken: 'next' });
  await assert.rejects(P.syncEarly(db, 'guest'), { code: 'auth/invalid-provider-id' });
  assert.equal(await P.syncEarly(db, 'late'), null);
  assert.deepEqual(await backfill(auth, db, {}), { scanned: 4, eligible: 2, existing: 0, granted: 0 });
  assert.deepEqual(db.data, {});
  await db.ref('premium/one').set({ on: true, via: 'admin', at: 10, by: 'boss' });
  await P.syncEarly(db, 'two');
  assert.deepEqual(await backfill(auth, db, { apply: true }), { scanned: 4, eligible: 2, existing: 1, granted: 1 });
  assert.deepEqual(db.data.pro, { one: true, two: true });
  assert.equal(db.data.premium.one.sources.admin.by, 'boss');
  assert.deepEqual(await backfill(auth, db, { apply: true, once: true }), { completed: true });
  assert.deepEqual(await backfill(auth, db, { apply: true }), { scanned: 4, eligible: 2, existing: 2, granted: 0 });
  await P.updateAdmin(db, 'one', null);
  assert.equal(db.data.pro.one, true);
  await P.updateApple(db, 'late', () => ({ at: 1, until: Date.now() + 60000 }));
  assert.equal(db.data.pro.late, db.data.premium.late.until);
  await P.updateApple(db, 'late', old => ({ ...old, on: false }));
  assert.equal(db.data.pro.late, null);
  auth.getUser.mock.mockImplementation(async () => { throw Object.assign(new Error(), { code: 'auth/user-not-found' }); });
  assert.equal(await P.updateApple(db, 'one', () => ({ at: 2 })), null);
  assert.equal(db.data.pro.one, null);
  assert.equal(db.data.premium.one, null, 'late write cannot restore deleted membership');
});

test('expiry re-reads a concurrent renewal and late badge writes cannot undo it', async () => {
  const db = database(), ref = db.ref;
  const t = Date.now(), apple = { at: t - 10000, until: t };
  const expired = P.change(null, 'apple', () => apple, t - 1);
  const renewed = P.change(expired, 'apple', old => ({ ...old, until: t + 60000 }), t);
  await ref('premium/expired').set(expired);
  // The sweep selected both records before a renewal reached the second one.
  await ref('premium/renewed').set(renewed);
  const query = {
    orderByChild: key => { assert.equal(key, 'until'); return query; },
    startAt: () => query, endAt: () => query, limitToFirst: () => query,
    get: async () => ({ val: () => ({ expired, renewed: expired }) }),
  };
  db.ref = path => path === 'premium' ? query : ref(path);
  await P.expire(db, t);
  assert.deepEqual(db.data.premium.expired, { on: false, sources: { apple } });
  assert.equal(db.data.pro.expired, null);
  assert.deepEqual(db.data.premium.renewed, renewed);
  assert.equal(db.data.pro.renewed, t + 60000);
  // Now the badge trigger already read an expired record when the renewal arrives.
  let writes = 0;
  db.ref = path => path !== 'pro/expired' ? ref(path) : {
    set: async tag => {
      if (!writes++) await ref('premium/expired').set(renewed);
      await ref(path).set(tag);
    },
  };
  await P.syncPro(db, 'expired');
  assert.equal(db.data.pro.expired, t + 60000);
});
