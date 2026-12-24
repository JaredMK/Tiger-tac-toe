'use strict';
// Shelves (v 2, the wheel): Normal v Normal over 500 squares (npm run sim -- shelves). Targets: first mover 45-60%, a
// median of 3-6 turns each.
const test = require('node:test');
const assert = require('node:assert/strict');
const { duel, line } = require('./duel.js');

test('shelves: the wheel, Normal v Normal', () => {
  const r = duel('shelves', 'normal', 'normal', 500);
  console.log(line('shelves normal', r));
  for (const [lab, a, b, t] of [['hard', 'hard', 'hard'], ['easy', 'easy', 'easy'], ['7 shelves', 'normal', 'normal', { n: 7 }], ['shelves of 3', 'normal', 'normal', { per: 3 }]]) console.log(line('shelves ' + lab, duel('shelves', a, b, 300, t)));
  assert.ok(r.first >= 0.45 && r.first <= 0.6, `first mover ${r.first}`);
  assert.ok(r.eachMed >= 3 && r.eachMed <= 6, `median turns each ${r.eachMed}`);
});
