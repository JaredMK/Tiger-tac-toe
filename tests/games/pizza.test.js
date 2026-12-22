'use strict';
// Pizza Chef (games/pizza): where the chef starts and what is on the pizza, the runs worked out as cuts through the middle
// (the far side after each, the other way round), the slices, how even they are and the points, the move's checks, equal
// turns, the public view, the flash, the computer by level.
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const R = require('../../src/games/pizza/rules.js');
const A = require('../../src/games/pizza/ai.js');
const M = require('../../src/games/pizza/meta.js');
const clone = v => JSON.parse(JSON.stringify(v));
const fresh = (tune, seed = 'pz') => { E.setTune('pizza', tune || null); try { return E.newMini('pizza', E.makeRng(seed)); } finally { E.setTune('pizza', null); } };
const hand = (m, p, err = 0) => ({ t: R.pzHand(m, p, E.makeRng('h' + m.n[p]), err, () => 1) });   // err 0: every cut at an even place

test('pizza: Admin only, skill, a race, held out of Find Match, 60 s turns, its client version; 8 slices, 4, 6 or 12 the admin\'s', () => {
  assert.deepEqual([M.release, M.category, M.format, M.placeholder, M.realTime], ['admin', 'skill', 'race', false, true]);
  assert.ok(E.TYPES.includes('pizza') && E.TEST_TYPES.includes('pizza') && E.FIND_MATCH_HOLD.includes('pizza'));
  assert.ok(E.cmpVersion(E.CLIENT_VERSION, M.minVersion) >= 0); assert.equal(E.turnSecs('pizza'), 60);
  assert.deepEqual([R.pzCfg(fresh()).n, ...['4', '6', '8', '12'].map(s => R.pzCfg(fresh({ slices: s })).cuts)], [8, 2, 3, 4, 6]);
  assert.match(M.explainVars({ slices: '12' }).cutsText, /^Six cuts/); assert.equal(M.explainVars({ even: 'off' }).evenText, '');
});
test('pizza: a fresh start and different toppings every pizza, the same on every phone; cheese alone when the admin says so', () => {
  const m = fresh(), seen = new Set();
  for (let n = 0; n < 12; n++) { const s = R.pzStart(m, 'X', n), t = R.pzTopping(m, 'X', n); assert.deepEqual(s, R.pzStart(clone(m), 'X', n)); assert.ok(s.a >= 0 && s.a < 360 && Math.abs(s.d) === 1); assert.ok(R.TOPPINGS.includes(t)); if (n) assert.notEqual(t, R.pzTopping(m, 'X', n - 1)); seen.add(t); }
  assert.equal(seen.size, R.TOPPINGS.length); assert.equal(R.pzTopping(fresh({ toppings: 'cheese' }), 'X', 3), 'cheese');
});
test('pizza: a run, a cut right across, then the other way from the far side, quicker each time', () => {
  const m = fresh({ faster: 10, speed: 100 }), c = R.pzCfg(m), r = R.pzRuns(c, { a: 10, d: 1 }, [500, 200, 300]);
  assert.deepEqual(r, [{ from: 100, to: 600 }, { from: 2400, to: 2180 }, { from: 3980, to: 4340 }]);
  assert.deepEqual(R.pzCuts(c, { a: 10, d: 1 }, [500, 200, 300]), [600, 380, 740]);
});
test('pizza: the slices add up to the whole pizza; even cuts are 100% even at any count, a slip costs its share', () => {
  for (const slices of ['4', '6', '8', '12']) {
    const m = fresh({ slices }), c = R.pzCfg(m), t = hand(m, 'X').t, cuts = R.pzCuts(c, R.pzStart(m, 'X'), t), s = R.pzSlices(cuts);
    assert.equal(s.length, Number(slices)); assert.equal(s.reduce((a, x) => a + x.w, 0), 3600); assert.ok(R.pzOff(c, cuts) <= 1, `${slices}: ${R.pzOff(c, cuts)}`);
  }
  const c = R.pzCfg(fresh({ slices: '4' }));
  assert.equal(R.pzOff(c, [0, 900]), 0); assert.equal(R.pzOff(c, [0, 810]), 10); assert.equal(R.pzOff(c, [5, 5]), 100);   // 81 and 99 degrees; twice on the same line
});
test('pizza: the bands, set for 8 slices and scaled for the others; more even scores more', () => {
  const b = s => R.pzCfg(fresh({ slices: s })).b; assert.deepEqual([b('8'), b('4'), b('12')], [[6, 12, 20], [3, 6, 10], [9, 18, 30]]);
  const c = R.pzCfg(fresh()); assert.deepEqual([0, 6, 6.1, 12, 20, 20.1, null].map(o => R.pzPts(c, R.pzBand(c, o))), [5, 5, 3, 3, 1, 0, 0]);
});
test('pizza: the move is the runs, whole ms, one a cut at most; fewer is unfinished and scores nothing', () => {
  const m = fresh();
  for (const bad of [null, {}, 'claim', { t: 5 }, { t: [1, 2, 3, 4, 5] }, { t: [-1] }, { t: [1.5] }, { t: [R.PZ.leg + 1] }, { t: ['9'] }]) { const k = clone(m); assert.equal(R.apply(k, 'X', bad).ok, false, JSON.stringify(bad)); assert.deepEqual(k, clone(m)); }
  const r = R.apply(m, 'X', { t: [700, 400] }); assert.deepEqual([r.ok, r.note, m.pts.X, m.last.off, m.n.X], [true, 'miss', 0, null, 1]);
  assert.ok(R.apply(fresh(), 'X', { t: [] }).ok);
});
test('pizza: equal turns: the leader waits; more points passes, then the more even pizza, level a draw, else held; never answered, the leader takes it', () => {
  const lead = () => { const m = fresh({ goal: 5 }), r = R.apply(m, 'X', hand(m, 'X')); assert.deepEqual([r.note, m.final.by, R.pzWaits(m, 'X')], ['reached', 'X', true]); return m; };
  let m = lead(), r = R.apply(m, 'O', { t: [] }); assert.deepEqual([r.outcome, r.winner, r.note], ['win', 'X', 'held']);
  m = lead(); m.final.off = 5; r = R.apply(m, 'O', hand(m, 'O')); assert.deepEqual([r.outcome, r.winner, r.note], ['win', undefined, 'passed']);
  m = lead(); const k = clone(m); R.apply(k, 'O', hand(k, 'O')); m.final.off = k.last.off; r = R.apply(m, 'O', hand(m, 'O')); assert.deepEqual([r.outcome, r.note], ['draw', 'tie']);
  m = lead(); r = R.apply(m, 'X', 'claim'); assert.deepEqual([r.outcome, r.note], ['win', 'unanswered']);
  m = fresh({ goal: 5, even: 'off' }); r = R.apply(m, 'X', hand(m, 'X')); assert.deepEqual([r.outcome, r.note], ['win', 'won']);
});
test('pizza: the public view and the flash carry the pizza; a replay\'s time is held', () => {
  const m = fresh(); R.apply(m, 'X', { t: [9000, 9000, 9000, 9000] });
  assert.deepEqual(Object.keys(R.publicView(m)).sort(), ['final', 'last', 'n', 'pts', 'seed', 'type']);
  const f = {}; R.moveFlash({}, 'X', null, null, m, f); assert.deepEqual(f.pz.t, [9000, 9000, 9000, 9000]);
  assert.equal(R.pzRunMs(f.pz), R.PZ.rep + 4 * R.PZ.cut); assert.equal(R.flashMs(f), R.pzRunMs(f.pz) + R.PZ.beat + R.PZ.show); assert.equal(R.flashMs({}), 0);
});
test('pizza: the computer cuts nearer even the higher its level, and every square ends', () => {
  const avg = level => { let s = 0; for (let i = 0; i < 400; i++) { const m = fresh(null, 'ai' + i), c = R.pzCfg(m); s += R.pzOff(c, R.pzCuts(c, R.pzStart(m, 'X'), A.best(m, 'X', E.makeRng('r' + i), null, { level }).move.t)); } return s / 400; };
  const h = avg('hard'), n = avg('normal'), e = avg('easy'); assert.ok(h < n && n < e, `${h} ${n} ${e}`);
  assert.equal(A.best(Object.assign(fresh(), { final: { by: 'O', pts: 12, off: 3 } }), 'O', E.makeRng('c')).move, 'claim'); assert.ok(A.needs(fresh(), 'X') > 2);
  for (let k = 0; k < 100; k++) { const m = fresh(null, 'sq' + k), rng = E.makeRng('g' + k); let r, p = 'X', i = 0; do { r = R.apply(m, p, R.randomMove(m, p, rng), rng); assert.ok(r.ok); p = p === 'X' ? 'O' : 'X'; } while (r.outcome === 'continue' && ++i < 300); assert.notEqual(r.outcome, 'continue'); }
});
