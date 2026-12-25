'use strict';
// Thin Ice: its rules, its computer and its settings (tests/games: `node --test tests/games/thinice.test.js`).
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const R = require('../../src/games/thinice/rules.js');
const A = require('../../src/games/thinice/ai.js');
const M = require('../../src/games/thinice/meta.js');

const T = 'thinice';
const rng = () => E.makeRng('thinice');
const clone = v => JSON.parse(JSON.stringify(v));
const mini = seed => E.newMini(T, E.makeRng('thinice:' + (seed || 0)));
const pick = r => a => a[Math.floor(r() * a.length)];

test('Thin Ice: admin only, its kind and its version', () => {
  assert.deepEqual([M.release, M.category, M.format, M.placeholder, M.superChaos], ['admin', 'brain', 'shared', false, false]);
  assert.equal(M.minVersion, '1.66.0'); assert.ok(E.cmpVersion(M.minVersion, E.CLIENT_VERSION) <= 0);
  assert.ok(M.lineupBlurb.length <= 120 && M.luckSkill >= 1 && M.luckSkill <= 5); assert.ok(M.explainer.play && M.explainer.win);
  assert.ok(!/\b(bet|wager|chip|jackpot|gambl|casino|slot)/i.test(JSON.stringify([M.info, M.explainer, M.lineupBlurb])));
});
test('Thin Ice: the deal is the same from the same square, and nothing is hidden', () => {
  assert.deepEqual(mini('a'), mini('a')); const m = mini('a');
  assert.equal(E.secretOf(m), null); assert.deepEqual(clone(E.publicMini(m)), clone(E.publicMini(m, 'O')));
});
test('Thin Ice: a bad move is refused and changes nothing', () => {
  const m = mini(), was = clone(m);
  for (const bad of ['x', 3, null, { s: 0 }, { s: -1, b: 2 }, { s: 0, b: 0, z: 1 }]) { const r = E.applyMove(m, 'X', bad, rng()); assert.equal(r.ok, false, JSON.stringify(bad)); assert.ok(r.reason); }
  assert.deepEqual(m, was);
});
test('Thin Ice: a move is a step to a tile beside the penguin and a tile smashed, never one a penguin stands on', () => {
  const m = mini(), from = m.at.X, steps = R.iceSteps(m, 'X'); assert.ok(steps.length > 0);
  for (const s of steps) { assert.equal(m.tiles[s], '1'); assert.notEqual(s, m.at.O); }
  const s = steps[0], br = R.iceBreaks(m, 'X', s); assert.ok(br.length > 0); assert.ok(!br.includes(s) && !br.includes(m.at.O));
  assert.equal(E.applyMove(clone(m), 'X', { s, b: s }, rng()).ok, false); assert.equal(E.applyMove(clone(m), 'X', { s, b: m.at.O }, rng()).ok, false);
  const far = m.tiles.split('').findIndex((t, i) => t === '1' && !steps.includes(i) && i !== from && i !== m.at.O); if (far >= 0) assert.equal(E.applyMove(clone(m), 'X', { s: far, b: br[0] }, rng()).ok, false);
  const r = E.applyMove(m, 'X', { s, b: br[0] }, rng()); assert.ok(r.ok); assert.equal(m.at.X, s); assert.equal(m.tiles[br[0]], '0'); assert.equal(m.last.from, from);
});
test('Thin Ice: the deal is the same for both (holes in mirrored pairs, the penguins opposite)', () => {
  for (let i = 0; i < 40; i++) { const m = mini('d' + i), n = m.n, N = n * n; for (let k = 0; k < N; k++) assert.equal(m.tiles[k], m.tiles[N - 1 - k]); assert.equal(m.at.X, N - 1 - m.at.O); assert.ok(R.iceSteps(m, 'X').length >= 2); }
});
test('Thin Ice: a penguin with no step loses: trapping the other wins, boxing yourself in hands it over', () => {
  const m = mini(); m.n = 4; m.king = true; m.melt = false; m.tiles = '1100' + '1100' + '0000' + '0011'; m.at = { X: 15, O: 0 };
  // O at 0 can step to 1, 4, 5. X smashes none of those here, so set up one step from a trap instead.
  m.tiles = '1100' + '0000' + '0000' + '0111'; m.at = { X: 14, O: 0 };
  const win = E.applyMove(clone(m), 'X', { s: 15, b: 1 }, rng()); assert.equal(win.outcome, 'win'); assert.equal(win.note, 'trapped'); assert.equal(win.winner || 'X', 'X');
  const q = clone(m); q.tiles = '1110' + '0000' + '0000' + '0110'; q.at = { X: 13, O: 0 }; q.melt = true;   // (the tile it leaves sinks: nowhere to go next)
  const self = E.applyMove(q, 'X', { s: 14, b: 2 }, rng()); assert.equal(self.outcome, 'win'); assert.equal(self.winner, 'O'); assert.equal(self.note, 'self');
});
test('Thin Ice: random squares always end, every move with its flash and its time', () => {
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
test('Thin Ice: every level plays whole squares to an end with moves the rules take', () => {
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
test('Thin Ice: a player alone in the square brings it to an end', () => {
  let won = 0; const N = 12;
  for (let i = 0; i < N; i++) {
    const m = mini('solo' + i), r = E.makeRng('solo' + i); let out = null;
    for (let n = 0; n < 300 && !out; n++) { const b = E.localBest(E.publicMini(m, 'X'), 'X', r, {}, { level: 'hard', until: null }), o = E.applyMove(m, 'X', b.move, r); assert.ok(o.ok); if (o.outcome !== 'continue') out = o; }
    assert.ok(out, 'alone, it ended'); if (out.outcome === 'win' && (out.winner || 'X') === 'X') won++;
  }
  assert.ok(won >= 10, 'won alone ' + won + ' of ' + N);
});
