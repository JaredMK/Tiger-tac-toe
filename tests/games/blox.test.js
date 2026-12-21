'use strict';
// Blocks: its rules and AI, test by test (npm test). The engine is the one the page and the server run.
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const R = require('../../src/games/blox/rules.js');
const A = require('../../src/games/blox/ai.js');
const M = require('../../src/games/blox/meta.js');
const clone = v => JSON.parse(JSON.stringify(v));
const mini = (seed, tune) => { E.setTune('blox', tune || null); try { return E.newMini('blox', E.makeRng('bx-' + (seed || 1))); } finally { E.setTune('blox', null); } };
const empty = seed => { const m = mini(seed); m.cells = Array(81).fill(null); return m; };
const fillOf = (cells, kind, i) => R.bloxLine(kind, i).filter(k => cells[k]).length;
const offerWith = (m, id) => { for (let t = 0; t < 4000; t++) { m.t = t; const k = R.bloxOffer(m).indexOf(id); if (k >= 0) return k; } throw new Error('no offer with shape ' + id); };
const shapeOf = (cells) => R.SHAPES.find(s => JSON.stringify(s.cells) === JSON.stringify(cells));
const DOT = shapeOf([[0, 0]]), BAR3 = shapeOf([[0, 0], [0, 1], [0, 2]]), BOX4 = shapeOf([[0, 0], [0, 1], [1, 0], [1, 1]]);

test('blox: Admin only, brain, shared, version-gated; its settings; the shapes are one to five cells, each form inside its own box, no two alike', () => {
  assert.deepEqual([M.release, M.category, M.minVersion, M.placeholder, M.superChaos, M.format], ['admin', 'brain', M.minVersion, false, false, 'shared']);
  assert.ok(E.cmpVersion(E.CLIENT_VERSION, M.minVersion) >= 0); assert.ok(E.TYPES.includes('blox') && E.TEST_TYPES.includes('blox'));
  assert.deepEqual(M.TUNE.map(f => f.k), ['board', 'clears', 'offer', 'maxSize', 'fill', 'ready']);
  const seen = new Set();
  for (const s of R.SHAPES) {
    assert.ok(s.size >= 1 && s.size <= 5 && s.cells.length === s.size);
    assert.ok(s.cells.some(q => q[0] === 0) && s.cells.some(q => q[1] === 0) && s.cells.every(q => q[0] >= 0 && q[1] >= 0 && q[0] < s.h && q[1] < s.w), 'a form sits in the top-left of its box');
    const key = JSON.stringify(s.cells); assert.ok(!seen.has(key), 'no form twice'); seen.add(key);
    assert.equal(R.SHAPES[s.id], s);
  }
  assert.deepEqual([1, 2, 3, 4, 5].map(n => R.SHAPES.filter(s => s.size === n).length > 0), [true, true, true, true, true], 'every size from one to five');
  assert.ok(R.SHAPES.filter(s => s.size === 4).length < 19, 'not the full set of four-cell pieces');
});
test('blox: the deal: the board filled to its setting with plain blocks, no line within two of full, at most `ready` lines one shape from full (none at 0), nothing scored', () => {
  for (let s = 0; s < 60; s++) {
    const m = mini(s);
    assert.equal(m.cells.length, 81); assert.ok(m.cells.every(v => v === null || v === 'N')); assert.deepEqual(m.got, { X: 0, O: 0 }); assert.equal(m.t, 0);
    const n = m.cells.filter(Boolean).length; assert.ok(n >= 38 && n <= 45, `about 55% filled (${n})`);
    for (const l of R.BLOX_LINES) assert.ok(l.cells.filter(k => m.cells[k]).length <= 7, 'no row, column or box one cell from full');
    const closed = mini(s, { ready: 0 }); assert.equal(R.bloxOpen(closed.cells, R.bloxPool(5)), false, 'ready 0: no shape can clear anything at once');
    const low = mini(s, { fill: 30 }); assert.ok(low.cells.filter(Boolean).length <= 25);
  }
  assert.equal(mini(1, { fill: 0 }).cells.filter(Boolean).length, 0);
  assert.deepEqual(mini(7), mini(7), 'the same rng deals the same board');
});
test('blox: the offer: three shapes of different families from the seed and the turn, the same for everyone, within the biggest size; one always fits', () => {
  const m = mini(3), a = R.bloxOffer(m), b = R.bloxOffer(clone(m));
  assert.deepEqual(a, b); assert.equal(a.length, 3); assert.equal(new Set(a.map(id => R.SHAPES[id].fam)).size, 3);
  const sizes = new Set();
  for (let t = 0; t < 300; t++) { m.t = t; const o = R.bloxOffer(m); for (const id of o) sizes.add(R.SHAPES[id].size); assert.ok(o.some(id => R.bloxAny(m.cells, R.SHAPES[id])), 'a shape of the offer fits'); }
  assert.deepEqual([...sizes].sort(), [1, 2, 3, 4, 5], 'sizes are mixed');
  const small = mini(3, { maxSize: 3, offer: 2 }); for (let t = 0; t < 100; t++) { small.t = t; const o = R.bloxOffer(small); assert.equal(o.length, 2); assert.ok(o.every(id => R.SHAPES[id].size <= 3)); }
  const one = mini(3, { maxSize: 1 }); assert.deepEqual(R.bloxOffer(one), [DOT.id, DOT.id, DOT.id], 'only the single block: it repeats');
  const tight = empty(4); tight.cells = tight.cells.map((v, k) => (k === 40 ? null : (Math.floor(k / 9) + (k % 9)) % 9 === 0 ? null : 'N'));   // single holes only: nothing but the single block fits
  for (let t = 0; t < 200; t++) { tight.t = t; const o = R.bloxOffer(tight); assert.ok(o.some(id => R.bloxAny(tight.cells, R.SHAPES[id])), 'a crowded board is still dealt a shape that fits'); }
});
test('blox: a move places one shape of the offer on empty cells in the mover\'s colour; anything else is refused', () => {
  const m = empty(5), k = offerWith(m, BOX4.id), t0 = m.t;
  const r = E.applyMove(m, 'X', { k, r: 3, c: 4 }, E.makeRng('a'));
  assert.deepEqual([r.ok, r.outcome, r.note], [true, 'continue', 'place']);
  assert.deepEqual([m.cells[31], m.cells[32], m.cells[40], m.cells[41]], ['X', 'X', 'X', 'X']); assert.equal(m.cells.filter(Boolean).length, 4);
  assert.equal(m.t, t0 + 1); assert.deepEqual(m.last.at, [31, 32, 40, 41]); assert.deepEqual(m.last.lines, []); assert.deepEqual(m.got, { X: 0, O: 0 });
  const o = empty(5); const k2 = offerWith(o, BOX4.id); o.cells[40] = 'N';
  for (const bad of [null, 'x', 3, {}, { k: k2 }, { k: 9, r: 0, c: 0 }, { k: -1, r: 0, c: 0 }, { k: k2, r: 0.5, c: 0 }, { k: k2, r: 8, c: 0 }, { k: k2, r: 0, c: 8 }, { k: k2, r: -1, c: 0 }, { k: k2, r: 3, c: 3 }, { k: k2, r: 4, c: 4 }]) { const c = clone(o), res = E.applyMove(c, 'O', bad, E.makeRng('b')); assert.equal(res.ok, false, JSON.stringify(bad)); assert.deepEqual(c.cells, o.cells); assert.equal(c.t, o.t); }
});
test('blox: a full row, column or box clears and counts one each for the mover; several at once all count; the first to the target takes the square', () => {
  const row = empty(6); for (let c = 0; c < 6; c++) row.cells[2 * 9 + c] = c % 2 ? 'O' : 'N';
  row.cells[29] = 'N';                                           // a block under the row stays
  let k = offerWith(row, BAR3.id), r = E.applyMove(row, 'X', { k, r: 2, c: 6 }, E.makeRng('a'));
  assert.deepEqual([r.outcome, r.note], ['continue', 'clear']); assert.deepEqual(row.last.lines, [['r', 2]]); assert.equal(row.got.X, 1); assert.equal(row.got.O, 0);
  assert.equal(fillOf(row.cells, 'r', 2), 0); assert.equal(row.cells[29], 'N'); assert.equal(row.last.gone.length, 9); assert.deepEqual(row.last.gone[1], [19, 'O']);
  const col = empty(6); for (let rr = 0; rr < 8; rr++) col.cells[rr * 9 + 4] = 'N';
  k = offerWith(col, DOT.id); r = E.applyMove(col, 'O', { k, r: 8, c: 4 }, E.makeRng('a'));
  assert.deepEqual(col.last.lines, [['c', 4]]); assert.equal(col.got.O, 1); assert.equal(col.cells.filter(Boolean).length, 0);
  const box = empty(6); for (const q of R.bloxLine('b', 4)) if (q !== 40) box.cells[q] = 'X';
  k = offerWith(box, DOT.id); r = E.applyMove(box, 'O', { k, r: 4, c: 4 }, E.makeRng('a'));
  assert.deepEqual(box.last.lines, [['b', 4]]); assert.equal(box.got.O, 1);
  const multi = empty(6);                                            // row 4, column 4 and the middle box all short of the middle cell alone
  for (const q of [...R.bloxLine('r', 4), ...R.bloxLine('c', 4), ...R.bloxLine('b', 4)]) if (q !== 40) multi.cells[q] = 'N';
  multi.cells[0] = 'N'; k = offerWith(multi, DOT.id); r = E.applyMove(multi, 'X', { k, r: 4, c: 4 }, E.makeRng('a'));
  assert.equal(r.outcome, 'win'); assert.equal(r.note, 'clears'); assert.equal(r.winner, undefined); assert.equal(multi.got.X, 3); assert.equal(multi.last.lines.length, 3);
  assert.deepEqual(multi.cells.map((v, i) => (v ? i : -1)).filter(i => i >= 0), [0], 'every cleared cell goes at once, the rest stays');
  const two = clone(col); two.cells = empty(6).cells; for (let rr = 0; rr < 8; rr++) two.cells[rr * 9 + 4] = 'N'; two.got.O = 2; k = offerWith(two, DOT.id);
  assert.equal(E.applyMove(two, 'O', { k, r: 8, c: 4 }, E.makeRng('a')).outcome, 'win', 'the third clear takes the square');
  const five = mini(6, { clears: 5 }); five.cells = empty(6).cells; for (const q of [...R.bloxLine('r', 4), ...R.bloxLine('c', 4), ...R.bloxLine('b', 4)]) if (q !== 40) five.cells[q] = 'N';
  E.setTune('blox', { clears: 5 }); try { k = offerWith(five, DOT.id); assert.equal(E.applyMove(five, 'X', { k, r: 4, c: 4 }, E.makeRng('a')).outcome, 'continue', 'three of five: the square goes on'); } finally { E.setTune('blox', null); }
});
test('blox: whole squares at random and by every level never stick: the player on the move always has a placement, every square ends, only the mover ever scores', () => {
  for (let s = 0; s < 150; s++) {
    const g = mini(200 + s, s % 5 === 0 ? { fill: 0 } : s % 5 === 1 ? { fill: 70, ready: 9 } : null), rng = E.makeRng('g' + s); let t = 'X', out = null;
    for (let k = 0; k < 400 && !out; k++) {
      const before = clone(g.got), mv = s % 3 === 0 ? A.best(E.publicMini(g), t, rng, {}, { level: ['easy', 'normal', 'hard'][k % 3], until: null }).move : E.randomLegalMove(g, t, rng);
      assert.notEqual(mv, null, 'a placement is always there');
      const res = E.applyMove(g, t, mv, rng); assert.equal(res.ok, true, JSON.stringify(mv));
      const o = t === 'X' ? 'O' : 'X'; assert.equal(g.got[o], before[o], 'the other player\'s count never moves'); assert.equal(g.got[t], before[t] + g.last.lines.length);
      for (const l of R.BLOX_LINES) assert.ok(l.cells.some(q => !g.cells[q]), 'no full line is ever left standing');
      if (res.outcome !== 'continue') { out = res; assert.equal(res.outcome, 'win'); assert.equal(res.winner, undefined); assert.ok(g.got[t] >= 3); } else { assert.ok(!res.again); t = o; }
    }
    assert.ok(out, 'the square ended');
  }
});
test('blox: the flash carries the move for the other phone; nothing hidden; no chance at move time; its length follows the clears; a timeout leaves nothing', () => {
  const m = mini(9), mv = R.bloxMoves(m)[0], a = clone(m), b = clone(m);
  E.applyMove(a, 'X', mv, E.makeRng('one')); E.applyMove(b, 'X', mv, E.makeRng('two')); assert.deepEqual(a, b, 'the same under any draw: the phone can show it at once');
  const flash = { kind: 'move', by: 'X', square: 0, type: 'blox' }; R.moveFlash(mv, 'X', null, 0, a, flash);
  assert.deepEqual(flash.bx, a.last); assert.equal(R.flashMs(flash, 3, false), R.BLOX.place + R.BLOX.hold);
  assert.equal(R.flashMs({ bx: { lines: [['r', 1], ['c', 2]] } }, 3, true), R.BLOX.place + R.BLOX.step + R.BLOX.clear + R.BLOX.hold + R.BLOX.win);
  assert.deepEqual(E.publicMini(a), a); assert.equal(R.secret, undefined); assert.equal(R.hide, undefined); assert.equal(R.timeoutClose(a, 'O'), null);
});
test('blox: the computer: every level\'s move is legal; Normal takes a clear on offer and never leaves a line one short when it need not; Hard beats Normal more often than not', () => {
  const m = empty(11); for (let c = 0; c < 8; c++) m.cells[c] = 'N';                    // the top row one short
  m.t = 0; let k = offerWith(m, DOT.id);
  for (const level of ['normal', 'hard']) { const b = A.best(E.publicMini(m), 'X', E.makeRng('n'), {}, { level, until: null }); assert.deepEqual(b.move, { k, r: 0, c: 8 }, `${level} takes the clear`); }
  const n = empty(12); for (let c = 0; c < 7; c++) n.cells[c] = 'N';                    // the top row two short: filling one of the two hands the row over
  for (let t = 0; t < 40; t++) { n.t = t; const b = A.best(E.publicMini(n), 'X', E.makeRng('s' + t), {}, { level: 'normal', until: null }), c = clone(n); E.applyMove(c, 'X', b.move, E.makeRng('x')); if (!c.last.lines.length) assert.ok(fillOf(c.cells, 'r', 0) <= 7, 'the row is not left one short'); }
  assert.equal(A.needs(E.publicMini(mini(1)), 'X'), 4.5); const late = mini(1); late.got.X = 2; assert.equal(A.needs(late, 'X'), 1.5);
  assert.ok(A.danger(n.cells) > A.danger(empty(1).cells));
  let hard = 0, games = 40;
  for (let s = 0; s < games; s++) {
    const g = mini(700 + s), rng = E.makeRng('h' + s), lv = s % 2 ? { X: 'hard', O: 'normal' } : { X: 'normal', O: 'hard' }; let t = 'X', out = null;
    while (!out) { const b = A.best(E.publicMini(g), t, rng, {}, { level: lv[t], until: null }); const res = E.applyMove(g, t, b.move, rng); assert.equal(res.ok, true); if (res.outcome !== 'continue') out = t; else t = t === 'X' ? 'O' : 'X'; }
    if (lv[out] === 'hard') hard++;
  }
  assert.ok(hard > games / 2, `Hard wins more than half against Normal (${hard} of ${games})`);
  const stop = A.best(E.publicMini(mini(2)), 'X', E.makeRng('u'), {}, { level: 'hard', until: () => 0 }); assert.ok(stop.move, 'out of time, Hard still answers');
});

test('blox: 6 by 6 uses nine compact boxes and compact shapes; the 9 by 9 default stays intact', () => {
  assert.equal(mini(1).cells.length, 81);
  const m = mini(3, { board: 6 });
  assert.equal(m.cells.length, 36);
  assert.deepEqual([R.bloxCfg(m).n, R.bloxCfg(m).box, R.bloxCfg(m).maxSize], [6, 2, 4]);
  assert.equal(R.bloxLines(6).length, 21);
  assert.equal(R.bloxLine('b', 8, 6).length, 4);
  for (let t = 0; t < 80; t++) {
    m.t = t;
    for (const id of R.bloxOffer(m)) {
      const s = R.SHAPES[id];
      assert.ok(s.size <= 4 && s.h <= 3 && s.w <= 3);
    }
    assert.ok(R.bloxMoves(m).length);
  }
  E.setTune('blox', { board: 9, maxSize: 5 });
  try { assert.equal(R.bloxCfg(m).n, 6); assert.equal(R.bloxCfg(m).maxSize, 4); }
  finally { E.setTune('blox', null); }
});
test('blox: a compact placement can clear a row, column and 2 by 2 box together, without wrapping edges', () => {
  const cells = Array(36).fill(null);
  for (const k of [...R.bloxLine('r', 2, 6), ...R.bloxLine('c', 2, 6), ...R.bloxLine('b', 4, 6)]) if (k !== 14) cells[k] = 'N';
  const t = R.bloxTry(cells, DOT, 2, 2, 'O');
  assert.deepEqual(t.lines, [['r', 2], ['c', 2], ['b', 4]]);
  assert.equal(t.cells.filter(Boolean).length, 0);
  assert.equal(R.bloxFits(cells, BAR3, 0, 4), false);
  assert.equal(R.bloxTry(cells, DOT, 6, 0, 'X'), null);
});
test('blox: compact squares play to completion with legal AI choices and no stuck offers', () => {
  for (let seed = 1; seed <= 15; seed++) {
    const m = mini(seed, { board: 6 }), rng = E.makeRng('compact' + seed);
    for (let turn = 0; ; turn++) {
      assert.ok(turn < 120, 'compact square ends');
      const p = turn % 2 ? 'O' : 'X', choice = A.best(m, p, rng, null, { level: 'normal' }).move;
      assert.ok(choice); const r = R.apply(m, p, choice, rng);
      assert.equal(r.ok, true);
      for (const l of R.bloxLines(6)) assert.ok(l.cells.some(k => !m.cells[k]));
      if (r.outcome === 'win') break;
    }
  }
});

test('blox: new compact offers omit the free 2 by 2 clear while saved compact offers keep their seed sequence', () => {
  const m = mini(3, { board: 6 });
  assert.equal(m.v, 3);
  const pool = R.bloxPool(5, 6, m.v);
  assert.ok(!pool.includes(BOX4));
  assert.ok(pool.some(s => s.size === 3 && s.h === 2 && s.w === 2), 'three-block corners remain available');
  for (let seed = 0; seed < 12; seed++) {
    const q = mini(seed, { board: 6, offer: seed % 2 ? 1 : 4, fill: seed % 3 ? 55 : 0 });
    for (let t = 0; t < 100; t++) {
      q.t = t;
      const offer = R.bloxOffer(q);
      assert.ok(!offer.includes(BOX4.id), 'no solid square on any new compact offer');
      assert.ok(offer.some(id => R.bloxAny(q.cells, R.SHAPES[id])), 'removing the square does not leave a stuck offer');
    }
    for (const level of ['easy', 'normal', 'hard']) {
      const copy = clone(q), choice = A.best(copy, 'X', E.makeRng(level + seed), null, { level }).move;
      assert.ok(choice);
      assert.notEqual(R.bloxOffer(copy)[choice.k], BOX4.id);
      assert.equal(R.apply(copy, 'X', choice).ok, true);
      assert.notEqual(copy.last.s, BOX4.id);
    }
  }
  const expected = [[9,3,13],[14,3,9],[2,4,9],[3,8,9],[9,3,0],[12,3,9],[8,12,0],[9,7,13],[8,9,2],[2,8,4],[0,13,4],[3,9,1]];
  for (const v of [undefined, 1, 2]) {
    const old = { type: 'blox', seed: 4321, t: 0, cells: Array(36).fill(null), got: { X: 0, O: 0 }, tune: { board: 6 } };
    if (v != null) old.v = v;
    const offers = expected.map((_, t) => { old.t = t; return R.bloxOffer(old); });
    assert.deepEqual(offers, expected, 'saved compact games keep their original deterministic offers');
    assert.ok(offers.flat().includes(BOX4.id));
  }
});

test('blox: the normal board retains its square, dealt board and exact offers', () => {
  const m = mini('compat-9');
  assert.equal(m.seed, 458536274);
  assert.deepEqual(Array.from({ length: 9 }, (_, i) => m.cells.slice(i * 9, i * 9 + 9).map(x => x ? 'N' : '.').join('')), [
    '.NNN.....', 'NN..NNN..', 'NNNNNNN..', '.N.N.NN.N', 'NNNNNNN..', 'NNNNN.NN.', 'N.NNNN...', 'NNNN.N...', '..N......'
  ]);
  assert.ok(R.bloxPool(5, 9, m.v).includes(BOX4));
  const old = { ...clone(m), v: 1 };
  let offeredSquare = false;
  for (let t = 0; t < 200; t++) {
    m.t = old.t = t;
    const offer = R.bloxOffer(m);
    assert.deepEqual(offer, R.bloxOffer(old));
    offeredSquare ||= offer.includes(BOX4.id);
  }
  assert.ok(offeredSquare);
});

test('blox: compact fallback and move validation still use the square-free offer', () => {
  const m = mini(40, { board: 6 });
  // Only isolated holes: the single block fallback must remain possible.
  m.cells = Array.from({ length: 36 }, (_, k) => (Math.floor(k / 6) + k % 6) % 2 ? 'N' : null);
  for (let t = 0; t < 100; t++) {
    m.t = t;
    assert.ok(!R.bloxOffer(m).includes(BOX4.id));
    const choices = R.bloxMoves(m);
    assert.ok(choices.length);
    assert.ok(choices.every(move => R.bloxOffer(m)[move.k] !== BOX4.id));
  }
  const before = clone(m);
  assert.equal(R.apply(m, 'X', { k: R.bloxOffer(m).length, r: 0, c: 0 }).ok, false);
  assert.deepEqual(m, before, 'an out-of-offer request never mutates the authoritative board');
});
