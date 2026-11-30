'use strict';
// Paintball: its rules and AI, test by test (npm test). The engine is the one the page and the server run.
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const R = require('../../src/games/paintball/rules.js');
const A = require('../../src/games/paintball/ai.js');
const M = require('../../src/games/paintball/meta.js');
const { playMove } = require('../../src/core/board.js');
const clone = v => JSON.parse(JSON.stringify(v));
const mini = (seed, tune, opts) => { E.setTune('paintball', tune || null); try { return E.newMini('paintball', E.makeRng('pb-' + (seed || 1)), opts); } finally { E.setTune('paintball', null); } };

test('paintball: Admin only, luck, shared, 1.39.0; 3 walls, first to 2 hits, hiding at random by default; its settings', () => {
  assert.deepEqual([M.release, M.category, M.minVersion, M.placeholder, M.superChaos, M.format, M.luckSkill], ['admin', 'luck', '1.39.0', false, false, 'shared', 1]);
  assert.ok(E.TYPES.includes('paintball') && E.TEST_TYPES.includes('paintball'));
  assert.deepEqual(M.TUNE.map(f => [f.k, f.def]), [['hiding', 'random'], ['walls', 3], ['hits', 2]]);
  const m = mini();
  assert.deepEqual([m.walls, m.mode, m.hits, m.shots, m.last], [3, 'random', { X: 0, O: 0 }, 0, null]); assert.equal(R.pbCfg(m).hits, 2);
  assert.equal(mini(1, { hiding: 'pick' }).mode, 'pick'); assert.equal(mini(1, { hiding: 'pick' }, { shared: true }).mode, 'random', 'two on one phone: always random (a pick could not be hidden)');
  assert.equal(mini(1, { walls: 5, hits: 4 }).walls, 5);
});
test('paintball (random): a shot hits one time in `walls`, the other player\'s wall drawn afresh each shot; first to 2 hits wins; nothing is hidden', () => {
  let hits = 0; const N = 3000, where = [0, 0, 0];
  for (let s = 0; s < N; s++) { const m = mini(s), r = E.applyMove(m, 'X', { s: 1 }, E.makeRng('s' + s)); assert.equal(r.ok, true); hits += m.last.hit ? 1 : 0; where[m.last.at]++; assert.equal(m.last.hit, m.last.at === 1); assert.equal(r.note, m.last.hit ? 'hit' : 'miss'); }
  assert.ok(Math.abs(hits / N - 1 / 3) < 0.03, `one in three (${(hits / N).toFixed(3)})`); for (const w of where) assert.ok(Math.abs(w / N - 1 / 3) < 0.03);
  const m = mini(7); m.hits.X = 1; let won = null;
  for (let s = 0; s < 40 && !won; s++) { const c = clone(m), r = E.applyMove(c, 'X', { s: 0 }, E.makeRng('w' + s)); if (r.outcome === 'win') won = { c, r }; }
  assert.ok(won); assert.equal(won.r.note, 'won'); assert.equal(won.c.hits.X, 2);
  for (const bad of [null, 1, 'x', {}, { s: 3 }, { s: -1 }, { s: 0.5 }, { s: 1, h: 1 }]) assert.deepEqual(E.applyMove(clone(m), 'X', bad, E.makeRng('b')), { ok: false, reason: 'bad' }, JSON.stringify(bad));
  assert.equal(R.secret(m), null); assert.deepEqual(E.publicMini(m, 'O').spot, { X: null, O: null }); assert.equal(R.privateMove(m, { s: 1 }), false);
});
test('paintball (pick): you shoot AND pick your wall for their next shot; the first shot of the game meets a random wall; a pick is used once and shown as its shot lands', () => {
  const m = mini(3, { hiding: 'pick' });
  for (const bad of [{ s: 1 }, { s: 1, h: 3 }, { s: 1, h: -1 }, { s: 3, h: 0 }]) assert.deepEqual(E.applyMove(clone(m), 'X', bad, E.makeRng('b')), { ok: false, reason: 'bad' }, JSON.stringify(bad));
  const first = new Set(); for (let s = 0; s < 60; s++) { const c = clone(m); E.applyMove(c, 'X', { s: 0, h: 2 }, E.makeRng('f' + s)); first.add(c.last.at); }
  assert.equal(first.size, 3, 'the first shot: their wall drawn at random (they have not picked yet)');
  E.applyMove(m, 'X', { s: 0, h: 2 }, E.makeRng('a'));
  assert.deepEqual(m.spot, { X: 2, O: null }, 'X is now behind wall 2 for O\'s shot');
  const miss = clone(m), r1 = E.applyMove(miss, 'O', { s: 1, h: 0 }, E.makeRng('zz'));
  assert.deepEqual([r1.note, miss.last.at, miss.last.hit, miss.hits.O], ['miss', 2, false, 0], 'O shot wall 1: X was behind 2, whatever the rng');
  const hit = clone(m), r2 = E.applyMove(hit, 'O', { s: 2, h: 0 }, E.makeRng('zz'));
  assert.deepEqual([r2.note, hit.last.at, hit.last.hit, hit.hits.O], ['hit', 2, true, 1]);
  assert.deepEqual(hit.spot, { X: null, O: 0 }, 'X\'s pick is spent; O\'s is in');
});
test('paintball (pick): the pick is hidden: not in the public square, the other player\'s view, the flash or the entry; each player\'s own rides their side\'s channel; the server keeps both', () => {
  const m = mini(5, { hiding: 'pick' }); E.applyMove(m, 'X', { s: 0, h: 1 }, E.makeRng('a'));
  assert.deepEqual(R.secret(m), { spot: { X: 1, O: null } });
  const pub = clone(m); R.hide(pub); assert.deepEqual(pub.spot, { X: null, O: null });
  assert.deepEqual(R.sidePart(m, 'X'), { spot: 1 }); assert.equal(R.sidePart(m, 'O'), null);
  const mine = clone(pub); R.sideMerge(mine, 'X', R.sidePart(m, 'X')); assert.deepEqual(mine.spot, { X: 1, O: null });
  assert.deepEqual(E.publicMini(m, 'O').spot, { X: null, O: null }, 'the computer on O\'s side never sees X\'s pick'); assert.deepEqual(E.publicMini(m, 'X').spot, { X: 1, O: null });
  assert.equal(R.privateMove(m, { s: 0, h: 1 }), true);
  const flash = { kind: 'move', by: 'X', square: 0, type: 'paintball' }; R.moveFlash({ s: 0, h: 1 }, 'X', null, 0, m, flash);
  assert.ok(!JSON.stringify(flash).includes('"h"') && flash.pb.s === 0 && !('spot' in flash.pb));
  // through the board: the move and the taps that made it never ride the flash
  const st = E.newMatch(E.makeRng('mt'), { games: ['ttt'] }); st.squares[0] = { owner: null, mini: mini(9, { hiding: 'pick' }) }; st.turn = 'X';
  const res = playMove(st, 0, { s: 2, h: 1 }, E.makeRng('pm'), { rep: [[0, 'pb-hide', 'w=1'], [300, 'move', 'm={"s":2,"h":1}']] });
  assert.equal(res.ok, true); assert.equal(st.flash.m, undefined, 'the move does not ride the flash'); assert.equal(st.flash.rep, undefined, 'nor do its taps'); assert.ok(!JSON.stringify(st.flash).includes('"h":'));
  const open = E.newMatch(E.makeRng('mt2'), { games: ['ttt'] }); open.squares[0] = { owner: null, mini: mini(9) }; open.turn = 'X';
  playMove(open, 0, { s: 2 }, E.makeRng('pm'), {}); assert.deepEqual(open.flash.m, { s: 2 }, 'at random there is nothing to hide: the move rides as ever');
  const rec = E.matchRecord(st); assert.deepEqual(JSON.parse(JSON.stringify(rec.state.squares[0].mini.spot)), { X: null, O: null }, 'the record\'s public state: no picks');
  assert.deepEqual(rec.secrets[0], { spot: { X: 1, O: null } }); assert.deepEqual(rec.sides.X[0], { spot: 1 }); assert.equal(rec.sides.O[0], undefined);
  assert.deepEqual(E.fullState(rec).squares[0].mini.spot, { X: 1, O: null }, 'and the server has it back whole');
});
test('paintball: the computer shoots any wall and, with picks, hides behind any wall, from what its side may see; needs is the hits still to make at one in `walls`', () => {
  const m = mini(11, { hiding: 'pick' }), shots = new Set(), hides = new Set();
  for (let s = 0; s < 80; s++) { const b = A.best(E.publicMini(m, 'O'), 'O', E.makeRng('c' + s), {}, { level: 'hard' }); shots.add(b.move.s); hides.add(b.move.h); assert.equal(E.applyMove(clone(m), 'O', b.move, E.makeRng('x')).ok, true); }
  assert.equal(shots.size, 3); assert.equal(hides.size, 3);
  assert.equal(A.needs(E.publicMini(m, 'X'), 'X'), 6); const one = clone(m); one.hits.X = 1; assert.equal(A.needs(one, 'X'), 3);
  assert.equal(A.best(E.publicMini(mini(1), 'X'), 'X', E.makeRng('r'), {}, {}).move.h, undefined);
  assert.equal(E.applyMove(clone(m), 'X', E.randomLegalMove(m, 'X', E.makeRng('rl')), E.makeRng('y')).ok, true);
});
