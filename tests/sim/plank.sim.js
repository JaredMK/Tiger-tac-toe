'use strict';
// Simulations: Tippy Plank. Slow, so never part of npm test:
// npm run sim -- plank
// The computer against itself on tests/sim/duel.js (the targets: a median of 3 to 6 turns each, the first mover 45 to
// 60% of the decided squares). Drawn weights: Hard takes about 64% from Normal, Normal about 67% from Easy.
// December 2026, the defaults:
//   normal v normal: turns each 3.52 (median 3.5), the winner's 3.71 (median 4), first mover 54.2%, draws 0.7%
//   hard v hard: turns each 4.04 (median 4.5), the winner's 4.20 (median 4), first mover 49.9%, draws 0.8%
//   easy v easy: turns each 3.38 (median 3.5), the winner's 3.49 (median 3), first mover 50.5%, draws 0.5%
//   hard first v normal: turns each 3.65 (median 3.5), the winner's 3.89 (median 4), first mover 66.5%, draws 1.5%
//   normal first v hard: turns each 3.84 (median 4), the winner's 3.94 (median 4), first mover 38.8%, draws 0.3%
//   normal first v easy: turns each 3.42 (median 3.5), the winner's 3.68 (median 4), first mover 70.4%, draws 0.5%
//   easy first v normal: turns each 3.38 (median 3.5), the winner's 3.46 (median 3), first mover 35.4%, draws 0.5%
const test = require('node:test');
const assert = require('node:assert/strict');
const { duel, line } = require('./duel.js');

test('plank: the defaults: every square ends, a median of 3 to 6 turns each, the first mover in range', () => {
  const r = duel('plank', 'normal', 'normal', 1500);
  console.log(line('normal v normal', r));
  assert.equal(r.open, 0); assert.ok(r.eachMed >= 3 && r.eachMed <= 6, `median ${r.eachMed}`); assert.ok(r.first >= 0.45 && r.first <= 0.6, `first mover ${(100 * r.first).toFixed(1)}%`);
});
test('plank: the levels: the stronger level takes more than half from either seat', () => {
  const hn = duel('plank', 'hard', 'normal', 300), nh = duel('plank', 'normal', 'hard', 300), ne = duel('plank', 'normal', 'easy', 300), en = duel('plank', 'easy', 'normal', 300);
  for (const [n, r] of [['hard (first) v normal', hn], ['normal (first) v hard', nh], ['normal (first) v easy', ne], ['easy (first) v normal', en]]) console.log(line(n, r));
  assert.ok((hn.first + 1 - nh.first) / 2 > 0.5, 'hard over normal'); assert.ok((ne.first + 1 - en.first) / 2 > 0.6, 'normal over easy');
});
test('plank: the other levels (reported)', () => {
  console.log(line('easy v easy', duel('plank', 'easy', 'easy', 300))); console.log(line('hard v hard', duel('plank', 'hard', 'hard', 300)));
});
