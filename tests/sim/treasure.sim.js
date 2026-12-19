'use strict';
// npm run sim -- treasure. For ten equally likely keys, attempts 1/3/5/7/9 win
// for the first player, 2/4/6/8 win for the second, and the tenth is a draw.
// The median decided chest takes five picks (2.5 turns each). No level has
// information that could make a particular key better than another.
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const { duel, line } = require('./duel.js');
const { prizeById } = require('../../src/games/treasure/prizes.js');

test('treasure: 500 Normal vs Normal squares follow the ten-key odds', () => {
  const r = duel('treasure', 'normal', 'normal', 500);
  console.log(line('Normal vs Normal', r));
  assert.equal(r.open, 0);
  assert.ok(r.first >= .45 && r.first <= .60);
  assert.ok(r.eachMed >= 2 && r.eachMed <= 3);
  assert.ok(r.draws >= .05 && r.draws <= .15);
});
test('treasure: a rare prize about once in fifty and a fair answer position', () => {
  const rng = E.makeRng('rare-keys'), n = 25000;
  let rare = 0;
  const positions = Array(10).fill(0);
  for (let i = 0; i < n; i++) {
    const m = E.newMini('treasure', rng);
    if (prizeById(m.prize).rare) rare++;
    positions[m.order.indexOf(m.answer)]++;
  }
  console.log(`Rare prizes: ${rare}/${n}`);
  assert.ok(rare / n > .015 && rare / n < .025);
  for (const count of positions) assert.ok(count / n > .09 && count / n < .11);
});
