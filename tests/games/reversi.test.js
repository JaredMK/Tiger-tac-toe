'use strict';
// Reversi: its rules and AI, test by test (npm test). The engine is the one the page and the server run.
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const R = require('../../src/games/reversi/rules.js');
const A = require('../../src/games/reversi/ai.js');
const M = require('../../src/games/reversi/meta.js');
const clone = v => JSON.parse(JSON.stringify(v));
const mini = (seed, tune) => { E.setTune('reversi', tune || null); try { return E.newMini('reversi', E.makeRng('rv-' + (seed || 1))); } finally { E.setTune('reversi', null); } };
const board = rows => rows.join('').split('').map(ch => (ch === '.' ? null : ch));

test('reversi: Admin only, brain, shared, 1.39.0; a 4x4 board by default (6x6 a setting) with the four middle squares filled two each', () => {
  assert.deepEqual([M.release, M.category, M.minVersion, M.placeholder, M.superChaos, M.format, M.luckSkill], ['admin', 'brain', '1.39.0', false, false, 'shared', 5]);
  assert.ok(E.cmpVersion(E.CLIENT_VERSION, '1.39.0') >= 0); assert.ok(E.TYPES.includes('reversi') && E.TEST_TYPES.includes('reversi'));
  const m = mini();
  assert.equal(m.n, 4); assert.deepEqual(m.cells, board(['....', '.OX.', '.XO.', '....']));
  const six = mini(1, { size: 6 }); assert.equal(six.n, 6); assert.equal(six.cells.length, 36); assert.deepEqual([six.cells[14], six.cells[15], six.cells[20], six.cells[21]], ['O', 'X', 'X', 'O']);
  assert.deepEqual(R.revMoves(m.cells, 4, 'X').sort((a, b) => a - b), [1, 4, 11, 14]); assert.deepEqual(R.revMoves(m.cells, 4, 'O').sort((a, b) => a - b), [2, 7, 8, 13]);
});
test('reversi: a move traps a straight run of the other player\'s discs and flips them all, in every direction at once; a square that flips nothing is no move', () => {
  const m = mini(), r = E.applyMove(m, 'X', 1, E.makeRng('a'));
  assert.deepEqual([r.ok, r.outcome, r.note], [true, 'continue', 'move']);
  assert.deepEqual(m.cells, board(['.X..', '.XX.', '.XO.', '....'])); assert.deepEqual(m.last.flips, [5]); assert.deepEqual(m.last.from, { X: 2, O: 2 }); assert.deepEqual(m.last.to, { X: 4, O: 1 });
  for (const bad of [3, 1, 5, 16, -1, 2.5, null, 'x', { c: 1 }]) assert.deepEqual(E.applyMove(clone(m), 'O', bad, E.makeRng('b')), { ok: false, reason: 'bad' }, String(bad));
  const cells = board(['X...', '.O..', 'XOO.', 'XOX.']);                 // a disc at 10's right... X at 11 traps 10-9 westward? (9, 10 are O between 8 and 11) and nothing else
  assert.deepEqual(R.revFlips(cells, 4, 'X', 11).sort((a, b) => a - b), [9, 10]);
  const many = board(['X.X.', 'OOO.', 'X..X', '....']);                   // X at 5? taken; X at 9: north 5 (to 1? empty: no), north-west 4 (to... off): no; X at 3? east run none
  assert.deepEqual(R.revFlips(many, 4, 'X', 9), [], 'runs not closed by one of your own flip nothing');
  assert.deepEqual(R.revFlips(board(['XOO.', '....', '....', '....']), 4, 'X', 3), [2, 1], 'nearest first along the run');
});
test('reversi: a player with no move passes (the mover goes again); neither can move: more discs takes it, level is a draw', () => {
  const m = mini(); m.cells = board(['XXXX', 'XXXO', 'XXX.', 'XX..']);     // O has one move (11? flips nothing...): set up so X's move leaves O without one
  m.cells = board(['XO..', 'XX..', 'XX..', '....']);
  const r = E.applyMove(m, 'X', 2, E.makeRng('a'));                       // X takes O's only disc: O has nothing to flip, X neither (no O left): the square ends
  assert.equal(r.outcome, 'win'); assert.equal(r.note, 'more'); assert.equal(r.winner, undefined); assert.equal(R.revCount(m.cells, 'O'), 0);
  const p = mini(); p.cells = board(['.OX.', 'OOX.', 'XXXO', '...O']);
  const moves = R.revMoves(p.cells, 4, 'X');
  let pass = null;
  for (const k of moves) { const c = clone(p), rr = E.applyMove(c, 'X', k, E.makeRng('b')); if (rr.again) pass = { c, rr }; }
  if (pass) { assert.equal(pass.rr.note, 'pass'); assert.equal(pass.c.last.pass, true); assert.equal(R.revMoves(pass.c.cells, 4, 'O').length, 0); assert.ok(R.revMoves(pass.c.cells, 4, 'X').length > 0); }
  const d = mini(); d.cells = board(['XXOO', 'XXOO', 'XXOO', 'XO..']);     // X to play 14: flips 13 -> X 8... count it out below
  const rr = E.applyMove(d, 'X', 14, E.makeRng('c'));
  assert.equal(rr.ok, true);
  let seenDraw = false, seenGift = false, seenPass = !!pass;
  for (let s = 0; s < 400; s++) {                                          // whole squares at random: every one ends, by more discs or level; passes happen and are the mover's again
    const g = mini(100 + s), rng = E.makeRng('g' + s); let t = 'X', out = null;
    for (let k = 0; k < 40 && !out; k++) {
      const mv = E.randomLegalMove(g, t, rng); assert.notEqual(mv, null, 'the player on the move always has a move');
      const res = E.applyMove(g, t, mv, rng); assert.equal(res.ok, true);
      if (res.outcome !== 'continue') { out = res; const cx = R.revCount(g.cells, 'X'), co = R.revCount(g.cells, 'O'); if (res.outcome === 'draw') { seenDraw = true; assert.equal(cx, co); } else { const w = res.winner || t; assert.ok((w === 'X' ? cx : co) > (w === 'X' ? co : cx), 'the winner has more discs'); if (res.winner) seenGift = true; } assert.equal(R.revMoves(g.cells, 4, 'X').length + R.revMoves(g.cells, 4, 'O').length, 0, 'it ends only when neither can move'); }
      else if (res.again) { seenPass = true; assert.equal(R.revMoves(g.cells, 4, t === 'X' ? 'O' : 'X').length, 0); } else t = t === 'X' ? 'O' : 'X';
    }
    assert.ok(out, 'the square ended');
  }
  assert.ok(seenDraw && seenGift && seenPass, 'draws, squares won by the player who did not move last, and passes all happen');
});
test('reversi: the flash carries the move for the other phone; nothing hidden; its length follows the flips', () => {
  const m = mini(); E.applyMove(m, 'X', 1, E.makeRng('a'));
  const flash = { kind: 'move', by: 'X', square: 0, type: 'reversi' }; R.moveFlash(1, 'X', null, 0, m, flash);
  assert.deepEqual(flash.rv, m.last); assert.equal(R.flashMs(flash, 4, false), R.REV.place + R.REV.step + R.REV.flip + R.REV.hold); assert.deepEqual(E.publicMini(m), m);
});
test('reversi: the computer: Normal is greedy (the most flips), its move always legal; Hard plays the 4x4 board out and beats Normal as the second player; needs falls as the board fills', () => {
  const m = mini(); m.cells = board(['....', 'XOOO', '.XO.', '....']);
  for (let s = 0; s < 20; s++) { const b = A.best(E.publicMini(m), 'X', E.makeRng('n' + s), {}, { level: 'normal' }); const flips = R.revFlips(m.cells, 4, 'X', b.move).length, top = Math.max(...R.revMoves(m.cells, 4, 'X').map(k => R.revFlips(m.cells, 4, 'X', k).length)); assert.equal(flips, top, 'the most flips'); }
  let hardWins = 0;
  for (let s = 0; s < 30; s++) {
    const g = mini(500 + s), rng = E.makeRng('h' + s); let t = 'X', out = null;
    while (!out) { const b = A.best(E.publicMini(g), t, rng, {}, { level: t === 'O' ? 'hard' : 'normal', until: null }); const res = E.applyMove(g, t, b.move, rng); assert.equal(res.ok, true); if (res.outcome !== 'continue') out = res.outcome === 'draw' ? 'draw' : res.winner || t; else if (!res.again) t = t === 'X' ? 'O' : 'X'; }
    if (out === 'O') hardWins++;
  }
  assert.ok(hardWins >= 27, `Hard, moving second on 4x4, wins nearly every square (${hardWins} of 30)`);
  const fresh = mini(); assert.equal(A.needs(E.publicMini(fresh), 'X'), 6); const late = clone(fresh); late.cells = late.cells.map((v, k) => v || (k < 10 ? 'X' : null)); assert.ok(A.needs(late, 'X') < 6);
});
