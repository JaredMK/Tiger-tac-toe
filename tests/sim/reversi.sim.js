'use strict';
// Simulations: Reversi. Slow, so never part of npm test:
// npm run sim -- reversi
// The computer against itself on tests/sim/duel.js (the targets: a median of 3 to 6 turns each, the first mover 45 to
// 60% of the decided squares). November 2026, 2,000 squares:
//   4x4, Normal v Normal (greedy: the most flips): 5.4 turns each (median 5.5), first mover 46% of the decided, draws 8%
//   4x4, Easy v Easy: 5.4 turns (median 5.5), first mover 43%, draws 9%
//   4x4, Hard v Hard (the board played out to its end): the SECOND player wins every square (4x4 is solved that way)
//   6x6, Normal v Normal: 15.6 turns each (median 16): far past the target, which is why 4x4 is the default
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const M = require('../../src/games/reversi/meta.js');
const { duel, line } = require('./duel.js');

test('reversi: 4x4, Normal against Normal: a median of 3 to 6 turns each, the first mover 40 to 60%', () => {
  const r = duel('reversi', 'normal', 'normal', 2000);
  console.log(line('4x4, normal v normal', r));
  assert.equal(r.open, 0); assert.ok(r.eachMed >= 3 && r.eachMed <= 6, `median ${r.eachMed}`); assert.ok(r.first >= 0.4 && r.first <= 0.6, `first mover ${(100 * r.first).toFixed(1)}%`);
});
test('reversi: the other levels and the 6x6 board (reported)', () => {
  console.log(line('4x4, easy v easy', duel('reversi', 'easy', 'easy', 2000)));
  console.log(line('4x4, hard v hard', duel('reversi', 'hard', 'hard', 200)));
  console.log(line('4x4, hard (first) v normal', duel('reversi', 'hard', 'normal', 300)));
  console.log(line('4x4, normal (first) v hard', duel('reversi', 'normal', 'hard', 300)));
  console.log(line('6x6, normal v normal', duel('reversi', 'normal', 'normal', 600, { size: 6 })));
});
test('reversi: the tuned values are the defaults (meta.js TUNE)', () => {
  assert.deepEqual(Object.fromEntries(M.TUNE.map(f => [f.k, f.def])), Object.fromEntries(E.gameFields('reversi').map(f => [f.k, E.tuneLive('reversi')[f.k]])));
});
