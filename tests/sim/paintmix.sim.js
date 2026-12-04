'use strict';
// Simulations: Paint Mix. Slow, so never part of npm test:
// npm run sim -- paintmix
// The computer against itself on tests/sim/duel.js (the targets: a median of 3 to 6 turns each, the first mover 45 to
// 60% of the decided squares). The computer's level is its eye for colour: the share of all 461 possible mixes (6
// squirts) it weighs before it takes the nearest (Easy 1%, Normal 3%, Hard 12%); it stands in for a person's eye, so
// real play decides the bands. December 2026 (3,000 squares a line unless said):
//   the defaults (7 points, bands 95/85/70 for 3/2/1, equal turns on, difficulty 2), Normal v Normal: 4.96 turns each
//     (median 5), first mover 50.2%, draws 0.4%
//   equal turns off: 4.67 turns each (median 4.5), first mover 59.7% (6 points: 3.93, 59.7%; 8 points: 5.41, 60.3%):
//     every mix adds about the same (1.4 points), so both finish on the same round of theirs in two squares of five;
//     and a surer eye makes it worse (an eye of 5%: 61.8%; of 8%: 65.8%). So equal turns is on by default: the
//     other player answers, more points takes it, then the nearer of the two last mixes; a draw only when level on both.
//   6 points (equal turns on): 4.22 turns (median 4), 50.2%; 8 points: 5.71 (median 6), 51.2%
//   difficulty 1: 5.25 turns (median 5), 49.7%; difficulty 3: 4.69 (median 5), 49.4%
//   Easy v Easy: 7.9 turns (median 8), 49.2%; Hard v Hard (12%): 3.44 turns (median 3), 50.5%, draws 1.6%; Hard first v
//     Normal: 90%; 8 squirts: 3.86 turns (median 4), 50.3%; bands 95/90/80: 6.87 turns (median 7)
//   Hard at 100% (every mix weighed: always the perfect one): 3 turns every square and, both perfect, a draw every time
//     (equal turns off: the first to mix takes every square), so Hard is left a fallible eye
//   Normal first v Easy: 88%; Easy first v Normal: 13.5%
// A note on the targets: the pair for a round is drawn together until the two colours are well apart. When only the
// second player's was drawn again, theirs came out measurably harder (fewer dark, crowded colours: 17.7 recipes within
// 85% against 20.6) and the first to mix won 56% even with equal turns.
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const M = require('../../src/games/paintmix/meta.js');
const { duel, line } = require('./duel.js');

test('paintmix: the defaults (7 points, equal turns): a median of 3 to 6 turns each, the first mover 45 to 60% of the decided squares, few draws', () => {
  const r = duel('paintmix', 'normal', 'normal', 3000);
  console.log(line('the defaults', r));
  assert.equal(r.open, 0); assert.ok(r.eachMed >= 3 && r.eachMed <= 6, `median ${r.eachMed}`); assert.ok(r.first >= 0.45 && r.first <= 0.6, `first mover ${(100 * r.first).toFixed(1)}%`); assert.ok(r.draws < 0.03, `draws ${(100 * r.draws).toFixed(1)}%`);
});
test('paintmix: by setting and by level (reported)', () => {
  const T = (label, t, a = 'normal', b = 'normal', n = 3000) => console.log(line(label, duel('paintmix', a, b, n, t)));
  T('equal turns off', { even: 'off' });
  for (const target of [6, 8]) { T(`${target} points`, { target }); T(`${target} points, equal turns off`, { target, even: 'off' }); }
  for (const diff of [1, 3]) T(`difficulty ${diff}`, { diff });
  T('8 squirts', { squirts: 8 }); T('bands 95/90/80', { band2: 90, band3: 80 });
  for (const see of [5, 8]) T(`an eye of ${see}%, equal turns off`, { aiSee: see, even: 'off' });
  T('Easy v Easy', null, 'easy', 'easy'); T('Hard v Hard', null, 'hard', 'hard'); T('Hard (100%) v Hard (100%)', { aiSeeHard: 100 }, 'hard', 'hard', 500);
  T('Hard v Normal', null, 'hard', 'normal'); T('Normal v Hard', null, 'normal', 'hard'); T('Normal v Easy', null, 'normal', 'easy'); T('Easy v Normal', null, 'easy', 'normal');
});
test('paintmix: the two players\' targets are as hard as each other (the recipes within 85% of a target, X\'s against O\'s)', () => {
  const R = require('../../src/games/paintmix/rules.js'), all = R.paintAll(6).map(m => R.paintMix(m)), near = { X: 0, O: 0 };
  for (let g = 0; g < 1500; g++) { const m = E.newMini('paintmix', E.makeRng('fair' + g)); for (const p of ['X', 'O']) { const t = R.paintTarget(m, p, g % 5).c; near[p] += all.filter(c => R.paintMatch(c, t) >= 85).length; } }
  console.log(`  recipes within 85% of a target: X ${(near.X / 1500).toFixed(1)}, O ${(near.O / 1500).toFixed(1)}`);
  assert.ok(Math.abs(near.X - near.O) / near.X < 0.08);
});
test('paintmix: the tuned values are the defaults (meta.js TUNE)', () => {
  assert.deepEqual(Object.fromEntries(M.TUNE.map(f => [f.k, f.def])), Object.fromEntries(M.TUNE.map(f => [f.k, E.tuneLive('paintmix')[f.k]])));
});
