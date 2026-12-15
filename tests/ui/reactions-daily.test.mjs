// Reactions in daily games (December 2026): the dock shows in a daily game as in a live one, and the other player's
// reaction sent while this phone was away shows once as the game opens (not twice, not when old, not in a live game); a reaction stays until the next player's turn is over.
import test from 'node:test';
import assert from 'node:assert/strict';

const stub = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === 'length' ? 0 : stub()), apply: () => stub(), construct: () => stub(), set: () => true });
for (const k of ['document', 'window', 'sessionStorage', 'navigator', 'location', 'history', 'matchMedia', 'requestAnimationFrame', 'cancelAnimationFrame', 'Element', 'HTMLElement', 'CSS', 'AudioContext', 'Image', 'getComputedStyle']) {
  try { Object.defineProperty(globalThis, k, { value: stub(), configurable: true, writable: true }); } catch (e) { /* (kept) */ }
}
const store = new Map();
Object.defineProperty(globalThis, 'localStorage', { value: { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) }, configurable: true, writable: true });
(await import('../../src/ui/onboard.js')).obState.done = true;
const C = await import('../../src/net/connect.js');
const R = await import('../../src/net/reactions.js');
const { renderReactDock } = await import('../../src/ui/turnbar.js');
const { state } = await import('../../src/ui/app.js');

let feed = null;
C.setFb({ db: {}, m: { ref: (db, p) => p, onValue: (p, fn) => { feed = v => fn({ val: () => v }); return () => { feed = null; }; } } });
const enter = (game, mode) => { Object.assign(state, { screen: 'board', online: { kind: 'mm', game, me: 'X', joined: true } }); R.listenReacts(game); return () => { state.online.mode = mode; state.online.modeRead = true; R.reactsKnown(); }; };

test('the dock shows in a daily game', () => {
  Object.assign(state, { screen: 'board', online: { kind: 'mm', mode: 'daily', game: 'g0', me: 'X', joined: true } });
  assert.equal(R.reactOn(), true);
  assert.match(renderReactDock(), /data-act="react-open"/);
});

test('daily: a reaction from while away shows once as the game opens, after the mode is known', () => {
  const t = Date.now() - 3600000, known = enter('g1', 'daily');
  feed({ O: { e: 2, t } });
  assert.equal(R.rx.card, null, 'held until the match says it is daily');
  known();
  assert.equal(R.rx.card && R.rx.card.side, 'O'); assert.equal(R.rx.card.e, R.REACTS[2][0]);
  R.stopReacts();
  enter('g1', 'daily')();
  feed({ O: { e: 2, t } });
  assert.equal(R.rx.card, null, 'never twice on this device');
  R.stopReacts();
});

test('daily: an old one is not shown; a live game never replays one on opening', () => {
  enter('g2', 'daily')();
  feed({ O: { e: 1, t: Date.now() - 5 * 86400000 } });
  assert.equal(R.rx.card, null);
  R.stopReacts();
  enter('g3', 'friend')();
  feed({ O: { e: 1, t: Date.now() - 1000 } });
  assert.equal(R.rx.card, null);
  feed({ O: { e: 4, t: Date.now() } });
  assert.equal(R.rx.card && R.rx.card.e, R.REACTS[4][0], 'a new one while there shows');
  R.stopReacts();
});

test('a reaction stays until the next player\'s turn is over', () => {
  enter('g4', 'friend')();
  feed(null); state.turn = 'O';                      // O reacts on its own turn: kept through X's turn
  feed({ O: { e: 3, t: Date.now() } });
  R.reactTurn(); assert.ok(R.rx.card);
  state.turn = 'X'; R.reactTurn(); assert.ok(R.rx.card, 'through the next player\'s turn');
  state.turn = 'O'; R.reactTurn(); assert.equal(R.rx.card, null, 'gone once that turn is over');
  state.turn = 'X';                                  // O reacts on X's turn: kept until X's turn ends
  feed({ O: { e: 1, t: Date.now() + 5 } });
  R.reactTurn(); assert.ok(R.rx.card);
  state.turn = 'O'; R.reactTurn(); assert.equal(R.rx.card, null);
  R.stopReacts();
});
