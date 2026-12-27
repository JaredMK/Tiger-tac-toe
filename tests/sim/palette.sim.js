'use strict';
// Simulations: Palette Duel (slow, never part of npm test: `npm run sim -- palette`). The computer against itself at the
// defaults, then by bowl, difficulty and level. How soon a person finds the color is not measured: the computer's eye
// stands in for theirs. Numbers in the test's own output; what chose the defaults (bowl of 6, colors of 4 to 6 squirts):
// Normal v Normal a median of 4 turns each, first mover 55 to 57%; Hard beats Normal 72 to 75%, Normal Easy 72 to 76%.
const test = require('node:test');
const assert = require('node:assert/strict');
const { duel, line } = require('./duel.js');
const N = +process.env.N || 1500;

test('palette: Normal v Normal at the defaults: 3 to 6 turns each, the first mover 45 to 60%, no draws', () => {
  const r = duel('palette', 'normal', 'normal', N);
  console.log(line('the defaults', r));
  assert.ok(r.eachMed >= 3 && r.eachMed <= 6, 'median turns each ' + r.eachMed);
  assert.ok(r.first >= 0.45 && r.first <= 0.6, 'first mover ' + r.first);
  assert.equal(r.draws, 0); assert.equal(r.open, 0, 'every square ends');
});
test('palette: the other settings (for information)', () => {
  const run = (label, tune, a = 'normal', b = 'normal') => console.log(line(label, duel('palette', a, b, 500, tune)));
  run('Hard v Hard', {}, 'hard', 'hard'); run('Easy v Easy', {}, 'easy', 'easy');
  run('colors of 4 squirts', { hard: 4 }); run('bowl of 8, colors to 8', { squirts: 8, hard: 8 }); run('97% wins', { need: 97 });
});
