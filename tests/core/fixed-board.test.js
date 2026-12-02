'use strict';
// The offline demo's fixed board (core/match.js setFixedBoard, set by src/demo/main.js alone): nine games in nine given
// squares, the same every match, a reset square dealing the same game again; and nothing different anywhere else: with no fixed
// board set (the page, the server, every test) the deal is at random as ever.
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');

const LAYOUT = ['ttt', 'coins', 'candy', 'hilo', 'c4', 'claw', 'split', 'bump', 'hangman'];
const typesOf = st => st.squares.map(s => s.mini.type);

test('no fixed board by default: the nine are dealt at random, in a different order from seed to seed', () => {
  assert.equal(E.fixedBoard(), null);
  const orders = new Set();
  for (let g = 0; g < 8; g++) orders.add(typesOf(E.newMatch(E.makeRng('free' + g), { games: LAYOUT })).join());
  assert.ok(orders.size > 1, 'random places');
  for (const o of orders) assert.deepEqual(o.split(',').sort(), LAYOUT.slice().sort(), 'the same nine games');
});

test('a fixed board: the same games in the same squares on every seed, and after setting it back, random again', () => {
  E.setFixedBoard(LAYOUT);
  try {
    assert.deepEqual(E.fixedBoard(), LAYOUT);
    for (let g = 0; g < 12; g++) assert.deepEqual(typesOf(E.newMatch(E.makeRng('fixed' + g), { games: LAYOUT })), LAYOUT, `seed ${g}`);
    // each game inside a square is still dealt from the match's own random (a new one every match)
    const a = E.newMatch(E.makeRng('a'), { games: LAYOUT }), b = E.newMatch(E.makeRng('b'), { games: LAYOUT });
    assert.notDeepEqual(a.squares.map(s => JSON.stringify(s.mini)), b.squares.map(s => JSON.stringify(s.mini)), 'the games inside the squares are not the same every time');
  } finally { E.setFixedBoard(null); }
  assert.equal(E.fixedBoard(), null);
  const orders = new Set();
  for (let g = 0; g < 8; g++) orders.add(typesOf(E.newMatch(E.makeRng('after' + g), { games: LAYOUT })).join());
  assert.ok(orders.size > 1);
});

test('a reset square deals the same game again (a new one of it), whatever the pool', () => {
  E.setFixedBoard(LAYOUT);
  try {
    const st = E.newMatch(E.makeRng('reset'), { games: LAYOUT });
    for (let i = 0; i < 9; i++) assert.equal(E.pickReset(st, LAYOUT, E.makeRng('r' + i), i), LAYOUT[i], `square ${i}`);
  } finally { E.setFixedBoard(null); }
  const st = E.newMatch(E.makeRng('reset'), { games: LAYOUT }), wide = E.TYPES.slice(0, 30);   // (from a wider pool the reset is at random, as ever)
  const picked = new Set(); for (let g = 0; g < 30; g++) picked.add(E.pickReset(st, wide, E.makeRng('p' + g), 4));
  assert.ok(picked.size > 1, 'at random without the fixed board');
  E.setFixedBoard(LAYOUT);
  try { for (let g = 0; g < 30; g++) assert.equal(E.pickReset(st, wide, E.makeRng('p' + g), 4), 'c4', 'the fixed board keeps the square\'s own game even from a wider pool'); } finally { E.setFixedBoard(null); }
});

test('a layout that is not nine different games is ignored (the deal stays random)', () => {
  for (const bad of [null, undefined, [], LAYOUT.slice(0, 8), LAYOUT.slice(0, 8).concat('ttt'), 'ttt,coins', { length: 9 }]) {
    E.setFixedBoard(bad);
    assert.equal(E.fixedBoard(), null, JSON.stringify(bad));
  }
  E.setFixedBoard(null);
});

test('a match that has not all nine games (a Practice match: one game) is dealt as ever, fixed board or not', () => {
  E.setFixedBoard(LAYOUT);
  try {
    const st = E.newMatch(E.makeRng('few'), { games: ['ttt', 'c4'] });
    assert.ok(typesOf(st).every(t => t === 'ttt' || t === 'c4'));
  } finally { E.setFixedBoard(null); }
});
