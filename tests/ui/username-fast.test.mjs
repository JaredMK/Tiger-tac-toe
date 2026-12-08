// A new account's username (December 2026): the screen moves on as the server answers claimUsername, never waiting for the
// account's listener to bring the profile back (net/accounts.js saveUsername), and the call is woken as the login and
// username screens show (warmAccount). Rendered in Node with the browser's names stubbed.
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';

const stub = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === 'length' ? 0 : stub()), apply: () => stub(), construct: () => stub(), set: () => true });
for (const k of ['document', 'window', 'localStorage', 'sessionStorage', 'navigator', 'location', 'history', 'matchMedia', 'requestAnimationFrame', 'cancelAnimationFrame', 'Element', 'HTMLElement', 'CSS', 'AudioContext', 'Image', 'getComputedStyle']) {
  try { Object.defineProperty(globalThis, k, { value: stub(), configurable: true, writable: true }); } catch (e) { /* (kept) */ }
}
globalThis.document = new Proxy(stub(), { get: (t, k) => (k === 'getElementById' ? id => (id === 'uname' ? null : stub()) : stub()) });   // (no input on the page: the draft as set)
mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
const { state } = await import('../../src/ui/app.js');
const C = await import('../../src/net/connect.js');
const AC = await import('../../src/net/accounts.js');
const { render } = await import('../../src/ui/render.js');

const calls = [];
const callable = (fns, name) => d => { calls.push([name, d]); return Promise.resolve({ data: { warm: true } }); };
C.setFb({ fns: {}, uid: 'u-new', fnM: { httpsCallable: callable }, db: {}, m: new Proxy({}, { get: () => () => Promise.resolve({ val: () => null }) }) });

test('the username screen wakes claimUsername as it shows', () => {
  state.screen = 'username';
  render();
  assert.ok(calls.some(([n, d]) => n === 'claimUsername' && d && d.warm === true), JSON.stringify(calls));
});
test('saved: on to the menu as the server answers, with the profile as made (the listener follows with the same)', async () => {
  AC.setAcct({ user: { uid: 'u-new', email: 'a@b.c' }, profile: null, active: null, ready: true });
  AC.setUnameDraft('Speedy_1');
  state.screen = 'username';
  C.setCall((name, d) => (name === 'claimUsername' ? Promise.resolve({ ok: true, username: d.username }) : Promise.resolve({ ok: true })));
  await AC.saveUsername();
  assert.equal(AC.acct.profile.username, 'Speedy_1');
  assert.equal(state.screen, 'menu');
});
test('refused: stays on the username screen with the reason', async () => {
  AC.setAcct({ user: { uid: 'u-new2', email: 'a@b.c' }, profile: null, active: null, ready: true });
  AC.setUnameDraft('Taken_1');
  state.screen = 'username';
  C.setCall(() => Promise.resolve({ ok: false, reason: 'That username is taken' }));
  await AC.saveUsername();
  assert.equal(state.screen, 'username');
  assert.equal(AC.acct.profile, null);
});
