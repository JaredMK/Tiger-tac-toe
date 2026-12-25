'use strict';
// Simulations: Roll Four. Slow, so never part of npm test:
// npm run sim -- rollfour
// The computer against itself on tests/sim/duel.js (the targets: a median of 3 to 6 turns each, the first mover 45 to
// 60% of the decided squares). A game of dice with a choice: Hard beats Normal only a little (about 56%); Normal beats Easy about 69%.
// December 2026, the defaults:
//   normal v normal: turns each 5.18 (median 5), the winner's 5.41 (median 5), first mover 46.5%
//   hard v hard: turns each 5.46 (median 5), the winner's 5.67 (median 5), first mover 43.8%
//   easy v easy: turns each 6.06 (median 5.5), the winner's 6.30 (median 6), first mover 49.3%
//   hard first v normal: turns each 5.15 (median 5), the winner's 5.41 (median 5), first mover 51.7%
//   normal first v hard: turns each 5.25 (median 5), the winner's 5.45 (median 5), first mover 40.0%
//   normal first v easy: turns each 5.20 (median 5), the winner's 5.55 (median 5), first mover 69.3%
//   easy first v normal: turns each 5.38 (median 5), the winner's 5.54 (median 5), first mover 32.0%
const test = require('node:test');
const assert = require('node:assert/strict');
const { duel, line } = require('./duel.js');

test('rollfour: the defaults: every square ends, a median of 3 to 6 turns each, the first mover in range', () => {
  const r = duel('rollfour', 'normal', 'normal', 1500);
  console.log(line('normal v normal', r));
  assert.equal(r.open, 0); assert.ok(r.eachMed >= 3 && r.eachMed <= 6, `median ${r.eachMed}`); assert.ok(r.first >= 0.42 && r.first <= 0.6, `first mover ${(100 * r.first).toFixed(1)}%`);
});
test('rollfour: the levels: the stronger level takes more than half from either seat', () => {
  const hn = duel('rollfour', 'hard', 'normal', 300), nh = duel('rollfour', 'normal', 'hard', 300), ne = duel('rollfour', 'normal', 'easy', 300), en = duel('rollfour', 'easy', 'normal', 300);
  for (const [n, r] of [['hard (first) v normal', hn], ['normal (first) v hard', nh], ['normal (first) v easy', ne], ['easy (first) v normal', en]]) console.log(line(n, r));
  assert.ok((hn.first + 1 - nh.first) / 2 > 0.5, 'hard over normal'); assert.ok((ne.first + 1 - en.first) / 2 > 0.6, 'normal over easy');
});
test('rollfour: the other levels (reported)', () => {
  console.log(line('easy v easy', duel('rollfour', 'easy', 'easy', 300))); console.log(line('hard v hard', duel('rollfour', 'hard', 'hard', 300)));
});
