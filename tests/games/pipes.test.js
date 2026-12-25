'use strict';
// Water Works: its rules, its computer and its settings (tests/games: `node --test tests/games/pipes.test.js`).
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const R = require('../../src/games/pipes/rules.js');
const A = require('../../src/games/pipes/ai.js');
const M = require('../../src/games/pipes/meta.js');

const T = 'pipes';
const rng = () => E.makeRng('pipes');
const clone = v => JSON.parse(JSON.stringify(v));
const mini = seed => E.newMini(T, E.makeRng('pipes:' + (seed || 0)));
const pick = r => a => a[Math.floor(r() * a.length)];

test('Water Works: admin only, its kind and its version', () => {
  assert.deepEqual([M.release, M.category, M.format, M.placeholder, M.superChaos], ['admin', 'brain', 'shared', false, false]);
  assert.equal(M.minVersion, '1.66.0'); assert.ok(E.cmpVersion(M.minVersion, E.CLIENT_VERSION) <= 0);
  assert.ok(M.lineupBlurb.length <= 120 && M.luckSkill >= 1 && M.luckSkill <= 5); assert.ok(M.explainer.play && M.explainer.win);
  assert.ok(!/\b(bet|wager|chip|jackpot|gambl|casino|slot)/i.test(JSON.stringify([M.info, M.explainer, M.lineupBlurb])));
});
test('Water Works: the deal is the same from the same square, and nothing is hidden', () => {
  assert.deepEqual(mini('a'), mini('a')); const m = mini('a');
  assert.equal(E.secretOf(m), null); assert.deepEqual(clone(E.publicMini(m)), clone(E.publicMini(m, 'O')));
});
test('Water Works: a bad move is refused and changes nothing', () => {
  const m = mini(), was = clone(m);
  for (const bad of ['x', 3, null, { c: 0 }, { c: -1, m: 5 }, { c: 0, m: 99 }]) { const r = E.applyMove(m, 'X', bad, rng()); assert.equal(r.ok, false, JSON.stringify(bad)); assert.ok(r.reason); }
  assert.deepEqual(m, was);
});
test('Water Works: a pipe must join the water, in a turn its shape allows, and stays where it is laid', () => {
  for (let i = 0; i < 30; i++) {
    const m = mini('w' + i), moves = R.pipeMoves(m, 'X'); if (!moves.length) { assert.ok(E.applyMove(m, 'X', R.PIPE_PASS, rng()).ok); continue; }
    assert.equal(E.applyMove(clone(m), 'X', R.PIPE_PASS, rng()).reason, 'canlay');
    for (const mv of moves) { assert.ok(R.PIPE_ROT[m.offer].includes(mv.m), 'a turn of the pipe on offer'); assert.equal(R.pipeAt(m, mv.c), 0); assert.ok(R.pipeTry(m, 'X', mv), 'it joins'); }
    const mv = moves[0], r = E.applyMove(m, 'X', mv, rng()); assert.ok(r.ok); assert.equal(R.pipeAt(m, mv.c), mv.m); assert.ok(R.pipeWet(m)[mv.c], 'wet as it is laid');
    assert.equal(E.applyMove(clone(m), 'O', { c: mv.c, m: mv.m }, rng()).ok, false, 'never over a pipe');
  }
});
test('Water Works: water at your own garden takes the square; a pipe that would water only the other garden cannot be laid', () => {
  let won = 0;
  for (let i = 0; i < 60; i++) {
    const m = mini('g' + i), r = E.makeRng('gr' + i), from = a => a[Math.floor(r() * a.length)]; let p = 'X', out;
    for (let n = 0; n < 80; n++) {
      for (const mv of R.pipeMoves(m, p)) { const t = R.pipeTry(m, p, mv), q = p === 'X' ? 'O' : 'X'; assert.ok(!(R.pipeWatered(m, t.wet, q, t.cells) && !R.pipeWatered(m, t.wet, p, t.cells))); }
      const o = E.applyMove(m, p, R.randomMove(m, p, r, from), r); assert.ok(o.ok); if (o.outcome !== 'continue') { out = o; break; } p = p === 'X' ? 'O' : 'X';
    }
    assert.ok(out, 'it ends'); if (out.outcome !== 'win') continue;
    assert.equal(out.winner || p, p); assert.equal(out.note, 'watered'); assert.ok(R.pipeWatered(m, R.pipeWet(m), p)); won++;
  }
  assert.ok(won > 30, 'won ' + won);
});
test('Water Works: the settings are the square\'s own', () => {
  E.setTune('pipes', { width: 7, height: 4, cap: 30, mode: 'free', swap: 'once' }); try { const m = E.newMini('pipes', rng()); assert.deepEqual([m.w, m.h, m.cap, m.join, m.once, m.cells.length, R.pipeTap(m)], [7, 4, 30, false, true, 28, 3]); } finally { E.setTune('pipes', null); }
  const m = mini(); assert.deepEqual([m.w, m.h, m.join, R.pipeTap(m)], [5, 3, true, 2]); assert.notEqual(R.pipeGarden(m, 'X'), R.pipeGarden(m, 'O'));
});
test('Water Works: random squares always end, every move with its flash and its time', () => {
  for (let i = 0; i < 150; i++) {
    const m = mini('r' + i), r = E.makeRng('rr' + i), from = pick(r); let p = 'X', out = null;
    for (let n = 0; n < 400 && !out; n++) {
      const mv = R.randomMove(m, p, r, from), o = E.applyMove(m, p, mv, r); assert.ok(o.ok, JSON.stringify([mv, o]));
      const f = {}; R.moveFlash(mv, p, null, null, m, f); assert.ok(Object.keys(f).length === 1); const ms = R.flashMs(f, 0, o.outcome === 'win'); assert.ok(ms > 0 && ms < 20000, String(ms));
      assert.doesNotThrow(() => JSON.stringify(E.publicMini(m)));
      if (o.outcome !== 'continue') out = o; else if (!o.again) p = p === 'X' ? 'O' : 'X';
    }
    assert.ok(out, 'square ' + i + ' ended');
  }
});
test('Water Works: every level plays whole squares to an end with moves the rules take', () => {
  for (const level of ['easy', 'normal', 'hard']) for (let i = 0; i < 4; i++) {
    const m = mini(level + i), r = E.makeRng(level + i); let p = 'X', out = null;
    for (let n = 0; n < 400 && !out; n++) {
      const pm = E.publicMini(m, p); assert.ok(Number.isFinite(A.needs(pm, p)) && A.needs(pm, p) > 0);
      const b = E.localBest(pm, p, r, {}, { level, until: null }), o = E.applyMove(m, p, b.move, r); assert.ok(o.ok, level + ' ' + JSON.stringify([b.move, o]));
      if (o.outcome !== 'continue') out = o; else if (!o.again) p = p === 'X' ? 'O' : 'X';
    }
    assert.ok(out, level + ' ended');
  }
});
test('Water Works: a player alone in the square brings it to an end', () => {
  let won = 0; const N = 12;
  for (let i = 0; i < N; i++) {
    const m = mini('solo' + i), r = E.makeRng('solo' + i); let out = null;
    for (let n = 0; n < 300 && !out; n++) { const b = E.localBest(E.publicMini(m, 'X'), 'X', r, {}, { level: 'hard', until: null }), o = E.applyMove(m, 'X', b.move, r); assert.ok(o.ok); if (o.outcome !== 'continue') out = o; }
    assert.ok(out, 'alone, it ended'); if (out.outcome === 'win' && (out.winner || 'X') === 'X') won++;
  }
  assert.ok(won >= 10, 'won alone ' + won + ' of ' + N);
});
