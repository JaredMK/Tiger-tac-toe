'use strict';
// Simulations: History Line (id timeline). Slow, so never part of npm test:
// npm run sim -- timeline
// The computer against itself on tests/sim/duel.js (the targets: a median of 3 to 6 turns each, the first mover 45 to
// 60%). The computer stands in for a player by how far out its memory of a year is (a spread, in years).
// IT DOES NOT MEET THE FIRST-MOVER TARGET AT THE HAND ASKED FOR, and this simulation says so instead of asserting it:
// a hand of 5 is at least 5 turns, and a race of one event a turn favours whoever goes first the more the surer the
// players are. November 2026, 1,500 squares:
//   hand 5 (the default), Normal v Normal (about 78% right): 6.4 turns each (median 6), first mover 63%
//   hand 5, Hard v Hard (nearly always right): 5.0 turns (median 4.5), 74% · Easy v Easy (about half right): 9.9 turns (median 9), 59%
//   hand 4: 4.6 turns (median 4.5), 66% · hand 3: 3.1 turns (median 2.5), 72%
// December 2026, the bank of 908 events drawn by era (rules.js ERA), 1,500 squares: hand 5 Normal 6.4 turns (median 6), 63%;
//   Hard 5.0, 70%; Easy 9.8, 59%; Hard beats Normal 78%, Normal Easy 77%: as before.
// Suggested, not applied: keep the hand at 5 and give the second player their turn to answer (both out: a draw); or
// accept it as a knowledge game where going first matters.
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const M = require('../../src/games/timeline/meta.js');
const { duel, line } = require('./duel.js');

test('history line: hand 5, Normal against Normal: it ends, a median of 5 to 7 turns each (reported against the 3 to 6 target; the first mover over 60%)', () => {
  const r = duel('timeline', 'normal', 'normal', 1500);
  console.log(line('hand 5 (the default), normal v normal', r));
  assert.equal(r.open, 0); assert.ok(r.eachMed >= 5 && r.eachMed <= 7, `median ${r.eachMed}`); assert.ok(r.first > 0.5 && r.first < 0.7, `first mover ${(100 * r.first).toFixed(1)}%`);
});
test('history line: other hands and levels (reported)', () => {
  console.log(line('hand 5, hard v hard', duel('timeline', 'hard', 'hard', 1500)));
  console.log(line('hand 5, easy v easy', duel('timeline', 'easy', 'easy', 1500)));
  console.log(line('hand 4, normal v normal', duel('timeline', 'normal', 'normal', 1500, { hand: 4 })));
  console.log(line('hand 3, normal v normal', duel('timeline', 'normal', 'normal', 1500, { hand: 3 })));
  const share = (a, b) => { const x = duel('timeline', a, b, 1000, null, { seed: 'a' }), y = duel('timeline', b, a, 1000, null, { seed: 'b' }); return (x.first + (1 - y.first)) / 2; };
  console.log(`  hard beats normal ${(100 * share('hard', 'normal')).toFixed(1)}%; normal beats easy ${(100 * share('normal', 'easy')).toFixed(1)}%`);
});
test('history line: the tuned values are the defaults (meta.js TUNE)', () => {
  assert.deepEqual(Object.fromEntries(M.TUNE.map(f => [f.k, f.def])), Object.fromEntries(E.gameFields('timeline').map(f => [f.k, E.tuneLive('timeline')[f.k]])));
});
