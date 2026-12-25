'use strict';
// Long Shot: the computer against itself (`npm run sim -- longshot`). The numbers this file prints are in its last
// lines of comment; the first test holds the defaults to the targets (first mover 45-60%, 3 to 6 turns each).
// What the numbers say (December 2026, the defaults: an 800 m course, 13 spike patches, 5 trampolines, 5 kegs, 8 sky
// bombs, 3 rockets, equal turns on):
//   Normal v Normal: about 4.8 turns each (median 5), the first mover 52-55%.
//   Equal turns off: the first to launch wins about two squares in three (every launch gains about the same, and the
//   first to launch is first to every keg): why it is on by default.
//   Where a used-up keg, bomb or rocket comes back matters more than any other setting: ahead of whoever used it, the
//   first mover won 71% (the rich get richer); ahead of the player further back, 42%; near where it stood (the rule
//   now), 53%.
//   A launch: one at random gains a median of about 55 m (a quarter end on spikes within 35 m); the best launch there
//   is from a spot gains a median of about 210 m and one in ten over 400 m, with flights of 6 to 11 seconds. The
//   computer's levels differ by how near that best launch their aim lands.
//   Hard beats Normal about 67%, Normal beats Easy about 71% (each pairing both ways round, 500 squares each).
//   Hard v Hard 4.3 turns each, first mover 51.5%; Easy v Easy 5.6 turns, 52%.
//   A 600 m course 3.7 turns each; 1,000 m 6.0; no kegs, bombs or rockets 8.3; twice the kegs and bombs 2.6 (first mover 60%).
const test = require('node:test');
const assert = require('node:assert/strict');
const { duel, line } = require('./duel.js');

test('longshot: 500 squares at Normal: the first mover and the turns each (the defaults)', () => {
  const r = duel('longshot', 'normal', 'normal', 500);
  console.log(line('Normal v Normal', r));
  assert.equal(r.open, 0); assert.ok(r.first >= 0.45 && r.first <= 0.6, `first mover ${r.first}`);
  assert.ok(r.each >= 3 && r.each <= 6, `mean turns ${r.each}`); assert.ok(r.eachMed >= 3 && r.eachMed <= 6, `median turns ${r.eachMed}`);
});
test('longshot: by setting and by level', () => {
  const T = (label, t, a = 'normal', b = 'normal', n = 500) => { const r = duel('longshot', a, b, n, t); console.log(line(label, r)); return r; };
  T('the defaults, 1,500 squares', null, 'normal', 'normal', 1500);
  T('equal turns off', { even: 'off' });
  T('a 600 m course', { len: 600, spikes: 10, tramps: 4, kegs: 4, bombs: 6, rockets: 2 }); T('a 1,000 m course', { len: 1000, spikes: 16, tramps: 6, kegs: 6, bombs: 10, rockets: 4 });
  T('no spikes', { spikes: 0 }); T('20 spike patches', { spikes: 20 }); T('no kegs, bombs or rockets', { kegs: 0, bombs: 0, rockets: 0 }); T('twice the kegs and bombs', { kegs: 10, bombs: 16 });
  T('Hard v Hard', null, 'hard', 'hard'); T('Easy v Easy', null, 'easy', 'easy');
  const hn = T('Hard v Normal', null, 'hard', 'normal'), nh = T('Normal v Hard', null, 'normal', 'hard'), ne = T('Normal v Easy', null, 'normal', 'easy'), en = T('Easy v Normal', null, 'easy', 'normal');
  console.log(`  Hard beats Normal ${(50 * (hn.first + 1 - nh.first)).toFixed(1)}%, Normal beats Easy ${(50 * (ne.first + 1 - en.first)).toFixed(1)}%`);
});
