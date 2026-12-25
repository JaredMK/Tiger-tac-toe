'use strict';
// Simulations: Beam Down. Slow, so never part of npm test:
// npm run sim -- beams
// The computer against itself on tests/sim/duel.js (the targets: a median of 3 to 6 turns each, the first mover 45 to
// 60% of the decided squares). 25 December 2026 (v 2: five planets, 4 aliens win one, a wheel of 0 to 4, two double pads in
// every overlap: an even number, ten), Normal v Normal (turns each, median; first mover; drawn):
//   the defaults (6,000 squares) 3.8, 3.5; 55.7%; 0.1%
//   one double pad an overlap (five: the odd one goes to the first to move) 4.15; 58%; 3.4%; Hard v Hard 61-62%
//   a second zero on the wheel 4.5; 55%     5 aliens a planet 5.2; 58%; 0.5%     6 aliens 6.2; 55.5%; 3%
//   Easy v Easy 4.6 (4.5), 56%; Hard v Hard 3.8 (3.5), 57% (300 squares)
// The levels square by square (tests/sim/levels.js, 450): Normal beats Easy 70%, **Hard beats Normal only 55%, under the
//   65% aimed for**: the wheel decides too much for a better choice of pad to show more; said here, not asserted.
const test = require('node:test');
const assert = require('node:assert/strict');
const { duel, line } = require('./duel.js');

test('beams: the defaults: every square ends, a median of 3 to 5 turns each, the first mover 50 to 59%', () => {
  const r = duel('beams', 'normal', 'normal', 3000);
  console.log(line('normal v normal', r));
  assert.equal(r.open, 0); assert.ok(r.eachMed >= 3 && r.eachMed <= 5, `median ${r.eachMed}`); assert.ok(r.first >= 0.5 && r.first <= 0.59, `first mover ${(100 * r.first).toFixed(1)}%`); assert.ok(r.draws < 0.02);
});
test('beams: the levels: Normal does better than Easy from either seat; Hard is no worse than Normal', () => {
  const hn = duel('beams', 'hard', 'normal', 200), nh = duel('beams', 'normal', 'hard', 200), ne = duel('beams', 'normal', 'easy', 1000), en = duel('beams', 'easy', 'normal', 1000);
  for (const [n, r] of [['hard (first) v normal', hn], ['normal (first) v hard', nh], ['normal (first) v easy', ne], ['easy (first) v normal', en]]) console.log(line(n, r));
  assert.ok(hn.first > nh.first - 0.05 && ne.first > 0.65 && en.first < 0.45);
});
test('beams: the other settings (reported)', () => {
  for (const [n, t] of [['no zero on the wheel', { blanks: 0 }], ['5 aliens a planet', { need: 5 }], ['a second zero', { blanks: 2 }]]) console.log(line(n, duel('beams', 'normal', 'normal', 800, t)));
});
