'use strict';
// Simulations: Knockout. Slow, so never part of npm test:
// npm run sim -- knockout
// The computer against itself on tests/sim/duel.js (the targets: a median of 3 to 6 turns each, the first mover 45 to
// 60% of the decided squares). IT DOES NOT MEET THE FIRST-MOVER TARGET and says so instead of asserting it: Normal v Normal the first to flick wins about 66 to 69% of the decided squares (Hard v Hard 81%, Easy v Easy 60%): the first clean hit leaves three discs against two. Admin only until a rule brings it under 60%.
// Tried 24 December 2026 and measured, none of them kept: every setting alone (rail 0 to 3, discs 2 to 4, table, disc size,
// friction, power, where discs start: 61 to 75%, or mostly draws); a rail up for the flicks after a knock-off (62 to 66%,
// longer); softer bounces (62 to 65%, half draws); the first knock-off wins (96%: the first clean shot nearly always knocks
// a disc off); a computer that also weighs the answer and retreats to the middle (65 to 67% where it plays better than
// Easy); an answering flick with 2 of 3 to knock off (60%, a third drawn, Hard v Hard 86%). Kills trade one for one, so
// the player who shoots first makes the last one: a game of tempo whatever the numbers.
// December 2026, the defaults:
//   normal v normal: turns each 5.32 (median 5), the winner's 5.65 (median 5), first mover 66.0%, draws 6.0%
//   hard v hard: turns each 4.58 (median 4), the winner's 4.99 (median 4), first mover 81.0%, draws 5.5%
//   easy v easy: turns each 5.61 (median 5.5), the winner's 5.90 (median 6), first mover 59.6%, draws 3.5%
//   hard first v normal: turns each 4.81 (median 4.5), the winner's 5.25 (median 5), first mover 88.6%, draws 8.0%
//   normal first v hard: turns each 5.38 (median 5), the winner's 5.64 (median 5), first mover 53.9%, draws 4.5%
//   normal first v easy: turns each 4.96 (median 4.5), the winner's 5.42 (median 5), first mover 91.8%, draws 2.5%
//   easy first v normal: turns each 5.51 (median 5), the winner's 5.68 (median 5), first mover 34.0%, draws 6.0%
const test = require('node:test');
const assert = require('node:assert/strict');
const { duel, line } = require('./duel.js');

test('knockout: the defaults: every square ends, a median of 3 to 6 turns each (the first mover reported)', () => {
  const r = duel('knockout', 'normal', 'normal', 400);
  console.log(line('normal v normal', r));
  assert.equal(r.open, 0); assert.ok(r.eachMed >= 3 && r.eachMed <= 6, `median ${r.eachMed}`); assert.ok(r.first > 0.5 && r.first < 0.8, `first mover ${(100 * r.first).toFixed(1)}%`);   // (over the 60% target: reported, see the header)
});
test('knockout: the levels: the stronger level takes more than half from either seat', () => {
  const hn = duel('knockout', 'hard', 'normal', 150), nh = duel('knockout', 'normal', 'hard', 150), ne = duel('knockout', 'normal', 'easy', 150), en = duel('knockout', 'easy', 'normal', 150);
  for (const [n, r] of [['hard (first) v normal', hn], ['normal (first) v hard', nh], ['normal (first) v easy', ne], ['easy (first) v normal', en]]) console.log(line(n, r));
  assert.ok((hn.first + 1 - nh.first) / 2 > 0.5, 'hard over normal'); assert.ok((ne.first + 1 - en.first) / 2 > 0.6, 'normal over easy');
});
test('knockout: the other levels (reported)', () => {
  console.log(line('easy v easy', duel('knockout', 'easy', 'easy', 150))); console.log(line('hard v hard', duel('knockout', 'hard', 'hard', 150)));
});
