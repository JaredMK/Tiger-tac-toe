'use strict';
// Tall Order (December 2026): its rules and computer (npm test).
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const R = require('../../src/games/tallorder/rules.js');
const A = require('../../src/games/tallorder/ai.js');
const M = require('../../src/games/tallorder/meta.js');

const fresh = s => E.newMini('tallorder', E.makeRng(s));
// The tap that puts the r-th block of a run `off` units from dead on (the first moment it is there).
function tapAt(m, r, off = 0) {
  const c = R.tallCfg(m), fl = R.tallFloors(m), top = R.tallTop(c, fl), n = (m.n || 0) + r;
  for (let t = 0; t <= R.TALL.maxMs; t++) if (Math.abs(R.tallX(c, r, top.w, n, t) - (top.a + off)) < 0.11) return t;
  throw new Error('no such moment');
}

test('tallorder: Admin only, skill, real time, shared, held out of Find Match; its settings', () => {
  assert.deepEqual([M.release, M.category, M.realTime, M.format, M.placeholder, M.info.name], ['admin', 'skill', true, 'shared', false, 'Tall Order']);
  assert.ok(E.cmpVersion(M.minVersion, E.CLIENT_VERSION) <= 0);
  assert.ok(E.FIND_MATCH_HOLD.includes('tallorder'), 'the server cannot time a tap');
  assert.deepEqual(E.gameFields('tallorder').map(f => f.k), ['goal', 'crumble', 'snap', 'width', 'speed', 'rampPct', 'rampMax', 'aiMs', 'aiMsHard', 'aiMsEasy']);
  const c = R.tallCfg(fresh('a'));
  assert.deepEqual([c.goal, c.crumble, c.snap, c.width, c.speed], [9, 1, 1.5, 20, 120]);
  assert.ok(M.lineupBlurb.length <= 120);
});

test('tallorder: the block slides across the whole site and back, from the left then the right, faster each block of a run', () => {
  const m = fresh('b'), c = R.tallCfg(m), w = c.width, L = 100 - w;
  assert.equal(R.tallX(c, 0, w, 0, 0), 0); assert.equal(R.tallX(c, 0, w, 1, 0), L);
  let last = null; for (let t = 0; t <= 3000; t += 4) { const x = R.tallX(c, 0, w, 0, t); assert.ok(x >= 0 && x <= L); if (last != null) assert.ok(Math.abs(x - last) <= c.speed * 0.004 + 0.02, 'never a jump'); last = x; }
  assert.ok(R.tallSpeed(c, 3) > R.tallSpeed(c, 0)); assert.ok(R.tallSpeed(c, 500) <= c.speed * c.max + 1e-9);
  for (const t of R.tallAligns(c, 0, R.tallTop(c, []), 0, 5000)) assert.ok(Math.abs(R.tallX(c, 0, w, 0, t) - R.tallTop(c, []).a) < 0.2);
});

test('tallorder: the overlap, the snap, the miss, the crumble and the deck', () => {
  const m = fresh('d'), c = R.tallCfg(m), g = R.tallTop(c, []);
  const d0 = R.tallDrop(c, [], 0, 0, tapAt(m, 0, 1)); assert.equal(d0.kind, 'perfect'); assert.deepEqual([d0.a, d0.w], [g.a, g.w]);
  const d1 = R.tallDrop(c, [], 0, 0, tapAt(m, 0, 6)); assert.equal(d1.kind, 'trim'); assert.ok(Math.abs(d1.w - (g.w - 6)) < 0.3); assert.ok(Math.abs(d1.a - (g.a + 6)) < 0.3);
  const d2 = R.tallDrop(c, [], 0, 0, tapAt(m, 0, -7)); assert.equal(d2.kind, 'trim'); assert.ok(Math.abs(d2.a - g.a) < 0.01 && Math.abs(d2.w - (g.w - 7)) < 0.3);
  assert.equal(R.tallDrop(c, [], 0, 0, 0).kind, 'miss');
  // a run of two floors and then a miss: the top floor is knocked off and a deck set on the one left
  const t0 = tapAt(m, 0, 4); const m1 = JSON.parse(JSON.stringify(m)); R.apply(m1, 'X', { t: [t0] }, E.makeRng('x'));
  assert.equal(m1.fl.length, 0, 'one floor, then the let-go block missed and knocked it off: bare ground, no deck');
  const fl = [[40, 16, 'O'], [42, 12, 'O'], [43, 9, 'X']]; const gone = R.tallMiss(c, fl);
  assert.deepEqual(gone, [[43, 9, 'X']]); assert.deepEqual(fl, [[40, 16, 'O'], [42, 12, 'O'], [g.a, g.w, 'N']]);
  assert.deepEqual(R.tallMiss(c, fl), [[42, 12, 'O']], 'the deck goes with the floor under it'); assert.deepEqual(fl, [[40, 16, 'O'], [g.a, g.w, 'N']]);
  assert.equal(R.tallCount(fl, 'O'), 1); assert.equal(R.tallCount(fl, 'N'), 1);
});

test('tallorder: a move is its taps: bad ones are refused, taps after the run ended too, and the same taps give the same tower', () => {
  const m = fresh('e');
  for (const bad of [null, 'x', {}, { t: 'no' }, { t: [1.5] }, { t: [-1] }, { t: [R.TALL.maxMs + 1] }, { t: Array(R.TALL.cap + 1).fill(5) }]) assert.equal(R.apply(JSON.parse(JSON.stringify(m)), 'X', bad, E.makeRng('q')).ok, false, JSON.stringify(bad));
  assert.equal(R.apply(JSON.parse(JSON.stringify(m)), 'X', { t: [0, 500] }, E.makeRng('q')).ok, false, 'a tap after the miss');
  const mv = A.best(E.publicMini(m, 'X'), 'X', E.makeRng('ai'), {}, { level: 'normal' }).move;
  const a = JSON.parse(JSON.stringify(m)), b = JSON.parse(JSON.stringify(m));
  R.apply(a, 'X', mv, E.makeRng('1')); R.apply(b, 'X', mv, E.makeRng('2'));
  assert.deepEqual(a, b, 'nothing by chance');
  assert.deepEqual(R.publicView(a).fl, a.fl); assert.equal(JSON.stringify(R.publicView(a)).includes('undefined'), false);
  const f = {}; R.moveFlash(mv, 'X', null, null, a, f); assert.equal(f.tall.by, 'X'); assert.ok(R.flashMs(f, 0, false) >= R.TALL.pre + R.tallPlan(f.tall.drops).end);
  const plan = R.tallPlan(f.tall.drops); plan.at.forEach((q, i) => { assert.equal(q.d - q.s, f.tall.drops[i].t); assert.ok(q.e > q.d); if (i) assert.equal(q.s, plan.at[i - 1].e + R.TALL.gap); });
});

test('tallorder: the first with enough floors of their own takes the square, and a player alone there always can', () => {
  for (const seed of ['s1', 's2', 's3', 's4', 's5', 's6']) {
    const m = fresh(seed), c = R.tallCfg(m), rng = E.makeRng('solo' + seed); let won = false;
    for (let k = 0; k < 400 && !won; k++) {
      const mv = A.best(E.publicMini(m, 'X'), 'X', rng, {}, { level: 'easy' }).move, r = R.apply(m, 'X', mv, rng);
      assert.equal(r.ok, true, JSON.stringify(mv));
      assert.ok(R.tallCount(m.fl, 'X') <= c.goal); assert.equal(m.last.to.X, R.tallCount(m.fl, 'X'));
      for (const f of m.fl) assert.ok(f[1] > 0.5 && f[0] >= 0 && f[0] + f[1] <= 100.01);
      for (let j = 1; j < m.fl.length; j++) if (m.fl[j][2] !== 'N') assert.ok(m.fl[j][0] >= m.fl[j - 1][0] - 0.01 && m.fl[j][0] + m.fl[j][1] <= m.fl[j - 1][0] + m.fl[j - 1][1] + 0.01, 'a floor never overhangs the one under it');
      if (r.outcome === 'win') { won = true; assert.equal(R.tallCount(m.fl, 'X'), c.goal); assert.equal(m.last.end, 'win'); } else assert.equal(m.last.end, 'miss');
    }
    assert.ok(won, 'won alone');
  }
});

test('tallorder: a miss can knock off the other player\'s floor; a run left part way lets its block fall', () => {
  const m = fresh('f'), c = R.tallCfg(m);
  m.fl = [[40, 20, 'O'], [42, 14, 'O']];
  const r = R.apply(m, 'X', { t: [] }, E.makeRng('z'));
  assert.equal(r.ok, true); assert.equal(m.last.drops.length, 1); assert.equal(m.last.drops[0].kind, 'miss');
  assert.equal(R.tallCount(m.fl, 'O'), 1); assert.deepEqual(m.last.from, { X: 0, O: 2 }); assert.deepEqual(m.last.to, { X: 0, O: 1 });
  assert.equal(R.timeoutClose(m, 'X'), null);
  assert.equal(c.crumble, 1);
});

test('tallorder: the computer by level: a surer hand stacks more a run; random moves are legal', () => {
  const mean = lv => { let s = 0; for (let k = 0; k < 300; k++) { const m = fresh('lv' + k), mv = A.best(E.publicMini(m, 'X'), 'X', E.makeRng(lv + k), {}, { level: lv }).move; R.apply(m, 'X', mv, E.makeRng('a')); s += R.tallCount(m.fl, 'X'); } return s / 300; };
  const e = mean('easy'), n = mean('normal'), h = mean('hard');
  assert.ok(h > n && n > e, `${e} ${n} ${h}`);
  const m = fresh('rm'), rng = E.makeRng('rm');
  for (let k = 0; k < 60; k++) { const p = k % 2 ? 'O' : 'X', r = R.apply(m, p, R.randomMove(m, p, rng), rng); assert.equal(r.ok, true); if (r.outcome === 'win') break; }
  assert.ok(A.needs(E.publicMini(fresh('n'), 'X'), 'X') >= 1);
});
