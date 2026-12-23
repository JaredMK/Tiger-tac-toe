'use strict';
// Simulations: Marble Toss (slow, never part of npm test: `npm run sim -- marble`). The computer against itself, 2,000
// squares at Normal, then by setting and by level. The computer's hand error (its aim and its speed) stands in for a
// finger: real play decides the holes' sizes and the speed a marble drops at.
// December 2026 (the roll, v 3), 4,000 squares: Normal v Normal 4.7 turns each (median 4.5), first mover 58%; first to
// 11: 3.9 turns, 60%; 3 marbles a turn 2.8 turns, 60%; 1 marble a turn 8.2 turns, 53%; Hard v Hard 3.3, 58%; Easy v
// Easy 5.5, 58%; corners 3.8 turns, 58%; the ladder (five holes in one line) is a short race the first mover takes
// about 70% of: not the default for that. Hard beats Normal about 74%, Normal Easy about 66% (tests/sim/levels.js).
const test = require('node:test');
const assert = require('node:assert/strict');
const { duel, line } = require('./duel.js');

test('marble: 2,000 squares at Normal: the first mover and the turns each (the defaults)', () => {
  const r = duel('marble', 'normal', 'normal', 2000);
  console.log(line('Normal v Normal', r));
  assert.equal(r.open, 0); assert.ok(r.first >= 0.45 && r.first <= 0.6, `first mover ${r.first}`); assert.ok(r.eachMed >= 3 && r.eachMed <= 6, `median turns ${r.eachMed}`);
});
test('marble: by setting and by level', () => {
  const T = (label, t, a = 'normal', b = 'normal') => console.log(line(label, duel('marble', a, b, 2000, t)));
  T('first to 11', { target: 11 }); T('first to 16', { target: 16 }); T('1 marble a turn', { marbles: 1 }); T('3 marbles a turn', { marbles: 3 });
  T('a marble drops at 24', { drop: 24 }); T('a marble drops at 36', { drop: 36 }); T('no pull', { pull: 0 });
  T('layout ladder', { layout: 'ladder' }); T('layout corners', { layout: 'corners' });
  T('Hard v Hard', null, 'hard', 'hard'); T('Easy v Easy', null, 'easy', 'easy'); T('Hard v Normal', null, 'hard', 'normal'); T('Normal v Hard', null, 'normal', 'hard');
});
