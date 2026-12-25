'use strict';
// Simulations: Water Works. Slow, so never part of npm test:
// npm run sim -- pipes
// The computer against itself on tests/sim/duel.js (the targets: a median of 3 to 6 turns each, the first mover 45 to
// 60% of the decided squares). A drawn pipe a turn: Hard takes about 65% from Normal, Normal about 71% from Easy.
// December 2026, the defaults:
//   normal v normal: turns each 4.62 (median 4.5), the winner's 4.91 (median 5), first mover 57.8%
//   hard v hard: turns each 4.69 (median 4.5), the winner's 5.00 (median 5), first mover 61.3%
//   easy v easy: turns each 4.56 (median 4.5), the winner's 4.84 (median 5), first mover 55.0%
//   hard first v normal: turns each 4.62 (median 4.5), the winner's 4.97 (median 5), first mover 69.7%
//   normal first v hard: turns each 4.78 (median 4.5), the winner's 4.97 (median 5), first mover 39.0%
//   normal first v easy: turns each 4.43 (median 4.5), the winner's 4.81 (median 5), first mover 75.7%
//   easy first v normal: turns each 4.44 (median 4.5), the winner's 4.61 (median 5), first mover 34.0%
const test = require('node:test');
const assert = require('node:assert/strict');
const { duel, line } = require('./duel.js');

test('pipes: the defaults: every square ends, a median of 3 to 6 turns each, the first mover in range', () => {
  const r = duel('pipes', 'normal', 'normal', 800);
  console.log(line('normal v normal', r));
  assert.equal(r.open, 0); assert.ok(r.eachMed >= 3 && r.eachMed <= 6, `median ${r.eachMed}`); assert.ok(r.first >= 0.45 && r.first <= 0.62, `first mover ${(100 * r.first).toFixed(1)}%`);
});
test('pipes: the levels: the stronger level takes more than half from either seat', () => {
  const hn = duel('pipes', 'hard', 'normal', 300), nh = duel('pipes', 'normal', 'hard', 300), ne = duel('pipes', 'normal', 'easy', 300), en = duel('pipes', 'easy', 'normal', 300);
  for (const [n, r] of [['hard (first) v normal', hn], ['normal (first) v hard', nh], ['normal (first) v easy', ne], ['easy (first) v normal', en]]) console.log(line(n, r));
  assert.ok((hn.first + 1 - nh.first) / 2 > 0.5, 'hard over normal'); assert.ok((ne.first + 1 - en.first) / 2 > 0.62, 'normal over easy');
});
test('pipes: the other levels (reported)', () => {
  console.log(line('easy v easy', duel('pipes', 'easy', 'easy', 300))); console.log(line('hard v hard', duel('pipes', 'hard', 'hard', 300)));
});
