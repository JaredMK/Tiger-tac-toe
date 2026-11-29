'use strict';
// Simulations: Hibachi Chef (slow, never part of npm test: `npm run sim -- hibachi-chef`). The computer against itself,
// 500 squares at Normal (the batch's standard: first mover 45-60%, median 3-6 turns each), then by setting.
// Pure luck (a random standing diner at every level), a throw a turn: a "turn each" is a throw each.
// The defaults (5 diners, 3 to win): Normal v Normal 7.04 turns each (median 6.5), first mover 53.0% (500); 7.07 (median
// 6.5), 52.9% over 20,000. The first mover is inside the standard; the median is just over it (6.5 against 3-6): **it
// does not meet the length target at the defaults, and this file says so instead of asserting it** (the defaults are the
// brief's, not tuned). What would: 5 diners and 2 to win (median 4.5, 52.9%), or 4 diners and 2 to win (median 3.5,
// 54.4%). 4 diners and 3 to win draws 59% of squares (2-2 with nobody standing); 3 diners and 2 to win is short (2.5, 60%).
const test = require('node:test');
const assert = require('node:assert/strict');
const { duel, line } = require('./duel.js');

test('hibachi-chef: 500 squares at Normal: the first mover and the turns each (the defaults)', () => {
  const r = duel('hibachi-chef', 'normal', 'normal', 500);
  console.log(line('Normal v Normal', r));
  assert.equal(r.open, 0); assert.ok(r.first >= 0.45 && r.first <= 0.6, `first mover ${r.first}`);
  assert.ok(r.eachMed >= 6 && r.eachMed <= 7.5, `median turns ${r.eachMed}: the defaults run a little long (see the header)`);
});
test('hibachi-chef: by setting', () => {
  const S = (label, t) => console.log(line(label, duel('hibachi-chef', 'normal', 'normal', 20000, t)));
  S('defaults: 5 diners, 3 to win (20,000)', null);
  S('5 diners, 2 to win', { goal: 2 }); S('4 diners, 2 to win', { diners: 4, goal: 2 }); S('4 diners, 3 to win', { diners: 4 });
  S('3 diners, 2 to win', { diners: 3, goal: 2 }); S('6 diners, 3 to win', { diners: 6 }); S('7 diners, 4 to win', { diners: 7, goal: 4 });
});
