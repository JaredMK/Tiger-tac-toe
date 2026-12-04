'use strict';
// Simulations: Coin Flip Race. Slow, so never part of npm test:
// npm run sim -- coinrace
// The computer against itself on tests/sim/duel.js (the targets: a median of 3 to 6 turns each, the first mover 45 to
// 60% of the decided squares). There is no choice to make, so every level plays the same. December 2026, 4,000 squares:
//   10 coins, 50%, equal turns off (the defaults): 3.44 turns each (median 3.5), the winner's 3.73 (median 4), first mover 58.4%
//     (exactly 58.9%: half of one plus the 17.8% chance both finish on the same turn of theirs; under 60%, by a point)
//   10 coins, equal turns on: 3.62 turns each (median 3), first mover 49.3% of the decided, draws 18.0%
//   8 coins: off 3.15 turns (median 3), 60.8% (exactly 59.0%); on 3.34 (median 3), 51.6%, draws 18.9%
//   12 coins: off 3.69 turns (median 3.5), 58.5% (exactly 58.8%); on 3.87 (median 4), 49.6%, draws 17.7%
//   6 coins: off 2.78 turns (median 2.5), 59.8%; on 2.98 (median 3), 50.6%, draws 18.6%
//   Easy v Easy and Hard v Hard (2,000 squares each): the same play, 3.44 turns each, first mover 59.4%
//   the chance a coin lands right (10 coins, equal turns on): 35%: 5.6 turns (median 5), draws 10%; 65%: 2.5 turns
//     (median 2), draws 25% (off, exactly: 55.6% and 63.1% for the first mover: over the line at 65%, where equal turns belongs on)
// So the plain rule (first with all right side up) meets the targets at 50% and is the default; equal turns is the
// admin's switch for a dead-even race at the price of a draw in 18% of squares.
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const M = require('../../src/games/coinrace/meta.js');
const { duel, line } = require('./duel.js');

test('coinrace: the defaults (10 coins, 50%, the plain rule): a median of 3 to 6 turns each, the first mover 45 to 60% of the decided squares', () => {
  const r = duel('coinrace', 'normal', 'normal', 4000);
  console.log(line('10 coins, equal turns off', r));
  assert.equal(r.open, 0); assert.ok(r.eachMed >= 3 && r.eachMed <= 6, `median ${r.eachMed}`); assert.ok(r.first >= 0.45 && r.first <= 0.6, `first mover ${(100 * r.first).toFixed(1)}%`); assert.equal(r.draws, 0);
});
test('coinrace: 8, 10 and 12 coins with equal turns on and off, the chance, the levels (reported)', () => {
  for (const coins of [6, 8, 10, 12]) for (const even of ['on', 'off']) console.log(line(`${coins} coins, equal turns ${even}`, duel('coinrace', 'normal', 'normal', 4000, { coins, even })));
  for (const chance of [35, 65]) console.log(line(`10 coins, ${chance}% a coin, equal turns on`, duel('coinrace', 'normal', 'normal', 4000, { chance, even: 'on' })));
  console.log(line('10 coins, easy v easy', duel('coinrace', 'easy', 'easy', 2000)));
  console.log(line('10 coins, hard v hard', duel('coinrace', 'hard', 'hard', 2000)));
});
test('coinrace: equal turns on: the first mover within 3 points of half the decided squares, a draw in 14 to 22%', () => {
  const r = duel('coinrace', 'normal', 'normal', 4000, { even: 'on' });
  assert.equal(r.open, 0); assert.ok(Math.abs(r.first - 0.5) <= 0.03, `first mover ${(100 * r.first).toFixed(1)}%`); assert.ok(r.draws >= 0.14 && r.draws <= 0.22, `draws ${(100 * r.draws).toFixed(1)}%`);
});
test('coinrace: the tuned values are the defaults (meta.js TUNE)', () => {
  assert.deepEqual(Object.fromEntries(M.TUNE.map(f => [f.k, f.def])), Object.fromEntries(E.gameFields('coinrace').map(f => [f.k, E.tuneLive('coinrace')[f.k]])));
});
