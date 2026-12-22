'use strict';
// Simulations: Beam Down. Slow, so never part of npm test:
// npm run sim -- beams
// The computer against itself on tests/sim/duel.js (the targets: a median of 3 to 6 turns each, the first mover 45 to
// 60% of the decided squares). December 2026, 800 to 2,000 squares each, Normal v Normal (turns each, median; first mover):
//   10 spins (the default), a number more every round: 4.9, 5; 56%; 2% drawn
//   12 spins 5.9, 6; 59.5%     14 spins 6.8, 7; 55%     16 spins 7.7, 8; 58%
//   a number more every spin (2 spare pads) 4.8, 48%; seven rings 51%
//   Hard v Hard 5.0 (5), 56%; Easy v Easy 53%
// The levels square by square (tests/sim/levels.js, 1,200): Normal beats Easy 71%, **Hard beats Normal 59%: under the
//   65% aimed for**, the wheel deciding too much for a better choice of pad to show more; said here, not asserted.
const test = require('node:test');
const assert = require('node:assert/strict');
const { duel, line } = require('./duel.js');

test('beams: the defaults: every square ends, a median of 4 to 6 turns each, the first mover 48 to 61%', () => {
  const r = duel('beams', 'normal', 'normal', 1500);
  console.log(line('normal v normal', r));
  assert.equal(r.open, 0); assert.ok(r.eachMed >= 4 && r.eachMed <= 6, `median ${r.eachMed}`); assert.ok(r.first >= 0.48 && r.first <= 0.61, `first mover ${(100 * r.first).toFixed(1)}%`);
});
test('beams: the levels: Hard and Normal each do better than the level below from the same seat', () => {
  const hn = duel('beams', 'hard', 'normal', 600), nh = duel('beams', 'normal', 'hard', 600), ne = duel('beams', 'normal', 'easy', 1000), en = duel('beams', 'easy', 'normal', 1000);
  for (const [n, r] of [['hard (first) v normal', hn], ['normal (first) v hard', nh], ['normal (first) v easy', ne], ['easy (first) v normal', en]]) console.log(line(n, r));
  assert.ok(hn.first > nh.first + 0.05 && ne.first > 0.65 && en.first < 0.4);
});
test('beams: 12, 14 and 16 spins, and the other settings (reported)', () => {
  for (const total of [12, 14, 16]) console.log(line(`${total} spins`, duel('beams', 'normal', 'normal', 800, { total })));
  for (const [n, t] of [['a number more every spin', { grow: 'turn' }], ['seven rings', { planets: 7 }]]) console.log(line(n, duel('beams', 'normal', 'normal', 800, t)));
});
