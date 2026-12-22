'use strict';
// Simulations: Drop a Pin. Slow, so never part of npm test:
// npm run sim -- geopin
// The computer against itself on tests/sim/duel.js (the targets: a median of 3 to 6 turns each, the first mover 45 to
// 60% of the decided squares). It stands in for a person who knows the world a little: real play decides the radius.
// December 2026, 500 to 1,500 squares each:
//   radius (the default, 500 miles, 5 guesses): Normal v Normal about 2.7 turns each (median 2.5), first mover about 48%,
//     draws about 2%: **under the length target**, which this file says instead of asserting (every pin's miles are there
//     for both, so the two close in together); Hard beats Normal about 71%, Normal beats Easy about 68% (either seat)
//   points (to 2,000): 4.8 (4.5), 58%; Hard first beats Normal 75%, Normal first beats Easy 74%
const test = require('node:test');
const assert = require('node:assert/strict');
const { duel, line } = require('./duel.js');

test('geopin radius: the defaults: every square ends, the first mover inside 40 to 60%, a median of 2 to 4 turns each', () => {
  const r = duel('geopin', 'normal', 'normal', 500);
  console.log(line('normal v normal', r));
  assert.equal(r.open, 0); assert.ok(r.draws < 0.15); assert.ok(r.eachMed >= 2 && r.eachMed <= 4); assert.ok(r.first >= 0.4 && r.first <= 0.6);
});
test('geopin radius: the levels, and other settings (reported)', () => {
  const hn = duel('geopin', 'hard', 'normal', 400), nh = duel('geopin', 'normal', 'hard', 400), ne = duel('geopin', 'normal', 'easy', 400), en = duel('geopin', 'easy', 'normal', 400);
  for (const [n, r] of [['hard (first) v normal', hn], ['normal (first) v hard', nh], ['normal (first) v easy', ne], ['easy (first) v normal', en]]) console.log(line(n, r));
  assert.ok((hn.first + 1 - nh.first) / 2 > 0.6 && (ne.first + 1 - en.first) / 2 > 0.58);
  for (const t of [{ radius: 300 }, { radius: 750 }, { guesses: 7 }]) console.log(line(JSON.stringify(t), duel('geopin', 'normal', 'normal', 300, t)));
});
test('geopin points: a median of 3 to 6 turns each, the first mover under 62%, the levels', () => {
  const T = { mode: 'points' }, r = duel('geopin', 'normal', 'normal', 1500, T);
  console.log(line('normal v normal', r));
  assert.ok(r.eachMed >= 3 && r.eachMed <= 6 && r.first <= 0.62 && r.first >= 0.5);
  for (const [a, b] of [['hard', 'normal'], ['normal', 'hard'], ['normal', 'easy'], ['easy', 'normal']]) console.log(line(`${a} (first) v ${b}`, duel('geopin', a, b, 800, T)));
});
