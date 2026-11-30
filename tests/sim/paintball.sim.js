'use strict';
// Simulations: Paintball. Slow, so never part of npm test:
// npm run sim -- paintball
// The computer against itself on tests/sim/duel.js (the targets: a median of 3 to 6 turns each, the first mover 45 to
// 60%). November 2026, 4,000 squares (a shot hits one time in three, whoever picks the wall):
//   hiding at random (the default), 3 walls, 2 hits: 3.9 turns each (median 3.5; the winner's 4), first mover 56.5%
//   opponent picks: 3.9 turns (median 3.5), first mover 55.4% (the same game to two players who pick at random)
//   3 hits to win: 6.5 turns (median 6), 55% · 2 walls: 2.7 turns (median 2.5), 59%
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const M = require('../../src/games/paintball/meta.js');
const { duel, line } = require('./duel.js');

test('paintball: a median of 3 to 6 turns each, the first mover 45 to 60%, hiding at random and with picks', () => {
  for (const [label, tune] of [['hiding at random (the default)', null], ['opponent picks', { hiding: 'pick' }]]) {
    const r = duel('paintball', 'normal', 'normal', 4000, tune);
    console.log(line(label, r));
    assert.equal(r.open, 0); assert.ok(r.eachMed >= 3 && r.eachMed <= 6, `median ${r.eachMed}`); assert.ok(r.first >= 0.45 && r.first <= 0.6, `first mover ${(100 * r.first).toFixed(1)}%`);
  }
});
test('paintball: other settings (reported)', () => {
  console.log(line('3 hits to win', duel('paintball', 'normal', 'normal', 4000, { hits: 3 })));
  console.log(line('2 walls', duel('paintball', 'normal', 'normal', 4000, { walls: 2 })));
  console.log(line('4 walls', duel('paintball', 'normal', 'normal', 4000, { walls: 4 })));
});
test('paintball: the tuned values are the defaults (meta.js TUNE)', () => {
  assert.deepEqual(Object.fromEntries(M.TUNE.map(f => [f.k, f.def])), Object.fromEntries(E.gameFields('paintball').map(f => [f.k, E.tuneLive('paintball')[f.k]])));
});
