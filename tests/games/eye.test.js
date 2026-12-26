// The ten judge-by-eye games (games/shared/eye.js): each one's puzzles, its scoring by band, the moves it refuses, equal
// turns, the public view and the flash, the computer by level, whole squares; and what is each game's own.
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../../src/core/engine.js');
const EYE = require('../../src/games/shared/eye.js');
const IDS = ['safetynet', 'crocbite', 'fullhouse', 'tippytray', 'rampup', 'lumberjack', 'leftover', 'patiojob', 'marchband', 'birdsong'];
const TOPS = ['crocbite', 'leftover'];   // (an exact guess scores 10, one within 1 scores 7)
const HELD = ['crocbite', 'fullhouse', 'leftover', 'marchband'];   // (what was seen only for a moment, or tapped in time: the phone's word)
const G = Object.fromEntries(IDS.map(t => [t, { R: require(`../../src/games/${t}/rules.js`), A: require(`../../src/games/${t}/ai.js`), M: require(`../../src/games/${t}/meta.js`) }]));
const fresh = (t, seed = 's', tune) => { const m = E.newMini(t, E.makeRng(t + seed)); if (tune) m.tune = { ...(m.tune || {}), ...tune }; return m; };
const guess = (t, m, p, off, sign = 1) => {                         // the move that is `off` units off p's puzzle
  const { R } = G[t], q = R.roundOf(m, p), v = Math.round(R.spec.place(q, off * sign));
  return R.spec.make ? { t: Array.from({ length: q.taps }, (_, i) => Math.round(1000 + i * v / 10)) } : { v };
};

for (const t of IDS) {
  const { R, A, M } = G[t];
  test(`${t}: Admin only, skill, a race, its client version, held out of Find Match only where time is the phone's word`, () => {
    assert.deepEqual([M.release, M.category, M.format, M.placeholder, M.minVersion], ['admin', 'skill', 'race', false, '1.58.0']);
    assert.ok(E.TEST_TYPES.includes(t)); assert.ok(E.cmpVersion(E.CLIENT_VERSION, M.minVersion) >= 0);
    assert.equal(E.FIND_MATCH_HOLD.includes(t), HELD.includes(t)); assert.equal(E.turnSecs(t), 60); assert.ok(M.lineupBlurb.length <= 120);
  });
  test(`${t}: the same puzzle wherever it is worked out, another for the other player, its answer within the guesses allowed`, () => {
    const m = fresh(t); let same = 0;
    for (let n = 0; n < 300; n++) {
      const x = R.roundOf(m, 'X', n), o = R.roundOf(m, 'O', n), [lo, hi] = R.spec.range(x), v = R.spec.place(x, 0);
      assert.deepEqual(x, R.roundOf(JSON.parse(JSON.stringify(m)), 'X', n)); assert.ok(v >= lo && v <= hi); assert.ok(R.spec.off(x, Math.round(v)) <= 1.5);
      if (JSON.stringify(x) === JSON.stringify(o)) same++;
      const tm = R.spec.times(x, { t: [] }); assert.ok(tm.say > 0 && tm.say < tm.show && tm.peek >= 0);
    }
    assert.ok(same <= 12, `alike ${same} times in 300`);
  });
  test(`${t}: the nearer the guess the more points, either way`, () => {
    for (const s of [1, -1]) {
      const pts = f => { const m = fresh(t, 'b' + s), c = EYE.eyeCfg(m), r = R.apply(m, 'X', guess(t, m, 'X', f(c), s)); assert.ok(r.ok, r.reason); return m.pts.X; };
      const b = EYE.eyeCfg(fresh(t, 'b' + s)).b;
      assert.equal(pts(() => 0), TOPS.includes(t) ? 10 : 5); assert.equal(pts(() => (b[0] + b[1]) / 2 + 0.4), 3); assert.equal(pts(() => (b[1] + b[2]) / 2), 1);
    }
  });
  test(`${t}: a guess that is none is refused and changes nothing`, () => {
    const m = fresh(t), was = JSON.stringify(m), [lo, hi] = R.spec.range(R.roundOf(m, 'X'));
    for (const bad of [null, {}, 'claim', { v: lo - 1 }, { v: hi + 1 }, { v: 1.5 }, { v: '5' }, { t: 'x' }, { t: [5, 1] }, { t: [-1] }, { t: Array.from({ length: 99 }, (_, i) => i * 500) }]) { const r = R.apply(m, 'X', bad); assert.equal(r.ok, false, JSON.stringify(bad)); }
    assert.equal(JSON.stringify(m), was);
  });
  test(`${t}: equal turns: the leader waits; the answer passes, holds or ties; unanswered, the leader takes it; off, first there wins`, () => {
    const lead = () => { const m = fresh(t, 'e', TOPS.includes(t) ? { pExact: 5, pNear: 5, goal: 10 } : null); R.apply(m, 'X', guess(t, m, 'X', 0)); R.apply(m, 'O', guess(t, m, 'O', 0)); const r = R.apply(m, 'X', guess(t, m, 'X', 0)); assert.equal(r.note, 'reached'); assert.ok(EYE.eyeWaits(m, 'X')); return m; };
    let m = lead(), r = R.apply(m, 'O', guess(t, m, 'O', EYE.eyeCfg(m).b[2] * 0.9)); assert.deepEqual([r.outcome, r.winner, r.note], ['win', 'X', 'held']);
    m = lead(); r = R.apply(m, 'O', guess(t, m, 'O', 0)); assert.ok(r.outcome === 'draw' || r.note === 'passed' || r.note === 'held');
    m = lead(); m.final.off = m.final.off + 1; r = R.apply(m, 'O', guess(t, m, 'O', 0)); assert.deepEqual([r.outcome, r.winner, r.note], ['win', undefined, 'passed']);
    m = lead(); assert.equal(A.best(m, 'X', E.makeRng('q')).move, 'claim'); r = R.apply(m, 'X', 'claim'); assert.deepEqual([r.outcome, r.note], ['win', 'unanswered']);
    m = fresh(t, 'e', { even: 'off', ...(TOPS.includes(t) ? { pExact: 5, pNear: 5, goal: 10 } : null) }); R.apply(m, 'X', guess(t, m, 'X', 0)); R.apply(m, 'O', guess(t, m, 'O', 0)); assert.equal(R.apply(m, 'X', guess(t, m, 'X', 0)).outcome, 'win');
    assert.equal(R.timeoutClose(m, 'O'), null);
  });
  test(`${t}: the public view keeps the square; the flash carries the attempt and its times`, () => {
    const m = fresh(t); R.apply(m, 'X', guess(t, m, 'X', 0)); assert.deepEqual(R.publicView(m), { type: t, seed: m.seed, pts: m.pts, n: m.n, final: m.final, last: m.last });
    const f = {}; R.moveFlash({}, 'X', null, null, m, f); assert.equal(f.eye.pts, TOPS.includes(t) ? 10 : 5); assert.equal(R.flashMs(f), EYE.eyePre(f.eye) + f.eye.tm.show); assert.ok(f.eye.tm.set > 0);
  });
  test(`${t}: the computer is never sure: Hard nearer than Normal, Normal nearer than Easy; whole squares end`, () => {
    const err = level => { let s = 0; const N = 1200; for (let i = 0; i < N; i++) { const m = fresh(t, 'a' + i), q = R.roundOf(m, 'X'), mv = A.best(m, 'X', E.makeRng('r' + i), null, { level }).move; assert.ok(R.spec.ok ? R.spec.ok(q, mv) : Number.isInteger(mv.v)); s += R.spec.off(q, R.spec.read ? R.spec.read(q, mv) : mv.v); } return s / N; };
    const [e, n, h] = ['easy', 'normal', 'hard'].map(err); assert.ok(h < n * 0.8 && n < e * 0.8, `${h} ${n} ${e}`); assert.ok(h > 0.5);
    for (let k = 0; k < 60; k++) { const m = fresh(t, 'w' + k), rng = E.makeRng('w' + k); let p = 'X', r, i = 0; do { r = R.apply(m, p, R.randomMove(m, p, rng)); assert.ok(r.ok, r.reason); p = p === 'X' ? 'O' : 'X'; } while (r.outcome === 'continue' && ++i < 300); assert.notEqual(r.outcome, 'continue'); }
  });
}
test('crocbite: exactly right scores 10, within 1 degree 7, then 5, 3 and 1; Leftover Pizza the same, the other eight have no such points', () => {
  const at = (d, tune) => { const m = fresh('crocbite', 'top', tune); assert.ok(G.crocbite.R.apply(m, 'X', guess('crocbite', m, 'X', d)).ok); return [m.pts.X, m.last.band, m.last.top]; };
  assert.deepEqual([0, 1, -1, 2, 3, 4, 8, 9, 17, 18].map(d => at(d)[0]), [10, 7, 7, 5, 5, 3, 3, 1, 1, 0]);
  assert.deepEqual([at(0), at(1), at(2)], [[10, 0, 0], [7, 0, 1], [5, 0, undefined]]);
  assert.deepEqual([at(0, { pExact: 0, pNear: 0 }), at(1, { pExact: 0, pNear: 0 })], [[5, 0, undefined], [5, 0, undefined]], 'set to nothing: the best band');
  const m = fresh('crocbite', 'one'), r = G.crocbite.R.apply(m, 'X', guess('crocbite', m, 'X', 0)); assert.equal(r.note, 'reached', 'all 10 in one guess: the other player still gets to answer');
  for (const t of IDS) assert.equal(!!EYE.eyeCfg(fresh(t)).top, TOPS.includes(t), t);
});
test('leftover: exactly right scores 10, within 1 point 7, then 5, 3 and 1', () => {
  const at = d => { const m = fresh('leftover', 'top'); assert.ok(G.leftover.R.apply(m, 'X', guess('leftover', m, 'X', d)).ok); return [m.pts.X, m.last.band, m.last.top]; };
  assert.deepEqual([0, 1, -1, 2, 3, 5, 6, 11, 12].map(d => at(d)[0]), [10, 7, 7, 5, 3, 3, 1, 1, 0]);
  assert.deepEqual([at(0), at(1), at(2)], [[10, 0, 0], [7, 0, 1], [5, 0, undefined]]);
});
test('safetynet: the flight starts at the cannon and comes down where the answer says, the top of it halfway', () => {
  const q = G.safetynet.R.roundOf(fresh('safetynet'), 'X'), at = u => G.safetynet.R.snAt(q, u); assert.deepEqual([at(0)[1], at(1)[0], at(1)[1], at(0.5)[1]], [0, q.land, 0, q.top]);
});
test('fullhouse: as many different seats as people', () => { for (let n = 0; n < 100; n++) { const q = G.fullhouse.R.roundOf(fresh('fullhouse'), 'X', n); assert.equal(new Set(q.seats).size, q.n); assert.ok(q.seats.every(s => s >= 0 && s < 104)); } });
test('tippytray: the middle of weight is exact, and never the middle of the tray', () => {
  const { ttMid } = G.tippytray.R; assert.ok(Math.abs(ttMid([5, 5, 5]) - 0.5) < 1e-9); assert.ok(Math.abs(ttMid([0, 1]) - 2 / 3) < 1e-9);
  for (let n = 0; n < 200; n++) { const q = G.tippytray.R.roundOf(fresh('tippytray'), 'X', n); assert.ok(Math.abs(q.mid - 500) >= 45); }
});
test('leftover: the pieces add up to what is left and never overlap', () => { for (let n = 0; n < 200; n++) { const q = G.leftover.R.roundOf(fresh('leftover'), 'X', n); assert.equal(q.cut.reduce((a, [x, y]) => a + y - x, 0), q.left * 10); q.cut.forEach(([a, b], i) => { assert.ok(b > a); if (i) assert.ok(a > q.cut[i - 1][1]); }); assert.ok(q.cut[q.cut.length - 1][1] < q.cut[0][0] + 1000); } });
test('patiojob: a whole number of tiles, all in one piece', () => { for (let n = 0; n < 200; n++) { const q = G.patiojob.R.roundOf(fresh('patiojob'), 'X', n); assert.equal(q.m.reduce((a, b) => a + b, 0), q.n * 4); assert.ok(q.n >= 14 && q.n <= 70); } });
test('marchband: too few taps are an attempt that scores nothing', () => { const m = fresh('marchband'), r = G.marchband.R.apply(m, 'X', { t: [1000, 1500] }); assert.deepEqual([r.ok, r.note, m.last.v, m.last.off, m.pts.X], [true, 'miss', null, null, 0]); assert.equal(G.marchband.R.apply(m, 'O', { t: [] }).ok, true); });
test('birdsong: the slider\'s middle does not give the answer away', () => { let near = 0; for (let n = 0; n < 300; n++) { const q = G.birdsong.R.roundOf(fresh('birdsong'), 'X', n); if (G.birdsong.R.spec.off(q, Math.round((q.lo + q.hi) / 2)) <= 4) near++; } assert.equal(near, 0, `${near} of 300`); });
