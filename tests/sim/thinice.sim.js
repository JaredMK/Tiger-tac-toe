'use strict';
// Simulations: Thin Ice. Slow, so never part of npm test:
// npm run sim -- thinice
// The computer against itself on tests/sim/duel.js (the targets: a median of 3 to 6 turns each, the first mover 45 to
// 60% of the decided squares). Nothing by chance. Hard takes about 67% from Normal, Normal about 62% from Easy. Hard v Hard gives the first mover about 70%: tempo decides between two good players.
// December 2026, the defaults:
//   normal v normal: turns each 5.04 (median 5), the winner's 5.32 (median 5), first mover 56.8%
//   hard v hard: turns each 3.82 (median 4), the winner's 4.15 (median 4), first mover 69.7%
//   easy v easy: turns each 4.87 (median 5), the winner's 5.10 (median 5), first mover 51.7%
//   hard first v normal: turns each 4.12 (median 4.5), the winner's 4.49 (median 5), first mover 76.3%
//   normal first v hard: turns each 4.50 (median 4.5), the winner's 4.69 (median 5), first mover 41.3%
//   normal first v easy: turns each 4.81 (median 5), the winner's 5.10 (median 5), first mover 63.0%
//   easy first v normal: turns each 4.90 (median 5), the winner's 5.07 (median 5), first mover 38.0%
const test = require('node:test');
const assert = require('node:assert/strict');
const { duel, line } = require('./duel.js');

test('thinice: the defaults: every square ends, a median of 3 to 6 turns each, the first mover in range', () => {
  const r = duel('thinice', 'normal', 'normal', 800);
  console.log(line('normal v normal', r));
  assert.equal(r.open, 0); assert.ok(r.eachMed >= 3 && r.eachMed <= 6, `median ${r.eachMed}`); assert.ok(r.first >= 0.45 && r.first <= 0.62, `first mover ${(100 * r.first).toFixed(1)}%`);
});
test('thinice: the levels: the stronger level takes more than half from either seat', () => {
  const hn = duel('thinice', 'hard', 'normal', 300), nh = duel('thinice', 'normal', 'hard', 300), ne = duel('thinice', 'normal', 'easy', 300), en = duel('thinice', 'easy', 'normal', 300);
  for (const [n, r] of [['hard (first) v normal', hn], ['normal (first) v hard', nh], ['normal (first) v easy', ne], ['easy (first) v normal', en]]) console.log(line(n, r));
  assert.ok((hn.first + 1 - nh.first) / 2 > 0.5, 'hard over normal'); assert.ok((ne.first + 1 - en.first) / 2 > 0.55, 'normal over easy');
});
test('thinice: the other levels (reported)', () => {
  console.log(line('easy v easy', duel('thinice', 'easy', 'easy', 300))); console.log(line('hard v hard', duel('thinice', 'hard', 'hard', 300)));
});
