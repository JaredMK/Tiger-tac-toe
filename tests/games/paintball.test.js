'use strict';
// Paintball (the December 2026 rework, v 2): its rules and AI, test by test (npm test). The engine is the one the page
// and the server run.
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const R = require('../../src/games/paintball/rules.js');
const A = require('../../src/games/paintball/ai.js');
const M = require('../../src/games/paintball/meta.js');
const { playMove } = require('../../src/core/board.js');
const clone = v => JSON.parse(JSON.stringify(v));
const mini = (seed, tune, opts) => { E.setTune('paintball', tune || null); try { return E.newMini('paintball', E.makeRng('pb-' + (seed || 1)), opts); } finally { E.setTune('paintball', null); } };
const RND = { hiding: 'random' };

test('paintball: Admin only, luck, shared, 1.44.0; 4 covers, first to 2 hits, picked hiding, a miss knocks the cover down, a hit rebuilds; its settings', () => {
  assert.deepEqual([M.release, M.category, M.minVersion, M.placeholder, M.superChaos, M.format, M.luckSkill], ['admin', 'luck', '1.44.0', false, false, 'shared', 1]);
  assert.ok(E.TYPES.includes('paintball') && E.TEST_TYPES.includes('paintball'));
  assert.deepEqual(M.TUNE.map(f => [f.k, f.def]), [['hiding', 'pick'], ['walls', 4], ['hits', 2], ['knock', 'on'], ['rebuild', 'on']]);
  const m = mini();
  assert.deepEqual([m.v, m.walls, m.mode, m.up, m.hits, m.shots, m.last], [2, 4, 'pick', { X: [1, 1, 1, 1], O: [1, 1, 1, 1] }, { X: 0, O: 0 }, 0, null]);
  assert.deepEqual(R.pbCfg(m), { hits: 2, knock: true, rebuild: true });
  assert.equal(mini(1, RND).mode, 'random'); assert.equal(mini(1, null, { shared: true }).mode, 'random', 'two on one phone: always random (a pick could not be hidden)');
  assert.equal(mini(1, { walls: 5, hits: 4 }).walls, 5);
  assert.deepEqual(R.pbCfg(mini(1, { knock: 'off', rebuild: 'off' })), { hits: 2, knock: false, rebuild: false });
  const x = M.explainVars({ hiding: 'pick', knock: 'on', rebuild: 'on' }); assert.match(x.knockText, /knocks that cover down/); assert.match(x.hideText, /your own covers/);
  assert.equal(M.explainVars({ hiding: 'random', knock: 'off' }).knockText, '');
});
test('paintball: a square from before the rework is dealt again as the record is read (stale); its old moves are refused', () => {
  const old = { type: 'paintball', v: 1, walls: 3, mode: 'random', spot: { X: null, O: null }, hits: { X: 1, O: 0 }, shots: 3, last: null };
  assert.equal(R.stale(old), true); assert.equal(R.stale(mini()), false);
  assert.deepEqual(E.applyMove(clone(old), 'X', { s: 0 }, E.makeRng('o')), { ok: false, reason: 'stale' });
  const st = E.newMatch(E.makeRng('mt'), { games: ['ttt'] }); st.squares[2] = { owner: null, mini: clone(old) };
  const back = E.fullState(E.matchRecord(st)).squares[2].mini;
  assert.deepEqual([back.type, back.v, back.hits, back.shots], ['paintball', 2, { X: 0, O: 0 }, 0]); assert.equal(back.up.X.length, back.walls);
});
test('paintball (random): a shot hits one time in the standing covers; a miss knocks the cover down, so the next is surer; the last cover standing is a sure hit', () => {
  let hits = 0; const N = 3000, where = [0, 0, 0, 0];
  for (let s = 0; s < N; s++) {
    const m = mini(s, RND), r = E.applyMove(m, 'X', { s: 1 }, E.makeRng('s' + s)); assert.equal(r.ok, true);
    hits += m.last.hit ? 1 : 0; where[m.last.at]++; assert.equal(m.last.hit, m.last.at === 1); assert.equal(r.note, m.last.hit ? 'hit' : 'miss');
    assert.deepEqual(m.last.ub, [1, 1, 1, 1]); assert.equal(m.last.down, !m.last.hit); assert.deepEqual(m.up.O, m.last.hit ? [1, 1, 1, 1] : [1, 0, 1, 1]); assert.deepEqual(m.up.X, [1, 1, 1, 1]);
  }
  assert.ok(Math.abs(hits / N - 1 / 4) < 0.03, `one in four (${(hits / N).toFixed(3)})`); for (const w of where) assert.ok(Math.abs(w / N - 1 / 4) < 0.03);
  // two covers down: the other player is behind one of the two left, never a fallen one
  const m = mini(7, RND); m.up.O = [0, 1, 0, 1]; const at = new Set();
  for (let s = 0; s < 80; s++) { const c = clone(m); assert.equal(E.applyMove(c, 'X', { s: 3 }, E.makeRng('t' + s)).ok, true); at.add(c.last.at); }
  assert.deepEqual([...at].sort(), [1, 3]);
  for (const bad of [null, 1, 'x', {}, { s: 4 }, { s: -1 }, { s: 0.5 }, { s: 0 }, { s: 2 }, { s: 1, h: 1 }]) assert.deepEqual(E.applyMove(clone(m), 'X', bad, E.makeRng('b')), { ok: false, reason: 'bad' }, JSON.stringify(bad));
  m.up.O = [0, 0, 0, 1];
  for (let s = 0; s < 20; s++) { const c = clone(m), r = E.applyMove(c, 'X', { s: 3 }, E.makeRng('u' + s)); assert.deepEqual([r.note, c.last.hit, c.hits.X], ['hit', true, 1], 'one cover left: nowhere else to be'); }
  assert.equal(R.secret(m), null); assert.deepEqual(E.publicMini(m, 'O').spot, { X: null, O: null }); assert.equal(R.privateMove(m, { s: 1 }), false);
});
test('paintball: a hit player gets their covers back; the hit that wins rebuilds nothing; first to 2 hits takes the square', () => {
  const m = mini(9, RND); m.up.O = [0, 0, 1, 0]; m.up.X = [1, 0, 1, 1];
  const r = E.applyMove(m, 'X', { s: 2 }, E.makeRng('a'));
  assert.deepEqual([r.outcome, r.note, m.hits.X, m.last.reb, m.last.down], ['continue', 'hit', 1, true, false]); assert.deepEqual(m.last.ub, [0, 0, 1, 0]);
  assert.deepEqual(m.up, { X: [1, 0, 1, 1], O: [1, 1, 1, 1] }, 'the hit player\'s row is whole again; the shooter\'s is as it was');
  m.up.O = [0, 1, 0, 0]; const w = E.applyMove(m, 'X', { s: 1 }, E.makeRng('b'));
  assert.deepEqual([w.outcome, w.note, m.hits.X, m.last.reb], ['win', 'won', 2, false]); assert.deepEqual(m.up.O, [0, 1, 0, 0]);
  assert.ok(R.flashMs({ pb: { reb: true } }, 0, false) > R.flashMs({ pb: { reb: false } }, 0, false));
});
test('paintball: the switches: no knocking down (every shot one in `walls`), no rebuilding (the row stays as it fell)', () => {
  const a = mini(3, { hiding: 'random', knock: 'off' });
  for (let s = 0; s < 40; s++) { const c = clone(a); E.applyMove(c, 'X', { s: 0 }, E.makeRng('k' + s)); assert.deepEqual(c.up.O, [1, 1, 1, 1]); assert.equal(c.last.down, false); }
  const b = mini(3, { hiding: 'random', rebuild: 'off' }); b.up.O = [0, 0, 1, 0];
  E.applyMove(b, 'X', { s: 2 }, E.makeRng('r')); assert.deepEqual([b.hits.X, b.up.O, b.last.reb], [1, [0, 0, 1, 0], false]);
  assert.equal(R.pbShotsLeft(mini(1, RND), 'X'), 5, '4 covers, 2 hits: 2.5 shots a hit');
  assert.equal(R.pbShotsLeft(a, 'X'), 8, 'no knocking down: 4 shots a hit'); assert.equal(R.pbShotsLeft(b, 'X'), 1, 'one hit to go, one cover left and none coming back: a hit a shot');
});
test('paintball (pick): you shoot AND pick the standing cover you duck behind for their next shot; an unpicked player is behind a standing cover at random; a pick is used once and shown as its shot lands', () => {
  const m = mini(3); m.up.X = [1, 1, 0, 1];
  for (const bad of [{ s: 1 }, { s: 1, h: 4 }, { s: 1, h: -1 }, { s: 4, h: 0 }, { s: 1, h: 2 }]) assert.deepEqual(E.applyMove(clone(m), 'X', bad, E.makeRng('b')), { ok: false, reason: 'bad' }, JSON.stringify(bad));
  const first = new Set(); for (let s = 0; s < 80; s++) { const c = clone(m); E.applyMove(c, 'X', { s: 0, h: 3 }, E.makeRng('f' + s)); first.add(c.last.at); }
  assert.equal(first.size, 4, 'the first shot: their cover drawn at random (they have not picked yet)');
  E.applyMove(m, 'X', { s: 0, h: 3 }, E.makeRng('a'));
  assert.deepEqual(m.spot, { X: 3, O: null }, 'X is now behind cover 3 for O\'s shot');
  const miss = clone(m), r1 = E.applyMove(miss, 'O', { s: 1, h: m.up.O.indexOf(1) }, E.makeRng('zz'));
  assert.deepEqual([r1.note, miss.last.at, miss.last.hit, miss.hits.O, miss.up.X], ['miss', 3, false, 0, [1, 0, 0, 1]], 'O shot cover 1: X was behind 3, whatever the rng; cover 1 is down');
  const hit = clone(m), h = m.up.O.indexOf(1), r2 = E.applyMove(hit, 'O', { s: 3, h }, E.makeRng('zz'));
  assert.deepEqual([r2.note, hit.last.at, hit.last.hit, hit.hits.O, hit.up.X], ['hit', 3, true, 1, [1, 1, 1, 1]]);
  assert.deepEqual(hit.spot, { X: null, O: h }, 'X\'s pick is spent; O\'s is in');
  assert.deepEqual(R.timeoutClose(m, 'O'), null, 'a turn run out: nothing under way, no pick made');
});
test('paintball (pick): the pick is hidden: not in the public square, the other player\'s view, the flash or the entry; each player\'s own rides their side\'s channel; the server keeps both', () => {
  const m = mini(5); E.applyMove(m, 'X', { s: 0, h: 1 }, E.makeRng('a'));
  assert.deepEqual(R.secret(m), { spot: { X: 1, O: null } });
  const pub = clone(m); R.hide(pub); assert.deepEqual(pub.spot, { X: null, O: null });
  assert.deepEqual(R.sidePart(m, 'X'), { spot: 1 }); assert.equal(R.sidePart(m, 'O'), null);
  const mine = clone(pub); R.sideMerge(mine, 'X', R.sidePart(m, 'X')); assert.deepEqual(mine.spot, { X: 1, O: null });
  assert.deepEqual(E.publicMini(m, 'O').spot, { X: null, O: null }, 'the computer on O\'s side never sees X\'s pick'); assert.deepEqual(E.publicMini(m, 'X').spot, { X: 1, O: null });
  assert.equal(R.privateMove(m, { s: 0, h: 1 }), true);
  const flash = { kind: 'move', by: 'X', square: 0, type: 'paintball' }; R.moveFlash({ s: 0, h: 1 }, 'X', null, 0, m, flash);
  assert.ok(!JSON.stringify(flash).includes('"h"') && flash.pb.s === 0 && !('spot' in flash.pb));
  assert.deepEqual(Object.keys(flash.pb).sort(), ['at', 'by', 'down', 'from', 'hit', 'n', 'reb', 's', 'ub']);
  // through the board: the move and the taps that made it never ride the flash
  const st = E.newMatch(E.makeRng('mt'), { games: ['ttt'] }); st.squares[0] = { owner: null, mini: mini(9) }; st.turn = 'X';
  const res = playMove(st, 0, { s: 2, h: 1 }, E.makeRng('pm'), { rep: [[0, 'pb-hide', 'w=1'], [300, 'move', 'm={"s":2,"h":1}']] });
  assert.equal(res.ok, true); assert.equal(st.flash.m, undefined, 'the move does not ride the flash'); assert.equal(st.flash.rep, undefined, 'nor do its taps'); assert.ok(!JSON.stringify(st.flash).includes('"h":'));
  const open = E.newMatch(E.makeRng('mt2'), { games: ['ttt'] }); open.squares[0] = { owner: null, mini: mini(9, RND) }; open.turn = 'X';
  playMove(open, 0, { s: 2 }, E.makeRng('pm'), {}); assert.deepEqual(open.flash.m, { s: 2 }, 'at random there is nothing to hide: the move rides as ever');
  const rec = E.matchRecord(st); assert.deepEqual(JSON.parse(JSON.stringify(rec.state.squares[0].mini.spot)), { X: null, O: null }, 'the record\'s public state: no picks');
  assert.deepEqual(rec.secrets[0], { spot: { X: 1, O: null } }); assert.deepEqual(rec.sides.X[0], { spot: 1 }); assert.equal(rec.sides.O[0], undefined);
  assert.deepEqual(E.fullState(rec).squares[0].mini.spot, { X: 1, O: null }, 'and the server has it back whole');
});
test('paintball: the computer shoots any standing cover and, with picks, ducks behind any standing cover of its own, from what its side may see, at every level; needs is the shots still to expect', () => {
  const m = mini(11); m.up.X = [1, 0, 1, 1]; m.up.O = [0, 1, 1, 1];
  for (const level of ['easy', 'normal', 'hard']) {
    const shots = new Set(), hides = new Set();
    for (let s = 0; s < 80; s++) { const b = A.best(E.publicMini(m, 'O'), 'O', E.makeRng(level + s), {}, { level, until: null }); shots.add(b.move.s); hides.add(b.move.h); assert.equal(E.applyMove(clone(m), 'O', b.move, E.makeRng('x')).ok, true); }
    assert.deepEqual([...shots].sort(), [0, 2, 3], level); assert.deepEqual([...hides].sort(), [1, 2, 3], level);
  }
  assert.equal(A.needs(E.publicMini(m, 'O'), 'O'), 2 + 2.5); const one = clone(m); one.hits.O = 1; assert.equal(A.needs(one, 'O'), 2);
  assert.equal(A.best(E.publicMini(mini(1, RND), 'X'), 'X', E.makeRng('r'), {}, {}).move.h, undefined);
  for (let s = 0; s < 40; s++) assert.equal(E.applyMove(clone(m), 'X', E.randomLegalMove(m, 'X', E.makeRng('rl' + s)), E.makeRng('y')).ok, true);
});
test('paintball: whole squares played out by the computer always end, every move legal, in both hiding modes and with each switch off', () => {
  for (const tune of [null, RND, { knock: 'off' }, { rebuild: 'off' }, { walls: 2, hits: 5 }, { walls: 5, hits: 1, hiding: 'random' }]) {
    for (let g = 0; g < 60; g++) {
      const m = mini(g, tune), rng = E.makeRng('g' + g); let p = 'X', done = false;
      for (let k = 0; k < 400 && !done; k++) {
        const b = A.best(E.publicMini(m, p), p, rng, {}, { level: 'normal', until: null }), r = E.applyMove(m, p, b.move, rng);
        assert.equal(r.ok, true); assert.ok(m.up.X.some(u => u) && m.up.O.some(u => u), 'a row always keeps a cover');
        done = r.outcome === 'win'; p = p === 'X' ? 'O' : 'X';
      }
      assert.ok(done, JSON.stringify(tune));
    }
  }
});
