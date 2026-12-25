'use strict';
// Simulations: Triple Up. Slow, so never part of npm test:
// npm run sim -- tripleup
// The computer against itself on tests/sim/duel.js (the targets: a median of 3 to 6 turns each, the first mover 45 to
// 60% of the decided squares). December 2026, 500 squares, Normal v Normal:
//   the defaults (3 taps a turn, first to 50, new tiles 1 to 7, equal turns on): 5.4 turns each (median 5), first mover 45%, ties 1.4%
//   equal turns off: 5.1 turns (median 4.5), first mover 59%
//   new tiles 1 to 6: 3.8 turns (median 4), 47% (fewer numbers: groups come easier and the chains run longer)
//   new tiles 1 to 5 with a target of 30: under one turn each, first mover 83% (why the default is 7 and 50)
//   2 taps a turn, first to 40: 6.3 turns (median 6), 46%; equal turns off 55%
// Levels, 300 squares: Hard beats Normal 71%, Normal beats Easy 70%.
const test = require('node:test');
const assert = require('node:assert/strict');
const { duel, line } = require('./duel.js');

test('tripleup: the defaults: every square ends, a median of 3 to 6 turns each, the first mover in range', () => {
  const r = duel('tripleup', 'normal', 'normal', 500);
  console.log(line('normal v normal', r));
  assert.equal(r.open, 0); assert.ok(r.eachMed >= 3 && r.eachMed <= 6, `median ${r.eachMed}`); assert.ok(r.first >= 0.42 && r.first <= 0.6, `first mover ${(100 * r.first).toFixed(1)}%`);
});
test('tripleup: the levels: the stronger level takes more than half from either seat', () => {
  const hn = duel('tripleup', 'hard', 'normal', 200), nh = duel('tripleup', 'normal', 'hard', 200), ne = duel('tripleup', 'normal', 'easy', 200), en = duel('tripleup', 'easy', 'normal', 200);
  for (const [n, r] of [['hard (first) v normal', hn], ['normal (first) v hard', nh], ['normal (first) v easy', ne], ['easy (first) v normal', en]]) console.log(line(n, r));
  assert.ok((hn.first + 1 - nh.first) / 2 > 0.6, 'hard over normal'); assert.ok((ne.first + 1 - en.first) / 2 > 0.6, 'normal over easy');
});
test('tripleup: equal turns off and other taps a turn (reported)', () => {
  console.log(line('equal turns off', duel('tripleup', 'normal', 'normal', 300, { even: 'off' })));
  console.log(line('2 taps, first to 40', duel('tripleup', 'normal', 'normal', 300, { taps: 2, target: 40 })));
  console.log(line('5 taps, first to 80', duel('tripleup', 'normal', 'normal', 300, { taps: 5, target: 80 })));
});
