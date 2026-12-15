// Page Turner (games/pageturn): the target and the opening spread per attempt, the holds (a tap turns a leaf, a long
// hold speeds up), the bands by share of the book, the exact page, the move's checks, first to the goal, equal turns,
// the public view, the flash and its replay, the computer by level.
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../../src/core/engine.js');
const R = require('../../src/games/pageturn/rules.js');
const A = require('../../src/games/pageturn/ai.js');
const M = require('../../src/games/pageturn/meta.js');

const fresh = (tune, seed = 'pt') => { E.setTune('pageturn', tune || null); const m = E.newMini('pageturn', E.makeRng(seed)); if (tune) m.tune = Object.assign({}, m.tune || {}, tune); return m; };
test.afterEach(() => E.setTune('pageturn', null));
// The holds that land on spread s for p's next attempt.
const to = (m, p, s) => ({ h: R.ptHoldsFor(R.ptCfg(m), s - R.ptStart(m, p)) });
const spreadOf = t => Math.floor(t / 2);

test('pageturn: Admin only, skill, a race, held out of Find Match, 60 s turns, its client version', () => {
  assert.deepEqual([M.release, M.category, M.format, M.placeholder, M.realTime], ['admin', 'skill', 'race', false, true]);
  assert.ok(E.TYPES.includes('pageturn') && E.TEST_TYPES.includes('pageturn') && E.FIND_MATCH_HOLD.includes('pageturn'));
  assert.ok(E.cmpVersion(E.CLIENT_VERSION, M.minVersion) >= 0);
  assert.equal(E.turnSecs('pageturn'), 60);
  assert.ok(M.lineupBlurb.length <= 120);
});
test('pageturn: a 1000-page book; a target per attempt, the same on every phone, the book opening well away from it', () => {
  const m = fresh(), c = R.ptCfg(m); let same = 0;
  assert.equal(c.pages, 1000);
  for (let n = 0; n < 300; n++) {
    const t = R.ptTarget(m, 'X', n), s = R.ptStart(m, 'X', n);
    assert.ok(t >= 2 && t <= 999 && s >= 1 && s <= 499);
    assert.equal(t, R.ptTarget(m, 'X', n)); assert.equal(s, R.ptStart(m, 'X', n));
    assert.ok(R.ptOff(t, s) >= c.gap, `opened ${R.ptOff(t, s)} pages from the target`);
    if (t === R.ptTarget(m, 'O', n)) same++;
  }
  assert.ok(same < 5);
});
test('pageturn: a tap turns one leaf; a hold speeds up and tops out; holds back and forth add up', () => {
  const c = R.ptCfg(fresh());
  assert.equal(R.ptFlips(c, 0), 1); assert.equal(R.ptFlips(c, 90), 1);
  assert.ok(R.ptFlips(c, 1000) > R.ptFlips(c, 500) * 2);
  assert.equal(R.ptSpeed(c, 100000), c.vmax);
  assert.equal(R.ptPos(c, 100, [[0, 0, 1], [200, 200, 1], [400, 400, -1]]), 101);
  assert.equal(R.ptPos(c, 2, [[0, 5000, -1]]), 1); assert.equal(R.ptPos(c, 498, [[0, 5000, 1]]), 499);   // never past the covers
  for (const k of [1, 2, 3, 17, 150, -40, -300]) assert.equal(R.ptPos(c, 250, R.ptHoldsFor(c, k)) - 250, Math.max(1, Math.min(499, 250 + k)) - 250);
});
test('pageturn: bands by share of the book: exact wins, 1% 5, 3% 2, 8% 1, else nothing', () => {
  const c = R.ptCfg(fresh());
  const pts = off => R.ptPts(c, R.ptBand(c, off));
  assert.equal(R.ptOff(452, 226), 0); assert.equal(R.ptOff(453, 226), 0); assert.equal(R.ptOff(455, 226), 2); assert.equal(R.ptOff(449, 226), 3);
  assert.equal(pts(1), 5); assert.equal(pts(10), 5); assert.equal(pts(11), 2); assert.equal(pts(30), 2); assert.equal(pts(31), 1); assert.equal(pts(80), 1); assert.equal(pts(81), 0);
});
test('pageturn: the exact page takes the square at once, an answer owed or not', () => {
  let m = fresh(), r = R.apply(m, 'X', to(m, 'X', spreadOf(R.ptTarget(m, 'X'))));
  assert.deepEqual([r.outcome, r.note, m.last.perfect, m.last.off], ['win', 'perfect', true, 0]);
  m = fresh({ perfect: 'off' }); r = R.apply(m, 'X', to(m, 'X', spreadOf(R.ptTarget(m, 'X'))));
  assert.deepEqual([r.outcome, m.pts.X], ['continue', 5]);
});
test('pageturn: bad moves refused; first to the goal; equal turns give the other an answer', () => {
  const m = fresh();
  for (const bad of [null, 'x', {}, { h: 'no' }, { h: [[0, 10]] }, { h: [[10, 5, 1]] }, { h: [[0, 10, 2]] }, { h: [[50, 60, 1], [10, 20, 1]] }, { h: [[0.5, 10, 1]] }])
    assert.equal(R.apply(m, 'X', bad).ok, false, JSON.stringify(bad));
  const off = (m2, p, k) => to(m2, p, Math.max(1, Math.min(499, spreadOf(R.ptTarget(m2, p)) + k)));
  // X scores 5 twice (8 reached, a turn more than O): waits; O answers.
  const a = fresh({ goal: 8 });
  R.apply(a, 'X', off(a, 'X', 3)); R.apply(a, 'O', off(a, 'O', 200));
  let r = R.apply(a, 'X', off(a, 'X', 3));
  assert.deepEqual([r.outcome, r.note, a.final.by, a.pts.X], ['continue', 'reached', 'X', 10]);
  r = R.apply(a, 'O', off(a, 'O', 200));
  assert.deepEqual([r.outcome, r.winner, r.note], ['win', 'X', 'held']);
  // never answered: the leader's next move there takes it
  const b = fresh({ goal: 8 });
  R.apply(b, 'X', off(b, 'X', 3)); R.apply(b, 'O', off(b, 'O', 200)); R.apply(b, 'X', off(b, 'X', 3));
  assert.equal(R.randomMove(b, 'X', E.makeRng(1)), 'claim');
  assert.deepEqual(R.apply(b, 'X', 'claim'), { ok: true, outcome: 'win', note: 'unanswered' });
  // equal turns off: first there wins outright
  const d = fresh({ goal: 8, even: 'off' });
  R.apply(d, 'X', off(d, 'X', 3)); R.apply(d, 'O', off(d, 'O', 200));
  assert.equal(R.apply(d, 'X', off(d, 'X', 3)).note, 'won');
});
test('pageturn: the public view holds nothing hidden; the flash carries the holds and replays to the move\'s spread', () => {
  const m = fresh(), mv = to(m, 'X', 300);
  R.apply(m, 'X', mv);
  const pv = R.publicView(m); assert.equal(pv.last.s, 300); assert.ok(!('h' in pv));
  const f = {}; R.moveFlash(mv, 'X', null, null, m, f);
  assert.deepEqual(f.pt.h, mv.h);
  const c = R.ptCfg(m), rp = R.ptReplay(f.pt.h);
  assert.equal(R.ptReplayAt(c, f.pt.start, rp, rp.ms + 10).s, 300);
  assert.ok(R.flashMs(f) > rp.ms);
});
test('pageturn: the computer gets nearer by level and never plays a bad move', () => {
  const near = level => { let sum = 0; for (let i = 0; i < 300; i++) { const m = fresh(null, 'ai' + i), mv = A.best(R.publicView(m), 'X', E.makeRng('r' + i), null, { level }).move; assert.ok(R.ptHoldsOk(mv.h)); R.apply(m, 'X', mv); sum += m.last.off; } return sum / 300; };
  const e = near('easy'), n = near('normal'), h = near('hard');
  assert.ok(h < n && n < e, `hard ${h}, normal ${n}, easy ${e}`);
});
test('pageturn: winnable alone', () => {
  const m = fresh(); let r, k = 0;
  do { r = R.apply(m, 'X', R.randomMove(m, 'X', E.makeRng('w' + k))); k++; } while (r.outcome === 'continue' && k < 200);
  assert.equal(r.outcome, 'win');
});
