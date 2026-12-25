'use strict';
// Triple Up: its rules, its computer and its settings (tests/games: `node --test tests/games/tripleup.test.js`).
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const R = require('../../src/games/tripleup/rules.js');
const A = require('../../src/games/tripleup/ai.js');
const M = require('../../src/games/tripleup/meta.js');

const T = 'tripleup';
const rng = s => E.makeRng('tripleup' + (s || ''));
const clone = v => JSON.parse(JSON.stringify(v));
const mini = (seed, tune) => { const m = E.newMini(T, E.makeRng('tripleup:' + (seed || 0))); if (tune) m.tune = Object.assign({}, m.tune, tune); return m; };
const set = (m, rows) => { m.b = R.tupStr(rows.flat()); m.n = rows.length; return m; };

test('Triple Up: admin only, its kind and its version', () => {
  assert.deepEqual([M.release, M.category, M.format, M.placeholder], ['admin', 'brain', 'shared', false]);
  assert.ok(E.cmpVersion(M.minVersion, E.CLIENT_VERSION) <= 0);
  assert.ok(M.lineupBlurb.length <= 120 && M.luckSkill >= 1 && M.luckSkill <= 5); assert.ok(M.explainer.play && M.explainer.win);
  assert.ok(!/\b(bet|wager|chip|jackpot|gambl|casino|slot)/i.test(JSON.stringify([M.info, M.explainer, M.lineupBlurb])));
  const keys = M.TUNE.map(t => t.k); for (const k of ['target', 'taps', 'even', 'size', 'high']) assert.ok(keys.includes(k), k);
});
test('Triple Up: the deal is the same from the same square, nothing is hidden, and no group stands ready', () => {
  assert.deepEqual(mini('a'), mini('a')); const m = mini('a');
  assert.equal(E.secretOf(m), null); assert.deepEqual(clone(E.publicMini(m)), clone(E.publicMini(m, 'O')));
  for (const s of ['a', 'b', 'c', 'd', 'e']) { const x = mini(s), g = R.tupArr(x.b); assert.equal(g.length, x.n * x.n); assert.ok(g.every(v => v >= 1)); assert.equal(R.tupGroups(g, x.n).length, 0, 'no group of three on a fresh board'); }
});
test('Triple Up: a bad move is refused and changes nothing', () => {
  const m = mini(), was = clone(m);
  for (const bad of ['x', -1, 99, null, { c: 1 }, 1.5, 'end']) { const r = E.applyMove(m, 'X', bad, rng()); assert.equal(r.ok, false, JSON.stringify(bad)); assert.ok(r.reason); }
  assert.deepEqual(m, was);
});
test('Triple Up: a tap raises a tile by one; alone it scores nothing and uses up a tap', () => {
  const m = set(mini(), [[1, 3, 5, 7, 2], [4, 6, 1, 3, 5], [7, 2, 4, 6, 1], [3, 5, 7, 2, 4], [6, 1, 3, 5, 7]]);
  const r = E.applyMove(m, 'X', 0, rng()); assert.ok(r.ok); assert.equal(R.tupArr(m.b)[0], 2); assert.equal(m.pts.X, 0);
  assert.equal(r.again, true); assert.equal(R.tupLeft(m), 2); assert.equal(m.last.steps.length, 0);
});
test('Triple Up: three or more of one number touching combine into one tile a number higher, a point a tile', () => {
  const m = set(mini(), [[1, 3, 5, 7, 2], [4, 6, 1, 3, 5], [7, 2, 4, 6, 1], [4, 5, 7, 2, 4], [2, 3, 3, 5, 7]]);
  const r = E.applyMove(m, 'X', 20, rng()); assert.ok(r.ok);              // 2 -> 3 beside two 3s
  assert.ok(m.pts.X >= 3, 'three tiles: ' + m.pts.X); const st = m.last.steps[0]; assert.equal(st.m.length, 1);
  const [at, v, grp] = st.m[0]; assert.equal(at, 20); assert.equal(v, 3); assert.deepEqual(grp.slice().sort((a, b) => a - b), [20, 21, 22]);
  const g = R.tupArr(m.b); assert.equal(g.length, 25); assert.ok(g.every(x => x >= 1));
  assert.equal(R.tupGroups(g, m.n).length, 0, 'the board comes to rest with no group left');
});
test('Triple Up: two of a number touching do not combine; diagonals do not touch', () => {
  const m = set(mini(), [[1, 3, 5, 7, 2], [4, 6, 1, 3, 5], [7, 2, 4, 6, 1], [4, 5, 7, 3, 4], [2, 3, 1, 5, 7]]);
  E.applyMove(m, 'X', 20, rng()); assert.equal(m.pts.X, 0);
});
test('Triple Up: the frames play a move again exactly, and its times cover it', () => {
  for (const s of ['a', 'b', 'c']) {
    const m = mini(s), r = rng(s); let n = 0;
    while (n++ < 400) {
      const p = m.run ? m.run.by : n % 2 ? 'X' : 'O', mv = R.randomMove(m, p, r, a => a[Math.floor(r() * a.length)]);
      const res = E.applyMove(m, p, mv, r); if (!res.ok) continue;
      if (mv !== 'end' && m.last && m.last.was) { const fr = R.tupFrames(m.last, m.n); assert.equal(R.tupStr(fr.end), m.b); const t = R.tupTimes(m.last); assert.equal(t.steps.length, m.last.steps.length); assert.ok(t.end >= R.TUP.bump); }
      if (res.outcome !== 'continue') break;
    }
  }
});
test('Triple Up: the turn is as many taps as the setting says, then it passes', () => {
  for (const taps of [1, 2, 5]) {
    const m = set(mini(0, { taps }), [[1, 3, 5, 7, 2], [4, 6, 1, 3, 5], [7, 2, 4, 6, 1], [3, 5, 7, 2, 4], [6, 1, 3, 5, 7]]);
    const cells = [0, 2, 4, 10, 12]; let last;
    for (let k = 0; k < taps; k++) { last = E.applyMove(m, 'X', cells[k], rng()); assert.ok(last.ok); assert.equal(!!last.again, k + 1 < taps, `tap ${k + 1} of ${taps}`); }
    assert.equal(m.run, null);
  }
});
test('Triple Up: a turn out of time ends where it stands', () => {
  const m = mini(); assert.equal(R.timeoutClose(m, 'X'), null);
  E.applyMove(m, 'X', 0, rng()); if (m.run) { assert.equal(R.timeoutClose(m, 'X'), 'end'); const r = E.applyMove(m, 'X', 'end', rng()); assert.ok(r.ok); assert.ok(!r.again); assert.equal(m.run, null); }
});
test('Triple Up: the points to win is the setting; a player alone in the square always wins it', () => {
  for (const [even, target] of [['on', 20], ['off', 20], ['on', 50]]) for (const s of ['a', 'b']) {
    const m = mini(s, { even, target }), r = rng(s); let won = null, n = 0;
    while (n++ < 4000 && !won) { const b = A.best(E.publicMini(m, 'X'), 'X', r, null, { level: 'normal' }); const res = E.applyMove(m, 'X', b.move, r); assert.ok(res.ok, JSON.stringify(b)); if (res.outcome === 'win') won = res.winner || 'X'; }
    assert.equal(won, 'X', `even ${even}, target ${target}`); assert.ok(m.pts.X >= target);
  }
});
test('Triple Up: with equal turns the second player gets a turn to answer; more points takes it, the same is a tie', () => {
  const base = () => { const m = mini(0, { even: 'on', target: 5, taps: 1 }); set(m, [[1, 3, 5, 7, 2], [4, 6, 1, 3, 5], [7, 2, 4, 6, 1], [4, 5, 7, 2, 4], [2, 3, 3, 5, 7]]); m.pts = { X: 3, O: 3 }; return m; };
  const m = base(); const r1 = E.applyMove(m, 'X', 20, rng()); assert.ok(r1.ok); assert.ok(m.pts.X >= 5);
  assert.equal(r1.outcome, 'continue', 'X waits for the answer'); assert.ok(m.final && m.final.by === 'X');
  const g = R.tupArr(m.b), dull = g.findIndex((v, i) => { const t = g.slice(); t[i]++; return R.tupGroups(t, m.n).length === 0; });
  const r2 = E.applyMove(m, 'O', dull, rng()); assert.ok(r2.ok); assert.equal(r2.outcome, 'win'); assert.equal(r2.winner, 'X', 'the answer fell short');
  const off = mini(0, { even: 'off', target: 5, taps: 1 }); set(off, [[1, 3, 5, 7, 2], [4, 6, 1, 3, 5], [7, 2, 4, 6, 1], [4, 5, 7, 2, 4], [2, 3, 3, 5, 7]]); off.pts = { X: 3, O: 3 };
  assert.equal(E.applyMove(off, 'X', 20, rng()).outcome, 'win', 'without equal turns the target wins at once');
});
test('Triple Up: the computer makes a legal tap at every level and takes a sure win', () => {
  for (const level of ['easy', 'normal', 'hard']) for (const s of ['a', 'b', 'c']) {
    const m = mini(s), b = A.best(E.publicMini(m, 'X'), 'X', rng(s), null, { level }); assert.ok(Number.isInteger(b.move) && b.move >= 0 && b.move < 25);
    assert.ok(A.needs(E.publicMini(m, 'X'), 'X') > 0);
  }
  const m = set(mini(0, { even: 'off', target: 5 }), [[1, 3, 5, 7, 2], [4, 6, 1, 3, 5], [7, 2, 4, 6, 1], [4, 5, 7, 2, 4], [2, 3, 3, 5, 7]]); m.pts = { X: 3, O: 0 };
  const b = A.best(E.publicMini(m, 'X'), 'X', rng(), null, { level: 'hard' }); const r = E.applyMove(m, 'X', b.move, rng()); assert.equal(r.outcome, 'win', 'hard takes the three that wins');
});
test('Triple Up: the online record keeps the square whole', () => {
  const m = mini('a'); E.applyMove(m, 'X', 3, rng()); const back = clone(m); assert.deepEqual(clone(E.publicMini(back)).b, m.b);
});
