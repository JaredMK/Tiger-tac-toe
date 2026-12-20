'use strict';
// A computer round keeps the human's throw and keep together on one turn.
const test = require('node:test');
const assert = require('node:assert/strict');
const { duel, line } = require('./duel.js');

test('minusone: 500 Normal squares, first mover and round count', () => {
  const r = duel('minusone', 'normal', 'normal', 500);
  console.log(line('Normal v Normal', r), 'rounds', r.each, 'median', r.eachMed);
  assert.equal(r.open, 0);
  assert.equal(r.draws, 0);
  assert.ok(r.first >= .45 && r.first <= .6);
  assert.ok(r.eachMed >= 3 && r.eachMed <= 7);
  assert.ok(r.each >= 3 && r.each <= 7);
});

test('minusone: no stalled squares with three hands, ties replayed or bonus scoring', () => {
  for (const settings of [{ hands: 3 }, { hands: 3, identical: 'off' }, { bonus: 'on' }, { tie: 'replay' }]) {
    const r = duel('minusone', 'hard', 'normal', 500, settings);
    console.log(line(JSON.stringify(settings), r));
    assert.equal(r.open, 0);
  }
});
