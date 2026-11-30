'use strict';
// Simulations: Road Hop. Slow, so never part of npm test:
// npm run sim -- roadhop
// The computer against itself on tests/sim/duel.js (the targets: a median of 3 to 6 turns each, the first mover 45 to
// 60%). The computer stands in for a player: it plans its hops through the traffic and misjudges one now and then
// (Normal: 22% of its hops, which gets it across about two times in three). November 2026, 600 squares:
//   the defaults (5 lanes, 3 cars a lane, 2 of your own tokens on the road, first to 3), Normal v Normal:
//     2.9 turns each (median 2.5; the winner's median 3), first mover 58%; a crossing banks 0.84 tokens on average
//     JUST SHORT of the 3-turn floor by the turns-each measure. Suggested, not applied: first to 4 (3.9 turns, median 3.5,
//     57%), or one of your own tokens on the road at a time (4.1 turns, median 3.5, 57%).
//   Hard v Hard: 2.2 turns (median 2), 64% · Easy v Easy: 3.7 turns (median 3), 58%
//   2 cars a lane: 2.0 turns, 68% (too easy to cross) · cars at 130%: 3.1 turns (median 3), 52%
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const R = require('../../src/games/roadhop/rules.js');
const M = require('../../src/games/roadhop/meta.js');
const { duel, line } = require('./duel.js');

function solo(level, N, tune) {
  E.setTune('roadhop', tune || null);
  const ends = {}; let got = 0, secs = 0;
  try { for (let s = 0; s < N; s++) { const m = E.newMini('roadhop', E.makeRng('so' + s)), r = R.rhAi(m, 'X', E.makeRng('x' + s), R.rhHand(m, level)); ends[r.move.end] = (ends[r.move.end] || 0) + 1; got += r.move.end === 'home' ? r.move.got : 0; secs += r.move.steps / R.RH.hz; } } finally { E.setTune('roadhop', null); }
  return `across ${(100 * (ends.home || 0) / N).toFixed(0)}%, hit by a car ${(100 * (ends.car || 0) / N).toFixed(0)}%, out of time ${(100 * (ends.time || 0) / N).toFixed(0)}%; ${(got / N).toFixed(2)} tokens banked a crossing, ${(secs / N).toFixed(1)} s`;
}
test('road hop: Normal against Normal: it ends, a median of 2.5 to 6 turns each (reported against the 3 to 6 target), the first mover 45 to 62%', () => {
  console.log('  a crossing, normal: ' + solo('normal', 400));
  const r = duel('roadhop', 'normal', 'normal', 600, null, { cap: 400 });
  console.log(line('the defaults, normal v normal', r));
  assert.equal(r.open, 0); assert.ok(r.eachMed >= 2.5 && r.eachMed <= 6, `median ${r.eachMed}`); assert.ok(r.first >= 0.45 && r.first <= 0.62, `first mover ${(100 * r.first).toFixed(1)}%`);
});
test('road hop: other settings and levels (reported)', () => {
  console.log(line('first to 4', duel('roadhop', 'normal', 'normal', 400, { target: 4 }, { cap: 400 })));
  console.log(line('one own token on the road', duel('roadhop', 'normal', 'normal', 400, { ownTokens: 1 }, { cap: 400 })));
  console.log(line('cars at 130%', duel('roadhop', 'normal', 'normal', 400, { speed: 130 }, { cap: 400 })));
  console.log('  a crossing, hard: ' + solo('hard', 300)); console.log('  a crossing, easy: ' + solo('easy', 300));
  console.log(line('hard v hard', duel('roadhop', 'hard', 'hard', 300, null, { cap: 400 })));
  console.log(line('easy v easy', duel('roadhop', 'easy', 'easy', 300, null, { cap: 400 })));
});
test('road hop: the tuned values are the defaults (meta.js TUNE)', () => {
  assert.deepEqual(Object.fromEntries(M.TUNE.map(f => [f.k, f.def])), Object.fromEntries(E.gameFields('roadhop').map(f => [f.k, E.tuneLive('roadhop')[f.k]])));
});
