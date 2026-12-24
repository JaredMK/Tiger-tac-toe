'use strict';
// Shelves (v 2, the wheel): its rules and AI, test by test (npm test). The engine is the one the page and the server run.
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
E.setPhysics(require('../physics.js'));

const lcg = seed => () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
const fixed = v => () => v;   // randInt(rng, 4): 0 -> a 1, .3 -> a 2, .6 -> a 3, .99 -> a 4

test('shelves: five shelves of five; a move is a shelf, the wheel gives 1 to 4 boxes, laid from the left', () => {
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

test('shelves: a roll bigger than the room left only fills the room; filling a shelf can hand it to the other player', () => {
  const m = E.newMini('shelves', lcg(1));
  m.cells.splice(0, 5, 'O', 'O', 'O', 'X', null);
  const r = E.applyMove(m, 'X', 0, fixed(0.99));
  assert.equal(m.last.roll, 4); assert.equal(m.last.put, 1); assert.equal(m.last.took, 'O');
  assert.equal(r.outcome, 'continue');
});

test('shelves: three of five shelves wins at once, for the other side too (a gift); one player alone always wins', () => {
  const m = E.newMini('shelves', lcg(1));
  const fill = (s, a) => m.cells.splice(s * 5, 5, ...a);
  fill(0, ['O', 'O', 'O', 'X', 'X']); fill(1, ['O', 'O', 'O', 'O', 'O']); fill(2, ['O', 'O', 'O', 'X', null]);
  const r = E.applyMove(m, 'X', 2, fixed(0));
  assert.equal(r.outcome, 'win'); assert.equal(r.winner, 'O'); assert.equal(r.note, 'gift');
  for (let seed = 1; seed <= 200; seed++) {
    const rng = lcg(seed), s = E.newMini('shelves', rng); let res = null, n = 0;
    while (!res || res.outcome === 'continue') { res = E.applyMove(s, 'X', E.rulesOf('shelves').randomMove(s, 'X', rng), rng); assert.equal(res.ok, true); assert.ok(++n < 30); }
    assert.equal(res.outcome, 'win'); assert.ok(n >= 3, 'never under three moves alone');
  }
});

test('shelves: random squares always end in a win (odd shelves of odd size: no draws), the record and the flash in shape', () => {
  for (let seed = 1; seed <= 300; seed++) {
    const rng = lcg(seed * 7), m = E.newMini('shelves', rng); let p = 'X', res, n = 0;
    do {
      const mv = E.rulesOf('shelves').randomMove(m, p, rng); res = E.applyMove(m, p, mv, rng); assert.equal(res.ok, true);
      const f = {}; E.rulesOf('shelves').moveFlash(mv, p, null, null, m, f);
      assert.ok(f.shelf.put >= 1 && f.shelf.put <= f.shelf.roll && f.shelf.roll <= 4);
      p = p === 'X' ? 'O' : 'X'; assert.ok(++n < 30);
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
