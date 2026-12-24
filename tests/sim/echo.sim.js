'use strict';
// Echo (v 2, the bet): Normal v Normal over 500 squares (npm run sim -- echo). Targets: first mover 45-60%, a median
// of 3-6 turns each.
const test = require('node:test');
const assert = require('node:assert/strict');
const { duel, line } = require('./duel.js');

test('echo: the bet, Normal v Normal', () => {
  const r = duel('echo', 'normal', 'normal', 500);
  console.log(line('echo normal', r));
  for (const [lab, a, b, t] of [['hard', 'hard', 'hard'], ['easy', 'easy', 'easy'], ['target 20', 'normal', 'normal', { target: 20 }], ['target 30', 'normal', 'normal', { target: 30 }]]) console.log(line('echo ' + lab, duel('echo', a, b, 300, t)));
  assert.ok(r.first >= 0.45 && r.first <= 0.6, `first mover ${r.first}`);
  assert.ok(r.eachMed >= 3 && r.eachMed <= 6, `median turns each ${r.eachMed}`);
});
