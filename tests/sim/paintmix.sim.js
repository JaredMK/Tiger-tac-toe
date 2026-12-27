'use strict';
// Simulations: Paint Mix. Slow, so never part of npm test:
// npm run sim -- paintmix
// The computer against itself on tests/sim/duel.js. The computer's level is its eye for color: the share of all 461
// possible mixes (6 squirts) it weighs before it takes the nearest (Easy 2.5%, Normal 4%, Hard 7%); it stands in for a
// person's eye, so real play decides the bands. 26 December 2026, Jared's numbers: a perfect 100% match scores 5, first
// to 12 (3,000 squares a line):
//   the defaults (12 points, bands 95/85/70 for 3/2/1, 100% for 5, equal turns on, difficulty 2), Normal v Normal: 7.3
//     turns each (median 7), first mover 49.3%, draws 0.5%. **Longer than the 3 to 6 turns aimed for**, as asked: Normal
//     makes a perfect match in 5% of its mixes only (Hard 9.5%), 1.5 points a mix; whoever makes one more
//     often is done sooner (three perfect mixes win). First to 7 without the 5 ran 5.0 turns each.
//   10 points: 6.0 turns (median 6), 50.1%; 14 points: 8.5 (8), 48.9%
//   equal turns off: 7.0 turns (median 7), first mover 56.5% (10 points: 57.9%; an eye of 8%: 60.3%): every mix adds
//     about the same, so the first to mix gains and a surer eye makes it worse. So equal turns is on by default: the
//     other player answers, more points takes it, then the nearer of the two last mixes; a draw only when level on both.
//   difficulty 1: 7.4 turns (median 7), 50.0%; difficulty 3: 7.1 (7), 48.9%; 8 squirts: 5.7 (6), 50.1%; bands 95/90/80:
//     9.5 (9), 50.1%
//   Easy v Easy: 8.6 turns (median 9), 48.7%; Hard v Hard: 5.9 (6), 51.1%
//   Hard beats Normal about 74%, Normal Easy about 67% (Easy at 2%: 79%, a longer square sets the levels further apart)
//   Mixes per turn (the admin's, 1 by default; 27 December 2026): 2 mixes, first to 12: 3.9 turns each (median 4), first
//     mover 49.1%, draws 0.3%, so the 12 points stay right for 2; 16 points 5.1 (5); 20 points 6.4 (6; equal turns off:
//     60.0%); 3 mixes, 20 points: 4.4 (4), 49.9%; 28: 6.1 (6). 2 mixes at 12: Hard beats Normal 76%, Normal Easy 67%
//   Hard at 100% (every mix weighed: always the perfect one): both perfect, a draw every time (equal turns off: the
//     first to mix takes every square), so Hard is left a fallible eye
// A note on the targets: the pair for a round is drawn together until the two colors are well apart. When only the
// second player's was drawn again, theirs came out measurably harder (fewer dark, crowded colors: 17.7 recipes within
// 85% against 20.6) and the first to mix won 56% even with equal turns.
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const M = require('../../src/games/paintmix/meta.js');
const { duel, line } = require('./duel.js');

test('paintmix: the defaults (12 points, a perfect match worth 5, equal turns): a median of 6 to 8 turns each (over the 3 to 6 aimed for: see the header), the first mover 45 to 60% of the decided squares, few draws', () => {
  const r = duel('paintmix', 'normal', 'normal', 3000);
  console.log(line('the defaults', r));
  assert.equal(r.open, 0); assert.ok(r.eachMed >= 6 && r.eachMed <= 8, `median ${r.eachMed}`); assert.ok(r.first >= 0.45 && r.first <= 0.6, `first mover ${(100 * r.first).toFixed(1)}%`); assert.ok(r.draws < 0.03, `draws ${(100 * r.draws).toFixed(1)}%`);
});
test('paintmix: by setting and by level (reported)', () => {
  const T = (label, t, a = 'normal', b = 'normal', n = 3000) => console.log(line(label, duel('paintmix', a, b, n, t)));
  T('equal turns off', { even: 'off' });
  for (const target of [10, 14]) { T(`${target} points`, { target }); T(`${target} points, equal turns off`, { target, even: 'off' }); }
  for (const [moves, target] of [[2, 12], [2, 16], [2, 20], [3, 20], [3, 28]]) T(`${moves} mixes per turn, ${target} points`, { moves, target });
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
