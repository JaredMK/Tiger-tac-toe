'use strict';
// Simulations: Fish Frenzy. Slow, so never part of npm test:
// npm run sim -- frenzy
// The computer against itself on tests/sim/duel.js (the targets: a median of 3 to 6 turns each, the first mover 45 to
// 60%). The computer stands in for a finger: it looks again every so often, aims a little off and notices a bigger
// fish most of the time (Normal: every 280 ms, 3 units off, 80%). December 2026:
//   WIN BY POINTS, the default (first to 120; 15 s rounds, 3 fish a second at 26 units a second, 45% the smallest size
//   and 28% the two biggest, a point grows the fish 0.14), Normal v Normal, 2,000 squares:
//     3.5 turns each (median 3.5; the winner's median 4), first mover 58%; a round scores 30 on average but anything
//     from 6 (the 10th percentile) to 67 (the 90th): half the rounds end in a bigger fish's mouth, the rest run their
//     15 s, and a fish that lives long enough to outgrow the big ones feasts. That spread is what keeps the first to
//     move under 60% in a race of rounds.
//   WIN BY SIZE (the fish keeps its size between rounds and loses 50% when eaten; first to size 80), 2,000 squares:
//     3.6 turns each (median 3.5), first mover 57%; size 70: 3.0 turns (median 2.5), 59%.
//   Both meet the targets. Points is the default: every round starts small and has the whole arc of growing, and
//   being eaten only ends the round, never takes back what was earned in the rounds before.
//   Hard v Hard: 2.6 turns (median 2.5), 61% · Easy v Easy: 5.0 turns (median 5), 53%
//   Equal turns (off by default): points 3.8 turns, first mover 50%, draws under 1%; size 4.0 turns, 50%.
//   A point grows the fish 0.18: 2.2 turns, 63% (it outgrows the sea too soon) · 0.12 with 32% big fish and 120: 5.0
//   turns, 56% · 10 s rounds to 80: 4.9 turns, 61% (short rounds all score alike: the spread goes, the first mover gains).
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const R = require('../../src/games/frenzy/rules.js');
const M = require('../../src/games/frenzy/meta.js');
const { duel, line } = require('./duel.js');

function solo(level, N, tune) {
  E.setTune('frenzy', tune || null);
  const ends = {}, gs = []; let got = 0, ate = 0, secs = 0;
  try { for (let s = 0; s < N; s++) { const m = E.newMini('frenzy', E.makeRng('so' + s)), r = R.frenzyAi(m, 'X', E.makeRng('x' + s), R.frenzyHand(m, level)); ends[r.move.end] = (ends[r.move.end] || 0) + 1; got += r.move.n; gs.push(r.move.n); ate += r.sim.ate; secs += r.move.steps / R.FF.hz; } } finally { E.setTune('frenzy', null); }
  gs.sort((a, b) => a - b);
  return `eaten ${(100 * (ends.eaten || 0) / N).toFixed(0)}%, out of time ${(100 * (ends.time || 0) / N).toFixed(0)}%; ${(got / N).toFixed(1)} points (10th percentile ${gs[Math.floor(N / 10)]}, median ${gs[Math.floor(N / 2)]}, 90th ${gs[Math.floor(N * 0.9)]}) from ${(ate / N).toFixed(1)} fish in ${(secs / N).toFixed(1)} s`;
}
test('fish frenzy, win by points (the default): Normal against Normal: it ends, a median of 3 to 6 turns each, the first mover 45 to 60%', () => {
  console.log('  a first round, normal: ' + solo('normal', 500));
  const r = duel('frenzy', 'normal', 'normal', 1000, null, { cap: 400 });
  console.log(line('points, the defaults, normal v normal', r));
  assert.equal(r.open, 0); assert.ok(r.eachMed >= 3 && r.eachMed <= 6, `median ${r.eachMed}`); assert.ok(r.first >= 0.45 && r.first <= 0.6, `first mover ${(100 * r.first).toFixed(1)}%`);
});
test('fish frenzy, win by size: Normal against Normal: it ends, a median of 3 to 6 turns each, the first mover 45 to 60%', () => {
  const r = duel('frenzy', 'normal', 'normal', 1000, { win: 'size' }, { cap: 400 });
  console.log(line('size, normal v normal', r));
  assert.equal(r.open, 0); assert.ok(r.eachMed >= 3 && r.eachMed <= 6, `median ${r.eachMed}`); assert.ok(r.first >= 0.45 && r.first <= 0.6, `first mover ${(100 * r.first).toFixed(1)}%`);
});
test('fish frenzy: other settings and levels (reported)', () => {
  console.log(line('points, equal turns', duel('frenzy', 'normal', 'normal', 600, { even: 'on' }, { cap: 400 })));
  console.log(line('size, equal turns', duel('frenzy', 'normal', 'normal', 600, { win: 'size', even: 'on' }, { cap: 400 })));
  console.log(line('size, first to 70', duel('frenzy', 'normal', 'normal', 600, { win: 'size', sizeTarget: 70 }, { cap: 400 })));
  console.log(line('points, growth 0.18', duel('frenzy', 'normal', 'normal', 600, { grow: 18 }, { cap: 400 })));
  console.log(line('points, 10 s rounds to 80', duel('frenzy', 'normal', 'normal', 600, { secs: 10, target: 80 }, { cap: 400 })));
  console.log('  a first round, hard: ' + solo('hard', 300)); console.log('  a first round, easy: ' + solo('easy', 300));
  console.log(line('hard v hard', duel('frenzy', 'hard', 'hard', 400, null, { cap: 400 })));
  console.log(line('easy v easy', duel('frenzy', 'easy', 'easy', 400, null, { cap: 400 })));
  const hn = duel('frenzy', 'hard', 'normal', 300, null, { cap: 400 }), nh = duel('frenzy', 'normal', 'hard', 300, null, { cap: 400 });
  console.log(`  hard beats normal ${(50 * (hn.first + 1 - nh.first)).toFixed(0)}%`);
  const ne = duel('frenzy', 'normal', 'easy', 300, null, { cap: 400 }), en = duel('frenzy', 'easy', 'normal', 300, null, { cap: 400 });
  console.log(`  normal beats easy ${(50 * (ne.first + 1 - en.first)).toFixed(0)}%`);
});
test('fish frenzy: the tuned values are the defaults (meta.js TUNE)', () => {
  assert.deepEqual(Object.fromEntries(M.TUNE.map(f => [f.k, f.def])), Object.fromEntries(M.TUNE.map(f => [f.k, E.tuneLive('frenzy')[f.k]])));
});
