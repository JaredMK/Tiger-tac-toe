// Locked accessories (27 December 2026: src/ui/gearlocks.js): every piece has a challenge counted from stats that only
// grow; only the server's list asks for them; a piece worn or earned is never locked; Your look says what unlocks one and
// puts nothing on. Rendered in Node.
import test from 'node:test';
import assert from 'node:assert/strict';

const stub = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === 'length' ? 0 : stub()), apply: () => stub(), construct: () => stub(), set: () => true });
for (const k of ['document', 'window', 'navigator', 'location', 'history', 'matchMedia', 'requestAnimationFrame', 'cancelAnimationFrame', 'Element', 'HTMLElement', 'CSS', 'AudioContext', 'Image', 'getComputedStyle']) {
  try { Object.defineProperty(globalThis, k, { value: stub(), configurable: true, writable: true }); } catch (e) { /* (kept) */ }
}
const mem = new Map();
globalThis.localStorage = globalThis.sessionStorage = { getItem: k => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k) };
const { GEAR_ITEMS } = await import('../../src/ui/gear.js');
const L = await import('../../src/ui/gearlocks.js');
const NG = await import('../../src/net/gear.js');
const A = await import('../../src/net/accounts.js');
const R = await import('../../src/net/releases.js');
const P = await import('../../src/ui/screens/profile.js');
const K = await import('../../src/ui/perks.js');
const { state } = await import('../../src/ui/app.js');

const nobody = { user: {}, local: null, oppsAll: [] };
const rec = n => ({ wins: n, losses: n, draws: 0 });
const minis = Object.fromEntries(['ttt', 'c4', 'pig', 'war', 'rps', 'hangman', 'hilo', 'bump', 'candy', 'coins', 'claw', 'wordle', 'mastermind', 'plinko', 'snakes', 'pool', 'golf', 'bj'].map(t => [t, { won: 20, lost: 1 }]));
const veteran = { user: { ...rec(200), sides: { X: rec(100), O: rec(100) }, rnd: 20, minis, ps: { n: 400, sb: 12, so: 9, cb: 9, ln: Array(8).fill(3) } }, local: null, oppsAll: Array.from({ length: 9 }, () => ({ wins: 1 })) };

test('every piece has its own challenge, in words, none met at the start and all of them within reach', () => {
  assert.deepEqual(Object.keys(L.GEAR_CHALLENGES).sort(), Object.keys(GEAR_ITEMS).sort());
  const seen = new Set();
  for (const [id, [, goal]] of Object.entries(L.GEAR_CHALLENGES)) {
    const t = L.challengeText(id);
    assert.ok(t.length > 8 && t.length < 64 && !/#|undefined|NaN/.test(t), `${id}: ${t}`);
    assert.ok(!seen.has(t), `${t} twice`); seen.add(t);
    assert.equal(L.challengeCount(id, nobody), 0, id);
    assert.equal(L.challengeCount(id, veteran), goal, id);
    assert.equal(L.challengeCount(id, { user: null }), null, `${id}: stats not in`);
  }
});

test('a piece asks for its challenge only while the list holds it, and never once worn or earned', () => {
  L.setGearLocks(null);
  assert.equal(L.lockOn('wizard', null, nobody), null);
  assert.equal(L.setGearLocks({ wizard: true, snapback: true, cape: true, scarf: false }), true);
  assert.deepEqual(L.gearLocks, { wizard: true, snapback: true });
  assert.deepEqual(L.lockOn('snapback', null, { user: { wins: 3, friend: { wins: 1 } }, local: { wins: 2 } }), { text: 'Win 10 matches', n: 6, goal: 10 });
  assert.equal(L.lockOn('snapback', { head: 'snapback' }, nobody), null, 'on already: theirs');
  assert.equal(L.lockOn('snapback', null, veteran), null, 'earned');
  assert.equal(L.lockOn('scarf', null, nobody), null);
  assert.equal(L.lockOn('wizard', null, { user: null }).n, null, 'stats not in: still locked, no figure');
});

test('Your look: a locked piece shows a padlock, a tap says what unlocks it and puts nothing on; no locks, the page as it was', () => {
  R.setPremiumLive(true); A.acct.user = { uid: 'me1' }; A.acct.premium = { via: 'early', at: 1, until: null };
  NG.setMyGear(null); state.screen = 'profgear'; P.setGearTab('head');
  P.setProf({ uid: 'me1', own: true, user: { username: 'sam', wins: 3 }, hist: [], local: null, oppsAll: [] });
  L.setGearLocks(null);
  assert.doesNotMatch(P.renderProfGear(), /glock|glpad|glhow/);
  L.setGearLocks({ wizard: true, snapback: true });
  let h = P.renderProfGear();
  assert.equal((h.match(/class="glpad"/g) || []).length, 2);
  assert.match(h, /data-item="snapback"[^>]*aria-label="Snapback, locked: Win 10 matches, 3 of 10"/i);
  assert.match(h, /Tap a locked one/);
  assert.equal(P.gearLocked('snapback'), true);
  h = P.renderProfGear();
  assert.match(h, /Win 10 matches \(3 of 10\)/);
  assert.equal(NG.gearMine.look, null);
  assert.equal(P.gearLocked('tophat'), false);
  assert.doesNotMatch(P.renderProfGear(), /3 of 10\)/, 'another tap: the words go');
  P.setGearTab('neck');
  assert.doesNotMatch(P.renderProfGear(), /glhow/, 'a class with none locked');
  P.setGearTab('head'); NG.setMyGear({ head: 'snapback' });
  assert.equal(P.gearLocked('snapback'), false, 'worn: a tap takes it off as ever');
  assert.match(K.PERKS[0].text, /unlock by playing/);
  L.setGearLocks(null);
  assert.doesNotMatch(K.PERKS[0].text, /unlock/);
});
