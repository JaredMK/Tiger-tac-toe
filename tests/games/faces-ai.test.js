'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const R = require('../../src/games/faces/rules.js');
const A = require('../../src/games/faces/ai.js');

test('faces: every computer level narrows its own public board and finishes with an explicit guess', () => {
  for (const level of ['easy', 'normal', 'hard']) for (let seed = 0; seed < 12; seed++) for (const side of ['X', 'O']) {
    const rng = E.makeRng(`questions-${level}-${side}-${seed}`), m = E.newMini('faces', rng);
    assert.equal(m.v, 2);
    let won = false;
    for (let turn = 0; turn < 20 && !won; turn++) {
      const before = R.faceLeft(m, side), pm = E.publicMini(m, side);
      assert.equal(pm.tg, undefined);
      const choice = E.localBest(pm, side, rng, {}, { level });
      assert.ok(choice.move, `${level} has a move`);
      if (choice.move.ask) {
        const q = R.faceQuestions(pm, side).find(q => q.trait === choice.move.ask.trait && q.value === choice.move.ask.value);
        assert.ok(q && q.yes > 0 && q.yes < q.count, 'a question can eliminate a candidate on either answer');
      } else {
        assert.ok(before.includes(choice.move.guess), 'a guess remains possible');
      }
      const target = m.tg[side];
      const result = E.applyMove(m, side, choice.move, rng);
      assert.ok(result.ok, `${level} submitted a legal move`);
      won = result.outcome === 'win';
      if (won) assert.equal(choice.move.guess, target, 'a question alone never claims the square');
      else assert.ok(R.faceLeft(m, side).length < before.length, 'consecutive turns always make progress');
    }
    assert.ok(won, `${level} finishes without the other player acting`);
  }
});

test('faces: changing the hidden person cannot change the computer decision', () => {
  const m = E.newMini('faces', E.makeRng('public-choice'));
  for (const side of ['X', 'O']) for (const level of ['easy', 'normal', 'hard']) {
    const other = structuredClone(m);
    other.tg[side] = (other.tg[side] + 1) % R.faceBoard(other, side).length;
    assert.deepEqual(E.publicMini(m, side), E.publicMini(other, side));
    assert.deepEqual(A.best(E.publicMini(m, side), side, E.makeRng('same'), {}, { level }),
      A.best(E.publicMini(other, side), side, E.makeRng('same'), {}, { level }));
  }
});

test('faces: Hard chooses a balanced question and estimates immediate wins only for guesses', () => {
  const m = E.newMini('faces', E.makeRng('partition'));
  const pm = E.publicMini(m, 'X'), rng = E.makeRng('question');
  const choice = A.best(pm, 'X', rng, {}, { level: 'hard' });
  assert.equal(choice.q, 0);
  const cost = q => (q.yes ** 2 + (q.count - q.yes) ** 2) / q.count;
  const qs = R.faceQuestions(pm, 'X'), q = qs.find(q => q.trait === choice.move.ask.trait && q.value === choice.move.ask.value);
  assert.equal(cost(q), Math.min(...qs.map(cost)));
  while (R.faceLeft(m, 'X').length > 1) {
    const q = R.faceQuestions(m, 'X')[0];
    assert.ok(q);
    assert.ok(E.applyMove(m, 'X', { ask: { trait: q.trait, value: q.value } }, rng).ok);
  }
  const known = E.publicMini(m, 'X');
  assert.equal(A.needs(known, 'X'), 1);
  for (const level of ['easy', 'normal', 'hard']) {
    const next = A.best(known, 'X', rng, {}, { level });
    assert.deepEqual(next, { move: { guess: m.tg.X }, q: 1 });
    assert.deepEqual(A.worse(known, 'X', rng), next.move, 'a known person is never forgotten by a slip');
  }
});

test('faces: older clue-based squares keep integer computer guesses', () => {
  const rng = E.makeRng('legacy-ai'), m = R.createLegacy('faces', rng);
  const pm = E.publicMini(m, 'X'), choice = A.best(pm, 'X', rng, {}, { level: 'hard' });
  assert.ok(Number.isInteger(choice.move));
  assert.ok(R.faceLeft(pm, 'X').includes(choice.move));
  assert.ok(E.applyMove(m, 'X', choice.move, rng).ok);
});
