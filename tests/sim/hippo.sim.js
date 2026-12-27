'use strict';
// Simulations: Hippo Gobble (December 2026: the hippo fixed at its bank, a tap lunging it straight ahead). Slow, so
// never part of npm test:  npm run sim -- hippo
// The computer against itself on tests/sim/duel.js (the targets: a median of 3 to 6 turns each, the first mover 45 to
// 60%). The computer stands in for a finger: it looks every so often, judges the moment of the snap a little off and
// notices the other mark in the lane most of the time (Normal: every 260 ms, 90 ms off, 75%). 22 December 2026:
//   the defaults (12 pieces each, 6 of the other mark in a pond each, food at 24 units a second, reach 52, a lane 24
//   wide, 600 ms between lunges, an 8 s round, each of the other mark bitten puts 1 back), Normal v Normal, 1,500 squares:
//     5.5 turns each (median 5; the winner's median 5), first mover 53.2%; a first round is 5.5 lunges that eat 8.6,
//     bite 3.2 of the other mark and keep 5.6 of 12
//   Hard v Hard: 4.1 turns (median 4), 56% · Easy v Easy: 7.6 turns (median 7), 52%
//   Hard beats Normal 67%, Normal beats Easy 65%
//   16 pieces: 5.9 turns, 52% · 4 of the other mark: 4.0 turns, 57% · 9 of the other mark: 11.9 turns, 49%
//   a 6 s round: 8.6 turns, 51% · a 10 s round: 4.3 turns, 58% · a lane 20 wide: 5.4 turns, 53%
//   THE PENALTY AND THE OTHER MARK'S COUNT DECIDE THE LENGTH: no penalty: 2.5 turns each, first mover 65%; 2 put back:
//     13.7 turns. The lane is long, so with the 12 of the other mark of the aimed lunge (v 2) hardly a bite was clean
//     (a median 45 turns): 6 is the default.
//   One shared pond: 4.4 turns each, first mover 49%.
//   THE OTHER MARK COUNTING FOR THE OTHER PLAYER (`gift`, off by default) shortens a square a lot, both counts going up on
//   every turn: on with the other defaults 2.2 turns each, first mover 62% (nothing put back: 1.6, 76%). 18 pieces and
//   5 s rounds bring it back: 4.0 turns (median 4), 58%.
//   PIECES TO WIN (`goal`, 27 December 2026; 0, the default: all in the pond) needs more of the other mark as the pond
//   fills: 50 in the pond, 35 to win: 6 of the other mark 1.3 turns each (first mover 88%), 16: 2.1 (67%), 25: 6.4 (median
//   5.5; 55%); 20 and 14 to win with 10: 2.4 (57%).
//   Equal turns (a pond each): 5.6 turns, first mover 47%, 10.5% of squares drawn (reset): off by default.
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const R = require('../../src/games/hippo/rules.js');
const M = require('../../src/games/hippo/meta.js');
const { duel, line } = require('./duel.js');

function solo(level, N, tune) {
  E.setTune('hippo', tune || null);
  let got = 0, net = 0, lunges = 0, bites = 0;
  try { for (let s = 0; s < N; s++) { const m = E.newMini('hippo', E.makeRng('so' + s)), r = R.hippoAi(m, 'X', E.makeRng('x' + s), R.hippoHand(m, level)); got += r.sim.got; net += r.sim.ate; lunges += r.sim.lunges; bites += r.sim.bites; } } finally { E.setTune('hippo', null); }
  return `${(lunges / N).toFixed(1)} lunges, ${(got / N).toFixed(2)} eaten, ${(bites / N).toFixed(2)} of the other mark bitten, ${(net / N).toFixed(2)} kept`;
}
test('hippo gobble: Normal against Normal: it ends, a median of 3 to 6 turns each, the first mover 45 to 60%', () => {
  console.log('  a first round, normal: ' + solo('normal', 400));
  const r = duel('hippo', 'normal', 'normal', 1500, null, { cap: 400 });
  console.log(line('the defaults, normal v normal', r));
  assert.equal(r.open, 0); assert.ok(r.eachMed >= 3 && r.eachMed <= 6, `median ${r.eachMed}`); assert.ok(r.first >= 0.45 && r.first <= 0.6, `first mover ${(100 * r.first).toFixed(1)}%`);
});
test('hippo gobble: other settings and levels (reported)', () => {
  console.log('  a first round, hard: ' + solo('hard', 300)); console.log('  a first round, easy: ' + solo('easy', 300));
  console.log(line('hard v hard', duel('hippo', 'hard', 'hard', 1000, null, { cap: 400 })));
  console.log(line('easy v easy', duel('hippo', 'easy', 'easy', 1000, null, { cap: 400 })));
  console.log(line('16 pieces', duel('hippo', 'normal', 'normal', 1000, { balls: 16 }, { cap: 400 })));
  console.log(line('4 of the other mark', duel('hippo', 'normal', 'normal', 1000, { hazards: 4 }, { cap: 400 })));
  console.log(line('9 of the other mark', duel('hippo', 'normal', 'normal', 1000, { hazards: 9 }, { cap: 400 })));
  console.log(line('a 6 s round', duel('hippo', 'normal', 'normal', 1000, { secs: 6 }, { cap: 400 })));
  console.log(line('a 10 s round', duel('hippo', 'normal', 'normal', 1000, { secs: 10 }, { cap: 400 })));
  console.log(line('no penalty', duel('hippo', 'normal', 'normal', 1000, { penalty: 0 }, { cap: 400 })));
  console.log(line('2 put back', duel('hippo', 'normal', 'normal', 1000, { penalty: 2 }, { cap: 600 })));
  console.log(line('a bite 20 wide', duel('hippo', 'normal', 'normal', 1000, { bite: 20 }, { cap: 400 })));
  console.log(line('one shared pond', duel('hippo', 'normal', 'normal', 1500, { boards: 'shared' }, { cap: 400 })));
  console.log(line('bites count for the other player', duel('hippo', 'normal', 'normal', 1500, { gift: 'on' }, { cap: 400 })));
  console.log(line('the same, 18 pieces, a 5 s round', duel('hippo', 'normal', 'normal', 1500, { gift: 'on', balls: 18, secs: 5 }, { cap: 400 })));
  console.log(line('the same, nothing put back', duel('hippo', 'normal', 'normal', 1500, { gift: 'on', penalty: 0 }, { cap: 400 })));
  for (const [balls, goal, hazards] of [[20, 12, 6], [20, 14, 10], [50, 35, 6], [50, 35, 16], [50, 35, 25]]) console.log(line(`${balls} in the pond, ${goal} to win, ${hazards} of the other mark`, duel('hippo', 'normal', 'normal', 600, { balls, goal, hazards }, { cap: 400 })));
  console.log(line('equal turns', duel('hippo', 'normal', 'normal', 1000, { even: 'on' }, { cap: 400 })));
});
test('hippo gobble: the levels: Hard beats Normal, Normal beats Easy (the first mover alternating)', () => {
  const share = (a, b) => { const x = duel('hippo', a, b, 600, null, { seed: 'a', cap: 400 }), y = duel('hippo', b, a, 600, null, { seed: 'b', cap: 400 }); return (x.first + (1 - y.first)) / 2; };
  const hn = share('hard', 'normal'), ne = share('normal', 'easy');
  console.log(`  hard beats normal ${(100 * hn).toFixed(1)}%; normal beats easy ${(100 * ne).toFixed(1)}%`);
  assert.ok(hn > 0.55 && hn < 0.9); assert.ok(ne > 0.55 && ne < 0.9);
});
test('hippo gobble: the tuned values are the defaults (meta.js TUNE)', () => {
  assert.deepEqual(Object.fromEntries(M.TUNE.map(f => [f.k, f.def])), Object.fromEntries(E.gameFields('hippo').map(f => [f.k, E.tuneLive('hippo')[f.k]])));
});
