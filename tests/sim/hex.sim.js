'use strict';
// Simulations: Hex (the admin's board size, default 4x4, no swap rule since November 2026: the first mover wins far over 60%). Slow, so never part of npm test:
// npm run sim -- hex
// The first mover's rate between the game's own computer players: in one square, moving in turn; and in whole matches
// of Hex squares, the computer choosing squares on both sides (the any-square rule: a player may move twice in a row in
// a square while the other plays elsewhere). Hex is released only with the first mover under 60%.
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
E.setPhysics(require('../physics.js'));

function inTurn(N, ctx) {                                          // one square, strict turns: how often the opener wins
  let first = 0, swaps = 0;
  for (let g = 0; g < N; g++) {
    const rng = E.makeRng('hsim' + (ctx.level || 'n') + g), m = E.newMini('hex', rng), opener = g % 2 ? 'O' : 'X';
    let p = opener, r;
    do { const mv = E.localBest(E.publicMini(m), p, rng, {}, ctx).move; if (mv === 'swap') swaps++; r = E.applyMove(m, p, mv, rng); p = E.other(p); } while (r.outcome === 'continue');
    if ((r.winner || E.other(p)) === opener) first++;
  }
  return { rate: first / N, swaps };
}
function inMatches(N) {                                            // whole matches of Hex squares (Normal on both sides)
  let first = 0, done = 0, twice = 0;
  for (let g = 0; g < N; g++) {
    const rng = E.makeRng('hmatch' + g), st = E.newMatch(rng, { games: ['hex'] }), opener = {}, last = {};
    for (let n = 0; n < 400 && !st.winner; n++) {
      const m = E.cpuMove(st, rng), sq = st.squares[m.square], p = st.turn, k = m.square;
      if (!sq.mini.cells.some(Boolean)) opener[k] = p;
      if (last[k] === p) twice++; last[k] = p;
      assert.equal(E.playMove(st, k, m.move, rng).ok, true);
      const kind = st.flash.kind;
      if (kind === 'claim' || kind === 'match') { done++; if (st.squares[k].owner === opener[k]) first++; delete last[k]; }
      E.endFlash(st);
    }
  }
  return { rate: first / done, done, twice };
}

// The board size is the admin's (meta.js `size`, 3 to 7, default 4): the simulation takes it from HEX_SIZES (default: the default
// size alone; HEX_SIZES=3,4,5,6,7 for all). The 5x5 book plays Hard only there; other sizes use the deep search.
const SIZES = (process.env.HEX_SIZES || '4').split(',').map(Number).filter(n => n >= 3 && n <= 7);
for (const size of SIZES) {
  test(`hex: the first mover between the computer players (${size}x${size}, no swap), in turn and in whole matches; Admin only while over 60%`, () => {
    E.setTune('hex', { size });
    try {
      const n = inTurn(size > 5 ? 60 : 400, {}), h = inTurn(size > 5 ? 20 : 100, { level: 'hard', until: null }), mt = inMatches(size > 5 ? 10 : 60);
      console.log(`  Hex ${size}x${size}: in turn, Normal ${(100 * n.rate).toFixed(1)}%, Hard ${(100 * h.rate).toFixed(1)}%; whole matches (Normal, the any-square rule) ${(100 * mt.rate).toFixed(1)}% of ${mt.done} squares, ${mt.twice} times a player moved twice in a row in a square`);
      const worst = Math.max(n.rate, h.rate, mt.rate);
      if (size === 4) assert.equal(E.TEST_TYPES.includes('hex'), worst > 0.6, `released only with the first mover under 60% (worst ${(100 * worst).toFixed(1)}%)`);
    } finally { E.setTune('hex', null); }
  });
}
