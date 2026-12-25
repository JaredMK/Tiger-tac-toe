'use strict';
// Tippy Plank: its rules, its computer and its settings (tests/games: `node --test tests/games/plank.test.js`).
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const R = require('../../src/games/plank/rules.js');
const A = require('../../src/games/plank/ai.js');
const M = require('../../src/games/plank/meta.js');

const T = 'plank';
const rng = () => E.makeRng('plank');
const clone = v => JSON.parse(JSON.stringify(v));
const mini = seed => E.newMini(T, E.makeRng('plank:' + (seed || 0)));
const pick = r => a => a[Math.floor(r() * a.length)];

test('Tippy Plank: admin only, its kind and its version', () => {
  assert.deepEqual([M.release, M.category, M.format, M.placeholder, M.superChaos], ['admin', 'luck', 'shared', false, false]);
  assert.equal(M.minVersion, '1.66.0'); assert.ok(E.cmpVersion(M.minVersion, E.CLIENT_VERSION) <= 0);
  assert.ok(M.lineupBlurb.length <= 120 && M.luckSkill >= 1 && M.luckSkill <= 5); assert.ok(M.explainer.play && M.explainer.win);
  assert.ok(!/\b(bet|wager|chip|jackpot|gambl|casino|slot)/i.test(JSON.stringify([M.info, M.explainer, M.lineupBlurb])));
});
test('Tippy Plank: the deal is the same from the same square, and nothing is hidden', () => {
  assert.deepEqual(mini('a'), mini('a')); const m = mini('a');
  assert.equal(E.secretOf(m), null); assert.deepEqual(clone(E.publicMini(m)), clone(E.publicMini(m, 'O')));
});
test('Tippy Plank: a bad move is refused and changes nothing', () => {
  const m = mini(), was = clone(m);
  for (const bad of ['x', 3, null, { k: 0 }, { k: 9, at: 0 }, { k: 0, at: -1 }, { k: 0, at: 99 }]) { const r = E.applyMove(m, 'X', bad, rng()); assert.equal(r.ok, false, JSON.stringify(bad)); assert.ok(r.reason); }
  assert.deepEqual(m, was);
});
test('Tippy Plank: the lean is weight times distance, a balloon lifting; the plank fills from the middle out', () => {
  const m = mini(), k = m.k; assert.equal(m.sp.length, 2 * k); assert.equal(R.plankLean(k, m.sp), 0);
  const free = R.plankFree(m); assert.ok(free.length >= 2 && free.length <= 2, 'only the two spots by the pivot to start'); for (const a of free) assert.equal(Math.abs(R.plankPos(k, a)), 1);
  const far = m.sp.findIndex((v, i) => !free.includes(i)); assert.equal(E.applyMove(clone(m), 'X', { k: 0, at: far }, rng()).ok, false);
  const q = clone(m); q.items = [2, -1]; const at = free[0], pos = R.plankPos(k, at);
  assert.ok(E.applyMove(q, 'X', { k: 0, at }, rng()).ok); assert.equal(R.plankLean(k, q.sp), 2 * pos); assert.equal(q.items.length, 2);
  assert.equal(E.applyMove(clone(q), 'O', { k: 0, at }, rng()).reason, 'taken');
  E.setTune('plank', { order: 'any', spots: 3, choice: 1 }); try { const a = E.newMini('plank', rng()); assert.deepEqual([a.k, a.items.length, R.plankFree(a).length], [3, 1, 6]); } finally { E.setTune('plank', null); }
});
test('Tippy Plank: past the tipping lean it goes over at once, for whoever\'s side is down, the mover or not', () => {
  const m = mini(), k = m.k; m.tip = 3; m.out = false; m.items = [3, 3];
  const xs = m.sp.map((v, i) => i).filter(i => R.plankSide(R.plankPos(k, i)) === 'X'), os = m.sp.map((v, i) => i).filter(i => R.plankSide(R.plankPos(k, i)) === 'O');
  assert.equal(xs.length, k); assert.equal(os.length, k);
  const a = E.applyMove(clone(m), 'X', { k: 0, at: xs[0] }, rng()); assert.equal(a.outcome, 'win'); assert.equal(a.winner || 'X', 'X'); assert.equal(a.note, 'tipped');
  const b = E.applyMove(clone(m), 'X', { k: 0, at: os[0] }, rng()); assert.equal(b.outcome, 'win'); assert.equal(b.winner, 'O'); assert.equal(b.note, 'gift');
});
test('Tippy Plank: a full plank goes to the side it leans to, level a draw', () => {
  const m = mini(), k = m.k; m.tip = 999; m.sp = m.sp.map(() => 1); const hole = 0; m.sp[hole] = 0; m.items = [1, 1];
  const r = E.applyMove(m, 'X', { k: 0, at: hole }, rng()); assert.equal(r.outcome, 'draw'); assert.equal(r.note, 'tie');
  const q = mini(); q.tip = 999; q.sp = q.sp.map(() => 1); q.sp[0] = 0; q.items = [2, 2]; const side = R.plankSide(R.plankPos(q.k, 0));
  const w = E.applyMove(q, side, { k: 0, at: 0 }, rng()); assert.equal(w.outcome, 'win'); assert.equal(w.note, 'leans');
});
test('Tippy Plank: random squares always end, every move with its flash and its time', () => {
  for (let i = 0; i < 150; i++) {
    const m = mini('r' + i), r = E.makeRng('rr' + i), from = pick(r); let p = 'X', out = null;
    for (let n = 0; n < 400 && !out; n++) {
      const mv = R.randomMove(m, p, r, from), o = E.applyMove(m, p, mv, r); assert.ok(o.ok, JSON.stringify([mv, o]));
      const f = {}; R.moveFlash(mv, p, null, null, m, f); assert.ok(Object.keys(f).length === 1); const ms = R.flashMs(f, 0, o.outcome === 'win'); assert.ok(ms > 0 && ms < 20000, String(ms));
      assert.doesNotThrow(() => JSON.stringify(E.publicMini(m)));
      if (o.outcome !== 'continue') out = o; else if (!o.again) p = p === 'X' ? 'O' : 'X';
    }
    assert.ok(out, 'square ' + i + ' ended');
  }
});
test('Tippy Plank: every level plays whole squares to an end with moves the rules take', () => {
  for (const level of ['easy', 'normal', 'hard']) for (let i = 0; i < 4; i++) {
    const m = mini(level + i), r = E.makeRng(level + i); let p = 'X', out = null;
    for (let n = 0; n < 400 && !out; n++) {
      const pm = E.publicMini(m, p); assert.ok(Number.isFinite(A.needs(pm, p)) && A.needs(pm, p) > 0);
      const b = E.localBest(pm, p, r, {}, { level, until: null }), o = E.applyMove(m, p, b.move, r); assert.ok(o.ok, level + ' ' + JSON.stringify([b.move, o]));
      if (o.outcome !== 'continue') out = o; else if (!o.again) p = p === 'X' ? 'O' : 'X';
    }
    assert.ok(out, level + ' ended');
  }
});
test('Tippy Plank: a player alone in the square brings it to an end', () => {
  let won = 0; const N = 12;
  for (let i = 0; i < N; i++) {
    const m = mini('solo' + i), r = E.makeRng('solo' + i); let out = null;
    for (let n = 0; n < 300 && !out; n++) { const b = E.localBest(E.publicMini(m, 'X'), 'X', r, {}, { level: 'hard', until: null }), o = E.applyMove(m, 'X', b.move, r); assert.ok(o.ok); if (o.outcome !== 'continue') out = o; }
    assert.ok(out, 'alone, it ended'); if (out.outcome === 'win' && (out.winner || 'X') === 'X') won++;
  }
  assert.ok(won >= 5, 'won alone ' + won + ' of ' + N);
});
