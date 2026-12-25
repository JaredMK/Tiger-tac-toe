'use strict';
// Simulations: Tall Order (slow, never part of npm test: `npm run sim -- tallorder`). The computer against itself, 500
// squares at Normal, then by setting and by level. The computer's timing error stands in for a finger's: 72 ms at
// Normal, 60 at Hard, 86 at Easy. A wide, slow block makes every run about as long as the last and the first to move
// wins 70-80% (width 34, speed 60: 83%); the narrow fast block's real chance of a miss on any drop is what brings it
// under 60%.
const test = require('node:test');
const assert = require('node:assert/strict');
const { duel, line } = require('./duel.js');

test('tallorder: 500 squares at Normal: the first mover and the turns each (the defaults)', () => {
  const r = duel('tallorder', 'normal', 'normal', 500);
  console.log(line('Normal v Normal', r));
  assert.equal(r.open, 0); assert.ok(r.first >= 0.45 && r.first <= 0.6, `first mover ${r.first}`); assert.ok(r.eachMed >= 3 && r.eachMed <= 6, `median turns ${r.eachMed}`);
});
test('tallorder: by setting and by level', () => {
  const T = (label, t, a = 'normal', b = 'normal') => console.log(line(label, duel('tallorder', a, b, 3000, t)));
  T('the defaults, 3,000 squares', null);
  T('7 floors to win', { goal: 7 }); T('12 floors', { goal: 12 }); T('a miss knocks 2 floors off', { crumble: 2 }); T('no crumble', { crumble: 0 });
  T('a wider, slower block (width 34, speed 60)', { width: 34, speed: 60 }); T('speed 100', { speed: 100 }); T('speed 140', { speed: 140 });
  T('Hard v Hard', null, 'hard', 'hard'); T('Easy v Easy', null, 'easy', 'easy'); T('Hard v Normal', null, 'hard', 'normal'); T('Normal v Hard', null, 'normal', 'hard'); T('Normal v Easy', null, 'normal', 'easy'); T('Easy v Normal', null, 'easy', 'normal');
});
