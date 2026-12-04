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

test('gumball: Admin only, luck, one shared machine, 1.44.0; 20 gumballs in 4 colours; its settings', () => {
  assert.deepEqual([M.release, M.category, M.minVersion, M.placeholder, M.superChaos, M.format, M.luckSkill], ['admin', 'luck', '1.44.0', false, false, 'shared', 2]);
  assert.deepEqual(M.AI_LEVELS, { miss: { easy: 60 } });
  assert.ok(E.cmpVersion(E.CLIENT_VERSION, '1.44.0') >= 0); assert.ok(E.TYPES.includes('gumball') && E.TEST_TYPES.includes('gumball')); assert.ok(!E.FIND_MATCH_HOLD.includes('gumball'));
  assert.deepEqual(M.TUNE.map(f => [f.k, f.def]), [['balls', 20], ['colors', 4], ['goal', 2], ['again', 'off']]);
  assert.deepEqual(R.GUM_COLORS, ['pink', 'blue', 'green', 'purple', 'white'], 'candy colours: never the players\' red or yellow');
  const m = mini();
  assert.deepEqual([m.balls.length, m.pal.length, m.got, m.fills, m.last], [20, 4, { X: 0, O: 0 }, 1, null]);
  assert.deepEqual(R.gumCfg(m), { n: 20, k: 4, goal: 2 });
  for (const [balls, colors] of [[12, 3], [16, 5], [24, 5]]) { const k = mini(1, { balls, colors }); assert.equal(k.balls.length, balls); assert.equal(k.pal.length, colors); }
});
test('gumball: a fill is uneven on purpose (about 8/6/4/2), every colour of the mix in it, and differs square to square', () => {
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
test('gumball: a guess draws one gumball evenly from those left; right is a point, wrong is none; the gumball is gone either way', () => {
  const m = mini(), c0 = m.balls[5], was = clone(m);
  const r = E.applyMove(m, 'X', c0, pick(m, 5));
  assert.deepEqual([r.ok, r.outcome, r.note, !!r.again], [true, 'continue', 'right', false]);
  assert.deepEqual(m.last, { by: 'X', guess: c0, out: c0, k: 5, n: 20, hit: true, from: 0, to: 1 });
  assert.equal(m.balls.length, 19); assert.deepEqual(m.balls, was.balls.filter((_, i) => i !== 5), 'cut from its place: the rest keep their order');
  assert.deepEqual(m.got, { X: 1, O: 0 });
  const wrong = [0, 1, 2, 3, 4].find(c => c !== m.balls[0] && m.balls.includes(c)), out = m.balls[0];
  const r2 = E.applyMove(m, 'O', wrong, pick(m, 0));
  assert.deepEqual([r2.outcome, r2.note], ['continue', 'wrong']); assert.deepEqual(m.got, { X: 1, O: 0 }); assert.equal(m.balls.length, 18);
  assert.deepEqual([m.last.by, m.last.guess, m.last.out, m.last.hit, m.last.from, m.last.to], ['O', wrong, out, false, 0, 0]);
  const counts = [0, 0, 0, 0, 0], rng = E.makeRng('even'), left = R.gumLeft(m);   // the draw is even over the gumballs left
  for (let i = 0; i < 6000; i++) { const k = clone(m); E.applyMove(k, 'X', k.balls[0], rng); counts[k.last.out]++; }
  for (let c = 0; c < 5; c++) assert.ok(Math.abs(counts[c] / 6000 - left[c] / 18) < 0.03, `colour ${c}: ${counts[c]} of 6000, ${left[c]} of 18 left`);
  const edge = clone(m); E.applyMove(edge, 'X', edge.balls[0], seq([0.999999999]));
  assert.equal(edge.last.k, 17);
});
test('gumball: a guess that is no colour, or a colour with none left, is refused and changes nothing', () => {
  const m = mini(), was = clone(m), absent = [0, 1, 2, 3, 4].find(c => !m.pal.includes(c));
  for (const bad of ['pink', -1, 5, 1.5, null, undefined, {}, [], '0', { c: 1 }]) assert.deepEqual(E.applyMove(m, 'X', bad, E.makeRng('b')), { ok: false, reason: 'bad' }, String(bad));
  assert.deepEqual(E.applyMove(m, 'X', absent, E.makeRng('b')), { ok: false, reason: 'none' });
  assert.deepEqual(m, was); assert.equal(R.timeoutClose(m, 'X'), null);
});
test('gumball: first to 2 right guesses takes the square; the goal is the setting', () => {
  const m = mini(); m.got = { X: 1, O: 1 };
  const miss = clone(m), other = [0, 1, 2, 3, 4].find(c => c !== miss.balls[3] && miss.balls.includes(c));
  assert.equal(E.applyMove(miss, 'O', other, pick(miss, 3)).outcome, 'continue');
  const r = E.applyMove(m, 'O', m.balls[3], pick(m, 3));
  assert.deepEqual([r.outcome, r.note, r.winner], ['win', 'won', undefined]); assert.deepEqual(m.got, { X: 1, O: 2 });
  const g3 = mini(1, { goal: 3 }); g3.got = { X: 1, O: 0 };
  assert.equal(E.applyMove(g3, 'X', g3.balls[0], pick(g3, 0)).outcome, 'continue'); assert.equal(E.applyMove(g3, 'X', g3.balls[0], pick(g3, 0)).outcome, 'win');
  const g1 = mini(1, { goal: 1 }); assert.equal(E.applyMove(g1, 'X', g1.balls[0], pick(g1, 0)).outcome, 'win');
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
  const w = mini(); w.balls = [w.pal[1]]; w.got.O = 1;
  const rw = E.applyMove(w, 'O', w.pal[1], E.makeRng('last'));
  assert.equal(rw.outcome, 'win'); assert.equal(w.balls.length, 0); assert.equal(w.last.refill, undefined);
  const small = mini(3, { balls: 12, goal: 4 }), rng = E.makeRng('long'); let p = 'X', done = false, fills = 1;   // a long square on a small machine: it refills and still ends
  for (let i = 0; i < 2000 && !done; i++) { const left = R.gumLeft(small), c = left.indexOf(Math.max(...left)), rr = E.applyMove(small, p, c, rng); assert.ok(rr.ok); assert.ok(small.balls.length > 0 || rr.outcome === 'win'); fills = small.fills; done = rr.outcome !== 'continue'; p = p === 'X' ? 'O' : 'X'; }
  assert.ok(done); assert.ok(fills >= 1);
});
test('gumball: a square always ends, at every setting; the same seed plays the same square', () => {
  for (const tune of [null, { again: 'on' }, { balls: 12, colors: 5, goal: 3 }, { balls: 24, colors: 3, goal: 4 }]) for (let g = 0; g < 100; g++) {
    const m = mini(g, tune), rng = E.makeRng(`end-${g}`); let p = 'X', done = false;
    for (let k = 0; k < 600 && !done; k++) { const mv = R.randomMove(m, p, rng, a => a[Math.floor(rng() * a.length)], []), r = E.applyMove(m, p, mv, rng); assert.ok(r.ok); if (r.outcome !== 'continue') { done = true; assert.equal(r.outcome, 'win'); assert.equal(m.got[p], R.gumCfg(m).goal); } else if (!r.again) p = p === 'X' ? 'O' : 'X'; }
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
test('gumball: the computer: Normal and Hard guess the colour there is most of (a tie: either); Easy guesses any colour left more often than not; always legal', () => {
  const m = mini(); m.balls = [0, 0, 0, 0, 0, 1, 1, 3, 3, 3]; m.pal = [0, 1, 3];
  for (const level of ['normal', 'hard']) for (let i = 0; i < 40; i++) assert.equal(E.localBest(E.publicMini(m, 'O'), 'O', E.makeRng('ai' + level + i), {}, { level, until: () => 5 }).move, 0);
  const tie = clone(m); tie.balls = [0, 0, 0, 3, 3, 3, 1]; const seen = new Set();
  for (let i = 0; i < 60; i++) seen.add(A.best(tie, 'X', E.makeRng('t' + i), {}, { level: 'normal' }).move);
  assert.deepEqual([...seen].sort(), [0, 3]);
  let off = 0; for (let i = 0; i < 400; i++) { const b = E.localBest(E.publicMini(m, 'X'), 'X', E.makeRng('easy' + i), {}, { level: 'easy', until: null }); assert.ok([0, 1, 3].includes(b.move)); assert.ok(E.applyMove(clone(m), 'X', b.move, E.makeRng('z')).ok); if (b.move !== 0) off++; }
  assert.ok(off > 100 && off < 240, `Easy off the best colour ${off} of 400 (60% of its guesses any colour left)`);
  for (const level of ['easy', 'normal', 'hard']) for (let g = 0; g < 30; g++) { const k = mini(g, g % 2 ? { colors: 5, balls: 12 } : null); for (const p of ['X', 'O']) { const b = E.localBest(E.publicMini(k, p), p, E.makeRng('l' + g), {}, { level, until: () => 5 }); assert.ok(E.applyMove(clone(k), p, b.move, E.makeRng('z')).ok); assert.ok(b.q >= 0 && b.q <= 1); } }
});
test('gumball: the computer\'s figures: needs is the turns to its right guesses at the best colour\'s share, q the chance this guess takes the square', () => {
  const m = mini(); m.balls = [0, 0, 0, 0, 0, 1, 1, 3, 3, 3];
  assert.equal(A.needs(m, 'X'), 4); assert.equal(A.best(m, 'X', E.makeRng('q')).q, 0);
  m.got.X = 1; assert.equal(A.needs(m, 'X'), 2); assert.equal(A.best(m, 'X', E.makeRng('q')).q, 0.5); assert.equal(A.needs(m, 'O'), 4);
  const on = mini(1, { again: 'on' }); on.balls = m.balls.slice();
  assert.equal(A.best(on, 'X', E.makeRng('q')).q, 0.25); assert.equal(A.needs(on, 'X'), 3); assert.ok(A.needs(on, 'X') < A.needs(mini(), 'X') + 2);
});
