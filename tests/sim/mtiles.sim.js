'use strict';
// Simulations: Merge Tiles. Slow, so never part of npm test:
// npm run sim -- mtiles
// The computer against itself on tests/sim/duel.js (the targets: a median of 3 to 6 turns each, the first mover 45 to
// 60% of the decided squares). December 2026, 2,000 squares where not said:
//   shared 4x4, 3 start tiles, 20 points (the defaults), Normal v Normal: 4.9 turns each (median 5), first mover 56.2%
//   Easy v Easy: 4.1 (median 4), 54.6%; Hard v Hard (300): 4.65 (median 4.5), 58.0%
//   Hard first v Normal (300): Hard 68.7%; Normal first v Hard: Normal 48.7%; Normal first v Easy (1,000): 92.6%
//   24 points: 5.9 turns (median 6), 57.4%; 3x3 (1,000): 4.6, 55.4%; 5x5 with 6 start tiles (500): 3.75, 63.4%
//   a board each (race, equal swipes), 20 points: 4.0 turns each, first mover 50.2%, draws 29.1%; 28 points: 5.4, 50.6%, draws 17.4%
// What the tuning found: on the shared board a start with many tiles gives every swipe about the same points, and the
// first to move then wins 63 to 72% (8 start tiles: 67% at 40 points, 71% at 32); a sparse start (3 tiles) leaves
// swipes that score nothing, and the first mover comes down under 60%. New tiles that are always a 2 make every merge
// a 4 early on and the race even-paced again (71%): the 20% of 4s matters. A board each (race) is a pure race of
// equal-sized turns (the first mover 66 to 70% at any target), so it is played in equal swipes (rules.js): 50%, with
// draws (28% at 20 points, 17% at 28): shared is the default, for the play on one board and no draws.
// Swipes per turn (25 December 2026; shared, 1,500 squares and more): 2 at 48 points 3.8 turns each (median 4), first mover 57%;
// 3 at 80 points 3.3 (3.5), 62%, over the target. A board each: 2 at 56 points 4.8, 52%; 3 at 80 points 4.8, 56%.
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const M = require('../../src/games/mtiles/meta.js');
const { duel, line } = require('./duel.js');

test('mtiles: the defaults (shared, 4x4, 3 start tiles, 20 points), Normal against Normal: a median of 3 to 6 turns each, the first mover 45 to 60%', () => {
  const r = duel('mtiles', 'normal', 'normal', 2000);
  console.log(line('shared 4x4, 20 points, normal v normal', r));
  assert.equal(r.open, 0); assert.ok(r.eachMed >= 3 && r.eachMed <= 6, `median ${r.eachMed}`); assert.ok(r.first >= 0.45 && r.first <= 0.6, `first mover ${(100 * r.first).toFixed(1)}%`);
});
test('mtiles: a board each (race), Normal against Normal: equal swipes keep the first mover near 50%', () => {
  const r = duel('mtiles', 'normal', 'normal', 2000, { boards: 'race' });
  console.log(line('race 4x4, 20 points, normal v normal', r));
  console.log(line('race 4x4, 28 points, normal v normal', duel('mtiles', 'normal', 'normal', 2000, { boards: 'race', target: 28 })));
  assert.equal(r.open, 0); assert.ok(r.eachMed >= 3 && r.eachMed <= 6, `median ${r.eachMed}`); assert.ok(r.first >= 0.45 && r.first <= 0.55, `first mover ${(100 * r.first).toFixed(1)}%`);
});
test('mtiles: the other levels, sizes and settings (reported)', () => {
  console.log(line('easy v easy', duel('mtiles', 'easy', 'easy', 2000)));
  console.log(line('hard v hard', duel('mtiles', 'hard', 'hard', 300)));
  console.log(line('hard (first) v normal', duel('mtiles', 'hard', 'normal', 300)));
  console.log(line('normal (first) v hard', duel('mtiles', 'normal', 'hard', 300)));
  console.log(line('normal (first) v easy', duel('mtiles', 'normal', 'easy', 1000)));
  console.log(line('2 swipes per turn, 48 points', duel('mtiles', 'normal', 'normal', 1000, { moves: 2, target: 48 })));
  console.log(line('3 swipes per turn, 80 points', duel('mtiles', 'normal', 'normal', 1000, { moves: 3, target: 80 })));
  console.log(line('24 points', duel('mtiles', 'normal', 'normal', 2000, { target: 24 })));
  console.log(line('8 start tiles, 40 points', duel('mtiles', 'normal', 'normal', 1000, { start: 8, target: 40 })));
  console.log(line('new tiles always a 2', duel('mtiles', 'normal', 'normal', 1000, { fourPct: 0 })));
  console.log(line('3x3', duel('mtiles', 'normal', 'normal', 1000, { size: 3 })));
  console.log(line('5x5, 6 start tiles', duel('mtiles', 'normal', 'normal', 500, { size: 5, start: 6 })));
});
test('mtiles: the tuned values are the defaults (meta.js TUNE)', () => {
  assert.deepEqual(Object.fromEntries(M.TUNE.map(f => [f.k, f.def])), Object.fromEntries(E.gameFields('mtiles').map(f => [f.k, E.tuneLive('mtiles')[f.k]])));
});
