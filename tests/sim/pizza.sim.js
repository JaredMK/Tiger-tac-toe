'use strict';
// Simulations: Pizza Chef (slow, never part of npm test: `npm run sim -- pizza`). The computer against itself, 500 squares
// at Normal (the standard), then by setting and by level. Its cutting error in degrees stands in for a person's eye and
// finger: 5 at Normal, 4 at Hard, 6.5 at Easy (at the chef's 110 degrees a second, 45 ms late is 5 degrees). December 2026:
// 8 slices, Normal v Normal 3.7 turns each (median 4), first mover 50%; 4 slices 2.9 (3), 6 3.4 (3), 12 4.1 (4); Hard v
// Normal 72%, Normal v Easy 75%.
const test = require('node:test');
const assert = require('node:assert/strict');
const { duel, line } = require('./duel.js');

test('pizza: 500 squares at Normal: the first mover and the turns each, at every number of slices', () => {
  for (const slices of ['8', '4', '6', '12']) {
    const r = duel('pizza', 'normal', 'normal', 500, { slices });
    console.log(line(`${slices} slices, Normal v Normal`, r));
    assert.equal(r.open, 0); assert.ok(r.first >= 0.45 && r.first <= 0.6, `first mover ${r.first}`); assert.ok(r.eachMed >= 2.5 && r.eachMed <= 6, `median turns ${r.eachMed}`);
  }
});
test('pizza: by setting and by level', () => {
  const T = (label, t, a = 'normal', b = 'normal') => console.log(line(label, duel('pizza', a, b, 3000, t)));
  T('the defaults, 3,000 squares', null); T('equal turns off', { even: 'off' }); T('first to 15', { goal: 15 }); T('a hand 8 degrees off', { aiErr: 8 });
  T('Hard v Hard', null, 'hard', 'hard'); T('Easy v Easy', null, 'easy', 'easy');
});
