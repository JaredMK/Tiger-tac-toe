'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { fixture, a, b } = require('./online-fixture');
const E = require('../engine');
const R = require('../../src/games/faces/rules.js');

const game = 'facesDaily', path = 'games/' + game;
function setup() {
  const f = fixture(), rng = E.makeRng('faces-daily');
  f.time = 1800000000000;
  const full = E.fullState(E.newOnlineMatch({ timer: 'd1' }, rng, game, f.time));
  full.turn = 'X';
  E.armClock(full, [], f.time);
  full.squares.forEach((q, i) => { q.mini = E.newMini(i ? 'ttt' : 'faces', rng); });   // (the others plain: a game dealt beside it can have a public field called tg, as Brick Break's targets)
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
function targetsHidden(value) {
  assert.equal(JSON.stringify(value).includes('"tg"'), false, 'no target field in public state or replay');
}

test('Mystery Face Daily answers questions on separate boards and never sends the hidden targets', async () => {
  const { f, pub, sec, play } = setup(), initial = pub().squares[0].mini, targets = sec().tg;
  targetsHidden(f.get(path + '/pub'));
  assert.notDeepEqual(initial.boards.X, initial.boards.O);
  for (const p of ['X', 'O']) {
    assert.equal(pub().turn, p);
    const before = pub().squares[0].mini, question = R.faceQuestions(before, p)[0];
    const expected = before.boards[p][targets[p]][question.trait] === question.value;
    assert.equal((await play({ ask: { trait: question.trait, value: question.value } })).ok, true);
    const next = pub(), mini = next.squares[0].mini, event = next.recent.at(-1);
    assert.equal(mini.last.answer, expected);
    assert.equal(mini.last.by, p);
    assert.deepEqual(R.faceLeft(mini, p), R.faceLeft(before, p).filter(i => (before.boards[p][i][question.trait] === question.value) === expected));
    assert.deepEqual(sec().tg, targets, 'save and reopen retains server targets');
    targetsHidden(next);
    targetsHidden(event);
    assert.equal(f.get(path + '/sides/X')?.includes('"tg"') || false, false);
    assert.equal(f.get(path + '/sides/O')?.includes('"tg"') || false, false);
  }
  // A forged question cannot smuggle in a claimed yes/no answer.
  assert.equal((await play({ ask: { trait: 0, value: 0, answer: true } })).ok, false);
  assert.deepEqual(sec().tg, targets);
  await f.lose(a, game);
  targetsHidden(JSON.parse(f.get(path + '/pub/final')));
});

test('Mystery Face publishes a correct guess as the result while keeping the other target private', async () => {
  const { f, pub, sec, play } = setup(), target = sec().tg.X;
  assert.equal((await play({ guess: target })).ok, true);
  const next = pub(), mini = next.squares[0].mini;
  assert.equal(next.squares[0].owner, 'X');
  assert.equal(mini.last.f, target);
  assert.equal(mini.last.hit, true);
  assert.equal(next.recent.at(-1).fc.f, target);
  targetsHidden(next);
  await f.lose(a, game);
  const final = JSON.parse(f.get(path + '/pub/final'));
  targetsHidden(final);
  assert.equal(final.squares[0].mini.last.f, target);
  assert.equal(final.squares[0].mini.last.hit, true);
});
