'use strict';
// Simulations: Mystery Face (slow, never part of npm test: `npm run sim -- faces`). The computer against itself, 500
// squares at Normal (the batch's standard), then by clue, board and level.
// Question boards (v2, December 2026, the default): each player asks about features and guesses on a board of their
// own. It sits at or over the batch's first-mover line, and the test reports it rather than assert it: measured on
// review (21 December 2026, two 500-square runs) Normal v Normal ran 4.2-4.3 turns each (median 4.5), inside the 3-6
// band, with the first mover on 59.6% and 63.4%; Hard first beat Normal 79% and Normal first beat Easy 75% (over the
// 65-75% band, measured with the stronger level moving first only).
// Balance is the owner's call.
const test = require('node:test');
const assert = require('node:assert/strict');
const { duel, line } = require('./duel.js');

test('faces: 500 squares at Normal (the question boards): every square ends, 3-6 turns each; the first-mover rate is reported, not asserted', () => {
  const r = duel('faces', 'normal', 'normal', 500);
  console.log(line('Normal v Normal', r));
  assert.equal(r.open, 0);
  assert.ok(r.eachMed >= 3 && r.eachMed <= 6, 'median turns each left the 3-6 band');
});
test('faces: by clue, board and level', () => {
  const T = (label, t, a = 'normal', b = 'normal') => console.log(line(label, duel('faces', a, b, 3000, t)));
  T('a tick or cross on each (the default), 3,000 squares', null);
  T('one feature in common', { clue: 'one' }); T('how many match', { clue: 'count' });
  T('20 faces, 4 kinds, one in common', { clue: 'one', faces: 20, vals: 4 }); T('16 faces, 2 kinds, one in common', { clue: 'one', vals: 2 }); T('20 faces, 2 kinds, how many match', { clue: 'count', faces: 20, vals: 2 });
  T('one mystery face for both', { boards: 'shared' }); T('one for both, how many match', { boards: 'shared', clue: 'count' });
  T('Hard v Hard', null, 'hard', 'hard'); T('Easy v Easy', null, 'easy', 'easy'); T('Hard v Normal', null, 'hard', 'normal'); T('Normal v Hard', null, 'normal', 'hard');
});
