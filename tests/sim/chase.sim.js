'use strict';
// Simulations: Chase Around. Slow, so never part of npm test:
// npm run sim -- chase
// The computer against itself on tests/sim/duel.js (the targets: a median of 3 to 6 turns each, the first mover 45 to
// 60% of the decided squares). Hard and Normal play the exact solution (ai.js solve), Normal slipping 35% of the time,
// Easy a rule of thumb slipping 70%.
// 24 December 2026, the second table of cards on 14 spaces (cards.js), 3,000 squares each:
//   Normal v Normal 4.0 turns each (median 4), first mover 54%, every square decided; seven squares in ten end by a
//   catch, the rest by the 3rd Trap. Hard v Hard 4.6 (median 4.5), 60%. Easy v Easy 3.8 (3.5), 50%.
//   Hard first beats Normal 76%, second 63%; Normal first beats Easy 71.5%, second 66% (levels.js: 69% and 66 to 71%).
//   12 spaces 3.3 turns (52%); 16: 4.6 (57.5%); 18: 4.7 (58%); the Trap never winning: 4.6 turns (53%): the chase
//   ends a square by itself now. One player alone takes 4.8 turns.
// The first table (CHASE_FIRST: 18 spaces, the Trap doing nothing twice): Normal v Normal 7.2 turns each (median 7),
//   first mover 59-60%, two squares in three ended by the 3rd Trap (three in four at perfect play); with the Trap never
//   winning 10.9 turns each and one square in a hundred past 31: running forward is attack and defence at once, so the
//   chase alone does not end a square.
const test = require('node:test');
const assert = require('node:assert/strict');
const { duel, line } = require('./duel.js');
const { CHASE_FIRST } = require('../../src/games/chase/cards.js');

test('chase: the defaults: every square decided, the first mover 45 to 60%, a median of 3 to 6 turns each', () => {
  const r = duel('chase', 'normal', 'normal', 3000);
  console.log(line('normal v normal', r));
  assert.equal(r.open, 0); assert.equal(r.draws, 0); assert.ok(r.eachMed >= 3 && r.eachMed <= 6, `median ${r.eachMed}`); assert.ok(r.first >= 0.45 && r.first <= 0.6, `first mover ${(100 * r.first).toFixed(1)}%`);
});
test('chase: the levels: Hard beats Normal and Normal beats Easy from the first seat, and hold their own from the second', () => {
  const hn = duel('chase', 'hard', 'normal', 1000), nh = duel('chase', 'normal', 'hard', 1000), ne = duel('chase', 'normal', 'easy', 1000), en = duel('chase', 'easy', 'normal', 1000);
  for (const [n, r] of [['hard (first) v normal', hn], ['normal (first) v hard', nh], ['normal (first) v easy', ne], ['easy (first) v normal', en]]) console.log(line(n, r));
  assert.ok(hn.first > 0.62 && ne.first > 0.62 && nh.first < 0.53 && en.first < 0.53);
});
test('chase: other settings (reported)', () => {
  for (const [n, t, l] of [['hard v hard', null, 'hard'], ['easy v easy', null, 'easy'], ['the first table', CHASE_FIRST], ['12 spaces', { spaces: 12 }], ['16 spaces', { spaces: 16 }], ['18 spaces', { spaces: 18 }], ['Trap an even share', { trapOdds: 3, slingOdds: 3 }], ['the Trap never wins', { trapWins: 'off' }], ['two of a kind can come up', { twins: 'on' }]]) console.log(line(n, duel('chase', l || 'normal', l || 'normal', 1500, t || undefined)));
});
