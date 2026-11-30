'use strict';
// Sea Battle's shared grid (meta.js Board mode 'grid', rules/fleet.js): both fleets on one sea, each seeing its own.
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');

const grid = (o) => E.setTune('bs', Object.assign({ board: 'grid', gridN: 5, ships: '3' }, o || {}));
const deal = (seed, o) => { grid(o); try { return E.newMini('bs', E.makeRng(seed)); } finally { E.setTune('bs', null); } };
const cells = l => l.reduce((a, s) => a.concat(s), []);
const other = p => (p === 'X' ? 'O' : 'X');

test('the default board is the classic hidden ship (the grid only when the admin picks it)', () => {
  E.setTune('bs', null);
  const m = E.newMini('bs', E.makeRng('plain'));
  assert.ok(!m.fleet && Array.isArray(m.ship));
  assert.equal(E.tuneLive('bs').board, 'current');
  assert.equal(E.tuneLive('bs').ships, '3');
});

test('the deal: both fleets the admin\'s sizes, on one sea, no cell shared, each ship straight', () => {
  for (let g = 0; g < 200; g++) {
    const m = deal('d' + g, { gridN: 6, ships: '4, 3,2;2' });
    assert.ok(m.fleet);
    assert.deepEqual(m.sizes, [4, 3, 2, 2]);
    const all = cells(m.ships.X).concat(cells(m.ships.O));
    assert.equal(new Set(all).size, all.length, 'no two ships on one cell');
    assert.ok(all.every(k => k >= 0 && k < 36));
    for (const p of ['X', 'O']) {
      assert.deepEqual(m.ships[p].map(s => s.length).sort(), [2, 2, 3, 4]);
      for (const s of m.ships[p]) {
        const rows = new Set(s.map(k => Math.floor(k / 6))), cols = new Set(s.map(k => k % 6));
        assert.ok(rows.size === 1 || cols.size === 1, 'a ship lies across or down');
      }
    }
  }
});

test('the admin\'s list: tidied, held to its range; too many for the sea drops the biggest that cannot fit', () => {
  assert.equal(E.tuneValue({ k: 'ships', list: 5, min: 1, max: 5, def: '3' }, ' 3 ,2,2 '), '3,2,2');
  assert.equal(E.tuneValue({ k: 'ships', list: 5, min: 1, max: 5, def: '3' }, '3,9'), null);
  assert.equal(E.tuneValue({ k: 'ships', list: 5, min: 1, max: 5, def: '3' }, ''), null);
  const m = deal('crowd', { gridN: 4, ships: '4,4,4,4,4' });
  const all = cells(m.ships.X).concat(cells(m.ships.O));
  assert.equal(new Set(all).size, all.length);
  assert.equal(m.ships.X.length, m.ships.O.length);
});

test('two on one phone always play the classic sea', () => {
  grid();
  try { assert.ok(!E.newMini('bs', E.makeRng('same'), { shared: true }).fleet); } finally { E.setTune('bs', null); }
});

test('shooting: your own ship refused, a cell twice refused, hits and misses open, a sinking shows the ship, all sunk wins', () => {
  const m = deal('play', { ships: '3,2' });
  const rng = E.makeRng('r');
  const own = cells(m.ships.X)[0];
  assert.equal(E.applyMove(m, 'X', own, rng).reason, 'own');
  const empty = Array.from({ length: 25 }, (_, k) => k).find(k => !cells(m.ships.X).includes(k) && !cells(m.ships.O).includes(k));
  const r1 = E.applyMove(m, 'X', empty, rng);
  assert.equal(r1.note, 'miss');
  assert.equal(E.applyMove(m, 'O', empty, rng).reason, 'taken');
  // X sinks O's 2-ship, then the 3-ship: the last shot wins.
  const two = m.ships.O.find(s => s.length === 2), three = m.ships.O.find(s => s.length === 3);
  assert.equal(E.applyMove(m, 'X', two[0], rng).note, 'hit');
  const r2 = E.applyMove(m, 'X', two[1], rng);
  assert.equal(r2.note, 'sank');
  assert.deepEqual(m.sunk.O, [two]);
  E.applyMove(m, 'X', three[0], rng); E.applyMove(m, 'X', three[1], rng);
  const r3 = E.applyMove(m, 'X', three[2], rng);
  assert.equal(r3.outcome, 'win');
});

test('hidden: the public view, the record\'s state and every flash hold no ship not sunk; each side has only its own', () => {
  const m = deal('hide', { ships: '3,2' });
  const pub = E.publicMini(m);
  assert.equal(pub.ships, undefined); assert.equal(pub.mine, undefined);
  const forX = E.publicMini(m, 'X');
  assert.deepEqual(forX.mine, m.ships.X);
  assert.equal(JSON.stringify(forX).includes(JSON.stringify(m.ships.O)), false);
  const st = E.newState(E.makeRng('s'));
  st.squares[0] = { owner: null, mini: m };
  const rec = E.matchRecord(st);
  const sq0 = rec.state.squares[0].mini;
  assert.equal(sq0.ships, undefined);
  assert.deepEqual(rec.secrets[0].ships, m.ships);
  assert.deepEqual(rec.sides.X[0], { own: m.ships.X });
  assert.deepEqual(rec.sides.O[0], { own: m.ships.O });
  // merged back for one side: that side alone
  const copy = JSON.parse(JSON.stringify(sq0));
  E.rulesOf('bs').sideMerge(copy, 'O', rec.sides.O[0]);
  assert.deepEqual(copy.ships.O, m.ships.O); assert.equal(copy.ships.X, null);
});

test('the computer never fires at its own ship, and every level sinks the fleet', () => {
  for (const level of ['easy', 'normal', 'hard']) {
    for (let g = 0; g < 40; g++) {
      const m = deal(level + g, { gridN: 6, ships: '3,2' }), rng = E.makeRng('c' + g);
      let p = 'X', end = null;
      for (let k = 0; k < 200 && !end; k++) {
        const b = E.localBest(E.publicMini(m, p), p, rng, {}, { level, until: null });
        assert.ok(!cells(m.ships[p]).includes(b.move), 'never its own ship');
        const r = E.applyMove(m, p, b.move, rng);
        assert.ok(r.ok, r.reason);
        if (r.outcome !== 'continue') end = r;
        else if (!r.again) p = other(p);
      }
      assert.ok(end && end.outcome === 'win');
    }
  }
});
