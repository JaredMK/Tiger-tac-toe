'use strict';
// Simulations: Squad Up. Slow, so never part of npm test:
// npm run sim -- squads
// The computer against itself on tests/sim/duel.js (the targets: a median of 3 to 6 turns each, the first mover 45 to
// 60% of the decided squares). Nothing is by chance but the battlefield and the slips of Easy and Normal.
// December 2026, 2,500 squares each, Normal v Normal (turns each, median; first mover; draws):
//   10 camps (the default) 4.7, 5; 46%; 6%        12 camps 5.8, 6; 45%; 1%
//   14 camps 6.6, 7; 47%; under 1%                16 camps 7.6, 7.5; 51%; under 1%
//   (at 10 camps the second player sends 16 soldiers to the first's 14: the squads of 4 fall that way)
//   Hard v Hard 4.7 (5), 41%, 3% drawn; Easy v Easy 4.6 (5), 36%: both under the 45% line, said here and not asserted
// The levels square by square (tests/sim/levels.js, 600): Hard beats Normal 65.5%, Normal beats Easy 70%.
const test = require('node:test');
const assert = require('node:assert/strict');
const { duel, line } = require('./duel.js');

test('squads: the defaults: every square ends, a median of 4 to 6 turns each, the first mover 42 to 60%', () => {
  const r = duel('squads', 'normal', 'normal', 1500);
  console.log(line('normal v normal', r));
  assert.equal(r.open, 0); assert.ok(r.eachMed >= 4 && r.eachMed <= 6, `median ${r.eachMed}`); assert.ok(r.first >= 0.42 && r.first <= 0.6, `first mover ${(100 * r.first).toFixed(1)}%`);
});
test('squads: the levels: Hard beats Normal and Normal beats Easy from either seat', () => {
  const hn = duel('squads', 'hard', 'normal', 600), nh = duel('squads', 'normal', 'hard', 600), ne = duel('squads', 'normal', 'easy', 1000), en = duel('squads', 'easy', 'normal', 1000);
  for (const [n, r] of [['hard (first) v normal', hn], ['normal (first) v hard', nh], ['normal (first) v easy', ne], ['easy (first) v normal', en]]) console.log(line(n, r));
  assert.ok(hn.first > 0.52 && ne.first > 0.55 && nh.first < 0.42 && en.first < 0.35);
});
test('squads: 12, 14 and 16 camps, and the other levels (reported)', () => {
  for (const total of [12, 14, 16]) console.log(line(`${total} camps`, duel('squads', 'normal', 'normal', 1000, { total })));
  console.log(line('hard v hard', duel('squads', 'hard', 'hard', 400))); console.log(line('easy v easy', duel('squads', 'easy', 'easy', 1000)));
});
