'use strict';
// A round needs two turns per player (secret throw and secret keep). The target
// here is 3–6 complete rounds, not 3–6 individual commitments.
const test = require('node:test');
const assert = require('node:assert/strict');
const { duel, line } = require('./duel.js');

test('minusone: 500 Normal squares, first mover and round count', () => {
  const r = duel('minusone', 'normal', 'normal', 500);
  console.log(line('Normal v Normal', r), 'rounds', r.each / 2, 'median', r.eachMed / 2);
  assert.equal(r.open, 0);
  assert.equal(r.draws, 0);
  assert.ok(r.first >= .45 && r.first <= .6);
  assert.ok(r.eachMed / 2 >= 3 && r.eachMed / 2 <= 6);
  assert.ok(r.each / 2 >= 3 && r.each / 2 <= 6);
});

test('minusone: no stalled squares with three hands, ties replayed or bonus scoring', () => {
  for (const settings of [{ hands: 3 }, { hands: 3, identical: 'off' }, { bonus: 'on' }, { tie: 'replay' }]) {
    const r = duel('minusone', 'hard', 'normal', 500, settings);
    console.log(line(JSON.stringify(settings), r));
    assert.equal(r.open, 0);
  }
});
