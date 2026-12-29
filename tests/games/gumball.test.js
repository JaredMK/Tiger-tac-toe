'use strict';
// Gumball Guess: its rules and AI, test by test (npm test). The engine is the one the page and the server run.
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const R = require('../../src/games/gumball/rules.js');
const A = require('../../src/games/gumball/ai.js');
const M = require('../../src/games/gumball/meta.js');
const clone = v => JSON.parse(JSON.stringify(v));
const mini = (seed, tune) => { E.setTune('gumball', tune || null); try { return E.newMini('gumball', E.makeRng('gum-' + (seed || 1))); } finally { E.setTune('gumball', null); } };
const seq = list => { let i = 0; return () => list[i++ % list.length]; };   // an rng that hands out the given draws in turn
const pick = (m, k) => seq([(k + 0.5) / m.balls.length]);                   // the draw that takes the k-th gumball out
const where = (m, c) => m.balls.indexOf(c);

test('gumball: Admin only, luck, one shared machine, 1.74.0; 20 gumballs in 4 colors; its settings', () => {
  assert.deepEqual([M.release, M.category, M.minVersion, M.placeholder, M.superChaos, M.format, M.luckSkill], ['admin', 'luck', '1.74.0', false, false, 'shared', 2]);
  assert.deepEqual(M.AI_LEVELS, { miss: { easy: 60 } });
  assert.ok(E.cmpVersion(E.CLIENT_VERSION, '1.74.0') >= 0); assert.ok(E.TYPES.includes('gumball') && E.TEST_TYPES.includes('gumball')); assert.ok(!E.FIND_MATCH_HOLD.includes('gumball'));
  assert.deepEqual(M.TUNE.map(f => [f.k, f.def]), [['balls', 20], ['colors', 4], ['points', 5], ['again', 'off']]);
  assert.deepEqual(R.GUM_COLORS, ['pink', 'blue', 'green', 'purple', 'white'], 'candy colors: never the players\' red or yellow');
  const m = mini();
  assert.deepEqual([m.balls.length, m.pal.length, m.got, m.fills, m.last], [20, 4, { X: 0, O: 0 }, 1, null]);
  assert.deepEqual(R.gumCfg(m), { n: 20, k: 4, goal: 5 });
  for (const [balls, colors] of [[12, 3], [16, 5], [24, 5]]) { const k = mini(1, { balls, colors }); assert.equal(k.balls.length, balls); assert.equal(k.pal.length, colors); }
});
test('gumball: a fill is uneven on purpose (about 8/6/4/2), every color of the mix in it, and differs square to square', () => {
  const seen = new Set(), tops = [];
  for (let g = 0; g < 300; g++) {
    const m = mini(g), left = R.gumLeft(m), cnt = m.pal.map(c => left[c]).sort((a, b) => b - a);
    assert.equal(cnt.reduce((a, b) => a + b, 0), 20); assert.ok(cnt.every(c => c >= 1)); assert.deepEqual(m.pal, m.pal.slice().sort((a, b) => a - b));
    assert.ok(left.every((v, c) => m.pal.includes(c) || v === 0)); assert.ok(m.pal.every(c => c >= 0 && c <= 4));
    assert.ok(cnt[0] >= 7 && cnt[0] <= 9, `the most common: ${cnt}`); assert.ok(cnt[0] - cnt[3] >= 4, `uneven: ${cnt}`);
    seen.add(m.pal.join('') + ':' + cnt.join(',')); tops.push(cnt[0]);
  }
  assert.ok(seen.size >= 12, `${seen.size} different mixes`);
  assert.deepEqual(R.gumFill(20, 4, seq([0.5])).balls.length, 20);
  const f = R.gumFill(20, 4, seq([0.5])), c = [0, 0, 0, 0, 0]; f.balls.forEach(b => c[b]++);
  assert.deepEqual(c.filter(Boolean).sort((a, b) => b - a), [8, 6, 4, 2], 'the plain ramp');
});
test('gumball: a guess draws one gumball evenly from those left; right scores what its color is worth, wrong nothing; the gumball is gone either way', () => {
  const m = mini(), c0 = m.balls[5], was = clone(m), w = R.gumWorth(m)[c0];
  const r = E.applyMove(m, 'X', c0, pick(m, 5));
  assert.deepEqual([r.ok, r.outcome, r.note, !!r.again], [true, 'continue', 'right', false]);
  assert.deepEqual(m.last, { by: 'X', guess: c0, out: c0, k: 5, n: 20, hit: true, pts: w, from: 0, to: w });
  assert.equal(m.balls.length, 19); assert.deepEqual(m.balls, was.balls.filter((_, i) => i !== 5), 'cut from its place: the rest keep their order');
  assert.deepEqual(m.got, { X: w, O: 0 });
  const wrong = [0, 1, 2, 3, 4].find(c => c !== m.balls[0] && m.balls.includes(c)), out = m.balls[0];
  const r2 = E.applyMove(m, 'O', wrong, pick(m, 0));
  assert.deepEqual([r2.outcome, r2.note], ['continue', 'wrong']); assert.deepEqual(m.got, { X: w, O: 0 }); assert.equal(m.balls.length, 18);
  assert.deepEqual([m.last.by, m.last.guess, m.last.out, m.last.hit, m.last.from, m.last.to], ['O', wrong, out, false, 0, 0]);
  const counts = [0, 0, 0, 0, 0], rng = E.makeRng('even'), left = R.gumLeft(m);   // the draw is even over the gumballs left
  for (let i = 0; i < 6000; i++) { const k = clone(m); E.applyMove(k, 'X', k.balls[0], rng); counts[k.last.out]++; }
  for (let c = 0; c < 5; c++) assert.ok(Math.abs(counts[c] / 6000 - left[c] / 18) < 0.03, `color ${c}: ${counts[c]} of 6000, ${left[c]} of 18 left`);
  const edge = clone(m); E.applyMove(edge, 'X', edge.balls[0], seq([0.999999999]));
  assert.equal(edge.last.k, 17);
});
test('gumball: a guess that is no color, or a color with none left, is refused and changes nothing', () => {
  const m = mini(), was = clone(m), absent = [0, 1, 2, 3, 4].find(c => !m.pal.includes(c));
  for (const bad of ['pink', -1, 5, 1.5, null, undefined, {}, [], '0', { c: 1 }]) assert.deepEqual(E.applyMove(m, 'X', bad, E.makeRng('b')), { ok: false, reason: 'bad' }, String(bad));
  assert.deepEqual(E.applyMove(m, 'X', absent, E.makeRng('b')), { ok: false, reason: 'none' });
  assert.deepEqual(m, was); assert.equal(R.timeoutClose(m, 'X'), null);
});
test('gumball: what each color is worth: the fewest the number of colors, each next one less, the most 1; the same count, the same points; as the gumballs go it follows', () => {
  const of = (cnt, k) => { const m = mini(); m.pal = Array.from({ length: k || cnt.length }, (_, i) => i); m.balls = cnt.flatMap((n, c) => Array(n).fill(c)); return R.gumWorth(m).slice(0, cnt.length); };
  assert.deepEqual(of([8, 6, 4, 2]), [1, 2, 3, 4]); assert.deepEqual(of([2, 6, 4]), [3, 1, 2]); assert.deepEqual(of([1, 2, 3, 4, 5]), [5, 4, 3, 2, 1]);
  assert.deepEqual(of([7, 7, 4, 2]), [1, 1, 3, 4]); assert.deepEqual(of([8, 5, 5, 2]), [1, 3, 3, 4]); assert.deepEqual(of([8, 6, 2, 2]), [1, 3, 4, 4]);
  assert.deepEqual(of([5, 0, 3, 1]), [1, 0, 3, 4], 'a color gone: none, the rest by their counts'); assert.deepEqual(of([0, 0, 3, 0]), [0, 0, 1, 0], 'a sure guess: 1'); assert.deepEqual(of([4, 4, 4]), [3, 3, 3]);
  const m = mini(); m.pal = [0, 1, 2]; m.balls = [0, 0, 0, 1, 1, 2]; assert.deepEqual(R.gumWorth(m), [1, 2, 3, 0, 0]);
  E.applyMove(m, 'X', 1, pick(m, 0)); E.applyMove(m, 'O', 1, pick(m, 0)); assert.deepEqual(R.gumWorth(m), [3, 1, 3, 0, 0], 'blue is the most now');
  E.applyMove(m, 'X', 1, pick(m, where(m, 1))); assert.deepEqual([m.last.pts, m.got.X], [1, 1], 'scored at what it was worth when guessed');
});
test('gumball: first to the points goal takes the square, past it or on it; the goal is the setting', () => {
  const m = mini(); m.got = { X: 4, O: 4 };
  const miss = clone(m), other = [0, 1, 2, 3, 4].find(c => c !== miss.balls[3] && miss.balls.includes(c));
  assert.equal(E.applyMove(miss, 'O', other, pick(miss, 3)).outcome, 'continue'); assert.equal(miss.got.O, 4);
  const w = R.gumWorth(m)[m.balls[3]], r = E.applyMove(m, 'O', m.balls[3], pick(m, 3));
  assert.deepEqual([r.outcome, r.note, r.winner], ['win', 'won', undefined]); assert.deepEqual(m.got, { X: 4, O: 4 + w });
  const g12 = mini(1, { points: 12 }), top = R.gumWorth(g12).indexOf(4); g12.got.X = 7;
  assert.equal(E.applyMove(g12, 'X', top, pick(g12, where(g12, top))).outcome, 'continue'); assert.equal(g12.got.X, 11);
  const g1 = mini(1, { points: 1 }); assert.equal(E.applyMove(g1, 'X', g1.balls[0], pick(g1, 0)).outcome, 'win');
});
test('gumball: a square dealt before the points (v 1) plays on as it was: a point a right guess, first to its goal', () => {
  const m = mini(); m.v = 1; m.tune = { goal: 3, colors: 3, balls: 12 }; assert.equal(R.gumCfg(m).goal, 3); assert.equal(R.gumCfg(Object.assign(mini(), { v: 1 })).goal, 2);
  for (const want of ['continue', 'continue', 'win']) assert.equal(E.applyMove(m, 'X', m.balls[0], pick(m, 0)).outcome, want);
  assert.equal(m.got.X, 3);
});
test('gumball: go again on success (a setting, off by default): a right guess keeps the turn, a wrong one never', () => {
  const m = mini(1, { again: 'on' });
  const r = E.applyMove(m, 'X', m.balls[2], pick(m, 2));
  assert.deepEqual([r.outcome, r.note, r.again], ['continue', 'right', true]);
  const wrong = [0, 1, 2, 3, 4].find(c => c !== m.balls[0] && m.balls.includes(c));
  assert.equal(!!E.applyMove(m, 'X', wrong, pick(m, 0)).again, false);
  const off = mini(); assert.equal(!!E.applyMove(off, 'X', off.balls[2], pick(off, 2)).again, false);
  assert.match(M.goAgainText.on, /again/i); assert.equal(M.goAgainText.off, '');
});
test('gumball: a machine run empty fills again with a new mix (the square not won); the winning gumball leaves it empty', () => {
  const m = mini(); m.balls = [m.pal[0]]; const wrongless = m.pal[0];
  const r = E.applyMove(m, 'X', wrongless, E.makeRng('refill'));
  assert.deepEqual([r.outcome, r.note], ['continue', 'right']); assert.equal(m.last.refill, true); assert.equal(m.last.n, 1); assert.equal(m.balls.length, 20); assert.equal(m.fills, 2); assert.equal(m.pal.length, 4);
  assert.deepEqual(R.gumLeft(m).map((v, c) => v > 0 === m.pal.includes(c)), [true, true, true, true, true]);
  const w = mini(); w.balls = [w.pal[1]]; w.got.O = 4;
  const rw = E.applyMove(w, 'O', w.pal[1], E.makeRng('last'));
  assert.equal(rw.outcome, 'win'); assert.equal(w.balls.length, 0); assert.equal(w.last.refill, undefined);
  const small = mini(3, { balls: 12, points: 16 }), rng = E.makeRng('long'); let p = 'X', done = false, fills = 1;   // a long square on a small machine: it refills and still ends
  for (let i = 0; i < 2000 && !done; i++) { const left = R.gumLeft(small), c = left.indexOf(Math.max(...left)), rr = E.applyMove(small, p, c, rng); assert.ok(rr.ok); assert.ok(small.balls.length > 0 || rr.outcome === 'win'); fills = small.fills; done = rr.outcome !== 'continue'; p = p === 'X' ? 'O' : 'X'; }
  assert.ok(done); assert.ok(fills >= 1);
});
test('gumball: a square always ends, at every setting; the same seed plays the same square', () => {
  for (const tune of [null, { again: 'on' }, { balls: 12, colors: 5, points: 12 }, { balls: 24, colors: 3, points: 12 }]) for (let g = 0; g < 100; g++) {
    const m = mini(g, tune), rng = E.makeRng(`end-${g}`); let p = 'X', done = false;
    for (let k = 0; k < 600 && !done; k++) { const mv = R.randomMove(m, p, rng, a => a[Math.floor(rng() * a.length)], []), r = E.applyMove(m, p, mv, rng); assert.ok(r.ok); if (r.outcome !== 'continue') { done = true; assert.equal(r.outcome, 'win'); assert.ok(m.got[p] >= R.gumCfg(m).goal); } else if (!r.again) p = p === 'X' ? 'O' : 'X'; }
    assert.ok(done);
  }
  const a = mini(7), b = mini(7); assert.deepEqual(a, b);
  E.applyMove(a, 'X', a.balls[0], E.makeRng('s')); E.applyMove(b, 'X', b.balls[0], E.makeRng('s')); assert.deepEqual(a, b);
});
test('gumball: nothing is hidden (the gumball is drawn at the move); the flash carries the guess, the gumball and where it lay', () => {
  const m = mini(); E.applyMove(m, 'X', m.balls[4], pick(m, 4));
  assert.deepEqual(E.publicMini(m, 'O'), m); assert.deepEqual(E.publicMini(m, 'X'), m);
  assert.equal(typeof R.secret, 'undefined'); assert.equal(typeof R.hide, 'undefined');
  const f = {}; R.moveFlash(m.last.guess, 'X', null, null, m, f);
  assert.deepEqual(f.gum, m.last); assert.notEqual(f.gum, m.last);
  const T = R.GUMT;
  assert.equal(R.gumMs(f.gum), T.tray + T.cheer + T.chew + T.blow + T.pop); assert.equal(R.flashMs(f, 0, false), R.gumMs(f.gum) + T.hold); assert.equal(R.flashMs(f, 0, true), R.gumMs(f.gum) + T.hold + T.win);
  assert.equal(R.gumMs({ hit: false }), T.tray + T.shrug); assert.equal(R.gumMs({ hit: false, refill: true }), T.tray + Math.max(T.shrug, T.fill)); assert.equal(R.gumMs(null), 0);
  assert.ok(T.coin <= T.crank && T.crank < T.out && T.out < T.tray);
});
test('gumball: the computer: Normal and Hard weigh the chance against the points (the quickest way to the goal; a tie: either); Easy guesses any color left more often than not; always legal', () => {
  const m = mini(); m.pal = [0, 1, 3]; m.balls = [0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 3, 3];   // (6 for 1 point, 4 for 2, 2 for 3)
  const at = (got, level, k) => { const c = clone(m); c.pal = [0, 1, 3]; c.got.O = got; return E.localBest(E.publicMini(c, 'O'), 'O', E.makeRng('ai' + level + k), {}, { level, until: () => 5 }).move; };
  for (const level of ['normal', 'hard']) for (let i = 0; i < 20; i++) { assert.equal(at(4, level, i), 0, 'a point to go: the likeliest'); assert.equal(at(3, level, i), 1, 'two to go: the middle one'); }
  const tie = clone(m); tie.got.X = 4; tie.balls = [0, 0, 0, 3, 3, 3, 1]; const seen = new Set();
  for (let i = 0; i < 60; i++) seen.add(A.best(tie, 'X', E.makeRng('t' + i), {}, { level: 'normal' }).move);
  assert.deepEqual([...seen].sort(), [0, 3]);
  const near = clone(m); near.got.X = 4; let off = 0; for (let i = 0; i < 400; i++) { const b = E.localBest(E.publicMini(near, 'X'), 'X', E.makeRng('easy' + i), {}, { level: 'easy', until: null }); assert.ok([0, 1, 3].includes(b.move)); assert.ok(E.applyMove(clone(near), 'X', b.move, E.makeRng('z')).ok); if (b.move !== 0) off++; }
  assert.ok(off > 100 && off < 240, `Easy off the best color ${off} of 400 (60% of its guesses any color left)`);
  for (const level of ['easy', 'normal', 'hard']) for (let g = 0; g < 30; g++) { const k = mini(g, g % 2 ? { colors: 5, balls: 12 } : null); for (const p of ['X', 'O']) { const b = E.localBest(E.publicMini(k, p), p, E.makeRng('l' + g), {}, { level, until: () => 5 }); assert.ok(E.applyMove(clone(k), p, b.move, E.makeRng('z')).ok); assert.ok(b.q >= 0 && b.q <= 1); } }
});
test('gumball: the computer\'s figures: needs is the turns to be expected to the goal, q the chance this turn takes the square', () => {
  const m = mini(); m.pal = [0, 1, 3]; m.balls = [0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 3, 3];
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a}, not ${b}`);
  m.got.X = 4; near(A.needs(m, 'X'), 2); near(A.best(m, 'X', E.makeRng('q')).q, 0.5);
  m.got.X = 3; near(A.needs(m, 'X'), 3); near(A.best(m, 'X', E.makeRng('q')).q, 4 / 12);
  assert.ok(A.needs(m, 'O') > 5); assert.equal(A.best(m, 'O', E.makeRng('q')).q, 0, 'five points: never in one guess');
  const on = mini(1, { again: 'on' }); on.balls = m.balls.slice(); on.pal = m.pal.slice(); on.got.X = 4;
  near(A.needs(on, 'X'), 2); near(A.best(on, 'X', E.makeRng('q')).q, 0.5); on.got.X = 0; assert.ok(A.best(on, 'X', E.makeRng('q')).q > 0); assert.ok(A.needs(on, 'X') < A.needs(m, 'O'));
});
