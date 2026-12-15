'use strict';
// Simulations: Stop Watch (slow, never part of npm test: `npm run sim -- stopwatch`). The computer against itself, 500
// squares at Normal (the standard), then by setting and by level. The computer's counting error (a share of the target)
// stands in for a person's: 5% at Normal, 3.5% at Hard, 7% at Easy. With the 7/3/1 scoring (1%/3%/10%, December 2026):
// Normal v Normal 3.3 turns each (median 3), first mover 51%; Hard v Normal and Normal v Easy about 64%.
const test = require('node:test');
const assert = require('node:assert/strict');
const { duel, line } = require('./duel.js');

test('stopwatch: 500 squares at Normal: the first mover and the turns each (the defaults)', () => {
  const r = duel('stopwatch', 'normal', 'normal', 500);
  console.log(line('Normal v Normal', r));
  assert.equal(r.open, 0); assert.ok(r.first >= 0.45 && r.first <= 0.6, `first mover ${r.first}`); assert.ok(r.eachMed >= 3 && r.eachMed <= 6, `median turns ${r.eachMed}`);
});
test('stopwatch: by setting and by level', () => {
  const T = (label, t, a = 'normal', b = 'normal') => console.log(line(label, duel('stopwatch', a, b, 6000, t)));
  T('the defaults, 6,000 squares', null);
  T('first to 7', { goal: 7 }); T('first to 12', { goal: 12 }); T('Normal counting 8%', { aiErr: 8 });
  T('Hard v Hard', null, 'hard', 'hard'); T('Easy v Easy', null, 'easy', 'easy'); T('Hard v Normal', null, 'hard', 'normal'); T('Normal v Hard', null, 'normal', 'hard'); T('Normal v Easy', null, 'normal', 'easy'); T('Easy v Normal', null, 'easy', 'normal');
});
