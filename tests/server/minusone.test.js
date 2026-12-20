'use strict';
// Cross a full serialization boundary on every move, as a player reopening a Daily match does.
const test = require('node:test');
const assert = require('node:assert/strict');
const { fixture, a, b } = require('./online-fixture');
const E = require('../engine');
const game = 'minusOneTest', path = 'games/' + game;
function setup(computer = false) {
  const f = fixture(), rng = E.makeRng('minus-online');
  f.time = 1800000000000;
  const full = E.fullState(E.newOnlineMatch({ timer: 'd1' }, rng, game, f.time));
  full.turn = 'X';
  E.armClock(full, [], f.time);
  full.squares[0].mini = E.newMini('minusone', rng);
  if (!computer) delete full.squares[0].mini.mode; // persisted shared squares retain their original rules
  const { state, secrets } = E.matchRecord(full);
  const players = { X: { uid: a, name: a }, O: { uid: b, name: b } };
  f.put(path, { pub: { players, mode: 'daily', status: 'playing', state: JSON.stringify(state) }, sec: JSON.stringify(secrets) });
  const pub = () => JSON.parse(f.get(path + '/pub/state'));
  const sec = () => JSON.parse(f.get(path + '/sec'))[0].pending;
  const play = async (uid, move) => {
    f.time += 3600000;
    return f.call(uid, 'move', { game, square: 0, move, rep: [{ t: 1, a: 'move', m: move }] });
  };
  return { f, pub, sec, play };
}

test('Minus One Daily keeps both choices out of public state and replay until their respective reveals', async () => {
  const { f, pub, sec, play } = setup();
  const hidden = () => {
    const st = pub(), entry = st.recent.at(-1);
    assert.ok(!Object.hasOwn(st.squares[0].mini, 'pending'));
    assert.ok(!Object.hasOwn(entry.after.mini, 'pending'));
    assert.ok(!entry.rep && !entry.m && !entry.move);
    assert.equal(entry.minusone.kind, 'commit');
    assert.ok(!entry.minusone.hands && !entry.minusone.keep);
    assert.ok(!JSON.parse(f.get(path + '/sides/O') || '{}')[0]);
  };
  const X = ['r','s'], O = ['p','r'];
  assert.ok((await play(a, { hands: X })).ok);
  hidden();
  assert.deepEqual(sec(), { X });
  assert.equal(pub().squares[0].mini.hands, null);
  assert.equal((await play(a, { hands: O })).ok, false);
  assert.ok((await play(b, { hands: O })).ok);
  assert.deepEqual(pub().recent.at(-1).minusone.hands, { X, O });
  assert.equal(pub().squares[0].mini.phase, 'keep');
  assert.ok((await play(a, { keep: 1 })).ok);
  hidden();
  assert.deepEqual(sec(), { X: 1 });
  assert.equal((await play(b, { keep: 2 })).ok, false);
  assert.ok((await play(b, { keep: 0 })).ok);
  assert.deepEqual(pub().squares[0].mini.score, { X: 1, O: 0 });
  assert.equal(pub().recent.at(-1).minusone.kind, 'showdown');
  assert.deepEqual(sec(), {});
});

test('ending a daily match before the opponent commits never publishes the hidden throw', async () => {
  const { f, play } = setup();
  assert.ok((await play(a, { hands: ['r', 'p'] })).ok);
  await f.lose(b, game);
  const final = JSON.parse(f.get(path + '/pub/final'));
  assert.ok(!Object.hasOwn(final.squares[0].mini, 'pending'));
  assert.equal(final.squares[0].mini.hands, null);
});

test('Daily computer reveal keeps house keep private and reopening never exposes it on resignation', async () => {
  const { f, pub, play } = setup(true);
  assert.ok((await play(a, { hands: ['r','p'] })).ok);
  const m = pub().squares[0].mini, secret = JSON.parse(f.get(path + '/sec'))[0];
  assert.equal(m.phase, 'keep'); assert.equal(m.owner, 'X');
  assert.ok(Number.isInteger(secret.houseKeep));
  assert.ok(!Object.hasOwn(m, 'houseKeep'));
  assert.ok(!Object.hasOwn(pub().recent.at(-1).after.mini, 'houseKeep'));
  assert.ok(!Object.hasOwn(pub().recent.at(-1).minusone, 'houseKeep'));
  assert.equal((await play(b, { keep: 0 })).ok, false);
  await f.lose(b, game);
  const final = JSON.parse(f.get(path + '/pub/final'));
  assert.ok(!Object.hasOwn(final.squares[0].mini, 'houseKeep'));
});
