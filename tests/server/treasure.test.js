'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { fixture, a, b } = require('./online-fixture');
const E = require('../engine');

const game = 'keyDaily', path = 'games/' + game;
function setup(allTreasure = false) {
  const f = fixture(), rng = E.makeRng('treasure-daily');
  f.time = 1800000000000;
  const full = E.fullState(E.newOnlineMatch({ timer: 'd1' }, rng, game, f.time));
  full.turn = 'X';
  E.armClock(full, [], f.time);
  full.squares[0].mini = E.newMini('treasure', rng);
  if (allTreasure) {
    full.games = ['treasure'];
    for (const sq of full.squares) sq.mini = E.newMini('treasure', rng);
  }
  const { state, secrets } = E.matchRecord(full);
  const players = { X: { uid: a, name: a }, O: { uid: b, name: b } };
  f.put(path, { pub: { players, mode: 'daily', status: 'playing', state: JSON.stringify(state) }, sec: JSON.stringify(secrets) });
  const pub = () => JSON.parse(f.get(path + '/pub/state'));
  const sec = () => JSON.parse(f.get(path + '/sec'))[0];
  const play = async move => {
    f.time += 3600000;
    return f.call(players[pub().turn].uid, 'move', { game, square: 0, move });
  };
  return { f, pub, sec, play };
}
function privateChest(m) {
  for (const k of ['answer', 'prize', 'seed']) assert.ok(!Object.hasOwn(m, k), k);
  assert.ok(!m.last?.prize);
}
test('Treasure Keys Daily keeps the lock and loot private through nine misses, replay and a redeal', async () => {
  const { f, pub, sec, play } = setup();
  const initial = pub().squares[0].mini, answer = sec().answer;
  privateChest(initial);
  assert.equal((await play({ key: answer, prize: 'gold' })).ok, false);
  for (const key of initial.order.filter(k => k !== answer)) {
    assert.ok((await play(key)).ok);
    const state = pub(), entry = state.recent.at(-1);
    for (const m of [state.squares[0].mini, entry.before.mini, entry.after.mini, entry.drawn].filter(Boolean)) privateChest(m);
    assert.equal(entry.treasure.key, key);
    assert.equal(entry.treasure.prize, null);
    assert.equal(entry.treasure.auto, null);
    assert.equal(f.get(path + '/sides/X')?.includes('"answer"') || false, false);
    if (entry.kind !== 'draw') assert.equal(sec().answer, answer);
  }
  const st = pub(), m = st.squares[0].mini;
  assert.equal(st.recent.at(-1).kind, 'draw');
  assert.equal(m.type, 'treasure');
  assert.deepEqual(m.used, []);
  assert.ok(m.order.includes(sec().answer));
  await f.lose(a, game);
  privateChest(JSON.parse(f.get(path + '/pub/final')).squares[0].mini);
});
test('Treasure Keys Daily publishes the prize only when the selected key opens the chest', async () => {
  const { pub, sec, play } = setup(), { answer, prize } = sec();
  assert.ok((await play(answer)).ok);
  const st = pub();
  assert.equal(st.squares[0].owner, 'X');
  assert.equal(st.recent.at(-1).treasure.prize, prize);
  assert.ok(!Object.hasOwn(st.squares[0].mini, 'answer'));
});
test('Treasure-only Daily board counts each winning key and gives the next player a playable chest', async () => {
  const { f, pub, sec, play } = setup(true);
  assert.ok((await play(sec().answer)).ok);
  assert.equal(pub().squares[0].owner, 'X');
  assert.equal(pub().moves, 1);
  assert.equal(pub().turn, 'O');
  const answer = JSON.parse(f.get(path + '/sec'))[1].answer;
  f.time += 1000;
  assert.equal((await f.call(b, 'move', { game, square: 1, move: answer })).ok, true);
  const state = pub();
  assert.equal(state.squares[1].owner, 'O');
  assert.equal(state.moves, 2);
  assert.equal(state.turn, 'X');
  assert.ok(state.squares.slice(2).some(sq => E.canMove(sq.mini, 'X')));
});
