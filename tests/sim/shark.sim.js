'use strict';
// Simulations: Shark Snack. Slow, so never part of npm test:
// npm run sim -- shark
// The computer against itself on tests/sim/duel.js (the targets: a median of 3 to 6 turns each, the first mover 45 to
// 60%). The computer stands in for a finger: it looks again every so often, aims a little off and notices a fish of
// the other colour coming most of the time (Normal: every 380 ms, 8 units off, 75%). The game is Hippo Gobble's first
// form; the one change of rule is that a wrong bite no longer ends the round (it sends `penalty` of the shark's eaten
// fish back, 1, and stuns it 600 ms), so every round now runs its whole time and the round had to become short: with
// the old 30 s a round nearly cleared a sea (1.2 turns each, first mover 75%). December 2026:
//   the defaults (16 fish each, 12 of the other colour in a sea each, fish at 24 units a second, the shark at 28,
//   a mouth of 4.5, an 8 s round, a wrong bite sends 1 back), Normal v Normal, 1,500 squares:
//     3.7 turns each (median 3.5; the winner's median 4), first mover 57.9%; a first round eats 9.4, bites the other
//     colour 2.1 times and keeps 7.3 of 16
//   Hard v Hard: 3.1 turns (median 3), 63% (a surer hand makes every round worth the same: over the target, as the
//     first form's Hard was near it) · Easy v Easy: 4.6 turns (median 4.5), 55%
//   Hard beats Normal 61%, Normal beats Easy 63%
//   12 fish: 3.2 turns, 56% · 20 fish: 4.1 turns, 58.5% · 8 of the other colour: 2.5 turns, 66.5%
//   a 6 s round: 4.6 turns, 61% · a 10 s round: 3.2 turns, 56%
//   no fish sent back (the stun alone): 2.3 turns, 72% · 2 sent back: 6.5 turns (median 5.5), 52%
//   ONE SHARED SEA: 2.4 turns (median 2.5), first mover 55%: short of the 3-turn floor. A sea each is the default.
//   Equal turns (a sea each): 3.9 turns, first mover 50%, 14% of squares drawn (reset): off by default.
//   a 30 s round (the first form's length): 1.1 turns each, first mover 69%.
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const R = require('../../src/games/shark/rules.js');
const M = require('../../src/games/shark/meta.js');
const { duel, line } = require('./duel.js');

function solo(level, N, tune) {
  E.setTune('shark', tune || null);
  let got = 0, net = 0, bites = 0;
  try { for (let s = 0; s < N; s++) { const m = E.newMini('shark', E.makeRng('so' + s)), r = R.sharkAi(m, 'X', E.makeRng('x' + s), R.sharkHand(m, level)); got += r.sim.got; net += r.sim.ate; bites += r.sim.bites; } } finally { E.setTune('shark', null); }
  return `${(got / N).toFixed(2)} eaten, ${(bites / N).toFixed(2)} wrong bites, ${(net / N).toFixed(2)} kept`;
}
test('shark snack: Normal against Normal: it ends, a median of 3 to 6 turns each, the first mover 45 to 60%', () => {
  console.log('  a first round, normal: ' + solo('normal', 400));
  const r = duel('shark', 'normal', 'normal', 1500, null, { cap: 400 });
  console.log(line('the defaults, normal v normal', r));
  assert.equal(r.open, 0); assert.ok(r.eachMed >= 3 && r.eachMed <= 6, `median ${r.eachMed}`); assert.ok(r.first >= 0.45 && r.first <= 0.6, `first mover ${(100 * r.first).toFixed(1)}%`);
});
test('shark snack: other settings and levels (reported)', () => {
  console.log('  a first round, hard: ' + solo('hard', 300)); console.log('  a first round, easy: ' + solo('easy', 300));
  console.log(line('hard v hard', duel('shark', 'hard', 'hard', 1000, null, { cap: 400 })));
  console.log(line('easy v easy', duel('shark', 'easy', 'easy', 1000, null, { cap: 400 })));
  console.log(line('12 fish', duel('shark', 'normal', 'normal', 1000, { balls: 12 }, { cap: 400 })));
  console.log(line('20 fish', duel('shark', 'normal', 'normal', 1000, { balls: 20 }, { cap: 400 })));
  console.log(line('8 of the other colour', duel('shark', 'normal', 'normal', 1000, { hazards: 8 }, { cap: 400 })));
  console.log(line('a 6 s round', duel('shark', 'normal', 'normal', 1000, { secs: 6 }, { cap: 400 })));
  console.log(line('a 10 s round', duel('shark', 'normal', 'normal', 1000, { secs: 10 }, { cap: 400 })));
  console.log(line('no fish sent back (the stun alone)', duel('shark', 'normal', 'normal', 1000, { penalty: 0 }, { cap: 400 })));
  console.log(line('2 sent back', duel('shark', 'normal', 'normal', 600, { penalty: 2 }, { cap: 600 })));
  console.log(line('one shared sea', duel('shark', 'normal', 'normal', 1500, { boards: 'shared' }, { cap: 400 })));
  console.log(line('equal turns', duel('shark', 'normal', 'normal', 1000, { even: 'on' }, { cap: 400 })));
  console.log(line('a 30 s round (as before the change)', duel('shark', 'normal', 'normal', 200, { secs: 30 }, { cap: 400 })));
});
test('shark snack: the levels: Hard beats Normal, Normal beats Easy (the first mover alternating)', () => {
  const share = (a, b) => { const x = duel('shark', a, b, 600, null, { seed: 'a', cap: 400 }), y = duel('shark', b, a, 600, null, { seed: 'b', cap: 400 }); return (x.first + (1 - y.first)) / 2; };
  const hn = share('hard', 'normal'), ne = share('normal', 'easy');
  console.log(`  hard beats normal ${(100 * hn).toFixed(1)}%; normal beats easy ${(100 * ne).toFixed(1)}%`);
  assert.ok(hn > 0.55 && hn < 0.9); assert.ok(ne > 0.55 && ne < 0.9);
});
test('shark snack: the tuned values are the defaults (meta.js TUNE)', () => {
  assert.deepEqual(Object.fromEntries(M.TUNE.map(f => [f.k, f.def])), Object.fromEntries(E.gameFields('shark').map(f => [f.k, E.tuneLive('shark')[f.k]])));
});
