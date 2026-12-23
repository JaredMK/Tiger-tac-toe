// ABC Tac Toe (games/abctac): a tile, then a mark in its column; a drawn column always has room; three in a row.
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const R = require('../../src/games/abctac/rules.js'), A = require('../../src/games/abctac/ai.js'), M = require('../../src/games/abctac/meta.js');

const deal = o => Object.assign(E.newMini('abctac', E.makeRng('abc')), o);
const go = (m, p, move, seed) => E.applyMove(m, p, move, E.makeRng(seed || 'm'));
const board = s => [...s].map(c => (c === '.' ? null : c));

test('abctac: Admin only, luck, shared, its own version; three tiles of each letter at the deal', () => {
  assert.deepEqual([M.release, M.category, M.placeholder, M.superChaos, M.format], ['admin', 'luck', false, false, 'shared']);
  assert.ok(E.cmpVersion(M.minVersion, E.CLIENT_VERSION) <= 0);
  const m = deal(); assert.deepEqual(R.abcLeft(m), [3, 3, 3]); assert.equal(R.abcOffer(m), null);
});
test('abctac: a turn is a tile, then an empty cell of its column; anything else is refused and changes nothing', () => {
  const m = deal(); assert.equal(go(m, 'X', 4).reason, 'nodraw');
  const r = go(m, 'X', 'draw'); assert.ok(r.ok && r.again && r.outcome === 'continue');
  const c = m.offer, was = JSON.stringify(m); assert.equal(R.abcLeft(m)[c], 2, 'the tile is out of the bag');
  for (const bad of ['draw', (c + 1) % 3, -1, 9, 1.5, null, {}, 'auto', String(c)]) { assert.equal(go(m, 'X', bad).ok, false, JSON.stringify(bad)); assert.equal(JSON.stringify(m), was); }
  const s = go(m, 'X', c + 3); assert.ok(s.ok && !s.again); assert.equal(m.cells[c + 3], 'X'); assert.equal(m.offer, null); assert.equal(R.abcLeft(m)[c], 2, 'used up');
  m.offer = c; assert.equal(go(m, 'O', c + 3).reason, 'taken');
});
test('abctac: 2,000 random squares: a drawn column always has an empty cell, three of each letter at most, every square ends', () => {
  const rng = E.makeRng('many'), seen = { win: 0, draw: 0 };
  for (let g = 0; g < 2000; g++) {
    const m = deal(), drawn = [0, 0, 0]; let p = 'X', end = null;
    for (let t = 0; t < 9 && !end; t++) {
      assert.ok(E.applyMove(m, p, 'draw', rng).ok); drawn[m.offer]++; assert.ok(drawn[m.offer] <= 3); assert.ok(R.abcCells(m, m.offer).length > 0);
      const r = E.applyMove(m, p, R.randomMove(m, p, rng, a => a[Math.floor(rng() * a.length)]), rng); assert.ok(r.ok);
      if (r.outcome !== 'continue') end = r; p = p === 'X' ? 'O' : 'X';
    }
    assert.ok(end, 'ended'); seen[end.outcome]++;
    if (end.outcome === 'win') assert.ok(end.cells.every(i => m.cells[i] === m.cells[end.cells[0]]));
  }
  assert.ok(seen.win > 1000 && seen.draw > 50);
});
test('abctac: the tiles are drawn evenly from those left', () => {
  const n = [0, 0, 0], rng = E.makeRng('even'); for (let k = 0; k < 9000; k++) { const m = deal({ cells: board('XO.X..O..') }); E.applyMove(m, 'X', 'draw', rng); n[m.offer]++; }
  assert.equal(n[0], 0, 'A is full: never drawn'); assert.ok(Math.abs(n[1] / 9000 - 0.4) < 0.03 && Math.abs(n[2] / 9000 - 0.6) < 0.03);
});
test('abctac: one player playing alone always wins it', () => {
  for (let g = 0; g < 300; g++) { const rng = E.makeRng('alone' + g), m = deal(); let r; for (let t = 0; t < 9; t++) { E.applyMove(m, 'O', 'draw', rng); r = E.applyMove(m, 'O', R.abcCells(m, m.offer)[0], rng); if (r.outcome !== 'continue') break; } assert.equal(r.outcome, 'win'); }
});
test('abctac: three in a row wins; a board nobody can win any more is a draw', () => {
  const m = deal({ cells: board('XX.OO....'), offer: 2 }), r = go(m, 'X', 2); assert.equal(r.outcome, 'win'); assert.deepEqual(r.cells, [0, 1, 2]);
  const d = deal({ cells: board('XOXXOO.X.'), offer: 0 }), q = go(d, 'O', 6); assert.equal(q.outcome, 'draw');
});
test('abctac: out of time with a tile out: the turn passes, the tile stays for whoever plays here next', () => {
  assert.equal(R.timeoutClose(deal({ offer: 1 }), 'X'), null);
  const m = deal({ offer: 1 }); assert.equal(R.randomMove(m, 'O', E.makeRng('t'), a => a[0]), 1); assert.ok(go(m, 'O', 4).ok);
});
test('abctac: the public state is the whole square; two draws of chance never look the same (no guess shown online)', () => {
  const m = deal(); go(m, 'X', 'draw'); assert.deepEqual(R.publicView(m), { type: 'abctac', cells: m.cells, offer: m.offer, roll: m.roll, last: null });
  const a = deal(), b = deal(); go(a, 'X', 'draw', 'pa'); go(b, 'X', 'draw', 'pb'); assert.notEqual(JSON.stringify(a), JSON.stringify(b));
  delete m.offer; assert.equal(R.abcOffer(m), null, 'a record that drops the null');
});
test('abctac: the computer: a legal move everywhere, takes a win, Normal and Hard block, Hard plays the solved game', () => {
  const rng = E.makeRng('ai');
  for (const level of ['easy', 'normal', 'hard']) {
    assert.equal(A.best(R.publicView(deal()), 'X', rng, {}, { level }).move, 'draw');
    assert.equal(A.best(R.publicView(deal({ cells: board('X..OX....'), offer: 2 })), 'X', rng, {}, { level }).move, 8);
    for (let k = 0; k < 50; k++) { const m = deal({ offer: k % 3 }), b = A.best(R.publicView(m), 'O', rng, {}, { level }); assert.ok(E.applyMove(m, 'O', b.move, rng).ok); }
  }
  for (const level of ['normal', 'hard']) assert.equal(A.best(R.publicView(deal({ cells: board('O.....O..'), offer: 0 })), 'X', rng, {}, { level }).move, 3);
  assert.ok(Math.abs(A.abcValue(new Array(9).fill(null), 'X') - 0.339) < 0.002, 'the first mover ahead by about 34 squares in 100');
  assert.ok(A.needs(deal({ cells: board('XX.......') }), 'X') < A.needs(deal(), 'X'));
});
test('abctac: played through a match: the draw holds the turn to the square, the mark passes it', () => {
  const st = E.newMatch(E.makeRng('mt'), { games: ['abctac'], vs: 'cpu' }); st.turn = 'X';
  const r = E.playMove(st, 4, 'draw', E.makeRng('a')); assert.ok(r.ok); assert.equal(st.flash.kind, 'again'); assert.deepEqual(st.flash.abc, { draw: true, by: 'X', col: st.squares[4].mini.offer });
  assert.ok(R.flashMs(st.flash) > R.abcShows());
});
