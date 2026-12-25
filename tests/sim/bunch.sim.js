'use strict';
// Simulations: Bunch Pop (slow, never part of npm test: `npm run sim -- bunch`). The computer against itself, 500
// squares at Normal, then by moves per turn, board, colors and level.
// What chose the defaults (8x8, five colors, 2 taps per turn, 35 to win, equal turns on):
// - Equal turns on: every tap adds about the same (3.7 blocks with five colors), so a plain race to the target gives
//   the first to move 82%; with the answering turn it is 54%, with 7.6% of squares tied (a tie resets the square).
// - 35 to win at 2 taps per turn: 4.7 turns each (median 5). 30: 4.0 turns; 40: 5.4.
// - Moves per turn and a target that keeps a square about 5 turns each: 1 tap, 18 to win: 4.6 turns, first mover
//   57.5%, 14% tied; 3 taps, 55: 5.1 turns, 59%; 4 taps, 70: 4.9, 60%; 5 taps, 90: 5.1, 62%. (3 taps at the default 35
//   is about 3 turns each.) More taps per turn favor the first to move a little: the board they are handed is fresh.
// - Board: 10x10 4.3 turns, 56%; 6x6 5.3, 54%. Colors: four 3.7 turns, 47%; six 5.6 turns and 67% for the first
//   mover (bunches are small, so the first tap of a fresh board is worth the most: not the default).
// - Bunches of 3 or more only: 4.6 turns, 55%.
// Levels (300 squares): Hard beats Normal 75%, Normal beats Easy 71%. Hard v Hard 4.4 turns, 54%; Easy 4.7, 55%.
const test = require('node:test');
const assert = require('node:assert/strict');
const { duel, line } = require('./duel.js');
const N = +process.env.N || 500;

test('bunch: Normal v Normal at the defaults: 3 to 6 turns each, the first mover 45 to 60%', () => {
  const r = duel('bunch', 'normal', 'normal', N);
  console.log(line('the defaults', r));
  assert.ok(r.eachMed >= 3 && r.eachMed <= 6, 'median turns each ' + r.eachMed);
  assert.ok(r.first >= 0.45 - 0.03 && r.first <= 0.6 + 0.03, 'first mover ' + r.first);
  assert.equal(r.open, 0, 'every square ends');
});

test('bunch: the other settings (for information)', () => {
  const run = (label, tune, a = 'normal', b = 'normal') => console.log(line(label, duel('bunch', a, b, N, tune)));
  for (const [m, t] of [[1, 18], [3, 55], [4, 70], [5, 90], [2, 30], [2, 40]]) run(`${m} taps per turn, ${t} to win`, { moves: m, target: t });
  run('equal turns off', { even: 'off' }); run('Hard v Hard', {}, 'hard', 'hard'); run('Easy v Easy', {}, 'easy', 'easy');
  run('10x10', { size: 10 }); run('6x6', { size: 6 }); run('four colors', { colors: 4 }); run('six colors', { colors: 6 }); run('bunches of 3 or more', { minGroup: 3 });
});
