'use strict';
// Simulations: Maze Paint. Slow, so never part of npm test:
// npm run sim -- mpaint
// The computer against itself on tests/sim/duel.js (the targets: a median of 3 to 6 turns each, the first mover 45 to
// 60% of the decided squares). December 2026, 500 squares; the numbers are in the report this prints and in CLAUDE.md.
// How the default was chosen (a shared maze, a ball each, painting over once, 2 rolls a turn, 7 by 8):
//   - Shared, painting over ON (a cell changes hands once, then it is dry): the second player can take back what the
//     first took, so being a turn ahead is not worth the square: the first mover about 50%, a median of 4 turns each.
//   - Shared, painting over OFF: a plain race for the unpainted cells, which the player a turn ahead wins: 64 to 66%.
//   - A race (a maze each, as many solver's rolls): with equal turns the computer against itself draws three squares in
//     ten (two mazes matched by the very solver Normal plays, finished in as many rolls), and without them the first
//     mover takes 77 to 81%. It is kept as the admin's other variant; a person against a person will draw far less.
//   - One ball rolled by both in turn (tried, dropped): painting over, the first mover 30%; not, 76%; and some squares
//     never ended (each drags the ball away from the paint the other needs).
// The race does NOT meet the targets with the computer and this file says so instead of asserting them.
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const M = require('../../src/games/mpaint/meta.js');
const { duel, line } = require('./duel.js');

test('mpaint: Normal against Normal at the defaults (shared): a median of 3 to 6 turns each, the first mover 45 to 60%, every square ended, none drawn', () => {
  const r = duel('mpaint', 'normal', 'normal', 500);
  console.log(line('shared (the default), normal v normal', r));
  assert.equal(r.open, 0); assert.equal(r.draws, 0);
  assert.ok(r.eachMed >= 3 && r.eachMed <= 6, `median ${r.eachMed}`); assert.ok(r.first >= 0.45 && r.first <= 0.6, `first mover ${(100 * r.first).toFixed(1)}%`);
});
test('mpaint: the race (reported; it draws too often with the computer to be the default): every square ends, a median of 3 to 6 turns each, neither side ahead', () => {
  const r = duel('mpaint', 'normal', 'normal', 500, { boards: 'race' });
  console.log(line('race, equal turns, normal v normal', r));
  assert.equal(r.open, 0); assert.ok(r.eachMed >= 3 && r.eachMed <= 6, `median ${r.eachMed}`); assert.ok(r.first >= 0.4 && r.first <= 0.6, `first mover ${(100 * r.first).toFixed(1)}%`);
  console.log(line('race, no equal turns, normal v normal', duel('mpaint', 'normal', 'normal', 500, { boards: 'race', even: 'off' })));
  console.log(line('race, hard v hard', duel('mpaint', 'hard', 'hard', 200, { boards: 'race' })));
  console.log(line('race, easy v easy', duel('mpaint', 'easy', 'easy', 300, { boards: 'race' })));
  for (const raceRolls of [3, 4, 6]) console.log(line(`race, ${raceRolls} rolls a turn, normal v normal`, duel('mpaint', 'normal', 'normal', 300, { boards: 'race', raceRolls })));
});
test('mpaint: the other levels and settings of the shared maze (reported)', () => {
  console.log(line('easy v easy', duel('mpaint', 'easy', 'easy', 500)));
  console.log(line('hard v hard', duel('mpaint', 'hard', 'hard', 200)));
  console.log(line('hard (first) v normal', duel('mpaint', 'hard', 'normal', 200)));
  console.log(line('normal (first) v hard', duel('mpaint', 'normal', 'hard', 200)));
  console.log(line('normal (first) v easy', duel('mpaint', 'normal', 'easy', 300)));
  console.log(line('painting over off, normal v normal', duel('mpaint', 'normal', 'normal', 500, { over: 'off' })));
  for (const rolls of [1, 3]) console.log(line(`${rolls} roll${rolls > 1 ? 's' : ''} a turn, normal v normal`, duel('mpaint', 'normal', 'normal', 300, { rolls })));
  console.log(line('6 by 7 (route 15), normal v normal', duel('mpaint', 'normal', 'normal', 300, { w: 6, h: 7, route: 15 })));
  console.log(line('6 by 7 (route 15), 1 roll a turn, normal v normal', duel('mpaint', 'normal', 'normal', 300, { w: 6, h: 7, route: 15, rolls: 1 })));
  console.log(line('8 by 9 (route 30), normal v normal', duel('mpaint', 'normal', 'normal', 300, { w: 8, h: 9, route: 30 })));
  for (const walls of [14, 30]) console.log(line(`walls ${walls}%, normal v normal`, duel('mpaint', 'normal', 'normal', 300, { walls })));
});
test('mpaint: the tuned values are the defaults (meta.js TUNE)', () => {
  assert.deepEqual(Object.fromEntries(M.TUNE.map(f => [f.k, f.def])), Object.fromEntries(E.gameFields('mpaint').map(f => [f.k, E.tuneLive('mpaint')[f.k]])));
});
