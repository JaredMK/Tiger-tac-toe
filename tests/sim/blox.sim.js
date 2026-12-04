'use strict';
// Simulations: Blocks. Slow, so never part of npm test:
// npm run sim -- blox
// The computer against itself on tests/sim/duel.js (the targets: a median of 3 to 6 turns each, the first mover 45 to
// 60% of the decided squares). December 2026, 500 squares at the defaults (3 clears, 3 shapes a turn of up to 5 cells,
// the board 55% full with 4 lines one shape from full):
//   Normal v Normal: 5.65 turns each (median 5.5), the winner's 5.92, first mover 55.2%
//   Easy v Easy: 5.66 (median 5.5), first mover 52.6%; Hard v Hard (200): 6.33 (median 6), 54.5%
//   Hard first v Normal: Hard 62%; Normal first v Hard: Normal 45.5% (Hard wins about 58%); Normal first v Easy: 77%
// How the defaults were chosen: a clear only ever comes from a line someone left nearly full, and a careful player
// leaves none while there is room, so the length of a square is how long the room lasts. The 35 to 45% fill first asked
// for, scattered evenly with nothing ready to clear, ran a median of 9.5 turns each; filling the board in clusters,
// more of it (55%), with bigger shapes likelier and four lines left one shape from full brings it to 5.5 with the
// first mover still under 60% (every line ready, no limit: 5 turns but 61 to 69% for the first mover).
//   fill 30%: 7.1 turns (median 7), 59%; 35%: 6.9 (7), 57%; 45%: 6.3 (6), 59%; 50%: 5.9 (6), 61%
//   2 clears: 3.4 (3.5), 53%; 4 clears: 8.0 (8), 55%; shapes of up to 4 cells: 6.5 (6.5), 57%
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const M = require('../../src/games/blox/meta.js');
const { duel, line } = require('./duel.js');

test('blox: Normal against Normal at the defaults: a median of 3 to 6 turns each, the first mover 45 to 60%', () => {
  const r = duel('blox', 'normal', 'normal', 500);
  console.log(line('normal v normal', r));
  assert.equal(r.open, 0); assert.ok(r.eachMed >= 3 && r.eachMed <= 6, `median ${r.eachMed}`); assert.ok(r.first >= 0.45 && r.first <= 0.6, `first mover ${(100 * r.first).toFixed(1)}%`);
});
test('blox: the other levels and settings (reported)', () => {
  console.log(line('easy v easy', duel('blox', 'easy', 'easy', 500)));
  console.log(line('hard v hard', duel('blox', 'hard', 'hard', 200)));
  console.log(line('hard (first) v normal', duel('blox', 'hard', 'normal', 200)));
  console.log(line('normal (first) v hard', duel('blox', 'normal', 'hard', 200)));
  console.log(line('normal (first) v easy', duel('blox', 'normal', 'easy', 300)));
  for (const fill of [30, 35, 45, 50]) console.log(line(`fill ${fill}%, normal v normal`, duel('blox', 'normal', 'normal', 300, { fill })));
  for (const clears of [2, 4]) console.log(line(`${clears} clears, normal v normal`, duel('blox', 'normal', 'normal', 300, { clears })));
  console.log(line('shapes to 4 cells, normal v normal', duel('blox', 'normal', 'normal', 300, { maxSize: 4 })));
});
test('blox: the tuned values are the defaults (meta.js TUNE)', () => {
  assert.deepEqual(Object.fromEntries(M.TUNE.map(f => [f.k, f.def])), Object.fromEntries(E.gameFields('blox').map(f => [f.k, E.tuneLive('blox')[f.k]])));
});
