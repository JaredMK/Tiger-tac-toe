'use strict';
// Simulations: Color Wars. Slow, so never part of npm test:
// npm run sim -- colorwars
// The computer against itself on tests/sim/duel.js (the targets: a median of 3 to 6 turns each, the first mover 45 to
// 60% of the decided squares). December 2026.
//
// Played only to the last circle (goal 0, the game as first asked for) a chain-reaction square runs FAR past the
// target on every field, whatever the start (500 squares, Normal v Normal, each start mirrored):
//   4x4, 1 circle of 3 each: 30.6 turns each (median 27.5), first mover 48%;   2 circles: 28.1 (25.5), 48%
//   5x5, 1 circle: 59.7 (54), 50%;   2 circles: 57.8 (48), 44%;   3 circles: 53.5 (45), 51%;   6x6, 2 circles: 94 (79), 48%
//   3x3, a corner each: median 13;   4x4 with a burst count of 3: median 8;   a field dealt full of circles: a
//   median of 8 to 10 on 4x4 but wild (a fifth of the squares won within two turns, the first mover up to 75%)
// (a dot a turn fills a field slowly, and the last circles take a long chase). So the square is also won by HOLDING
// `goal` circles once the chain has come to rest ("fill the field with your colour"), with a start of several loaded
// circles so the clash comes at once. The goal by simulation (Normal v Normal, turns each: mean (median), first mover):
//   5x5, 3 circles of 3, goal 9 (the default): 6.5 (6), 58%, no square under 3.5 turns     [1,000 squares]
//   5x5, 3 circles of 3, goal 10: 8.3 (8), 57%;   goal 11: 10.6 (10.5), 53%;   goal 8: 4.3 (4.5), 75% (too near the start)
//   5x5, 4 circles of 3, goal 10: 5.0 (5.5), 58 to 61%;   goal 11: 7.0 (7.5), 54%
//   5x5, 2 circles of 3, goal 8: 7.2 (6.75), 54%;   goal 7: 5.4 (5.5), 64%
//   4x4, 2 circles of 3, goal 7: 6.7 (6.5), 56%;   goal 6: 3.9 (4), 73%
//   6x6, 3 circles of 3, goal 11: 8.3 (8), 53%;   goal 10: 6.3 (6.5), 63%
// The default sits at the long end of the target (a median of 6); a point lower and the first three bursts nearly make
// the goal by themselves, which hands the square to the first mover. Hard v Hard (three plies): 4.8 turns each
// (median 4.5), first mover 64%: with nothing by chance a sharper race is worth more to whoever starts. Hard beats
// Normal 94% moving first and 85% moving second; Easy v Easy (40% of its taps at random): 6.9 (6.5), 56%.
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const M = require('../../src/games/colorwars/meta.js');
const { duel, line } = require('./duel.js');

test('colorwars: the defaults, Normal against Normal: a median of 3 to 6 turns each, the first mover 45 to 60%, every square ends', () => {
  const r = duel('colorwars', 'normal', 'normal', 1000);
  console.log(line('5x5, 3 circles of 3, goal 9, normal v normal', r));
  assert.equal(r.open, 0); assert.equal(r.draws, 0); assert.ok(r.eachMed >= 3 && r.eachMed <= 6, `median ${r.eachMed}`); assert.ok(r.first >= 0.45 && r.first <= 0.6, `first mover ${(100 * r.first).toFixed(1)}%`);
});
test('colorwars: the other levels, fields and goals (reported)', () => {
  console.log(line('easy v easy', duel('colorwars', 'easy', 'easy', 500)));
  console.log(line('hard v hard', duel('colorwars', 'hard', 'hard', 100)));
  console.log(line('hard (first) v normal', duel('colorwars', 'hard', 'normal', 100)));
  console.log(line('normal (first) v hard', duel('colorwars', 'normal', 'hard', 100)));
  console.log(line('goal 10', duel('colorwars', 'normal', 'normal', 500, { goal: 10 })));
  console.log(line('4 circles, goal 10', duel('colorwars', 'normal', 'normal', 500, { start: 4, goal: 10 })));
  console.log(line('4x4, 2 circles, goal 7', duel('colorwars', 'normal', 'normal', 500, { size: 4, start: 2, goal: 7 })));
  console.log(line('6x6, goal 11', duel('colorwars', 'normal', 'normal', 500, { size: 6, goal: 11 })));
  console.log(line('4x4, 2 circles, no goal (every circle)', duel('colorwars', 'normal', 'normal', 300, { size: 4, start: 2, goal: 0 })));
  console.log(line('5x5, no goal (every circle)', duel('colorwars', 'normal', 'normal', 200, { goal: 0 })));
});
test('colorwars: the tuned values are the defaults (meta.js TUNE)', () => {
  assert.deepEqual(Object.fromEntries(M.TUNE.map(f => [f.k, f.def])), Object.fromEntries(E.gameFields('colorwars').map(f => [f.k, E.tuneLive('colorwars')[f.k]])));
});
