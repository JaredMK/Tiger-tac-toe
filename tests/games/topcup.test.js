'use strict';
// Top Cup (December 2026): its rules and computer (npm test).
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const R = require('../../src/games/topcup/rules.js');
const A = require('../../src/games/topcup/ai.js');
const M = require('../../src/games/topcup/meta.js');

const board = (cells, o = {}) => Object.assign({ type: 'topcup', v: 1, sizes: 3, cells: cells.slice(), hand: { X: [2, 2, 2], O: [2, 2, 2] }, turns: { X: 0, O: 0 }, cap: 12, lift: true, peek: false, last: null }, o);
const EMPTY = Array(9).fill('-');
const rng = () => E.makeRng('tc');

test('topcup: Admin only, brain, shared; the deal: nine empty spots, two cups of each of three sizes a player, nothing hidden', () => {
  assert.deepEqual([M.release, M.category, M.format, M.placeholder], ['admin', 'brain', 'shared', false]);
  assert.ok(E.cmpVersion(M.minVersion, E.CLIENT_VERSION) <= 0);
  const m = E.newMini('topcup', rng());
  assert.deepEqual([m.sizes, m.cells, m.hand, m.cap, m.lift, m.peek], [3, EMPTY, { X: [2, 2, 2], O: [2, 2, 2] }, 12, false, false]);
  assert.deepEqual(E.publicMini(m).cells, m.cells); assert.equal(E.secretOf(m), null);
  assert.equal(R.tcMoves(m, 'X').length, 27, 'three sizes onto nine spots');
  assert.ok(!/gobbl/i.test(JSON.stringify(M)), 'never the name of the game it is like');
});

test('topcup: a cup goes on an empty spot or over any smaller cup, either player\'s; never over one its size or bigger', () => {
  const m = board(['X2', '-', '-', '-', 'O1', '-', '-', '-', 'O3']);
  assert.equal(E.applyMove(m, 'X', { s: 2, to: 0 }, rng()).reason, 'illegal', 'not over its own size');
  assert.equal(E.applyMove(m, 'X', { s: 1, to: 4 }, rng()).reason, 'illegal');
  assert.equal(E.applyMove(m, 'X', { s: 3, to: 8 }, rng()).reason, 'illegal');
  const r = E.applyMove(m, 'X', { s: 2, to: 4 }, rng()); assert.equal(r.ok, true); assert.equal(r.note, 'cover');
  assert.deepEqual([m.cells[4], m.hand.X, m.last.cov, m.turns.X], ['O1X2', [2, 1, 2], 'O1', 1]);
  assert.deepEqual(R.tcTop(m.cells[4]), { p: 'X', s: 2 });
  assert.equal(E.applyMove(m, 'O', { s: 3, to: 0 }, rng()).ok, true, 'over the other player\'s smaller cup'); assert.equal(m.cells[0], 'X2O3');
  assert.equal(E.applyMove(m, 'X', { s: 3, to: 3 }, rng()).ok, true); assert.equal(E.applyMove(m, 'X', { s: 3, to: 5 }, rng()).ok, true);
  assert.equal(E.applyMove(m, 'X', { s: 3, to: 6 }, rng()).reason, 'illegal', 'none of that size left');
  for (const bad of [null, {}, 'x', 3, { s: 1 }, { to: 1 }, { s: 0, to: 1 }, { s: 4, to: 1 }, { s: 1, to: 9 }, { s: 1.5, to: 1 }, { s: 1, f: 0, to: 1 }, { f: 1, to: 1 }, { f: 7, to: 1 }, 'pass']) assert.equal(E.applyMove(m, 'O', bad, rng()).ok, false, JSON.stringify(bad));
});

test('topcup: a top cup of your own may move to another spot and uncovers what it stood over; never the other player\'s, never with moving off', () => {
  const m = board(['O1X3', '-', '-', '-', 'O2', '-', '-', '-', '-']);
  assert.equal(E.applyMove(m, 'O', { f: 0, to: 1 }, rng()).reason, 'illegal', 'X\'s cup is on top there');
  const r = E.applyMove(m, 'X', { f: 0, to: 4 }, rng()); assert.equal(r.ok, true);
  assert.deepEqual([m.cells[0], m.cells[4], m.last.rev, m.last.cov, m.hand.X], ['O1', 'O2X3', 'O1', 'O2', [2, 2, 2]]);
  const off = board(['X3', '-', '-', '-', '-', '-', '-', '-', '-'], { lift: false });
  assert.equal(E.applyMove(off, 'X', { f: 0, to: 1 }, rng()).reason, 'illegal'); assert.ok(R.tcMoves(off, 'X').every(x => x.f == null));
});

test('topcup: three of your cups on top in a row takes the square; a covered cup never counts', () => {
  const m = board(['X1', 'X2', '-', 'O1', 'O2', '-', '-', '-', '-']);
  const r = E.applyMove(m, 'X', { s: 3, to: 2 }, rng()); assert.deepEqual([r.outcome, r.note, r.cells], ['win', 'line', [0, 1, 2]]); assert.equal(r.winner, undefined);
  const c = board(['X1', 'X2', 'O1', '-', '-', '-', '-', '-', '-']);
  assert.equal(E.applyMove(c, 'X', { s: 2, to: 2 }, rng()).outcome, 'win', 'covering their cup completes the line');
  const b = board(['X1O2', 'X2', 'X3', '-', '-', '-', '-', '-', '-']); assert.equal(R.tcLine(b.cells, 'X'), null);
});

test('topcup: lifting a cup off a line of the other player\'s hands them the square, unless the same move makes your own line', () => {
  const m = board(['O1X2', 'O2', 'O3', '-', '-', '-', '-', '-', '-']);
  const r = E.applyMove(m, 'X', { f: 0, to: 4 }, rng()); assert.deepEqual([r.outcome, r.winner, r.note, r.cells], ['win', 'O', 'gift', [0, 1, 2]]);
  const k = board(['O1X2', 'O2', 'O3', 'X1', '-', 'X3', '-', '-', '-']);
  const w = E.applyMove(k, 'X', { f: 0, to: 4 }, rng()); assert.deepEqual([w.outcome, w.winner, w.note], ['win', undefined, 'line'], 'the mover\'s own line comes first');
});

test('topcup: not won once both have made the most moves is a draw; a pass only with no move', () => {
  const m = board(['X1', '-', '-', '-', '-', '-', '-', '-', '-'], { cap: 4, turns: { X: 4, O: 3 } });
  assert.equal(E.applyMove(m, 'O', 'pass', rng()).ok, false);
  const r = E.applyMove(m, 'O', { s: 1, to: 8 }, rng()); assert.deepEqual([r.outcome, r.note], ['draw', 'tie']);
  const stuck = board(['O3', 'O3', 'X3', 'X3', 'O2', 'O2', 'X2', 'O1', 'O1'], { hand: { X: [2, 0, 0], O: [0, 0, 0] }, lift: false });
  assert.deepEqual(R.tcMoves(stuck, 'X'), []); assert.equal(E.applyMove(stuck, 'X', 'pass', rng()).ok, true);
});

test('topcup: the flash carries the move alone; the sizes and counts settings deal as set', () => {
  const st = E.newMatch(E.makeRng('tcf'), { games: ['topcup'] }); const r = E.playMove(st, 4, { s: 2, to: 4 }, E.makeRng('p'));
  assert.ok(r.ok); assert.deepEqual(st.flash.tc, { by: st.flash.by, s: 2, f: null, to: 4, cov: null, rev: null, line: null, w: null });
  assert.ok(R.flashMs(st.flash) >= R.TCT.drop);
  E.setTune('topcup', { sizes: 4, each: 1, move: 'off', maxTurns: 8, peek: 'on' });
  try { const m = E.newMini('topcup', rng()); assert.deepEqual([m.sizes, m.hand.X, m.cap, m.lift, m.peek], [4, [1, 1, 1, 1], 8, false, true]); E.setTune('topcup', { move: 'on' }); assert.equal(E.newMini('topcup', rng()).lift, true); } finally { E.setTune('topcup', null); }
});

test('topcup: the computer takes a line, blocks one, never hands one over; every level plays whole squares to an end', () => {
  const win = board(['X1', 'X2', '-', 'O1', 'O2', '-', '-', '-', '-']);
  for (const level of ['easy', 'normal', 'hard']) { const m = A.best(E.publicMini(win), 'X', rng(), null, { level }).move; assert.equal(R.tcTry(win, 'X', m).w, 'X', level); }
  const blk = board(['O2', 'O2', '-', 'X1', '-', '-', '-', '-', '-'], { hand: { X: [1, 2, 2], O: [2, 0, 2] } });
  for (const level of ['normal', 'hard']) for (let i = 0; i < 8; i++) { const m = A.best(E.publicMini(blk), 'X', E.makeRng('b' + i), null, { level }).move; const t = R.tcTry(blk, 'X', m); assert.equal(R.tcLine(t.cells, 'O'), null); assert.ok(m.to === 2 || m.to === 0 || m.to === 1, `${level}: ${JSON.stringify(m)}`); }
  const gift = board(['O1X2', 'O2', 'O3', '-', '-', '-', '-', '-', '-'], { hand: { X: [2, 1, 2], O: [1, 1, 1] } });
  for (let i = 0; i < 12; i++) { const m = A.best(E.publicMini(gift), 'X', E.makeRng('g' + i), null, { level: 'normal' }).move; assert.notEqual(m.f, 0, 'never lifts the cup off their line'); }
  for (const level of ['easy', 'normal', 'hard']) for (let g = 0; g < (level === 'hard' ? 3 : 20); g++) {
    const m = E.newMini('topcup', E.makeRng('w' + g)), r = E.makeRng('r' + level + g); let p = 'X', out = null, n = 0;
    while (!out && n++ < 60) { const mv = A.best(E.publicMini(m), p, r, null, { level }).move; const res = E.applyMove(m, p, mv, r); assert.ok(res.ok, JSON.stringify([mv, res])); if (res.outcome !== 'continue') out = res; p = p === 'X' ? 'O' : 'X'; }
    assert.ok(out, 'ended'); assert.ok(m.turns.X <= m.cap && m.turns.O <= m.cap);
  }
  const pm = E.publicMini(E.newMini('topcup', rng())); assert.ok(A.needs(pm, 'X') >= 1);
});

// Two turns in a row must not guarantee the square (28 December 2026, Jared). Nothing is by chance and a player has six
// cups, so the default deal is searched to its end: from every pair of opening cups by X, with O to move, X cannot
// force a line. With moving on (the old default) two big cups could.
test('topcup: two turns in a row never force the square: every pair of first cups searched to the end', () => {
  const m0 = E.newMini('topcup', rng()), o = p => (p === 'X' ? 'O' : 'X'), memo = new Map();
  const SYM = [0, 1, 2, 3, 4, 5, 6, 7].map(t => Array.from({ length: 9 }, (_, i) => { let r = Math.floor(i / 3), c = i % 3; if (t & 1) r = 2 - r; if (t & 2) c = 2 - c; if (t & 4) [r, c] = [c, r]; return r * 3 + c; }));
  const key = (cells, p) => p + SYM.map(s => s.map(i => cells[i]).join(',')).sort()[0];   // (the hands follow from the board: cups never leave it)
  const next = (pos, p) => R.tcMoves(pos, p).map(m => R.tcTry(pos, p, m)).map(r => ({ w: r.w, pos: { sizes: 3, lift: false, cells: r.cells, hand: r.hand } }));
  const forces = (pos, p) => {                                    // X takes the square whatever O does
    const k = key(pos.cells, p); if (memo.has(k)) return memo.get(k);
    const ns = next(pos, p); let v;
    if (!ns.length) v = R.tcMoves(pos, o(p)).length ? forces(pos, o(p)) : false;
    else if (ns.some(n => n.w === p)) v = p === 'X';
    else v = p === 'X' ? ns.some(n => forces(n.pos, 'O')) : ns.every(n => forces(n.pos, 'X'));
    memo.set(k, v); return v;
  };
  let pairs = 0;
  for (const a of next(m0, 'X')) for (const b of next(a.pos, 'X')) { pairs++; assert.equal(forces(b.pos, 'O'), false, b.pos.cells.join(' ')); }
  assert.ok(pairs > 500);
});

test('topcup: a player with no cup that fits is passed over; neither able to is a draw', () => {
  const m = board(['O3', 'X3', 'O3', 'O2', 'X3', 'X2', 'X2', 'O2', '-'], { hand: { X: [1, 0, 0], O: [0, 0, 0] }, lift: false });
  assert.deepEqual([R.canMove(m, 'X'), R.canMove(m, 'O')], [true, false]);
  const st = E.newMatch(E.makeRng('tcs'), { games: ['topcup'] }); Object.assign(st.squares[4].mini, m); st.turn = 'X';
  assert.ok(E.playMove(st, 4, { s: 1, to: 8 }, rng()).ok); assert.equal(st.flash.kind, 'draw');
});
