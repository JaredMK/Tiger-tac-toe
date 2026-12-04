'use strict';
// Simulations: Fruit Merge. Slow, so never part of npm test:
// npm run sim -- fmerge
// The computer against itself on tests/sim/duel.js (the targets: a median of 3 to 6 turns each, the first mover 45 to
// 60% of the decided squares). A square is `turns` drops each, so its length is the setting's; what is measured is who
// wins: both drop into the one jar, so a fruit set down by one player can be merged by the other. December 2026:
//   the defaults (5 drops each, 3 kinds, 8 fruit to begin with, a jar 100 wide), Normal v Normal, 2,000 squares:
//     4.81 turns each (median 5), the winner's 4.62 (median 5: a square decided early ends before its last drop),
//     first mover 50.3%, draws 1.8%
//   the levels (200 to 500 squares each way): Hard first v Normal 69.8%, Normal first v Hard 25.5% (Hard takes 72% of
//     its decided squares); Normal first v Easy 65.8%, Easy first v Normal 31.0% (Normal takes 67%)
//   Easy v Easy 50.1% for the first mover (draws 1.9%); Hard v Hard 52.9% (draws 3.0%)
//   3 drops each: 54.0%; 4: 51.9%; 6: 53.0% (1,000 squares each)
//   2 kinds handed out: 53.0% (draws 3.0%); 4 kinds: 52.1% (draws 1.2%)
//   the fruit to begin with: none 41.2% (the opener's first drop has nothing to merge with, and sets the other player
//     up: why a square starts with fruit in the jar); 4: 48.9%; 8: 50.3%
//   a jar 80 wide: 49.3%; 130 wide: 49.7%
//   a drop by chance (any place along the top) scores 3.7 points on average; a drop settles in a median 1.5 s (90
//     steps), never past its cap of 7 s in 1,900 drops; the pile's top stays under half the jar's height
// So 5 drops each of the 3 smallest kinds on 8 fruit to begin with is the default: even for the first mover, a draw in
// about one square in fifty, and the levels apart (Hard, which weighs what its drop leaves the other player, over
// Normal, which takes the most points now with a looser hand, over Easy, which tries three places at random).
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const M = require('../../src/games/fmerge/meta.js');
const { duel, line } = require('./duel.js');

test('fmerge: the defaults (5 drops each, 3 kinds, 8 fruit to begin with): a median of 3 to 6 turns each, the first mover 45 to 60% of the decided squares, few draws', () => {
  const r = duel('fmerge', 'normal', 'normal', 2000);
  console.log(line('the defaults, normal v normal', r));
  assert.equal(r.open, 0); assert.ok(r.eachMed >= 3 && r.eachMed <= 6, `median ${r.eachMed}`); assert.ok(r.first >= 0.45 && r.first <= 0.6, `first mover ${(100 * r.first).toFixed(1)}%`); assert.ok(r.draws < 0.06, `draws ${(100 * r.draws).toFixed(1)}%`);
});
test('fmerge: Hard beats Normal and Normal beats Easy, moving first or second', () => {
  const hn = duel('fmerge', 'hard', 'normal', 200), nh = duel('fmerge', 'normal', 'hard', 200), ne = duel('fmerge', 'normal', 'easy', 500), en = duel('fmerge', 'easy', 'normal', 500);
  console.log(line('hard (first) v normal', hn)); console.log(line('normal (first) v hard', nh)); console.log(line('normal (first) v easy', ne)); console.log(line('easy (first) v normal', en));
  const hard = (hn.first + 1 - nh.first) / 2, normal = (ne.first + 1 - en.first) / 2;
  console.log(`  Hard takes ${(100 * hard).toFixed(1)}% of its decided squares against Normal; Normal ${(100 * normal).toFixed(1)}% against Easy`);
  assert.ok(hard > 0.58, `hard ${(100 * hard).toFixed(1)}%`); assert.ok(normal > 0.58, `normal ${(100 * normal).toFixed(1)}%`);
});
test('fmerge: the drops each, the kinds, the fruit to begin with, the jar\'s width, the levels against themselves (reported)', () => {
  for (const turns of [3, 4, 6]) console.log(line(`${turns} drops each`, duel('fmerge', 'normal', 'normal', 1000, { turns })));
  for (const kinds of [2, 4]) console.log(line(`${kinds} kinds handed out`, duel('fmerge', 'normal', 'normal', 1000, { kinds })));
  for (const start of [0, 4]) console.log(line(`${start} fruit to begin with`, duel('fmerge', 'normal', 'normal', 1000, { start })));
  for (const width of [80, 130]) console.log(line(`a jar ${width} wide`, duel('fmerge', 'normal', 'normal', 1000, { width })));
  console.log(line('easy v easy', duel('fmerge', 'easy', 'easy', 1000)));
  console.log(line('hard v hard', duel('fmerge', 'hard', 'hard', 300)));
});
test('fmerge: the tuned values are the defaults (meta.js TUNE)', () => {
  assert.deepEqual(Object.fromEntries(M.TUNE.map(f => [f.k, f.def])), Object.fromEntries(E.gameFields('fmerge').map(f => [f.k, E.tuneLive('fmerge')[f.k]])));
});
