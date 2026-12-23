'use strict';
// Simulations: Stack Trail (slow, never part of npm test: `npm run sim -- strail`). The computer against itself, 500
// squares at Normal (the standard: first mover 45-60%, a median of 3 to 6 turns each), then by setting and level.
// The corners' own chips are what bring it into range: from plain stones alone a square runs a median 7 turns each;
// three in a row was over in 2 to 3.5 turns with the first mover on 80 to 93%, so four is the fewest the setting allows.
const test = require('node:test');
const assert = require('node:assert/strict');
const { duel, line } = require('./duel.js');

test('strail: 500 squares at Normal (the defaults: 4x4, 4 in a row, 10 chips each): the turns and the first mover are in range', () => {
  const r = duel('strail', 'normal', 'normal', 500);
  console.log(line('Normal v Normal', r));
  assert.equal(r.open, 0); assert.ok(r.eachMed >= 3 && r.eachMed <= 6, `median turns ${r.eachMed}`);
  assert.ok(r.first >= 0.45 && r.first <= 0.6, `first mover ${r.first}`); assert.ok(r.draws < 0.05, `draws ${r.draws}`);
});
test('strail: by setting and level', () => {
  const T = (label, t, a = 'normal', b = 'normal', n = 300) => console.log(line(label, duel('strail', a, b, n, t)));
  T('no chips on the corners', { own: 'off' }); T('8 chips each', { chips: 8 }); T('3 stones a corner', { start: 3 }); T('1 stone a corner', { start: 1 });
  T('5x5', { size: 5 }); T('5x5, 5 in a row, 12 chips', { size: 5, line: 5, chips: 12 });
  T('Hard v Hard', null, 'hard', 'hard', 150); T('Easy v Easy', null, 'easy', 'easy');
});
