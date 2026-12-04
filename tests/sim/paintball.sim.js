'use strict';
// Simulations: Paintball (the December 2026 rework: covers that fall). Slow, so never part of npm test:
// npm run sim -- paintball
// The computer against itself on tests/sim/duel.js (the targets: a median of 3 to 6 turns each, the first mover 45 to
// 60%). December 2026, 6,000 squares. A shot at one of k standing covers hits one time in k, whoever picks the cover,
// so a hit takes 1 to `walls` shots, each as likely (4 covers: 2.5 on average):
//   the defaults (picked hiding, 4 covers, 2 hits, a miss knocks the cover down, a hit rebuilds):
//                      3.8 turns each (median 4; the winner's 4.1), first mover 58.5%
//   hiding at random:  3.8 turns (median 4), 58.8% (the same game to two players who pick at random)
//   3 covers: 3.1 turns (median 3), 61.5% · 5 covers: 4.6 turns (median 4.5), 56.8% · 3 hits: 6.2 turns (median 6), 56.6%
//   no knocking down (every shot one in four): 5.2 turns (median 4.5), 53.7%
//   no rebuilding (a hit player's row stays as it fell): 3.4 turns (median 3.5), 67.6%: the second hit comes in a
//     shot or two for both, so whoever shoots first gets there first; on by default for that.
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const M = require('../../src/games/paintball/meta.js');
const { duel, line } = require('./duel.js');

test('paintball: a median of 3 to 6 turns each, the first mover 45 to 60%, with picks and hiding at random', () => {
  for (const [label, tune] of [['picked hiding (the default)', null], ['hiding at random', { hiding: 'random' }]]) {
    const r = duel('paintball', 'normal', 'normal', 6000, tune);
    console.log(line(label, r));
    assert.equal(r.open, 0); assert.ok(r.eachMed >= 3 && r.eachMed <= 6, `median ${r.eachMed}`); assert.ok(r.first >= 0.45 && r.first <= 0.6, `first mover ${(100 * r.first).toFixed(1)}%`);
  }
});
test('paintball: other settings (reported)', () => {
  console.log(line('3 covers', duel('paintball', 'normal', 'normal', 6000, { walls: 3 })));
  console.log(line('5 covers', duel('paintball', 'normal', 'normal', 6000, { walls: 5 })));
  console.log(line('3 hits to win', duel('paintball', 'normal', 'normal', 6000, { hits: 3 })));
  console.log(line('no knocking down', duel('paintball', 'normal', 'normal', 6000, { knock: 'off' })));
  console.log(line('no rebuilding', duel('paintball', 'normal', 'normal', 6000, { rebuild: 'off' })));
});
test('paintball: the tuned values are the defaults (meta.js TUNE)', () => {
  assert.deepEqual(Object.fromEntries(M.TUNE.map(f => [f.k, f.def])), Object.fromEntries(E.gameFields('paintball').map(f => [f.k, E.tuneLive('paintball')[f.k]])));
});
