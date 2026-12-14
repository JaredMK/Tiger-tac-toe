// The daily list fast (December 2026, net/daily.js): the last list kept on the device and shown the moment the account is
// known; back in front, the list read at once over HTTP and the socket bounced; a listener snapshot newer than the read wins.
import test from 'node:test';
import assert from 'node:assert/strict';

const stub = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === 'length' ? 0 : stub()), apply: () => stub(), construct: () => stub(), set: () => true });
for (const k of ['window', 'sessionStorage', 'navigator', 'location', 'history', 'matchMedia', 'requestAnimationFrame', 'cancelAnimationFrame', 'Element', 'HTMLElement', 'CSS', 'AudioContext', 'Image', 'getComputedStyle']) {
  try { Object.defineProperty(globalThis, k, { value: stub(), configurable: true, writable: true }); } catch (e) { /* (kept) */ }
}
const store = new Map();
globalThis.localStorage = { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
const vis = [];
const doc = stub(); doc.visibilityState = 'visible';
globalThis.document = new Proxy(doc, { get: (t, k) => (k === 'addEventListener' ? (ev, fn) => { if (ev === 'visibilitychange') vis.push(fn); } : k === 'visibilityState' ? 'visible' : stub()) });
globalThis.window.TTT_FIREBASE = { config: { apiKey: 'k', databaseURL: 'https://x.firebaseio.com' } };

(await import('../../src/ui/onboard.js')).obState.done = true;
const C = await import('../../src/net/connect.js');
const D = await import('../../src/net/daily.js');
const { KEY } = await import('../../src/ui/config.js');

const listeners = {};
let offs = 0;
C.setFb({ auth: { currentUser: { getIdToken: async () => 'tok' } }, db: {},
  m: { ref: (db, p) => p, onValue: (p, fn) => { listeners[p] = fn; return () => {}; }, goOffline: () => { offs++; }, goOnline: () => {}, set: async () => {} } });

test('the list kept on the device is shown at once for the same account, never another\'s', () => {
  store.set(KEY + '.daily', JSON.stringify({ uid: 'me', list: { g1: { oppName: 'Sam', side: 'X', turn: 'them', seq: 2 } } }));
  D.dailyReset(); D.listenDaily('other');
  assert.deepEqual(D.daily, {}, 'another account: nothing shown');
  D.dailyReset(); D.listenDaily('me');
  assert.equal(D.daily.g1.oppName, 'Sam', 'shown before the database answers');
  listeners['daily/me']({ val: () => ({ g1: { oppName: 'Sam', side: 'X', turn: 'me', seq: 3 } }) });
  assert.equal(D.daily.g1.turn, 'me');
  assert.equal(JSON.parse(store.get(KEY + '.daily')).list.g1.turn, 'me', 'kept for the next start');
  D.dailyClearCache(); assert.equal(store.get(KEY + '.daily'), undefined);
});
test('back in front: read over HTTP at once and the socket bounced; a newer snapshot wins', async () => {
  D.dailyReset(); D.listenDaily('me');
  listeners['daily/me']({ val: () => ({ g1: { turn: 'them', seq: 3 } }) });
  let url = null;
  globalThis.fetch = async u => { url = u; return { ok: true, json: async () => ({ g1: { turn: 'me', seq: 4 } }) }; };
  C.onConnected(true);
  const b0 = offs;
  assert.ok(vis.length >= 1);
  for (const fn of vis) fn();
  assert.ok(offs > b0, 'the socket bounced');
  await new Promise(ok => setTimeout(ok, 20));
  assert.match(url, /\/daily\/me\.json\?.*auth=tok/);
  assert.equal(D.daily.g1.turn, 'me', 'the HTTP read applied');
  // a snapshot landing while the read is out wins
  globalThis.fetch = async () => { listeners['daily/me']({ val: () => ({ g1: { turn: 'them', seq: 5 } }) }); return { ok: true, json: async () => ({ g1: { turn: 'me', seq: 4 } }) }; };
  await new Promise(ok => setTimeout(ok, 2));
  assert.equal(await D.dailyFresh(), false);
  assert.equal(D.daily.g1.seq, 5);
});
