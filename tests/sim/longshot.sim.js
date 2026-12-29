'use strict';
// Long Shot: the computer against itself (`npm run sim -- longshot`). The numbers this file prints are in its last
// lines of comment; the first test holds the defaults to the targets (first mover 45-60%, 3 to 6 turns each).
// 29 December 2026 (Jared: the cat massive, "not going fast"): the flight runs one and a half times as fast (every
// speed times 1.5, gravity and the slide times 2.25: the same paths in two thirds of the time), 20 spike patches, 11
// trampolines, 10 kegs, 17 sky bombs, 4 rockets on 2,000 m:
//   Normal v Normal 3.8 turns each (median 4), the first mover 56%; equal turns off 65%.
//   A person's launch (an angle about 40 give or take 7, a power about 86 give or take 9): a mean of about 410 m, a
//   median of about 290 (one in ten under 100 m, one in ten over 910 m), 3.7 things met, a flight of 4.1 s (one in
//   ten over 11 s), 77 m a second on the way, 64% ending on spikes (76% before).
//   Hard beats Normal 69%, Normal beats Easy 74%; Hard v Hard 3.1 turns each (median 3).
//   Tried and dropped: higher kicks for bigger arcs (one launch in twenty flew the full 20 s), air drag (the cat
//   bounced on the spot: 5 s for 120 m).
// The numbers before that (26 December 2026, the bouncier course: 1,800 m, 26 spike patches, 10 trampolines, 9 kegs,
// 15 sky bombs, 4 rockets, a full shot at 60, a bounce keeping 55% of its height and 80% of its speed, equal turns on):
//   Normal v Normal: about 4.0 turns each (median 4), the first mover 53-56%.
//   Equal turns off: the first to launch wins about 64%: why it is on by default.
//   Where a used-up keg, bomb or rocket comes back matters more than any other setting: ahead of whoever used it, the
//   first mover won 71% (the rich get richer); ahead of the player further back, 42%; near where it stood (the rule
//   now), 53%.
//   A launch as a person makes one with the two taps (an angle about 40 give or take 7, a power about 86 give or take
//   9): a mean of about 350 m, a median of about 275 (one in ten under 95 m, one in ten over 740 m), 3.2 things met,
//   a flight of 5.7 s (one in ten over 13 s), 2 in 3 ending on spikes. So a person needs about 5 launches.
//   Hard beats Normal about 69%, Normal beats Easy about 75% (each pairing both ways round).
//   Hard v Hard 2.6 turns each (median 2: under the 3-turn floor, its aim finds the long chains), first mover 56%.
//   No spikes 2.9 turns each; no kegs, bombs or rockets 11; twice the kegs and bombs 3.7.
//   The first version (an 800 m course, a full shot at 50, bounces keeping 45% and 65%): a person's launch gained a
//   median of about 107 m in 3.2 s with 1.7 things met, which is why it was made bouncier.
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
  T('a 1,200 m course', { len: 1200, spikes: 17, tramps: 7, kegs: 6, bombs: 10, rockets: 3 }); T('a 2,400 m course', { len: 2400, spikes: 30, tramps: 13, kegs: 12, bombs: 20, rockets: 5 });
  T('no spikes', { spikes: 0 }); T('15 spike patches', { spikes: 15 }); T('no kegs, bombs or rockets', { kegs: 0, bombs: 0, rockets: 0 }); T('twice the kegs and bombs', { kegs: 10, bombs: 16 });
  T('Hard v Hard', null, 'hard', 'hard'); T('Easy v Easy', null, 'easy', 'easy');
  const hn = T('Hard v Normal', null, 'hard', 'normal'), nh = T('Normal v Hard', null, 'normal', 'hard'), ne = T('Normal v Easy', null, 'normal', 'easy'), en = T('Easy v Normal', null, 'easy', 'normal');
  console.log(`  Hard beats Normal ${(50 * (hn.first + 1 - nh.first)).toFixed(1)}%, Normal beats Easy ${(50 * (ne.first + 1 - en.first)).toFixed(1)}%`);
});
