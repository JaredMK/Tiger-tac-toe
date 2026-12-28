'use strict';
// Simulations: Chase Around. Slow, so never part of npm test:
// npm run sim -- chase
// The computer against itself on tests/sim/duel.js (the targets: a median of 3 to 6 turns each, the first mover 45 to
// 60% of the decided squares). Hard and Normal look three plays ahead with the deck as it stands and judge the rest by
// the solved long view (ai.js), Normal slipping 35% of the time; Easy a rule of thumb slipping 70%.
// 25 December 2026, ONE deck of 20 cards (four of each kind, a card played used up) on 14 spaces (cards.js):
//   Normal v Normal 4.7 turns each (median 4.5), first mover 54 to 56%, every square decided; squares end by Sprint 35%,
//   the 3rd Trap 22%, Jog 15%, Slingshot 13%, Warm-up 11%, backing in 3%; the deck is shuffled in one square in twenty.
//   Hard v Hard 5.9 (median 6), 60%. Easy v Easy 4.3 (3.5), 51%. levels.js: Hard v Normal 74%, Normal v Easy 69%.
//   The Trap never winning: 5.1 turns (52%). One player alone takes 4.5 turns.
// 28 December 2026, pass the card (Jared; `pass` on by default: the card not played goes to the other player, who draws
// one to go with it): Normal v Normal 4.6 turns each (median 4.5), first mover 54 to 56%; the card handed on is the one
//   played 43% of the time; squares end by Sprint 37%, the 3rd Trap 21%, Jog 15%, Slingshot 13%, Warm-up 10%, backing in
//   4%. Hard v Hard 6.3 to 6.5 turns, 63% (Hard plays the card handed on only 17% of the time, and is squeezed into
//   backing in one square in ten). Hard v Normal 74%, Normal v Easy 74% with Normal slipping 28% (35% gave 78%).
//   `pass` off is the game above.
// The first table (CHASE_FIRST: 18 spaces, the Trap doing nothing twice) ended two squares in three by the 3rd Trap:
//   running forward is attack and defence at once, so the chase alone does not end a square.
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
  for (const [n, t, l] of [['hard v hard', null, 'hard'], ['easy v easy', null, 'easy'], ['the first table', CHASE_FIRST], ['12 spaces', { spaces: 12 }], ['16 spaces', { spaces: 16 }], ['18 spaces', { spaces: 18 }], ['three of each kind', { warmOdds: 3, slingOdds: 3, trapOdds: 3, jogOdds: 3, sprintOdds: 3 }], ['the Trap never wins', { trapWins: 'off' }], ['two of a kind can come up', { twins: 'on' }], ['the card not played goes back in the deck', { pass: 'off' }]]) console.log(line(n, duel('chase', l || 'normal', l || 'normal', 1500, t || undefined)));
});
