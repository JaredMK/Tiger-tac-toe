'use strict';
// Simulations: Page Turner (slow, never part of npm test: `npm run sim -- pageturn`). The computer against itself, 500
// squares at Normal (the standard), then by setting and by level. The computer's judging error (a share of the book,
// a normal spread) stands in for a person's eye on the page blocks: 4% at Normal, 2.5% at Hard, 6% at Easy.
const test = require('node:test');
const assert = require('node:assert/strict');
const { duel, line } = require('./duel.js');

test('pageturn: 500 squares at Normal: the first mover and the turns each (the defaults)', () => {
  const r = duel('pageturn', 'normal', 'normal', 500);
  console.log(line('Normal v Normal', r));
  assert.equal(r.open, 0); assert.ok(r.first >= 0.45 && r.first <= 0.6, `first mover ${r.first}`); assert.ok(r.eachMed >= 3 && r.eachMed <= 6, `median turns ${r.eachMed}`);
});
test('pageturn: by setting and by level', () => {
  const T = (label, t, a = 'normal', b = 'normal') => console.log(line(label, duel('pageturn', a, b, 3000, t)));
  T('the defaults, 3,000 squares', null);
  T('first to 6', { goal: 6 }); T('first to 10', { goal: 10 }); T('equal turns off', { even: 'off' });
  T('Hard v Hard', null, 'hard', 'hard'); T('Easy v Easy', null, 'easy', 'easy'); T('Hard v Normal', null, 'hard', 'normal'); T('Normal v Hard', null, 'normal', 'hard'); T('Normal v Easy', null, 'normal', 'easy'); T('Easy v Normal', null, 'easy', 'normal');
});
