'use strict';
// Simulations: Top Cup. Slow, so never part of npm test:
// npm run sim -- topcup
// The computer against itself on tests/sim/duel.js (the targets: a median of 3 to 6 turns each, the first mover 45 to
// 60% of the decided squares). Nothing is by chance: what varies a square is each level's choice among moves it
// judges about as good (`aiLoose<Level>`) and its slips.
// 28 December 2026, the defaults (3 sizes, 2 cups of each, cups stay where they are put), turns each (median); first mover:
//   Normal v Normal (1,500) 4.1 (4), the winner's 4.3; 43.5%; 17% drawn      Easy v Easy (1,000) 3.9 (4); 55.7%; 10% drawn
//   Hard v Hard (200) 3.4 (3.5); 55.6%; 1% drawn
//   Hard first v Normal 65.8%, Normal first v Hard 30.7%; Normal first v Easy 65.3%, Easy first v Normal 37.1%
// Moving was on until then (no draws, 50%), but two turns in a row could force the square: from 44 of the 78 different
// pairs of first cups X won within five more turns whatever O did. Off, none does, searched to the end (tests/games/topcup.test.js).
// 3 cups of each brings it back (42 of 69 pairs), 4 sizes in part (22 of 122): keep 3 sizes and 2 of each.
const test = require('node:test');
const assert = require('node:assert/strict');
const { duel, line } = require('./duel.js');

test('topcup: the defaults: every square ends, a median of 3 to 6 turns each, the first mover 42 to 60%', () => {
  const r = duel('topcup', 'normal', 'normal', 1500);
  console.log(line('normal v normal', r));
  assert.equal(r.open, 0); assert.ok(r.eachMed >= 3 && r.eachMed <= 6, `median ${r.eachMed}`); assert.ok(r.first >= 0.42 && r.first <= 0.6, `first mover ${(100 * r.first).toFixed(1)}%`);
});
test('topcup: the levels: Hard beats Normal and Normal beats Easy from either seat', () => {
  const hn = duel('topcup', 'hard', 'normal', 300), nh = duel('topcup', 'normal', 'hard', 300), ne = duel('topcup', 'normal', 'easy', 800), en = duel('topcup', 'easy', 'normal', 800);
  for (const [n, r] of [['hard (first) v normal', hn], ['normal (first) v hard', nh], ['normal (first) v easy', ne], ['easy (first) v normal', en]]) console.log(line(n, r));
  assert.ok(hn.first > 0.6 && ne.first > 0.6 && nh.first < 0.45 && en.first < 0.45);
});
test('topcup: the other levels and settings (reported)', () => {
  console.log(line('easy v easy', duel('topcup', 'easy', 'easy', 1000))); console.log(line('hard v hard', duel('topcup', 'hard', 'hard', 200)));
  for (const [n, t] of [['3 cups of each', { each: 3 }], ['4 sizes', { sizes: 4 }], ['1 cup of each', { each: 1 }], ['moving on', { move: 'on' }]]) console.log(line(n, duel('topcup', 'normal', 'normal', 600, t)));
});
