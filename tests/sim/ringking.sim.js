'use strict';
// Simulations: King of the Ring. Slow, so never part of npm test:
// npm run sim -- ringking
// The computer against itself on tests/sim/duel.js (the targets: a median of 3 to 6 turns each, the first mover 45 to
// 60% of the decided squares). Hard takes about 74% from Normal, Normal about 70% from Easy. The hand errors are an estimate of a finger, not measured.
// December 2026, the defaults:
//   normal v normal: turns each 4.88 (median 4.5), the winner's 5.13 (median 5), first mover 52.5%, draws 0.3%
//   hard v hard: turns each 4.94 (median 4.5), the winner's 5.18 (median 5), first mover 48.7%, draws 0.5%
//   easy v easy: turns each 4.57 (median 4), the winner's 4.79 (median 4), first mover 53.5%, draws 1.0%
//   hard first v normal: turns each 4.77 (median 4.5), the winner's 5.16 (median 5), first mover 77.2%, draws 1.5%
//   normal first v hard: turns each 4.54 (median 4), the winner's 4.67 (median 4), first mover 29.1%, draws 0.5%
//   normal first v easy: turns each 4.05 (median 3.5), the winner's 4.37 (median 4), first mover 69.5%
//   easy first v normal: turns each 4.61 (median 4), the winner's 4.71 (median 4), first mover 28.5%
const test = require('node:test');
const assert = require('node:assert/strict');
const { duel, line } = require('./duel.js');

test('ringking: the defaults: every square ends, a median of 3 to 6 turns each, the first mover in range', () => {
  const r = duel('ringking', 'normal', 'normal', 400);
  console.log(line('normal v normal', r));
  assert.equal(r.open, 0); assert.ok(r.eachMed >= 3 && r.eachMed <= 6, `median ${r.eachMed}`); assert.ok(r.first >= 0.42 && r.first <= 0.62, `first mover ${(100 * r.first).toFixed(1)}%`);
});
test('ringking: the levels: the stronger level takes more than half from either seat', () => {
  const hn = duel('ringking', 'hard', 'normal', 150), nh = duel('ringking', 'normal', 'hard', 150), ne = duel('ringking', 'normal', 'easy', 150), en = duel('ringking', 'easy', 'normal', 150);
  for (const [n, r] of [['hard (first) v normal', hn], ['normal (first) v hard', nh], ['normal (first) v easy', ne], ['easy (first) v normal', en]]) console.log(line(n, r));
  assert.ok((hn.first + 1 - nh.first) / 2 > 0.5, 'hard over normal'); assert.ok((ne.first + 1 - en.first) / 2 > 0.58, 'normal over easy');
});
test('ringking: the other levels (reported)', () => {
  console.log(line('easy v easy', duel('ringking', 'easy', 'easy', 150))); console.log(line('hard v hard', duel('ringking', 'hard', 'hard', 150)));
});
