'use strict';
// Simulations: Top Cup. Slow, so never part of npm test:
// npm run sim -- topcup
// The computer against itself on tests/sim/duel.js (the targets: a median of 3 to 6 turns each, the first mover 45 to
// 60% of the decided squares). Nothing is by chance: what varies a square is each level's choice among moves it
// judges about as good (`aiLoose<Level>`) and its slips.
// December 2026, the defaults (3 sizes, 2 cups of each, moving on, 12 moves each), turns each (median); first mover:
//   Normal v Normal (3,000) 4.7 (5), the winner's 5.0; 50.0%; no draws
//   Easy v Easy (3,000) 4.5 (4.5); 54.8%            Hard v Hard (400) 4.7 (4.5); 57.3%
//   Hard first v Normal 72.9%, Normal first v Hard 33.3% (Hard takes about 70%)
//   Normal first v Easy 73.0%, Easy first v Normal 32.9% (Normal takes about 70%)
// Other settings, Normal v Normal (600, reported, not asserted): 3 cups of each 4.75 (4.5), 50%; 4 sizes 4.9 (5), 48%;
// one cup of each size 6.2 (6), 42%, 36% of squares drawn; moving off 4.1 (4), 41%, 18% drawn: both leave too few moves.
const test = require('node:test');
const assert = require('node:assert/strict');
const { duel, line } = require('./duel.js');

test('topcup: the defaults: every square ends, a median of 3 to 6 turns each, the first mover 45 to 60%, few draws', () => {
  const r = duel('topcup', 'normal', 'normal', 1500);
  console.log(line('normal v normal', r));
  assert.equal(r.open, 0); assert.ok(r.eachMed >= 3 && r.eachMed <= 6, `median ${r.eachMed}`); assert.ok(r.first >= 0.45 && r.first <= 0.6, `first mover ${(100 * r.first).toFixed(1)}%`);
});
test('topcup: the levels: Hard beats Normal and Normal beats Easy from either seat', () => {
  const hn = duel('topcup', 'hard', 'normal', 300), nh = duel('topcup', 'normal', 'hard', 300), ne = duel('topcup', 'normal', 'easy', 800), en = duel('topcup', 'easy', 'normal', 800);
  for (const [n, r] of [['hard (first) v normal', hn], ['normal (first) v hard', nh], ['normal (first) v easy', ne], ['easy (first) v normal', en]]) console.log(line(n, r));
  assert.ok(hn.first > 0.6 && ne.first > 0.6 && nh.first < 0.45 && en.first < 0.45);
});
test('topcup: the other levels and settings (reported)', () => {
  console.log(line('easy v easy', duel('topcup', 'easy', 'easy', 1000))); console.log(line('hard v hard', duel('topcup', 'hard', 'hard', 200)));
  for (const [n, t] of [['3 cups of each', { each: 3 }], ['4 sizes', { sizes: 4 }], ['1 cup of each', { each: 1 }], ['moving off', { move: 'off' }]]) console.log(line(n, duel('topcup', 'normal', 'normal', 600, t)));
});
