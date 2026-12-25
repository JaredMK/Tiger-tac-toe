'use strict';
// Shelves (v 2, the wheel): its rules and AI, test by test (npm test). The engine is the one the page and the server run.
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
E.setPhysics(require('../physics.js'));

const lcg = seed => () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
const fixed = v => () => v;   // the spinner's five faces (1, 2, 3, 4, blank): 0 -> a 1, .3 -> a 2, .6 -> a 4, .99 -> the blank

test('shelves: five shelves of five; a move is a shelf, the wheel gives 1 to 4 books, laid from the left', () => {
  const m = E.newMini('shelves', lcg(1));
  assert.equal(m.v, 2); assert.equal(m.cells.length, 25);
  let r = E.applyMove(m, 'X', 2, fixed(0.3));
  assert.equal(r.ok, true); assert.equal(r.outcome, 'continue');
  assert.deepEqual(m.cells.slice(10, 15), ['X', 'X', null, null, null]);
  assert.equal(m.last.roll, 2); assert.equal(m.last.put, 2);
  r = E.applyMove(m, 'O', 2, fixed(0.6));
  assert.deepEqual(m.cells.slice(10, 15), ['X', 'X', 'O', 'O', 'O']);
  assert.equal(r.note, 'took'); assert.equal(E.shelfOn(m.cells, 'O', 5), 1); assert.equal(E.shelfOn(m.cells, 'X', 5), 0);
  assert.equal(E.applyMove(m, 'X', 2, fixed(0)).ok, false, 'a full shelf is refused');
  for (const bad of [-1, 5, 1.5, 'a', null, { s: 1 }]) assert.equal(E.applyMove(m, 'X', bad, fixed(0)).ok, false);
});

test('shelves: a blank adds nothing; three books win a shelf at once and the rest of the spin is not laid', () => {
  const m = E.newMini('shelves', lcg(1));
  m.cells.splice(0, 5, 'O', 'O', 'X', null, null);
  let r = E.applyMove(m, 'X', 0, fixed(0.99));
  assert.equal(m.last.roll, 0); assert.equal(m.last.put, 0); assert.equal(r.note, 'blank'); assert.equal(r.outcome, 'continue');
  assert.deepEqual(m.cells.slice(0, 5), ['O', 'O', 'X', null, null]);
  r = E.applyMove(m, 'X', 0, fixed(0.6));
  assert.equal(m.last.roll, 4); assert.equal(m.last.put, 2); assert.equal(m.last.took, 'X'); assert.equal(r.note, 'took');
  assert.deepEqual(m.cells.slice(0, 5), ['O', 'O', 'X', 'X', 'X']);
  const m2 = E.newMini('shelves', lcg(1)); E.applyMove(m2, 'X', 1, fixed(0.6));
  assert.deepEqual(m2.cells.slice(5, 10), ['X', 'X', 'X', null, null], 'a 4 stops at the third book');
  assert.equal(E.shelfAt(m2.cells, 1, 5).own, 'X'); assert.equal(E.shelfAt(m2.cells, 1, 5).room, 0);
  assert.equal(E.applyMove(m2, 'O', 1, fixed(0)).ok, false, 'a won shelf is closed');
});

test('shelves: three of five shelves wins at once; one player alone always wins', () => {
  const m = E.newMini('shelves', lcg(1));
  const fill = (s, a) => m.cells.splice(s * 5, 5, ...a);
  fill(0, ['X', 'X', 'X', null, null]); fill(1, ['O', 'X', 'X', 'X', null]); fill(2, ['O', 'O', 'X', 'X', null]);
  const r = E.applyMove(m, 'X', 2, fixed(0));
  assert.equal(r.outcome, 'win'); assert.equal(r.note, 'shelves');
  for (let seed = 1; seed <= 200; seed++) {
    const rng = lcg(seed), s = E.newMini('shelves', rng); let res = null, n = 0;
    while (!res || res.outcome === 'continue') { res = E.applyMove(s, 'X', E.rulesOf('shelves').randomMove(s, 'X', rng), rng); assert.equal(res.ok, true); assert.ok(++n < 80); }
    assert.equal(res.outcome, 'win'); assert.ok(n >= 3, 'never under three moves alone');
  }
});

test('shelves: random squares always end in a win (odd shelves of odd size: no draws), the record and the flash in shape', () => {
  for (let seed = 1; seed <= 300; seed++) {
    const rng = lcg(seed * 7), m = E.newMini('shelves', rng); let p = 'X', res, n = 0;
    do {
      const mv = E.rulesOf('shelves').randomMove(m, p, rng); res = E.applyMove(m, p, mv, rng); assert.equal(res.ok, true);
      const f = {}; E.rulesOf('shelves').moveFlash(mv, p, null, null, m, f);
      assert.ok(f.shelf.put >= 0 && f.shelf.put <= f.shelf.roll && f.shelf.roll <= 4);
      p = p === 'X' ? 'O' : 'X'; assert.ok(++n < 90);
    } while (res.outcome === 'continue');
    assert.equal(res.outcome, 'win');
    assert.equal(E.shelfOn(m.cells, res.winner || (p === 'X' ? 'O' : 'X'), 5), 3);
  }
  const pv = E.publicMini(E.newMini('shelves', lcg(3)));
  assert.deepEqual(Object.keys(pv).sort(), ['cells', 'tune', 'type', 'v'].filter(k => k in pv).sort());
});

test('shelves: a square from before the wheel is stale; the computer picks a shelf with room at every level', () => {
  assert.equal(E.rulesOf('shelves').stale({ type: 'shelves', cells: new Array(21).fill(null) }), true);
  assert.equal(E.rulesOf('shelves').stale(E.newMini('shelves', lcg(1))), false);
  for (const level of ['easy', 'normal', 'hard']) for (let seed = 1; seed <= 12; seed++) {
    const rng = lcg(seed), m = E.newMini('shelves', rng); let p = 'X', res;
    do {
      const b = E.aiOf('shelves').best(E.publicMini(m, p), p, rng, null, { level, until: null });
      assert.ok(E.shelfAt(m.cells, b.move, 5).room > 0, level);
      res = E.applyMove(m, p, b.move, rng); p = p === 'X' ? 'O' : 'X';
    } while (res.outcome === 'continue');
  }
});
