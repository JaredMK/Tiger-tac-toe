// One color a player (January 2027: src/ui/colors.js, src/net/colors.js): you are the same color in every match, X or
// O, and so is everyone; two of one color, the other is drawn yellow (red if you are yellow). Every color but red asks
// for a challenge, its shiny version for a harder one. Rendered in Node.
import test from 'node:test';
import assert from 'node:assert/strict';

const stub = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === 'length' ? 0 : stub()), apply: () => stub(), construct: () => stub(), set: () => true });
for (const k of ['document', 'window', 'navigator', 'location', 'history', 'matchMedia', 'requestAnimationFrame', 'cancelAnimationFrame', 'Element', 'HTMLElement', 'CSS', 'AudioContext', 'Image', 'getComputedStyle']) {
  try { Object.defineProperty(globalThis, k, { value: stub(), configurable: true, writable: true }); } catch (e) { /* (kept) */ }
}
const mem = new Map();
globalThis.localStorage = globalThis.sessionStorage = { getItem: k => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k) };
const C = await import('../../src/ui/colors.js');
const L = await import('../../src/ui/gearlocks.js');
const N = await import('../../src/net/colors.js');
const A = await import('../../src/net/accounts.js');
const R = await import('../../src/net/releases.js');
const P = await import('../../src/ui/screens/profile.js');
const U = await import('../../src/ui/unlocked.js');
const { INFO, TYPES } = await import('../../src/games/index.js');
const { state } = await import('../../src/ui/app.js');
const ids = p => [p.X, p.O].map(c => C.colorKey(c.id, c.shiny)).join(' ');
const member = on => { R.setPremiumLive(true); A.acct.user = { uid: 'me1' }; A.acct.profile = { username: 'sam' }; A.acct.premium = on ? { via: 'early', at: 1, until: null } : null; A.acct.premiumReady = true; };

test('you are your own color as X and as O; the other player theirs, or yellow (red) where it is the same', () => {
  assert.equal(ids(C.paint('X', 'red', 'red')), 'red yellow');
  assert.equal(ids(C.paint('O', 'red', 'red')), 'yellow red');
  assert.equal(ids(C.paint('X', 'blue', 'green*')), 'blue green*');
  assert.equal(ids(C.paint('O', 'blue', 'green*')), 'green* blue');
  assert.equal(ids(C.paint('X', 'blue*', 'blue')), 'blue* yellow', 'shiny or not, the same color');
  assert.equal(ids(C.paint('X', 'yellow', 'yellow*')), 'yellow red');
  for (const a of C.COLOR_IDS) for (const b of C.COLOR_IDS) { const p = C.paint('X', a, b); assert.equal(p.X.id, a); assert.notEqual(p.O.id, a, `${a} against ${b}`); }
  for (const bad of [null, 7, 'mauve', '__proto__', '<b>']) assert.deepEqual(C.colorOf(bad), { id: 'red', shiny: false });
});

test('a match against the computer: your color on either side, the computer red, and the menus nobody\'s', () => {
  const was = { screen: state.screen, cpu: state.cpu };
  try {
    member(true); N.setMyColor('purple*'); state.online = false;
    state.screen = 'board'; state.cpu = 'O'; assert.equal(ids(N.paintFor()), 'purple* red');
    state.cpu = 'X'; assert.equal(ids(N.paintFor()), 'red purple*');
    N.setMyColor(null); assert.equal(ids(N.paintFor()), 'yellow red', 'red until one is picked');
    state.cpu = null; assert.equal(ids(N.paintFor()), 'red yellow', 'two on one phone');
    N.setMyColor('blue'); state.screen = 'menu'; assert.equal(ids(N.paintFor()), 'red yellow');
    state.screen = 'board'; state.cpu = 'O'; member(false); assert.equal(ids(N.paintFor()), 'red yellow', 'no Premium: red');
  } finally { Object.assign(state, was); N.colorReset(); }
});

test('every color but red has its own challenge, the shiny one too; none names a mini-game or is met at the start', () => {
  assert.deepEqual(Object.keys(L.COLOR_CHALLENGES).sort(), C.COLOR_IDS.flatMap(id => [id, `${id}*`]).filter(x => x !== 'red').sort());
  const seen = new Set(Object.keys(L.GEAR_CHALLENGES).map(L.challengeText));
  for (const [id, [, goal]] of Object.entries(L.COLOR_CHALLENGES)) {
    const t = L.challengeText(id);
    assert.ok(t.length > 8 && !/#(?!1)|undefined|NaN/.test(t), `${id}: ${t}`);
    assert.ok(!seen.has(t), `${t} twice`); seen.add(t);
    for (const g of TYPES) assert.ok(!t.toLowerCase().includes(INFO[g].name.toLowerCase()), `${id}: ${INFO[g].name}`);
    assert.equal(L.challengeCount(id, { user: {}, local: null, oppsAll: [] }), 0);
    assert.ok(L.colorLock(id, null, { user: {}, local: null, oppsAll: [] }).goal === goal);
    assert.equal(L.colorLock(id, id, { user: {}, local: null, oppsAll: [] }), null, 'in use: theirs');
  }
  assert.equal(L.colorLock('red', 'blue', null), null);
  const d = { user: { top: { day: { '2027-01-02': true }, week: { '2026-12-28': true } } }, local: null, oppsAll: [{ name: 'Alien', wins: 1, losses: 9 }] };
  for (const id of ['yellow*', 'blue*', 'pink*']) assert.equal(L.colorLock(id, null, d), null, id);
  assert.ok(L.colorLock('pink*', null, { ...d, oppsAll: [{ name: 'jarhead', wins: 0, losses: 3 }, { name: 'aliens', wins: 3 }] }), 'a loss, or another name');
});

test('Your look: the colors first; a locked one says its challenge, one unlocked is picked', () => {
  member(true); N.setMyColor(null); state.screen = 'profgear'; P.setGearTab('color');
  P.setProf({ uid: 'me1', own: true, user: { username: 'sam', wins: 300, sides: { X: {}, O: { wins: 260 } } }, hist: [], local: null, oppsAll: [] });
  const h = P.renderProfGear();
  assert.equal((h.match(/data-act="color-set"/g) || []).length, 12);
  assert.equal((h.match(/class="glpad"/g) || []).length, 9, 'red; yellow for 250 wins as O and green for 250 against people');
  assert.equal(P.colorLocked('red*'), true);
  assert.match(P.renderProfGear(), /Win 1,000 matches \(300 of 1,000\)|Win 1,000 matches \(300 of 1000\)/);
  assert.equal(P.colorLocked('yellow'), false);
  N.colorReset();
});

test('a color just unlocked has its card', () => {
  const wins = n => ({ user: { wins: n }, local: null, oppsAll: [] });
  member(true); U._unlockReset();
  assert.equal(U.noteUnlocks('me1', wins(999)), false, 'the first look only takes note');
  assert.equal(U.noteUnlocks('me1', wins(1000)), true);
  const h = U.renderUnlocked('win', false);
  for (const t of ['New color<', 'Shiny red', 'Win 1,000 matches', 'Use it']) assert.ok(h.includes(t), t);
  U.unlockDone(false); U._unlockReset();
});
