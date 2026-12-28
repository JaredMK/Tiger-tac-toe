'use strict';
// Simulations: Gumball Guess. Slow, so never part of npm test:
// npm run sim -- gumball
// 28 December 2026: a right guess scores by how many of its color are left, first to `points` 7. The most common color
// is also worth the most, so guessing it is always best and only the top color's points set the length: 4 colors, 20
// gumballs to 5-8 as the old goal 2 below, to 9-12 as goal 3; 3 colors, 12 gumballs (the owner's saved settings) to 7-9
// as goal 3 (3.98 turns, first mover 58.5%).
// The computer against itself on tests/sim/duel.js (the targets: a median of 3 to 6 turns each, the first mover 45 to
// 60% of the decided squares). Normal and Hard play the same (the color there is most of: the best guess there is);
// Easy guesses any color left 60% of the time. December 2026, 4,000 squares each:
//   goal 2, 4 colors, 20 gumballs (the defaults, the owner's "first to 2"): 3.07 turns each (median 3), the winner's
//     3.35 (median 3), first mover 56.5%
//   goal 2: 3 colors: 12 gumballs 2.45 turns (median 2.5), 59.8%; 20: 2.53 (median 2.5), 58.7% (the top color is
//     half the machine: too short); 4 colors, 12 gumballs: 2.88 (median 3), 56.5%; 5 colors: 12: 3.30 (median 3.5),
//     54.5%; 20: 3.55 (median 3.5), 56.2%
//   goal 3: 3 colors: 12: 3.98 (median 4), 58.5%; 20: 4.19 (median 4), 56.9%; 4 colors: 12: 4.54 (median 4.5),
//     53.0%; 20: 4.99 (median 5), 54.4%; 5 colors: 12: 5.12 (median 5.5), 47.8%; 20: 5.73 (median 5.5), 55.4%
//   go again on success on (defaults otherwise): 2.08 turns each (median 2), 56.3%: under the target's 3, so off
//   Easy v Easy: 4.00 turns (median 3.5), 54.2%; Normal first v Easy: Normal 67.3%; Easy first v Normal: Easy 43.1%
// So the owner's rule (first to 2, about 20 gumballs) meets both targets with 4 colors and is the default as asked;
// 3 right guesses with 4 colors is the longer game (5 turns each) if a square should last.
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const M = require('../../src/games/gumball/meta.js');
const { duel, line } = require('./duel.js');

test('gumball: the defaults (20 gumballs, 4 colors, first to 7 points): a median of 3 to 6 turns each, the first mover 45 to 60% of the decided squares', () => {
  const r = duel('gumball', 'normal', 'normal', 4000);
  console.log(line('to 7, 4 colors, 20 gumballs', r));
  assert.equal(r.open, 0); assert.equal(r.draws, 0); assert.ok(r.eachMed >= 3 && r.eachMed <= 6, `median ${r.eachMed}`); assert.ok(r.first >= 0.45 && r.first <= 0.6, `first mover ${(100 * r.first).toFixed(1)}%`);
});
test('gumball: the goal, the colors and the gumballs; go again; the levels (reported)', () => {
  for (const points of [7, 10]) for (const colors of [3, 4, 5]) for (const balls of [12, 20]) console.log(line(`to ${points}, ${colors} colors, ${balls} gumballs`, duel('gumball', 'normal', 'normal', 4000, { points, colors, balls })));
  console.log(line('go again on', duel('gumball', 'normal', 'normal', 4000, { again: 'on' })));
  console.log(line('easy v easy', duel('gumball', 'easy', 'easy', 4000)));
  console.log(line('hard v hard', duel('gumball', 'hard', 'hard', 4000)));
  console.log(line('normal (first) v easy', duel('gumball', 'normal', 'easy', 4000)));
  console.log(line('easy (first) v normal', duel('gumball', 'easy', 'normal', 4000)));
});
test('gumball: counting pays: Normal beats Easy from either seat more often than Easy beats Normal', () => {
  const a = duel('gumball', 'normal', 'easy', 4000), b = duel('gumball', 'easy', 'normal', 4000);
  assert.ok(a.first > 0.6, `Normal first: ${(100 * a.first).toFixed(1)}%`); assert.ok(b.first < 0.5, `Easy first: ${(100 * b.first).toFixed(1)}%`);
});
test('gumball: the tuned values are the defaults (meta.js TUNE)', () => {
  assert.deepEqual(Object.fromEntries(M.TUNE.map(f => [f.k, f.def])), Object.fromEntries(E.gameFields('gumball').map(f => [f.k, E.tuneLive('gumball')[f.k]])));
});
