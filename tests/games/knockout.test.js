'use strict';
// Knockout: its rules, its computer and its settings (tests/games: `node --test tests/games/knockout.test.js`).
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const R = require('../../src/games/knockout/rules.js');
const A = require('../../src/games/knockout/ai.js');
const M = require('../../src/games/knockout/meta.js');

const T = 'knockout';
const rng = () => E.makeRng('knockout');
const clone = v => JSON.parse(JSON.stringify(v));
const mini = seed => E.newMini(T, E.makeRng('knockout:' + (seed || 0)));
const pick = r => a => a[Math.floor(r() * a.length)];

test('Knockout: admin only, its kind and its version', () => {
  assert.deepEqual([M.release, M.category, M.format, M.placeholder, M.superChaos], ['admin', 'skill', 'shared', false, false]);
  assert.equal(M.minVersion, '1.66.0'); assert.ok(E.cmpVersion(M.minVersion, E.CLIENT_VERSION) <= 0);
  assert.ok(M.lineupBlurb.length <= 120 && M.luckSkill >= 1 && M.luckSkill <= 5); assert.ok(M.explainer.play && M.explainer.win);
  assert.ok(!/\b(bet|wager|chip|jackpot|gambl|casino|slot)/i.test(JSON.stringify([M.info, M.explainer, M.lineupBlurb])));
});
test('Knockout: the deal is the same from the same square, and nothing is hidden', () => {
  assert.deepEqual(mini('a'), mini('a')); const m = mini('a');
  assert.equal(E.secretOf(m), null); assert.deepEqual(clone(E.publicMini(m)), clone(E.publicMini(m, 'O')));
});
test('Knockout: a bad move is refused and changes nothing', () => {
  const m = mini(), was = clone(m);
  for (const bad of ['x', 3, null, { k: 0, a: 900 }, { k: 9, a: 900, p: 50 }, { k: 0, a: 3600, p: 50 }, { k: 0, a: 900, p: 0 }, { k: 0, a: 900.5, p: 50 }]) { const r = E.applyMove(m, 'X', bad, rng()); assert.equal(r.ok, false, JSON.stringify(bad)); assert.ok(r.reason); }
  assert.deepEqual(m, was);
});
const fs = require('fs');
test('Knockout: the motion is plain arithmetic, the same every time', () => {
  const src = fs.readFileSync(require.resolve('../../src/games/knockout/rules.js'), 'utf8'); assert.ok(!/Math\.(sin|cos|tan|atan|random|pow|exp|log)/.test(src.replace(/\/\/.*$/gm, '')));
  for (let i = 0; i < 40; i++) { const r = E.makeRng('ko' + i), from = a => a[Math.floor(r() * a.length)], a = mini('s' + i), b = clone(a); let p = 'X'; for (let n = 0; n < 8; n++) { const mv = R.randomMove(a, p, r, from); const x = E.applyMove(a, p, mv, r), y = E.applyMove(b, p, mv, r); assert.deepEqual(x, y); assert.deepEqual(a, b); if (x.outcome !== 'continue') break; p = p === 'X' ? 'O' : 'X'; } }
});
test('Knockout: the deal is the same for both, every disc on the table and clear of the others', () => {
  for (let i = 0; i < 60; i++) {
    const m = mini('d' + i), c = R.koCfg(m), n = c.discs; assert.equal(m.ds.length, 2 * n);
    for (let k = 0; k < n; k++) { assert.deepEqual(m.ds[n + k], [2 * R.KO.c - m.ds[k][0], 2 * R.KO.c - m.ds[k][1]]); assert.ok(m.ds[k][1] < R.KO.c, 'X on its own half'); }
    m.ds.forEach((d, a) => { assert.ok(Math.hypot(d[0] - R.KO.c, d[1] - R.KO.c) <= c.R - c.edge + 0.01); m.ds.forEach((e, b) => { if (a < b) assert.ok(Math.hypot(d[0] - e[0], d[1] - e[1]) >= 2 * c.rd); }); });
  }
});
test('Knockout: only your own disc, and nothing falls off while the rail is up', () => {
  const m = mini(), c = R.koCfg(m); assert.equal(c.rail, 1); assert.ok(R.koShut(m, c, 'X'));
  assert.equal(E.applyMove(clone(m), 'X', { k: c.discs, a: 900, p: 50 }, rng()).reason, 'bad');
  for (let a = 0; a < 3600; a += 150) { const q = clone(m); assert.ok(E.applyMove(q, 'X', { k: 0, a, p: 100 }, rng()).ok); assert.deepEqual(R.koCount(c, q.ds), { X: c.discs, O: c.discs }, 'the rail holds at ' + a); assert.ok(q.last.shut); }
  const q = clone(m); q.n = { X: 1, O: 1 }; assert.ok(!R.koShut(q, c, 'X')); E.applyMove(q, 'X', { k: 0, a: 2700, p: 100 }, rng()); assert.equal(q.ds[0], 0, 'its own disc over the edge is gone'); assert.equal(R.koCount(c, q.ds).X, c.discs - 1);
});
test('Knockout: the last disc knocked off takes the square; losing your own last hands it over; the flicks run out on the count', () => {
  const m = mini(), c = R.koCfg(m), C = R.KO.c; m.n = { X: 2, O: 2 };
  m.ds = [[C, C], 0, 0, [C, C + 30], 0, 0]; const w = E.applyMove(clone(m), 'X', { k: 0, a: 900, p: 100 }, rng()); assert.equal(w.outcome, 'win'); assert.equal(w.winner || 'X', 'X'); assert.equal(w.note, 'cleared');
  const g = clone(m); g.ds = [[C, C - 40], 0, 0, [C, C + 30], 0, 0]; const o = E.applyMove(g, 'X', { k: 0, a: 2700, p: 100 }, rng()); assert.equal(o.outcome, 'win'); assert.equal(o.winner, 'O'); assert.equal(o.note, 'gift');
  const e = clone(m); e.ds = [[C - 20, C], [C + 20, C], 0, [C, C + 30], 0, 0]; e.n = { X: c.maxTurns - 1, O: c.maxTurns }; assert.equal(R.koLeft(e), 1);
  const r = E.applyMove(e, 'X', { k: 0, a: 1800, p: 5 }, rng()); assert.equal(r.outcome, 'win'); assert.equal(r.winner || 'X', 'X'); assert.equal(r.note, 'ahead');
});
test('Knockout: random squares always end, every move with its flash and its time', () => {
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
test('Knockout: every level plays whole squares to an end with moves the rules take', () => {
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
test('Knockout: a player alone in the square brings it to an end', () => {
  let won = 0; const N = 12;
  for (let i = 0; i < N; i++) {
    const m = mini('solo' + i), r = E.makeRng('solo' + i); let out = null;
    for (let n = 0; n < 300 && !out; n++) { const b = E.localBest(E.publicMini(m, 'X'), 'X', r, {}, { level: 'hard', until: null }), o = E.applyMove(m, 'X', b.move, r); assert.ok(o.ok); if (o.outcome !== 'continue') out = o; }
    assert.ok(out, 'alone, it ended'); if (out.outcome === 'win' && (out.winner || 'X') === 'X') won++;
  }
  assert.ok(won >= 10, 'won alone ' + won + ' of ' + N);
});
