'use strict';
// Simulations: Pool Soccer. Slow, so never part of npm test:
// npm run sim -- psoccer
// The computer against itself on tests/sim/duel.js (the targets: a median of 3 to 6 turns each, the first mover 45 to
// 60% of the decided squares). December 2026, the defaults (one goal wins, 5 discs a side, a goal 36 wide, 12 turns
// each before the square is called off):
//   Normal v Normal, 1,000 squares: 4.7 turns each (median 4.5), the first mover 46% of the decided, draws 6%
//     (a goal 30 wide with 10 turns: 5.0 turns, 45%, draws 20%; 34 wide, 12 turns: 4.8, 47%, draws 8%)
//   3 discs a side: 4.2 turns (median 3.5), 43%, draws 5%; 4 discs: 4.9 (median 4.5), 45%, draws 8%
//   2 goals to win: 11 turns each, 49%, draws 12% (one goal is the default for that)
//   Easy v Easy: 5.9 turns (median 5.5), 44%, draws 31% (it often fails to score in 12 turns)
//   Hard v Hard: 4.7 turns (median 4), the first mover 40%: the kick-off's first flick cannot score and opens the
//     pitch for the reply; Hard (first) beats Normal 67%, Normal (first) beats Hard 23%; Normal (first) beats Easy 79%
// The first flick of a kick-off never scores (the formation: tests/games/psoccer.test.js; here a denser sample).
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const M = require('../../src/games/psoccer/meta.js');
const R = require('../../src/games/psoccer/rules.js');
const { duel, line } = require('./duel.js');

test('psoccer: Normal against Normal: a median of 3 to 6 turns each, the first mover 42 to 60%', () => {
  const r = duel('psoccer', 'normal', 'normal', 1000);
  console.log(line('normal v normal', r));
  assert.equal(r.open, 0); assert.ok(r.eachMed >= 3 && r.eachMed <= 6, `median ${r.eachMed}`); assert.ok(r.first >= 0.42 && r.first <= 0.6, `first mover ${(100 * r.first).toFixed(1)}%`); assert.ok(r.draws < 0.12);
});
test('psoccer: the other levels and settings (reported)', () => {
  console.log(line('3 discs, normal v normal', duel('psoccer', 'normal', 'normal', 400, { pieces: 3 })));
  console.log(line('4 discs, normal v normal', duel('psoccer', 'normal', 'normal', 400, { pieces: 4 })));
  console.log(line('2 goals, normal v normal', duel('psoccer', 'normal', 'normal', 200, { goals: 2 })));
  console.log(line('easy v easy', duel('psoccer', 'easy', 'easy', 400)));
  console.log(line('hard v hard', duel('psoccer', 'hard', 'hard', 200)));
  console.log(line('hard (first) v normal', duel('psoccer', 'hard', 'normal', 200)));
  console.log(line('normal (first) v hard', duel('psoccer', 'normal', 'hard', 200)));
  console.log(line('normal (first) v easy', duel('psoccer', 'normal', 'easy', 200)));
});
test('psoccer: no first flick scores: every disc, every 0.3 of a degree, every fourth power, with 3, 4 and 5 discs', () => {
  for (const n of [3, 4, 5]) {
    E.setTune('psoccer', { pieces: n }); const m = E.newMini('psoccer', E.makeRng('k')); E.setTune('psoccer', null);
    const c = R.psCfg(m); let goals = 0, tried = 0;
    for (let k = 0; k < n; k++) for (let a = 0; a < 3600; a += 3) for (let p = 8; p <= 100; p += 4) { tried++; if (R.psRun(c, m.pcs, m.ball, k, a, p, false).goal === 'X') goals++; }
    console.log(`  ${n} discs: ${goals} goals in ${tried} first flicks`);
    assert.equal(goals, 0);
  }
});
test('psoccer: the tuned values are the defaults (meta.js TUNE)', () => {
  assert.deepEqual(Object.fromEntries(M.TUNE.map(f => [f.k, f.def])), Object.fromEntries(E.gameFields('psoccer').map(f => [f.k, E.tuneLive('psoccer')[f.k]])));
});
