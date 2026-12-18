import test from 'node:test';
import assert from 'node:assert/strict';

const stub = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === 'length' ? 0 : stub()), apply: () => stub(), construct: () => stub(), set: () => true });
for (const k of ['document', 'sessionStorage', 'location', 'history', 'matchMedia', 'requestAnimationFrame', 'cancelAnimationFrame', 'Element', 'HTMLElement', 'CSS', 'AudioContext', 'Image', 'getComputedStyle']) globalThis[k] = stub();
const storage = new Map();
globalThis.localStorage = { getItem: k => storage.get(k), setItem: (k, v) => storage.set(k, v), removeItem: k => storage.delete(k) };
const token = 'phone-1234567890-1234567890';
const plugin = {
  checkPermissions: async () => ({ receive: 'granted' }),
  getToken: async () => ({ token }),
  addListener: (name, fn) => { plugin[name] = fn; },
  removeAllDeliveredNotifications: async () => {},
};
globalThis.window = { addEventListener() {}, Capacitor: { isNativePlatform: () => true, getPlatform: () => 'ios', Plugins: { FirebaseMessaging: plugin } } };
await import('../../src/ui/onboard.js');
const C = await import('../../src/net/connect.js');
const auth = {};
C.setFb({ auth });
const login = async (app, uid) => {
  auth.currentUser = uid ? { uid } : { uid: 'guest', isAnonymous: true };
  await app.pushAccount(uid);
};

test('offline logout persists cleanup until a guest restart, then the next login gets a new sequence', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const calls = [];
  let offline = false;
  C.setCall(async (name, data) => {
    calls.push({ name, data });
    if (offline) throw new Error('offline');
    return { ok: true };
  });
  const first = await import('../../src/net/push.js?first');
  await login(first, 'ann');
  await first.pushStart(() => assert.fail('previous account tap'));
  offline = true;
  await first.pushStop();
  plugin.tokenReceived({ token });
  plugin.notificationActionPerformed({ notification: { data: { uid: 'ann' } } });
  assert.deepEqual(calls.map(c => c.name), ['registerPush', 'unregisterPush']);
  offline = false;
  const restarted = await import('../../src/net/push.js?restarted');
  await login(restarted, null);
  assert.deepEqual(calls[2], calls[1]);
  await login(restarted, 'ben');
  const opened = [];
  await restarted.pushStart(data => opened.push(data.uid));
  assert.equal(calls.length, 4);
  assert.equal(calls[3].data.uid, 'ben');
  assert.equal(calls[3].data.install, calls[0].data.install);
  assert.ok(calls[3].data.seq > calls[0].data.seq);
  for (const uid of ['ann', 'ben']) plugin.notificationActionPerformed({ notification: { data: { uid } } });
  assert.deepEqual(opened, ['ben']);
  await restarted.pushStop();
});

test('a token fetched before an Auth change cannot register after it, and token rotation retires the previous token', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  storage.clear();
  const calls = [];
  C.setCall(async (name, data) => { calls.push([name, data.uid, data.token]); return { ok: true }; });
  const app = await import('../../src/net/push.js?race');
  await login(app, 'ann');
  let release;
  plugin.getToken = () => new Promise(resolve => { release = resolve; });
  const delayed = app.pushStart();
  await Promise.resolve();
  await login(app, 'ben');
  release({ token });
  assert.equal(await delayed, false);
  plugin.getToken = async () => ({ token });
  await app.pushStart();
  plugin.tokenReceived({ token: token + 'new' });
  assert.deepEqual(calls, [
    ['registerPush', 'ben', token],
    ['unregisterPush', undefined, token],
    ['registerPush', 'ben', token + 'new'],
  ]);
  await app.pushStop();
});
