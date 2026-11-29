'use strict';
// Simulations: Mole Bonk. Slow, so never part of npm test:
// npm run sim -- moles
// The computer against itself on tests/sim/duel.js (the targets: a median of 3 to 6 turns each, the first mover 45 to
// 60%), with the bomb mole on (the default) and off, and how fair the spawns are: every round's bag is the same for X
// and for O, so the only luck is the order, the holes and the timing.
// November 2026, Normal v Normal, 2,000 squares (8 s rounds of 7 moles: 3 own, 3 other, 1 bomb; first to 10):
//   bombs on (the default): 4.3 turns each (median 4.5), first mover 58-59%
//   bombs off: 3.2 turns (median 3), first mover 62-63%: OVER the 60% (a race of even rounds; shorter rounds or the bomb bring it under)
//   target 8: 3.4 turns (60%) · target 14: 6.1 (58%) · no moles of the other player: 2.7 turns, 70% · Hard v Hard 3.9 (63%) · Easy 4.7 (57%)
//   Hard beats Normal 73.5%, Normal beats Easy 73.6%
//   (10 s rounds of 10 moles, as first tried: 2.7 turns, first mover 63%: too much scored a round for a race to 10)
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const R = require('../../src/games/moles/rules.js');
const M = require('../../src/games/moles/meta.js');
const { duel, line } = require('./duel.js');

test('mole bonk: Normal against Normal: a median of 3 to 6 turns each, the first mover 45 to 60%', () => {
  const r = duel('moles', 'normal', 'normal', 2000);
  console.log(line('bombs on (the default)', r));
  assert.equal(r.open, 0); assert.ok(r.eachMed >= 3 && r.eachMed <= 6, `median ${r.eachMed}`); assert.ok(r.first >= 0.45 && r.first <= 0.6, `first mover ${(100 * r.first).toFixed(1)}%`);
});
test('mole bonk: the bomb mole off, other targets and shares (reported)', () => {
  console.log(line('bombs off', duel('moles', 'normal', 'normal', 2000, { bombs: 'off' })));
  console.log(line('bombs off, target 12', duel('moles', 'normal', 'normal', 2000, { bombs: 'off', target: 12 })));
  console.log(line('target 8', duel('moles', 'normal', 'normal', 2000, { target: 8 })));
  console.log(line('target 14', duel('moles', 'normal', 'normal', 2000, { target: 14 })));
  console.log(line('no moles of the other player (shares 5:0:1)', duel('moles', 'normal', 'normal', 2000, { wOpp: 0 })));
  console.log(line('two bombs in ten (shares 5:3:2)', duel('moles', 'normal', 'normal', 2000, { wOpp: 3, wBomb: 2 })));
  console.log(line('hard v hard', duel('moles', 'hard', 'hard', 2000)));
  console.log(line('easy v easy', duel('moles', 'easy', 'easy', 2000)));
});
test('mole bonk: the levels: Hard beats Normal, Normal beats Easy (the first mover alternating)', () => {
  const share = (a, b) => { const x = duel('moles', a, b, 1500, null, { seed: 'a' }), y = duel('moles', b, a, 1500, null, { seed: 'b' }); return (x.first + (1 - y.first)) / 2; };
  const hn = share('hard', 'normal'), ne = share('normal', 'easy');
  console.log(`  hard beats normal ${(100 * hn).toFixed(1)}%; normal beats easy ${(100 * ne).toFixed(1)}%`);
  assert.ok(hn > 0.6 && hn < 0.8); assert.ok(ne > 0.6 && ne < 0.8);
});
test('mole bonk: the spawns are fair: every round has the same bag for both players; only the order, the holes and the timing differ', () => {
  const m = E.newMini('moles', E.makeRng('fair')), c = R.moleCfg(m), n = R.moleCount(c), bag = R.moleBag(c, n);
  console.log(`  a round: ${n} moles: ${bag[0]} of the mover's own, ${bag[1]} of the other player's, ${bag[2]} bomb${bag[2] === 1 ? '' : 's'}`);
  const firstOwn = { X: [], O: [] }, ups = { X: [], O: [] };
  for (let k = 0; k < 400; k++) for (const p of ['X', 'O']) {
    m.n[p] = k; const items = R.moleRound(m, p), by = [0, 0, 0]; for (const it of items) by[it.k] += 1;
    assert.deepEqual(by, bag, 'the same bag every round, for both');
    assert.notEqual(items[0].k, 2, 'never a bomb first');
    firstOwn[p].push(items.find(it => it.k === 0).t); ups[p].push(items.filter(it => it.k === 0).reduce((s, it) => s + it.up, 0) / bag[0]);
  }
  const avg = a => a.reduce((x, y) => x + y, 0) / a.length;
  console.log(`  over 400 rounds each: an own mole's time up X ${avg(ups.X).toFixed(0)} ms, O ${avg(ups.O).toFixed(0)} ms; the first own mole at X ${avg(firstOwn.X).toFixed(0)} ms, O ${avg(firstOwn.O).toFixed(0)} ms`);
  assert.ok(Math.abs(avg(ups.X) - avg(ups.O)) < 25);
});
test('mole bonk: the tuned values are the defaults (meta.js TUNE)', () => {
  assert.deepEqual(Object.fromEntries(M.TUNE.map(f => [f.k, f.def])), Object.fromEntries(E.gameFields('moles').map(f => [f.k, E.tuneLive('moles')[f.k]])));
});
