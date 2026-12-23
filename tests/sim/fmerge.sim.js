'use strict';
// Simulations: Fruit Merge. Slow, so never part of npm test:
// npm run sim -- fmerge
// The computer against itself on tests/sim/duel.js (the targets: a median of 3 to 6 turns each, the first mover 45 to
// 60% of the decided squares). A square is a race to `goal` points in the one jar, with no limit on drops, so a player
// alone in it always gets there (Jared, December 2026: no mini-game may need the other player to play in its square;
// it was 5 drops each, most points). Both drop into the one jar, so a fruit set down by one player can be merged by the
// other. December 2026:
//   the defaults (first to 25, 3 kinds, 8 fruit to begin with, a jar 100 wide), Normal v Normal, 2,000 squares:
//     3.91 turns each (median 4), the winner's 4.19 (median 4), first mover 56.6%, never a draw
//   the levels (200 to 500 squares each way): Hard first v Normal 72.5%, Normal first v Hard 31.5% (Hard takes 70.5%
//     of the squares); Normal first v Easy 71.4%, Easy first v Normal 36.2% (Normal takes 67.6%)
//   Easy v Easy 4.42 turns, 54.2% for the first mover; Hard v Hard 4.68, 56.3%
//   first to 20: 3.07 turns (median 3), 58.2%; first to 30: 4.80 (median 4.5), 56.8% (1,000 squares each)
//   2 kinds handed out: 5.46 turns, 55.9%; 4 kinds: 2.75 (median 2.5: too short), 57.1%
//   the fruit to begin with: none 6.60 turns, 50.0%; 4: 4.88, 55.7%
//   a jar 80 wide: 3.87 turns, 55.0%; 130 wide: 4.16, 55.9%
//   alone in the square, Normal needs about 5.3 drops; no jar came over its rim (one that does is dealt afresh)
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const M = require('../../src/games/fmerge/meta.js');
const { duel, line } = require('./duel.js');

test('fmerge: the defaults (first to 25, 3 kinds, 8 fruit to begin with): a median of 3 to 6 turns each, the first mover 45 to 60%, never a draw', () => {
  const r = duel('fmerge', 'normal', 'normal', 2000);
  console.log(line('the defaults, normal v normal', r));
  assert.equal(r.open, 0); assert.ok(r.eachMed >= 3 && r.eachMed <= 6, `median ${r.eachMed}`); assert.ok(r.first >= 0.45 && r.first <= 0.6, `first mover ${(100 * r.first).toFixed(1)}%`); assert.equal(r.draws, 0);
});
test('fmerge: Hard beats Normal and Normal beats Easy, moving first or second', () => {
  const hn = duel('fmerge', 'hard', 'normal', 200), nh = duel('fmerge', 'normal', 'hard', 200), ne = duel('fmerge', 'normal', 'easy', 500), en = duel('fmerge', 'easy', 'normal', 500);
  console.log(line('hard (first) v normal', hn)); console.log(line('normal (first) v hard', nh)); console.log(line('normal (first) v easy', ne)); console.log(line('easy (first) v normal', en));
  const hard = (hn.first + 1 - nh.first) / 2, normal = (ne.first + 1 - en.first) / 2;
  console.log(`  Hard takes ${(100 * hard).toFixed(1)}% of its decided squares against Normal; Normal ${(100 * normal).toFixed(1)}% against Easy`);
  assert.ok(hard > 0.58, `hard ${(100 * hard).toFixed(1)}%`); assert.ok(normal > 0.58, `normal ${(100 * normal).toFixed(1)}%`);
});
test('fmerge: the points to win, the kinds, the fruit to begin with, the jar\'s width, the levels against themselves (reported)', () => {
  for (const goal of [20, 30]) console.log(line(`first to ${goal}`, duel('fmerge', 'normal', 'normal', 1000, { goal })));
  for (const kinds of [2, 4]) console.log(line(`${kinds} kinds handed out`, duel('fmerge', 'normal', 'normal', 1000, { kinds })));
  for (const start of [0, 4]) console.log(line(`${start} fruit to begin with`, duel('fmerge', 'normal', 'normal', 1000, { start })));
  for (const width of [80, 130]) console.log(line(`a jar ${width} wide`, duel('fmerge', 'normal', 'normal', 1000, { width })));
  console.log(line('easy v easy', duel('fmerge', 'easy', 'easy', 1000)));
  console.log(line('hard v hard', duel('fmerge', 'hard', 'hard', 300)));
});
test('fmerge: the tuned values are the defaults (meta.js TUNE)', () => {
  assert.deepEqual(Object.fromEntries(M.TUNE.map(f => [f.k, f.def])), Object.fromEntries(E.gameFields('fmerge').map(f => [f.k, E.tuneLive('fmerge')[f.k]])));
});
