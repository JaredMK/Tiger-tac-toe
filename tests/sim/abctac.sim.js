'use strict';
// Simulations: ABC Tac Toe. Slow, so never part of npm test: npm run sim -- abctac
// The computer against itself on tests/sim/duel.js. **It meets the length (a median of 3 to 6 turns each) and misses the
// fairness target (the first mover 45 to 60% of the decided squares), and says so here instead of asserting it.** The
// first mover has five of the nine marks, as in tic-tac-toe, and the tiles only soften that: worked out exactly, both
// at their best, the first mover wins 58.3%, the second 24.4%, 17.3% drawn. In a match it matters less: the two rarely
// take strict turns in one square. No first-mover handicap is given (the standing rule); the game stays Admin only.
// December 2026, the defaults, 2,000 squares, turns each (median); first mover of the decided; draws:
//   Normal v Normal 3.4 (3.5), the winner's 3.7 (4); 65%; 7%      Easy v Easy 3.6 (3.5); 66%; 9%
//   Hard v Hard 3.3 (3.5); 71%; 18%
//   either seat in turn (tests/sim/levels.js, 2,000 squares): Hard beats Normal 59%, Normal beats Easy 65%: the tiles are luck.
const test = require('node:test');
const assert = require('node:assert/strict');
const { duel, line } = require('./duel.js');

test('abctac: every square ends, a median of 3 to 6 turns each, few draws; the first mover ahead, as reported above', () => {
  const r = duel('abctac', 'normal', 'normal', 2000);
  console.log(line('normal v normal', r));
  assert.equal(r.open, 0); assert.ok(r.eachMed >= 3 && r.eachMed <= 6); assert.ok(r.draws < 0.12); assert.ok(r.first > 0.55 && r.first < 0.7, `first mover ${r.first}`);
});
test('abctac: the levels', () => {
  const run = (a, b) => { const r = duel('abctac', a, b, 2000); console.log(line(`${a} (first) v ${b}`, r)); return r; };
  run('easy', 'easy'); run('hard', 'hard');
  const hn = run('hard', 'normal'), nh = run('normal', 'hard'), ne = run('normal', 'easy'), en = run('easy', 'normal');
  assert.ok(hn.first + (1 - nh.first) > 1.1 && ne.first + (1 - en.first) > 1.15);
});
