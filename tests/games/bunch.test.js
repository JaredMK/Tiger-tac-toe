'use strict';
// Bunch Pop: the rules (a bunch pops, the blocks fall, new ones drop in), moves per turn, equal turns, and that one
// player alone can always win the square.
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const R = require('../../src/games/bunch/rules.js');
const M = require('../../src/games/bunch/meta.js');
const A = require('../../src/games/bunch/ai.js');

const rngOf = seed => E.makeRng('bunch' + seed);
const fresh = (seed, tune) => { E.setTune('bunch', tune || null); try { const m = E.newMini('bunch', rngOf(seed)); if (tune) m.tune = Object.assign({}, m.tune, tune); return m; } finally { E.setTune('bunch', null); } };
const bunchAt = (m, min = 2, max = 99) => { const q = R.bunchAll(R.bunchArr(m.b), m.n, 2).map(e => e.cells).find(c => c.length >= min && c.length <= max); return q; };

test('bunch: Admin only, shared, its version; no gambling words', () => {
  assert.equal(M.release, 'admin'); assert.equal(M.format, 'shared'); assert.equal(M.placeholder, false);
  assert.ok(E.cmpVersion(M.minVersion, E.CLIENT_VERSION) <= 0);
  assert.ok(M.lineupBlurb.length <= 120);
  for (const k of ['target', 'moves', 'size', 'colors', 'even']) assert.ok(M.TUNE.find(t => t.k === k), k);
});

test('bunch: the deal has a bunch to pop and only the dealt colors', () => {
  for (let s = 1; s <= 40; s++) {
    const m = fresh(s);
    assert.equal(m.b.length, m.n * m.n);
    assert.ok(R.bunchAll(R.bunchArr(m.b), m.n, 2).length > 0);
    for (const k of R.bunchArr(m.b)) assert.ok(k >= 0 && k < m.kinds);
  }
});

test('bunch: a tap pops the whole bunch, scores a point a block, and the board is full again', () => {
  const m = fresh(7), q = bunchAt(m, 3), was = m.b;
  const r = R.apply(m, 'X', q[0], rngOf(3));
  assert.ok(r.ok);
  assert.equal(m.pts.X, q.length); assert.equal(m.last.n, q.length); assert.equal(m.last.was, was);
  assert.deepEqual(m.last.x, q.slice().sort((a, b) => a - b));
  assert.equal(m.b.length, m.n * m.n);
  const fr = R.bunchFrames(m.last, m.n);
  if (!m.last.sh) assert.equal(R.bunchStr(fr.after), m.b);
  // the blocks that stayed kept their column and order
  const n = m.n, gone = new Set(q), g = R.bunchArr(was);
  for (let c = 0; c < n; c++) {
    const kept = []; for (let r2 = 0; r2 < n; r2++) if (!gone.has(r2 * n + c)) kept.push(g[r2 * n + c]);
    const now = []; for (let r2 = n - kept.length; r2 < n; r2++) now.push(fr.after[r2 * n + c]);
    assert.deepEqual(now, kept);
  }
});

test('bunch: a single block is refused; bad moves are refused', () => {
  const m = fresh(11), g = R.bunchArr(m.b);
  let lone = -1; for (let i = 0; i < g.length; i++) if (R.bunchOf(g, m.n, i).length === 1) { lone = i; break; }
  if (lone >= 0) assert.equal(R.apply(m, 'X', lone, rngOf(1)).reason, 'small');
  for (const bad of [-1, 9999, 1.5, 'x', null, {}]) assert.equal(R.apply(m, 'X', bad, rngOf(1)).ok, false);
  assert.equal(R.apply(m, 'X', 'end', rngOf(1)).ok, false);       // nothing begun
});

test('bunch: moves per turn hold the turn, then it passes; a timeout ends a turn begun', () => {
  const m = fresh(5, { moves: 3, target: 200 });
  let r = R.apply(m, 'X', bunchAt(m)[0], rngOf(1)); assert.equal(r.again, true); assert.equal(m.run.left, 2);
  assert.equal(R.timeoutClose(m, 'X'), 'end');
  r = R.apply(m, 'X', bunchAt(m)[0], rngOf(2)); assert.equal(r.again, true); assert.equal(m.run.left, 1);
  r = R.apply(m, 'X', bunchAt(m)[0], rngOf(3)); assert.ok(!r.again); assert.equal(m.run, null);
  const one = fresh(5, { moves: 1, target: 200 });
  r = R.apply(one, 'X', bunchAt(one)[0], rngOf(1)); assert.ok(!r.again);
  const t = fresh(5, { moves: 3, target: 200 });
  R.apply(t, 'O', bunchAt(t)[0], rngOf(1));
  r = R.apply(t, 'O', 'end', rngOf(1)); assert.ok(r.ok && !r.again); assert.equal(t.run, null);
});

test('bunch: equal turns off: the target wins at once', () => {
  const m = fresh(9, { even: 'off', target: 5 }); m.pts.X = 4;
  assert.equal(R.apply(m, 'X', bunchAt(m)[0], rngOf(1)).outcome, 'win');
});

test('bunch: equal turns: the second player answers; higher wins, tied is a draw, the first player alone takes it', () => {
  const start = () => { const m = fresh(9, { target: 5, moves: 1 }); m.pts.X = 4; const r = R.apply(m, 'X', bunchAt(m)[0], rngOf(1)); assert.equal(r.outcome, 'continue'); assert.equal(r.note, 'reached'); assert.equal(m.final.by, 'X'); assert.equal(m.final.pts, m.pts.X); return m; };
  let m = start(), q = bunchAt(m);                                // O passes it
  m.pts.O = m.final.pts - 1; let r = R.apply(m, 'O', q[0], rngOf(2)); assert.equal(r.outcome, 'win'); assert.equal(r.note, 'passed');
  m = start(); q = bunchAt(m);                                    // tied
  m.pts.O = m.final.pts - q.length; r = R.apply(m, 'O', q[0], rngOf(2)); assert.equal(r.outcome, 'draw'); assert.equal(r.note, 'tie');
  m = start(); q = bunchAt(m);                                    // short
  m.pts.O = m.final.pts - q.length - 1; r = R.apply(m, 'O', q[0], rngOf(2)); assert.equal(r.outcome, 'win'); assert.equal(r.winner, 'X'); assert.equal(r.note, 'held');
  m = start();                                                    // never answered: X comes back
  r = R.apply(m, 'X', bunchAt(m)[0], rngOf(2)); assert.equal(r.outcome, 'win'); assert.equal(r.note, 'unanswered');
  // the leader's later taps of the same turn raise the total to beat
  E.setTune('bunch', null); m = fresh(9, { target: 5, moves: 2 }); m.pts.X = 4;
  R.apply(m, 'X', bunchAt(m)[0], rngOf(1)); const first = m.final.pts; r = R.apply(m, 'X', bunchAt(m)[0], rngOf(2));
  assert.equal(r.outcome, 'continue'); assert.ok(m.final.pts > first); assert.equal(m.final.pts, m.pts.X);
  // the second player reaching the target first wins at once (they have not had a turn more)
  m = fresh(9, { target: 5, moves: 1 }); R.apply(m, 'X', bunchAt(m, 2, 4)[0], rngOf(1)); m.pts.X = 0; m.pts.O = 4;
  assert.equal(R.apply(m, 'O', bunchAt(m)[0], rngOf(2)).outcome, 'win');
});

test('bunch: one player alone always wins the square; the board never runs out of bunches', () => {
  for (const tune of [{}, { moves: 1 }, { moves: 5 }, { even: 'off' }, { size: 6, colors: 6 }, { size: 10, colors: 3 }, { minGroup: 3 }]) {
    for (let s = 1; s <= 25; s++) {
      const rng = rngOf(s * 31 + 1), m = fresh(s, tune);
      let won = false;
      for (let k = 0; k < 400 && !won; k++) {
        const all = R.bunchAll(R.bunchArr(m.b), m.n, R.bunchCfg(m).min); assert.ok(all.length, 'a move exists'); const mv = m.final && m.final.by === 'X' && !m.run ? 0 : all[k % all.length].cells[0];
        const r = R.apply(m, 'X', mv, rng); assert.ok(r.ok, JSON.stringify([tune, s, mv, r]));
        won = r.outcome === 'win'; assert.notEqual(r.outcome, 'draw');
      }
      assert.ok(won, 'won alone ' + JSON.stringify(tune));
    }
  }
});

test('bunch: the computer makes a legal move at every level; the flash carries the move', () => {
  for (const level of ['easy', 'normal', 'hard']) for (let s = 1; s <= 10; s++) {
    const m = fresh(s), pm = R.publicView(m, 'O');
    const b = A.best(pm, 'O', rngOf(s), null, { level, until: null }), mv = b && typeof b === 'object' ? b.move : b;
    assert.ok(R.apply(m, 'O', mv, rngOf(s)).ok, level);
    const f = {}; R.moveFlash(mv, 'O', null, null, m, f); assert.ok(f.bun && f.bun.n >= 2); assert.ok(R.flashMs(f) > 0);
  }
});
