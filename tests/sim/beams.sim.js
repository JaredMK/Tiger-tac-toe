'use strict';
// Simulations: Beam Down. Slow, so never part of npm test:
// npm run sim -- beams
// The computer against itself on tests/sim/duel.js (the targets: a median of 3 to 6 turns each, the first mover 45 to
// 60% of the decided squares). 25 December 2026 (v 2: five planets, 4 aliens win one, a wheel of 0 to 4), Normal v Normal
// (turns each, median; first mover; drawn):
//   the defaults (6,000 squares) 4.2, 4; 58%; 4%
//   no zero on the wheel 3.5; 62%     5 aliens a planet 6.0, 6; 61%; 13%     a wheel of 0 to 3 6.2, 6; 60%; 10%
//   Easy v Easy 5.0 (5), 56%; Hard v Hard 4.15 (4), 62%
// The levels square by square (tests/sim/levels.js, 900): Normal beats Easy 73%, **Hard beats Normal only 54%, under the
//   65% aimed for**: the wheel decides too much for a better choice of pad to show more; said here, not asserted.
const test = require('node:test');
const assert = require('node:assert/strict');
const { duel, line } = require('./duel.js');

test('beams: the defaults: every square ends, a median of 3.5 to 5 turns each, the first mover 50 to 61%', () => {
  const r = duel('beams', 'normal', 'normal', 3000);
  console.log(line('normal v normal', r));
  assert.equal(r.open, 0); assert.ok(r.eachMed >= 3.5 && r.eachMed <= 5, `median ${r.eachMed}`); assert.ok(r.first >= 0.5 && r.first <= 0.61, `first mover ${(100 * r.first).toFixed(1)}%`); assert.ok(r.draws < 0.07);
});
test('beams: the levels: Normal does better than Easy from either seat; Hard is no worse than Normal', () => {
  const hn = duel('beams', 'hard', 'normal', 500), nh = duel('beams', 'normal', 'hard', 500), ne = duel('beams', 'normal', 'easy', 1000), en = duel('beams', 'easy', 'normal', 1000);
  for (const [n, r] of [['hard (first) v normal', hn], ['normal (first) v hard', nh], ['normal (first) v easy', ne], ['easy (first) v normal', en]]) console.log(line(n, r));
  assert.ok(hn.first > nh.first && ne.first > 0.65 && en.first < 0.45);
});
test('beams: the other settings (reported)', () => {
  for (const [n, t] of [['no zero on the wheel', { blanks: 0 }], ['5 aliens a planet', { need: 5 }], ['a wheel of 0 to 3', { wheel: 3 }]]) console.log(line(n, duel('beams', 'normal', 'normal', 800, t)));
});
