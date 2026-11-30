'use strict';
// A move and its turn's pass are one saved update (December 2026: a page closed or put away while a move's result was still
// playing came back with the turn still the mover's, so they could move again; the computer could move twice). playMove
// decides the pass (state.done.next); settleTurn applies it wherever a result is let go before it has played (the saved
// match, a reload, a failed render), never dropping it.
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
E.setPhysics(require('../physics.js'));

const match = (games, seed) => { const rng = E.makeRng(seed || 'settle'); return { st: E.newMatch(rng, { games }), rng }; };

test('settleTurn: a move cut short passes the turn as the zoom out would have', () => {
  const { st, rng } = match(['c4']);
  const p = st.turn;
  const m = E.randomLegalMove(st.squares[4].mini, p, rng);
  assert.ok(E.playMove(st, 4, m, rng).ok);
  assert.ok(st.flash && st.done, 'the result is on show');
  assert.equal(st.turn, p, 'the mover keeps the indicator while it plays');
  const copy = Object.assign({}, st);                              // as ui/app.js save does: a shallow copy settled
  assert.ok(E.settleTurn(copy));
  assert.equal(copy.turn, E.other(p), 'the saved turn has passed');
  assert.equal(copy.flash, null); assert.equal(copy.done, null); assert.equal(copy.screen, 'board');
  assert.equal(st.turn, p, 'the live state is untouched: the animation still shows the move');
  assert.ok(st.done, 'and still has its pass to make');
  assert.equal(E.playMove(copy, 4, E.randomLegalMove(copy.squares[4].mini, p, rng), rng).ok && copy.turn === p, false, 'the mover cannot move again on the settled state');
});

test('settleTurn: the same as playing the result out (endFlash, leaveSquare), for every game', () => {
  for (const t of E.TYPES) {
    for (let k = 0; k < 3; k++) {
      const { st, rng } = match([t], `settle:${t}:${k}`);
      const i = st.squares.findIndex(s => s.mini.type === t);
      if (i < 0) continue;
      const m = E.randomLegalMove(st.squares[i].mini, st.turn, rng);
      if (m == null) continue;
      const r = E.playMove(st, i, m, rng);
      if (!r.ok) continue;
      const a = JSON.parse(JSON.stringify(st)), b = JSON.parse(JSON.stringify(st));
      E.settleTurn(a);
      E.endFlash(b, false);
      assert.equal(a.turn, b.turn, `${t}: the turn`);
      assert.equal(a.lock, b.lock, `${t}: a bonus move's hold`);
      assert.equal(!!a.done, !!b.done, `${t}: nothing left to pass`);
      assert.equal(a.flash, null, `${t}: no result left on show`);
    }
  }
});

test('settleTurn: a bonus move stays in its square; the match\'s end stays; online is the record\'s', () => {
  const { st, rng } = match(['c4']);
  st.flash = { kind: 'again', by: st.turn, square: 2 }; st.lock = 2; st.done = null;
  const p = st.turn;
  assert.ok(E.settleTurn(st));
  assert.equal(st.turn, p); assert.equal(st.screen, 'mini'); assert.equal(st.zoom, 2);
  const w = match(['c4']).st; w.winner = 'X'; w.flash = { kind: 'match', by: 'X', square: 0 };
  E.settleTurn(w); assert.equal(w.screen, 'win'); assert.equal(w.flash, null);
  const o = match(['c4']).st; o.online = { me: 'X' }; o.flash = { kind: 'move' }; o.done = { next: 'O' };
  assert.equal(E.settleTurn(o), false, 'online: untouched (the server passes the turn with the move)');
  void rng;
});
