'use strict';
// Simulations: Balloon Launch (slow, never part of npm test: `npm run sim -- balloon`). The computer against itself,
// 500 squares at Normal (the standard), then by target and by level. A game of luck with one decision (when to let
// go): Hard, which plays the solved race, beats Normal only about 59%, and that is as far as the luck allows.
const test = require('node:test');
const assert = require('node:assert/strict');
const { duel, line } = require('./duel.js');

test('balloon: 500 squares at Normal: the first mover and the turns each (the defaults)', () => {
  const r = duel('balloon', 'normal', 'normal', 500);
  console.log(line('Normal v Normal, first to 20 (the default)', r));
  assert.equal(r.open, 0); assert.ok(r.first >= 0.45 && r.first <= 0.6, `first mover ${r.first}`); assert.ok(r.eachMed >= 3 && r.eachMed <= 6, `median turns ${r.eachMed}`);
});
test('balloon: by target and by level', () => {
  for (const t of [12, 15, 20, 25, 30]) console.log(line(`Normal, target ${t}`, duel('balloon', 'normal', 'normal', 3000, { target: t })));
  for (const [a, b] of [['hard', 'hard'], ['easy', 'easy'], ['hard', 'normal'], ['normal', 'hard'], ['normal', 'easy'], ['easy', 'normal']]) console.log(line(`${a} v ${b}`, duel('balloon', a, b, 3000)));
});
