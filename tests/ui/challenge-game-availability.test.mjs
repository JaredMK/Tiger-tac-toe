// A failed accepted challenge must explain incompatible selections rather than claim it expired.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const stub = () => new Proxy(function () {}, { get: (t, k) => k === Symbol.toPrimitive ? () => '' : k === 'length' ? 0 : stub(), apply: () => stub(), construct: () => stub(), set: () => true });
for (const k of ['document', 'window', 'localStorage', 'sessionStorage', 'navigator', 'location', 'history', 'matchMedia', 'requestAnimationFrame', 'cancelAnimationFrame', 'Element', 'HTMLElement', 'CSS', 'AudioContext', 'Image', 'getComputedStyle']) {
  Object.defineProperty(globalThis, k, { value: stub(), configurable: true, writable: true });
}
const require = createRequire(import.meta.url), E = require('../engine.js');
const { fixture, a, b } = require('../server/online-fixture');
const A = await import('../../src/net/accounts.js');
const C = await import('../../src/net/connect.js');
const S = await import('../../src/net/social.js');
const { state } = await import('../../src/ui/app.js');

test('unavailable selected games stay gated and their challenge failure gives actionable guidance', async () => {
  const f = fixture(), pick = E.TYPES.filter(t => !E.isReleased(t, {})).slice(0, 9);
  const sent = await f.api.challengeSend.run({
    auth: { uid: a, token: { admin: true, firebase: { sign_in_provider: 'password' } } },
    data: { uid: b, kind: 'daily', pick: pick.join(' '), client: { v: E.CLIENT_VERSION, p: 'web' } }
  });
  assert.equal(sent.ok, true);
  const call0 = C.call, fb0 = C.fb;
  A.setAcct({ user: { uid: b }, profile: { username: 'Recipient' }, active: null, ready: true, admin: false });
  S.setSocial({ chIn: { [sent.id]: { from: a, name: 'Host', at: Date.now(), exp: sent.exp, kind: 'daily' } } });
  Object.assign(state, E.newMatch(E.makeRng('unavailable-challenge'), { games: ['ttt'] }), { screen: 'games', online: null });
  C.setFb({ auth: {} });
  C.setCall(async (name, data) => {
    assert.equal(name, 'challengeRespond');
    const result = await f.call(b, name, data);
    assert.deepEqual(result, { ok: false, reason: 'games' });
    return result;
  });
  try {
    await S.answer(sent.id, true);
    assert.match(S.note, /None of the selected mini-games are available to both players/);
    assert.match(S.note, /Choose other games or update both apps, then send a new challenge/);
    assert.doesNotMatch(S.note, /no longer open|ran out/);
    assert.equal(S.answering, null);
    assert.equal(S.acceptShuffle(), null);
    assert.equal(state.online, null);
    assert.deepEqual(f.get('games'), null, 'no restricted game is created');
    assert.equal(f.get(`challengesOut/${a}/${sent.id}/status`), 'failed');
    assert.equal(f.get(`challenges/${b}/${sent.id}`), null);
  } finally { C.setCall(call0); C.setFb(fb0); S.socialReset(); }
});
