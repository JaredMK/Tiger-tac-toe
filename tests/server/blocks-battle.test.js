'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { fixture, a, b } = require('./online-fixture');
const E = require('../engine');
const R = require('../../src/games/blocks/rules.js');

function setup(top = false) {
  const f = fixture(), rng = E.makeRng('battle-server');
  f.time = 1800000000000;
  const full = E.fullState(E.newOnlineMatch({ timer: 'd1' }, rng, 'battleDaily', f.time));
  full.turn = 'X'; E.armClock(full, [], f.time);
  let m;
  for (let k = 0; k < 1000; k++) {
    m = E.newMini('blocks', E.makeRng('battle-server-' + k));
    if (R.blockKind(m, 'X', 0) === 4) break;
  }
  m.grid.X[0] = [0, 0, 0, 0, 1, 1];
  if (top) m.grid.O[m.rows - 1][5] = 1;
  full.squares[0].mini = m;
  const { state, secrets } = E.matchRecord(full);
  f.put('games/battleDaily', { pub: { players: { X: { uid: a, name: a }, O: { uid: b, name: b } }, mode: 'daily', status: 'playing', state: JSON.stringify(state) }, sec: JSON.stringify(secrets) });
  const pub = () => JSON.parse(f.get('games/battleDaily/pub/state'));
  const play = move => { f.time += 3600000; return f.call(a, 'move', { game: 'battleDaily', square: 0, move }); };
  return { f, pub, play };
}
test('Daily Block Drop derives one garbage row from its own clear and ignores claimed attack fields', async () => {
  const { pub, play } = setup(), before = pub();
  assert.equal((await play({ r: 0, c: -1 })).ok, false);
  assert.deepEqual(pub(), before);
  assert.equal((await play({ r: 0, c: 0, junk: 99, winner: 'O', holes: [0, 0, 0] })).ok, true);
  const st = pub(), m = st.squares[0].mini;
  assert.equal(m.v, 3); assert.equal(m.sent.X, 1); assert.equal(m.last.junk, 1);
  assert.equal(m.last.holes.length, 1);
  assert.equal(m.grid.O[0].filter(x => x === 30).length, 5);
  assert.equal(m.run.left, 4); assert.equal(st.turn, 'X'); assert.equal(st.squares[0].owner, null);
  const packed = E.matchRecord(E.fullState({ state: st, secrets: {} }));
  assert.deepEqual(packed.state.squares[0].mini, m, 'reopening keeps battle stacks and five-piece run');
});
test('Daily Block Drop ends a square when its authoritative garbage row raises the opponent above the ceiling', async () => {
  const { pub, play } = setup(true);
  assert.equal((await play({ r: 0, c: 0 })).ok, true);
  const st = pub(), sq = st.squares[0];
  assert.equal(sq.owner, 'X'); assert.equal(sq.mini.over, 'O');
  assert.equal(sq.mini.last.topped, 'O'); assert.equal(sq.mini.sent.X, 1);
});
