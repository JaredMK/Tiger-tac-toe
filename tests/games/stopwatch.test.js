// Stop Watch (games/stopwatch): the target per attempt, the bands by share of the target, the move's checks, first to
// the goal, equal turns (the answer: more points, then the nearer tap, else a draw; never answered: the leader's), the
// public view, the flash, the computer by level.
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../../src/core/engine.js');
const R = require('../../src/games/stopwatch/rules.js');
const A = require('../../src/games/stopwatch/ai.js');
const M = require('../../src/games/stopwatch/meta.js');

const fresh = (tune, seed = 'sw') => { E.setTune('stopwatch', tune || null); const m = E.newMini('stopwatch', E.makeRng(seed)); if (tune) m.tune = Object.assign({}, m.tune || {}, tune); return m; };
test.afterEach(() => E.setTune('stopwatch', null));

test('stopwatch: Admin only, skill, a race, held out of Find Match, 60 s turns, its client version', () => {
  assert.deepEqual([M.release, M.category, M.format, M.placeholder, M.realTime], ['admin', 'skill', 'race', false, true]);
  assert.ok(E.TYPES.includes('stopwatch') && E.TEST_TYPES.includes('stopwatch') && E.FIND_MATCH_HOLD.includes('stopwatch'));
  assert.ok(E.cmpVersion(E.CLIENT_VERSION, M.minVersion) >= 0);
  assert.equal(E.turnSecs('stopwatch'), 60);
});
test('stopwatch: a whole-second target per attempt in range, the same on every phone, not the same draw for both', () => {
  const m = fresh(); let same = 0;
  for (let n = 0; n < 200; n++) {
    const x = R.stwTarget(m, 'X', n), o = R.stwTarget(m, 'O', n);
    assert.ok(Number.isInteger(x) && x >= 5 && x <= 15); assert.equal(x, R.stwTarget(m, 'X', n));
    if (x === o) same++;
  }
  assert.ok(same < 40, `X and O drew the same ${same} times in 200`);
});
test('stopwatch: bands by share of the target: 1% 3, 5% 2, 10% 1, else nothing; no tap nothing', () => {
  const c = R.stwCfg(fresh());
  const pts = (target, ms) => R.stwPts(c, R.stwBand(c, R.stwOff(target, ms)));
  assert.equal(pts(11, 10960), 3); assert.equal(pts(11, 11110), 3); assert.equal(pts(11, 10890), 3);   // 0.4%, 1.0%, 1.0%
  assert.equal(pts(11, 10450), 2); assert.equal(pts(11, 10440), 1); assert.equal(pts(11, 11550), 2); assert.equal(pts(11, 10400), 1); assert.equal(pts(11, 9900), 1);
  assert.equal(pts(11, 9800), 0); assert.equal(pts(11, null), 0);
  assert.equal(pts(5, 5050), 3); assert.equal(pts(15, 15150), 3); assert.equal(pts(15, 15160), 2);
});
test('stopwatch: the move is { ms } or { ms: null } within the target and 3 s; anything else refused', () => {
  const m = fresh(), t = R.stwTarget(m, 'X');
  for (const bad of [null, {}, { ms: -1 }, { ms: 1.5 }, { ms: t * 1000 + 3001 }, { ms: '100' }, 'claim']) assert.equal(R.apply(E.clone ? E.clone(m) : JSON.parse(JSON.stringify(m)), 'X', bad).ok, false, JSON.stringify(bad));
  assert.equal(R.apply(JSON.parse(JSON.stringify(m)), 'X', { ms: null }).ok, true);
  assert.equal(R.apply(JSON.parse(JSON.stringify(m)), 'X', { ms: t * 1000 + 3000 }).ok, true);
});
const perfect = (m, p) => ({ ms: R.stwTarget(m, p) * 1000 });
test('stopwatch: first to 9 wins outright when the other has had as many attempts (equal turns off: at once)', () => {
  const m = fresh({ even: 'off' });
  for (let i = 0; i < 2; i++) assert.equal(R.apply(m, 'X', perfect(m, 'X')).outcome, 'continue');
  const r = R.apply(m, 'X', perfect(m, 'X')); assert.equal(r.outcome, 'win'); assert.equal(m.pts.X, 9);
  assert.deepEqual([m.last.target * 1000, m.last.band, m.last.pts, m.last.from, m.last.to], [m.last.ms, 0, 3, 6, 9]);
});
test('stopwatch: equal turns: the leader waits; the answer passes, holds, ties on the nearer tap, or a draw; unanswered: the leader takes it', () => {
  const play = (o) => {                                           // X to 9 in three, O to 6 in two, then O's answer
    const m = fresh();
    R.apply(m, 'X', perfect(m, 'X')); R.apply(m, 'O', perfect(m, 'O')); R.apply(m, 'X', perfect(m, 'X')); R.apply(m, 'O', perfect(m, 'O'));
    const r = R.apply(m, 'X', perfect(m, 'X')); assert.equal(r.note, 'reached'); assert.deepEqual(m.final, { by: 'X', pts: 9, off: 0 });
    assert.ok(R.stwWaits(m, 'X')); return [m, o(m)];
  };
  let [m, r] = play(m => R.apply(m, 'O', perfect(m, 'O'))); assert.deepEqual([r.outcome, r.note, r.winner], ['draw', 'tie', undefined]);
  [m, r] = play(m => { const t = R.stwTarget(m, 'O'); return R.apply(m, 'O', { ms: t * 1000 + 50 }); });   // 9 too, but further off
  assert.deepEqual([r.outcome, r.note, r.winner], ['win', 'held', 'X']);
  [m, r] = play(m => R.apply(m, 'O', { ms: null })); assert.deepEqual([r.outcome, r.note, r.winner], ['win', 'held', 'X']);
  [m, r] = play(m => R.apply(m, 'X', 'claim')); assert.deepEqual([r.outcome, r.note], ['win', 'unanswered']);
  // passed: O ahead on points
  const m2 = fresh({ goal: 4 });
  R.apply(m2, 'X', perfect(m2, 'X')); R.apply(m2, 'O', perfect(m2, 'O'));
  const t = R.stwTarget(m2, 'X'); assert.equal(R.apply(m2, 'X', { ms: Math.round(t * 1000 * 1.08) }).note, 'reached');   // 3 + 1 = 4
  assert.deepEqual(R.apply(m2, 'O', perfect(m2, 'O')).note, 'passed');                                                   // 3 + 3 = 6
});
test('stopwatch: the public view and the flash carry the result, never more', () => {
  const m = fresh(); R.apply(m, 'X', { ms: 4000 });
  const v = R.publicView(m); assert.deepEqual(Object.keys(v).sort(), ['final', 'last', 'n', 'pts', 'seed', 'type']);
  const f = {}; R.moveFlash({ ms: 4000 }, 'X', null, null, m, f); assert.equal(f.stw.ms, 4000); assert.equal(f.stw.fade, 2000);
  assert.ok(R.flashMs(f) >= 4000 + R.STW.beat + R.STW.show);
});
test('stopwatch: the computer taps near the target, Hard nearer than Normal nearer than Easy; it claims when waiting', () => {
  const err = level => { let s = 0; const N = 2000; for (let i = 0; i < N; i++) { const m = fresh(null, 'ai' + i), t = R.stwTarget(m, 'X'), mv = A.best(m, 'X', E.makeRng('r' + i), null, { level }).move; s += Math.abs(mv.ms - t * 1000) / (t * 10); } return s / N; };
  const h = err('hard'), n = err('normal'), e = err('easy');
  assert.ok(h < n && n < e, `${h} ${n} ${e}`); assert.ok(n > 3 && n < 5, `normal ${n}`);
  const m = fresh(); m.final = { by: 'O', pts: 9, off: 0 }; assert.equal(A.best(m, 'O', E.makeRng('c')).move, 'claim'); assert.equal(A.needs(m, 'O'), 1);
  assert.ok(A.needs(fresh(), 'X') > 3);
});
test('stopwatch: whole squares at random end, winnable alone', () => {
  for (let k = 0; k < 200; k++) {
    const m = fresh(null, 'sq' + k), rng = E.makeRng('g' + k); let r, p = 'X', i = 0;
    do { const mv = R.randomMove(m, p, rng); r = R.apply(m, p, mv, rng); assert.ok(r.ok); p = p === 'X' ? 'O' : 'X'; } while (r.outcome === 'continue' && ++i < 200);
    assert.notEqual(r.outcome, 'continue');
  }
});
