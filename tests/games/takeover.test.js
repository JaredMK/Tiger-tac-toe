'use strict';
// Takeover: its rules and AI, test by test (npm test). The engine is the one the page and the server run.
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
E.setPhysics(require('../physics.js'));

const lcg = seed => () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
function cpuSquare(t, seed, guard = 400) {                        // the computer on both sides of one square: moves until it is decided
  const st = E.newMatch(lcg(seed), { games: [t] }), rr = lcg(seed + 7);
  let n = 0, kind = null;
  while (n < guard) {
    st.lock = 4;
    const m = E.cpuMove(st, rr), r = E.playMove(st, 4, m.move, rr);
    assert.equal(r.ok, true, `${t}: ${JSON.stringify(m.move)} refused (${r.reason})`);
    assert.deepEqual(JSON.parse(JSON.stringify(st)), st, 'the state stays plain JSON');
    n++; kind = st.flash.kind; E.endFlash(st); st.lock = null;
    if (kind !== 'move' && kind !== 'again') break;
  }
  return { n, kind, owner: st.squares[4].owner };
}

/* ===================================== Takeover ===================================== */
test('takeover: an empty cell and the cells around it, the other player\'s too; the full board goes to whoever has most', () => {
  const m = E.newMini('takeover', lcg(1)), o = 'O';
  assert.equal(m.cells.length, 25); assert.ok(m.cells.every(c => c === null));
  assert.deepEqual(E.applyMove(m, 'X', 12), { ok: true, outcome: 'continue', note: 'take' });
  assert.deepEqual(m.cells.map((c, i) => (c ? i : -1)).filter(i => i >= 0), [7, 11, 12, 13, 17], 'the middle and its four neighbours');
  assert.equal(E.applyMove(m, 'O', 12).ok, false, 'a taken cell is not a move'); assert.equal(E.applyMove(m, 'O', 7).ok, false);
  const r = E.applyMove(m, o, 8);
  assert.equal(r.note, 'flip', 'the other player\'s neighbours turn over');
  assert.deepEqual(m.last.flipped.slice().sort((a, b) => a - b), [7, 13]); assert.deepEqual(m.last.took.slice().sort((a, b) => a - b), [3, 8, 9]);
  assert.deepEqual([E.takeCount(m.cells, 'X'), E.takeCount(m.cells, 'O')], [3, 5]);
  assert.deepEqual(E.takeNear(0).sort((a, b) => a - b), [0, 1, 5], 'a corner has two neighbours'); assert.equal(E.takeNear(24).length, 3);
  // the last empty cell: the board full, most cells wins, the mover or not
  const f = E.newMini('takeover', lcg(2));
  f.cells = Array.from({ length: 25 }, (_, i) => (i < 13 ? 'X' : 'O')); f.cells[24] = null;
  const end = E.applyMove(f, 'X', 24);
  assert.deepEqual([end.outcome, end.winner, end.counts], ['win', 'X', { X: 16, O: 9 }]);
  const g = E.newMini('takeover', lcg(3));
  g.cells = Array.from({ length: 25 }, (_, i) => (i < 17 ? 'O' : 'X')); g.cells[0] = null;
  const end2 = E.applyMove(g, 'X', 0);
  assert.deepEqual([end2.winner, end2.counts.X + end2.counts.O], ['O', 25], 'the mover can fill the board and still lose it');
  for (const bad of [-1, 25, 'x', 1.5]) assert.equal(E.applyMove(E.newMini('takeover', lcg(4)), 'X', bad).ok, false);
});

test('takeover: the computer looks two moves ahead: it takes the most it can keep', () => {
  // X can take 3 of O's cells by playing between them, or a lone corner: it takes them
  const cells = new Array(25).fill(null); for (const k of [6, 8, 2, 12]) cells[k] = 'O';
  const b = E.takeSearch(cells, 'X', null);
  assert.equal(b.i, 7, 'the cell between O\'s four');
  // and it never leaves a full board lost when a winning finish is there
  const end = Array.from({ length: 25 }, (_, i) => (i % 2 ? 'X' : 'O')); end[0] = null; end[1] = 'O'; end[5] = 'O';
  const fin = E.takeSearch(end, 'X', null);
  assert.equal(fin.i, 0);
  const { n, owner } = cpuSquare('takeover', 11);
  assert.ok(owner && n >= 6 && n <= 14, `a square of the computer against itself is decided (${n} moves)`);
});

/* ---------- the admin's Mini-game Settings ---------- */
function tunedPlay(t, seed, guard = 400) {                        // (the computer on both sides of square 4 until it is decided)
  const st = E.newMatch(lcg(seed), { games: Object.fromEntries(E.TYPES.map(g => [g, g === t])) }), rr = lcg(seed + 7);
  let n = 0, kind = null;
  while (n < guard) {
    st.lock = 4;
    const m = E.cpuMove(st, rr), r = E.playMove(st, 4, m.move, rr);
    assert.equal(r.ok, true, `${t}: ${JSON.stringify(m.move)} refused (${r.reason})`);
    n++; kind = st.flash.kind; E.endFlash(st); st.lock = null;
    if (kind !== 'move' && kind !== 'again') break;
  }
  assert.ok(n < guard, `${t}: the square is decided`);
  return st;
}
test('takeover: the admin\'s settings: a 7x7 board, a one-move look-ahead and mistakes deal a square that plays by them', () => {
  E.setTune('takeover', { size: 7, depth: 1, aiMissNormal: 30 });
  try {
    const m = E.newMini('takeover', lcg(1));
    assert.equal(m.cells.length, 49); assert.deepEqual(m.tune, { size: 7, depth: 1, aiMissNormal: 30 });
    E.applyMove(m, 'X', 8);
    assert.deepEqual(m.cells.map((c, i) => (c ? i : -1)).filter(i => i >= 0), [1, 7, 8, 9, 15], 'the neighbours on a 7-wide board');
    const st = tunedPlay('takeover', 3);
    assert.equal(st.squares[4].mini.cells.length, 49);
  } finally { E.setTune('takeover', null); }
  assert.equal(E.newMini('takeover', lcg(1)).cells.length, 25); assert.equal(E.newMini('takeover', lcg(1)).tune, undefined);
});

test('takeover: the Hard computer searches deeper (a forced win Normal misses), legal moves, within its time', () => {
  const hard = { level: 'hard', until: null }, normal = { level: 'normal', until: null };
  const R = require('../../src/games/takeover/rules.js');                 // (the search itself)
  const cells = ['X', 'X', 'X', null, null, null, 'X', 'X', 'X', null, null, 'O', 'X', null, 'O', 'O', 'O', 'O', 'O', 'O', null, 'O', null, null, 'O'];   // X to move: cell 4 wins by force; Normal (two moves deep) plays 22 and O wins by force
  const pm = { type: 'takeover', cells };
  const h = R.takeHard(cells, 'X');
  assert.ok(h.i === 4 && h.v >= R.TAKE_HARD.win, `a forced win seen (${h.i}: ${h.v} at depth ${h.depth})`);
  const hm = E.localPlain(pm, 'X', lcg(1), {}, hard).move;                 // (Hard has the square solved: any of the winning cells, 4 among them)
  assert.ok(R.takeHard(E.takeApply(cells, hm, 'X'), 'O').v <= -R.TAKE_HARD.win, `Hard's cell (${hm}) wins by force`);
  assert.equal(E.localPlain(pm, 'X', lcg(1), {}, normal).move, 22, 'Normal as before');
  assert.ok(R.takeHard(E.takeApply(cells, 22, 'X'), 'O').v >= R.TAKE_HARD.win, 'after Normal\'s move O wins by force');
  // the shape the square choice needs: the position after, the last cell's win
  const w = E.localPlain(pm, 'X', lcg(1), {}, hard);
  assert.deepEqual(w.after, { type: 'takeover', cells: E.takeApply(cells, w.move, 'X') }); assert.equal(w.win, false);
  const last = Array.from({ length: 25 }, (_, i) => (i < 12 ? 'X' : 'O')); last[12] = null;
  assert.deepEqual(E.localPlain({ type: 'takeover', cells: last }, 'X', lcg(1), {}, hard).win, true, 'the last cell, most cells');
  // legal moves everywhere (5x5 and the admin's 7x7), the mistake rate still applied, quickly
  const r = lcg(5);
  E.localPlain(E.publicMini(E.newMini('takeover', lcg(1))), 'X', lcg(1), {}, hard);               // (warm)
  for (let k = 0; k < 8; k++) {
    const b = E.newMini('takeover', lcg(k)); if (k >= 6) { b.tune = { size: 7 }; b.cells = new Array(49).fill(null); }
    let p = 'X';
    for (let i = 0; i < k; i++) { const mv = E.randomLegalMove(b, p, r); if (E.applyMove(b, p, mv, r).outcome !== 'continue') break; p = E.other(p); }
    if (!b.cells.includes(null)) continue;
    const t0 = performance.now(); const mv = E.localPlain(E.publicMini(b), p, lcg(k), {}, hard).move; const ms = performance.now() - t0;
    assert.ok(Number.isInteger(mv) && b.cells[mv] === null, `a legal cell (${mv})`);
    assert.ok(ms < 150, `a Hard move in ${ms.toFixed(1)} ms`);
  }
  const sq = E.newMini('takeover', lcg(2)); sq.tune = { aiMissHard: 50 };
  const slips = new Set();
  for (let i = 0; i < 20; i++) slips.add(E.localBest(E.publicMini(sq), 'X', E.makeRng('take-hard-miss' + i), {}, hard).move);
  assert.ok(slips.size > 1, 'the mistake rate still applies');
  const t1 = performance.now(), until = () => Math.max(0, t1 + 12 - performance.now());
  const timed = E.localPlain(E.publicMini(E.newMini('takeover', lcg(3))), 'X', lcg(1), {}, { level: 'hard', until });
  assert.ok(performance.now() - t1 < 40 && Number.isInteger(timed.move) && timed.move >= 0 && timed.move < 25, 'stops at its budget with a legal move');
});

test('takeover: Hard plays the solved 5x5 game: it wins every won position against any answers, and the book is the solver\'s', () => {
  const A = require('../../src/games/takeover/ai.js'), T = require('../../src/games/takeover/table.js');
  const hard = { level: 'hard', until: null }, bits = (cells, p) => A.takeBits(cells, p);
  // the solver against a plain search of the same rules, on small endings
  const brute = (cells, p) => {                                   // 1: p (to move) takes the square
    const e = cells.map((c, i) => (c ? -1 : i)).filter(i => i >= 0);
    if (!e.length) return E.takeCount(cells, p) > 12 ? 1 : -1;
    return e.some(i => brute(E.takeApply(cells, i, p), E.other(p)) < 0) ? 1 : -1;
  };
  const r = lcg(9);
  for (let k = 0; k < 30; k++) {
    const b = E.newMini('takeover', lcg(k)); let p = 'X';
    while (b.cells.filter(c => !c).length > 6) { E.applyMove(b, p, E.randomLegalMove(b, p, r), r); p = E.other(p); }
    if (!b.cells.includes(null)) continue;
    assert.equal(A.takeSolve(bits(b.cells, p), bits(b.cells, E.other(p))), brute(b.cells, p), 'the solver and a plain search agree');
  }
  // the empty board is the first player's: Hard, moving first, takes the square whatever the answers (random, and the deep search of before)
  const R = require('../../src/games/takeover/rules.js');
  for (let g = 0; g < 12; g++) {
    const rng = E.makeRng('take-solved' + g), b = E.newMini('takeover', rng), me = g % 2 ? 'X' : 'O'; let p = me, res;
    do {
      const mv = p === me ? E.localPlain(E.publicMini(b), p, rng, {}, hard).move : g < 8 ? E.randomLegalMove(b, p, rng) : R.takeHard(b.cells, p).i;
      res = E.applyMove(b, p, mv, rng); p = E.other(p);
    } while (res.outcome === 'continue');
    assert.equal(res.winner, me, 'the first player, playing the solved game, takes the square');
  }
  assert.deepEqual(T.TAKE_BOOK['0:0'], { w: 1, m: A.takeBest(0, 0).moves }, 'the book\'s first move is the solver\'s');
  assert.equal(Object.keys(T.TAKE_BOOK).length, 51, 'the empty board and every board with one move played, either side to move');
  // needs: as before for the other levels; for Hard's own positions, the solved result
  const pm = E.publicMini(E.newMini('takeover', lcg(1))); pm.cells = E.takeApply(E.takeApply(pm.cells, 12, 'X'), 6, 'O');
  const before = [E.needsOf(pm, 'X'), E.needsOf(pm, 'O')], lb = E.localPlain(pm, 'X', lcg(1), {}, hard);
  const sure = A.takeSolve(bits(lb.after.cells, 'O'), bits(lb.after.cells, 'X')) < 0;
  assert.ok(sure ? E.needsOf(lb.after, 'O') > 5 * E.needsOf(lb.after, 'X') : E.needsOf(lb.after, 'X') > 5 * E.needsOf(lb.after, 'O'), 'after Hard\'s move the square is counted for whoever has it');
  const fresh = E.publicMini(E.newMini('takeover', lcg(1))); fresh.cells = pm.cells.slice();
  E.localPlain(fresh, 'X', lcg(1), {}, { level: 'normal', until: null });
  const plain = { type: 'takeover', cells: pm.cells.slice() };
  assert.deepEqual([E.needsOf(fresh, 'X'), E.needsOf(fresh, 'O')], [E.needsOf(plain, 'X'), E.needsOf(plain, 'O')], 'Normal\'s count of a square is untouched');
  assert.ok(before.every(Number.isFinite));
});

test('takeover: End when decided (off by default) awards the square once more than half the board is locked', () => {
  const X = 'X', O = 'O', _ = null;
  // X holds the top three rows, all filled; the bottom two rows empty but for one cell
  const board = () => [X, X, X, X, X, X, X, X, X, X, X, X, X, X, X, _, _, _, _, _, _, _, _, _, O];
  assert.equal(E.takeLocked(board(), X), 10, 'the first two rows no empty cell touches');
  assert.equal(E.takeDecided(board()), null, '10 of 25 is not more than half');
  const off = E.newMini('takeover', lcg(4)); off.cells = board();
  assert.equal(E.applyMove(off, O, 16).outcome, 'continue', 'off: played out');
  // on: X takes 17, so rows 1 to 3 (15 cells) have no empty neighbour: more than half locked
  const on = E.newMini('takeover', lcg(5)); on.tune = Object.assign({}, on.tune, { early: 'on' });
  on.cells = board();
  const r = E.applyMove(on, X, 17);
  assert.ok(2 * E.takeLocked(on.cells, X) > 25);
  assert.deepEqual([r.outcome, r.note, r.winner], ['win', 'decided', X]);
  assert.equal(on.last.win, X);
  // the other side's move can decide it too (the winner is not the mover)
  const g = E.newMini('takeover', lcg(6)); g.tune = Object.assign({}, g.tune, { early: 'on' });
  g.cells = [X, X, X, X, X, X, X, X, X, X, X, X, X, X, X, _, _, O, _, _, _, _, _, _, _];
  const r2 = E.applyMove(g, O, 16);
  assert.equal(r2.winner, X);
});

test('takeover: decided means decided (the search agrees with every way the board can still fill)', () => {
  // brute force on small random boards: takeDecided agrees with the best the side behind can reach by any sequence of moves by either side
  const rr = lcg(99);
  const best = (cells, p, memo = new Map()) => {    // the most cells p can end with, any player moving
    if (!cells.includes(null)) return E.takeCount(cells, p);
    const key = cells.map(c => c || '.').join(''); if (memo.has(key)) return memo.get(key);
    let b = -1;
    for (let i = 0; i < cells.length; i++) if (!cells[i]) for (const q of ['X', 'O']) b = Math.max(b, best(E.takeApply(cells, i, q), p, memo));
    memo.set(key, b); return b;
  };
  let decided = 0;
  for (let t = 0; t < 300; t++) {
    const cells = Array.from({ length: 25 }, () => { const v = rr(); return v < 0.12 ? null : v < 0.6 ? 'X' : 'O'; });
    if (cells.filter(c => !c).length > 6) continue;
    const w = E.takeDecided(cells);
    for (const p of ['X', 'O']) {
      const can = 2 * best(cells, p) > 25;
      if (w && w !== p) assert.equal(can, false, 'decided against p: p never gets more than half');
      if (!w) assert.equal(can, true, 'not decided: each side still has a way to win');
    }
    if (w) decided++;
  }
  assert.ok(decided > 5, `some boards were decided (${decided})`);
});
