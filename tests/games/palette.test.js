'use strict';
// Palette Duel (December 2026): its rules and computer (npm test).
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const R = require('../../src/games/palette/rules.js');
const P = require('../../src/games/paintmix/rules.js');
const M = require('../../src/games/palette/meta.js');

const deal = s => E.newMini('palette', E.makeRng(s));
const at = (mini, ok) => P.paintAll(6).find(m => ok(P.paintMatch(P.paintMix(m), mini.t)) && !R.palTried(mini, P.paintMix(m)));

test('palette: Admin only, one shared color; never dealt on the placeholder board', () => {
  assert.equal(M.release, 'admin'); assert.equal(M.format, 'shared'); assert.equal(M.placeholder, false);
  assert.ok(M.lineupBlurb.length <= 120);
});
test('palette: every target can be made in the bowl, at every difficulty; clearly a color; no mix of 3 squirts or fewer makes it', () => {
  for (let hard = 4; hard <= 8; hard++) {
    const all = R.palTargets(hard), small = P.paintAll(3).map(P.paintMix); assert.ok(all.length >= 20, `${hard}: ${all.length} colors`);
    for (const m of all) { const c = P.paintMix(m), n = P.paintSum(m); assert.ok(n >= 4 && n <= hard); assert.ok(!small.some(s => P.paintMatch(s, c) === 100)); }
  }
  for (const [squirts, hard] of [[4, 8], [6, 6], [8, 8]]) {
    E.setTune('palette', { squirts, hard });
    try { for (let g = 0; g < 80; g++) { const m = deal(`t${squirts}${g}`); assert.ok(P.paintAll(squirts).some(x => P.paintMatch(P.paintMix(x), m.t) === 100), 'can be made'); } } finally { E.setTune('palette', null); }
  }
});
test('palette: a guess is on show to both with its recipe and its match; the first 100% wins, whoever makes it; one player alone gets there', () => {
  const m = deal('a'), g1 = at(m, v => v >= 60 && v < 90), r1 = E.applyMove(m, 'X', g1, E.makeRng('x'));
  assert.ok(r1.ok); assert.equal(r1.outcome, 'continue');
  const pub = E.publicMini(m, 'O');
  assert.deepEqual(pub.g, [{ by: 'X', m: R.palCode(g1), pct: P.paintMatch(P.paintMix(g1), m.t) }]);
  assert.deepEqual(R.palRecipe(pub.g[0].m), Object.assign({ r: 0, y: 0, b: 0, k: 0, w: 0 }, g1));
  const near = at(m, v => v >= 95 && v < 100); assert.equal(E.applyMove(m, 'O', near, E.makeRng('x')).outcome, 'continue', '99% is not enough');
  assert.equal(R.palBest(m).by, 'O'); assert.equal(R.palBest(m, 'X').by, 'X');
  const w = E.applyMove(m, 'O', at(m, v => v === 100), E.makeRng('x')); assert.equal(w.outcome, 'win'); assert.equal(m.last.pct, 100);
  const solo = deal('b'), rng = E.makeRng('solo'); let won = false;
  for (let k = 0; k < 400 && !won; k++) { const r = E.applyMove(solo, 'O', E.localBest(E.publicMini(solo), 'O', rng, {}, { level: 'normal', until: null }).move, rng); assert.ok(r.ok, r.reason); won = r.outcome === 'win'; }
  assert.ok(won, 'O alone wins');
});
test('palette: a color already guessed is refused whoever made it and whatever makes it; so is anything not a recipe', () => {
  const m = deal('c'); E.setTune('palette', { need: 100 });
  try {
    assert.ok(E.applyMove(m, 'X', { r: 1, y: 1 }, E.makeRng('x')).ok);
    for (const same of [{ r: 1, y: 1 }, { r: 2, y: 2 }]) assert.equal(E.applyMove(m, 'O', same, E.makeRng('x')).reason, 'tried');
    for (const bad of [null, {}, 'auto', { r: 0 }, { r: -1, y: 2 }, { r: 1.5 }, { r: 7 }, { z: 1 }, [1]]) assert.equal(E.applyMove(m, 'O', bad, E.makeRng('x')).ok, false, JSON.stringify(bad));
    assert.equal(m.g.length, 1);
  } finally { E.setTune('palette', null); }
});
test('palette: nothing by chance at a move (the same under any rng, so a guess shows at once online); the record without its empty list plays on', () => {
  const a = deal('d'), b = JSON.parse(JSON.stringify(a)); delete b.g;   // (an empty list does not survive the database)
  const g = at(a, v => v < 80);
  E.applyMove(a, 'X', g, E.makeRng('1')); E.applyMove(b, 'X', g, E.makeRng('2')); assert.deepEqual(E.publicMini(a), E.publicMini(b));
  const flash = {}; R.moveFlash(g, 'X', null, null, a, flash); assert.equal(flash.pal.pct, a.g[0].pct); assert.ok(R.flashMs(flash) > P.paintTimes(flash.pal).say);
});
test('palette: the computer learns from the other side\'s guess: next to a 95% guess it changes a squirt or two; Hard is nearer than Easy', () => {
  const m = deal('e'), near = at(m, v => v >= 94 && v < 100); E.applyMove(m, 'X', near, E.makeRng('x'));
  const avg = { easy: 0, normal: 0, hard: 0 };
  for (const level of Object.keys(avg)) for (let k = 0; k < 120; k++) {
    const mv = E.localBest(E.publicMini(m), 'O', E.makeRng(level + k), {}, { level, until: null }).move;
    assert.ok(P.PM_KEYS.reduce((s, q) => s + Math.abs((mv[q] || 0) - (near[q] || 0)), 0) <= 2); avg[level] += P.paintMatch(P.paintMix(mv), m.t) / 120;
  }
  assert.ok(avg.easy < avg.normal && avg.normal < avg.hard, JSON.stringify(avg));
});
