'use strict';
// Simulations: Brick Break, the target-brick race. Slow, so never part of npm test:
// npm run sim -- bricks
// A square played out by two computer hands taking goes in turn, on a shared wall (the default) and on a wall each:
// the turns each (the target: a median of 3 to 6) and how often the first mover wins (45 to 60%); how the targets lie
// (their depth from the paddle) and what the depth range, the spread and the count do to a square's length.
// November 2026, Normal v Normal, 1,200 squares:
//   shared, 5 targets, rows 2-5, even (the defaults): 3.0 turns each (median 3), first mover 49-53%, 1.3 own targets a go
//   a wall each, the same:                             3.9-4.0 turns each (median 3.5-4), first mover 57-59%, 1.0 a go
//   shared, rows 2-3 (shallow): 2.3 turns · rows 4-5 (deep): 3.0 · 3 targets: 2.6 · 7 targets: 3.25 · one clump: 2.7
//   shared, 7 rows, targets in rows 4-7: 3.75 turns · a wall each, the same: 5.5 turns
//   shared with theirs: break (any ball breaks any brick): 2.2 turns, and half the squares are won by a gift
//   Hard v Hard: shared 2.4 turns (52%), a wall each 3.3 (60%) · Easy v Easy: 3.8 (50%), 5.0 (56%)
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const R = require('../../src/games/bricks/rules.js');
const M = require('../../src/games/bricks/meta.js');
E.setPhysics(require('../physics.js'));

const avg = a => a.reduce((x, y) => x + y, 0) / a.length;
const median = a => { const s = a.slice().sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const mini = (seed, tune) => { E.setTune('bricks', tune || null); try { return E.newMini('bricks', E.makeRng('brk-sim-' + seed)); } finally { E.setTune('bricks', null); } };
// One square: X goes first, the hands alternate until someone's targets are all broken.
function race(seed, hands, tune) {
  const m = mini(seed, tune), rng = E.makeRng('race-' + seed), own = [];
  let p = 'X';
  for (let k = 0; k < 80; k++) {
    const before = R.brkBroken(m, p), r = E.applyMove(m, p, R.brkAi(m, p, rng, R.brkHand(m, hands[p])).move, rng);
    assert.equal(r.ok, true); own.push(R.brkBroken(m, p) - before);
    if (r.outcome === 'win') return { winner: r.winner || p, gift: !!r.winner, each: (m.tries.X + m.tries.O) / 2, own, depth: R.brkLayout(m, 'X').mean };
    p = p === 'X' ? 'O' : 'X';
  }
  return { winner: null };
}
function run(label, N, hands, tune) {
  const each = [], first = [], gifts = [], own = [], depth = [];
  for (let s = 0; s < N; s++) { const r = race(s, hands, tune); assert.ok(r.winner, 'someone breaks their last target'); each.push(r.each); first.push(r.winner === 'X' ? 1 : 0); gifts.push(r.gift ? 1 : 0); own.push(...r.own); depth.push(r.depth); }
  const out = { each: avg(each), med: median(each), first: avg(first), gifts: avg(gifts), own: avg(own), depth: avg(depth) };
  console.log(`  ${label}: turns each ${out.each.toFixed(2)} (median ${out.med}), first mover ${(100 * out.first).toFixed(1)}%, ${out.own.toFixed(2)} own targets a go, targets' mean depth ${out.depth.toFixed(2)}${out.gifts ? `, won by a gift ${(100 * out.gifts).toFixed(1)}%` : ''}`);
  return out;
}
const NN = { X: 'normal', O: 'normal' };
test('brick break: a shared wall (the default): a median of 3 to 6 turns each, the first mover 45 to 60% (Normal against Normal)', () => {
  const r = run('shared, the defaults', 600, NN);
  assert.ok(r.med >= 3 && r.med <= 6, `median ${r.med}`); assert.ok(r.first >= 0.45 && r.first <= 0.6, `first mover ${(100 * r.first).toFixed(1)}%`);
});
test('brick break: a wall each: a median of 3 to 6 turns each, the first mover 45 to 62% (Normal against Normal)', () => {
  const r = run('a wall each', 600, NN, { boards: 'separate' });
  assert.ok(r.med >= 3 && r.med <= 6, `median ${r.med}`); assert.ok(r.first >= 0.45 && r.first <= 0.62, `first mover ${(100 * r.first).toFixed(1)}%`);
});
test('brick break: where the targets lie: by depth (the defaults, 2,000 deals), and what depth, spread and count do to a square', () => {
  const by = [0, 0, 0, 0, 0, 0];
  for (let s = 0; s < 2000; s++) for (const d of R.brkLayout(mini('d' + s), 'X').depths) by[d] += 1;
  console.log(`  the defaults: targets by depth from the paddle (row 1 nearest): ${by.slice(1).map((n, i) => `row ${i + 1}: ${(100 * n / 10000).toFixed(1)}%`).join(', ')}`);
  assert.equal(by[1], 0, 'never the first row');
  const shallow = run('shared, rows 2-3 (shallow)', 300, NN, { depthMin: 2, depthMax: 3 }), deep = run('shared, rows 4-5 (deep)', 300, NN, { depthMin: 4, depthMax: 5 });
  assert.ok(deep.each > shallow.each, 'buried deeper: a longer square');
  run('shared, 3 targets', 300, NN, { targets: 3 }); run('shared, 7 targets', 300, NN, { targets: 7 });
  run('shared, random spread', 300, NN, { spread: 'random' }); run('shared, one clump', 300, NN, { spread: 'cluster' });
  run('shared, 7 rows, targets in rows 4-7', 300, NN, { rows: 7, depthMin: 4, depthMax: 7 }); run('a wall each, 7 rows, targets in rows 4-7', 300, NN, { boards: 'separate', rows: 7, depthMin: 4, depthMax: 7 });
  run('shared, theirs: break (any ball breaks any brick)', 300, NN, { theirs: 'break' });
});
test('brick break: Hard beats Normal, Normal beats Easy (a shared wall)', () => {
  const N = 200, hn = [], ne = [];
  for (let s = 0; s < N; s++) {
    hn.push(race(1000 + s, s % 2 ? { X: 'hard', O: 'normal' } : { X: 'normal', O: 'hard' }).winner === (s % 2 ? 'X' : 'O') ? 1 : 0);
    ne.push(race(2000 + s, s % 2 ? { X: 'normal', O: 'easy' } : { X: 'easy', O: 'normal' }).winner === (s % 2 ? 'X' : 'O') ? 1 : 0);
  }
  console.log(`  hard beats normal ${(100 * avg(hn)).toFixed(1)}%; normal beats easy ${(100 * avg(ne)).toFixed(1)}%`);
  assert.ok(avg(hn) > 0.55); assert.ok(avg(ne) > 0.55);
});
test('brick break: the tuned values are the defaults (meta.js TUNE)', () => {
  assert.deepEqual(Object.fromEntries(M.TUNE.map(f => [f.k, f.def])), Object.fromEntries(E.gameFields('bricks').map(f => [f.k, E.tuneLive('bricks')[f.k]])));
});
