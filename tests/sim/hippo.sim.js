'use strict';
// Simulations: Hippo Gobble. Slow, so never part of npm test:
// npm run sim -- hippo
// The computer against itself on tests/sim/duel.js (the targets: a median of 3 to 6 turns each, the first mover 45 to
// 60%). The computer stands in for a finger: it looks again every so often, aims a little off and notices a ball of
// the other colour coming most of the time (Normal: every 380 ms, 8 units off, 75%). December 2026:
//   the defaults (16 balls each, 12 of the other colour in a pond each, balls at 24 units a second, the hippo at 28,
//   a mouth of 4.5, a wrong bite ends the round), Normal v Normal, 1,500 squares:
//     4.0 turns each (median 4; the winner's median 4), first mover 58.6%; a first round eats 5.6 of 16 in about 4 s
//     (a round nearly always ends on a wrong bite, so the 30 s limit is a ceiling that hardly ever binds)
//   Hard v Hard: 3.1 turns (median 3), 57% · Easy v Easy: 5.0 turns (median 5), 57%
//   Hard beats Normal 68%, Normal beats Easy 64%
//   12 balls: 3.5 turns, 55% · 20 balls: 4.5 turns, 57% · 14 of the other colour: 4.8 turns, 56% · 8: 2.6 turns, 56%
//   ONE SHARED POND (the other colour is what the other player has left): 2.7 turns (median 2.5), first mover 50%:
//     the fairest, but short of the 3-turn floor: a player ahead empties the other's pond of danger, so the one behind
//     catches up and squares end in a rush. A pond each is the default (the owner's ask, and the longer square).
//   Equal turns (a pond each): 4.2 turns, first mover 52%, but 15% of squares drawn (reset): off by default.
//   A wrong bite that only spits one back, or stuns: every round then runs its whole time and adds about the same,
//     so a 30 s round nearly clears a pond in a turn (spit: 1.2 turns each, first mover 75%). With short rounds:
//     spit, 8 s: 4.0 turns, 55% (53% with equal turns, 13% draws); stun, 6 s: 3.3 turns, 66%. So 'end' is the
//     default: it is what keeps a 30 s round from deciding the square.
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const R = require('../../src/games/hippo/rules.js');
const M = require('../../src/games/hippo/meta.js');
const { duel, line } = require('./duel.js');

function solo(level, N, tune) {
  E.setTune('hippo', tune || null);
  const ends = {}; let got = 0, secs = 0;
  try { for (let s = 0; s < N; s++) { const m = E.newMini('hippo', E.makeRng('so' + s)), r = R.hippoAi(m, 'X', E.makeRng('x' + s), R.hippoHand(m, level)); ends[r.move.end] = (ends[r.move.end] || 0) + 1; got += r.sim.ate; secs += r.move.steps / R.HIP.hz; } } finally { E.setTune('hippo', null); }
  return `a wrong bite ${(100 * (ends.bite || 0) / N).toFixed(0)}%, out of time ${(100 * (ends.time || 0) / N).toFixed(0)}%, all eaten ${(100 * (ends.won || 0) / N).toFixed(0)}%; ${(got / N).toFixed(2)} eaten a first round, ${(secs / N).toFixed(1)} s`;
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
  console.log(line('12 balls', duel('hippo', 'normal', 'normal', 1000, { balls: 12 }, { cap: 400 })));
  console.log(line('20 balls', duel('hippo', 'normal', 'normal', 1000, { balls: 20 }, { cap: 400 })));
  console.log(line('8 of the other colour', duel('hippo', 'normal', 'normal', 1000, { hazards: 8 }, { cap: 400 })));
  console.log(line('14 of the other colour', duel('hippo', 'normal', 'normal', 1000, { hazards: 14 }, { cap: 400 })));
  console.log(line('one shared pond', duel('hippo', 'normal', 'normal', 1500, { boards: 'shared' }, { cap: 400 })));
  console.log(line('equal turns', duel('hippo', 'normal', 'normal', 1000, { even: 'on' }, { cap: 400 })));
  console.log(line('spit, 8 s rounds', duel('hippo', 'normal', 'normal', 600, { penalty: 'spit', secs: 8 }, { cap: 400 })));
  console.log(line('spit, 8 s rounds, equal turns', duel('hippo', 'normal', 'normal', 600, { penalty: 'spit', secs: 8, even: 'on' }, { cap: 400 })));
  console.log(line('stun, 6 s rounds', duel('hippo', 'normal', 'normal', 600, { penalty: 'stun', secs: 6 }, { cap: 400 })));
  console.log(line('spit, 30 s rounds', duel('hippo', 'normal', 'normal', 200, { penalty: 'spit' }, { cap: 400 })));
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
