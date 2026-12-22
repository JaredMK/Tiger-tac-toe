'use strict';
// Beam Down: its rules and AI, test by test (npm test). The engine is the one the page and the server run.
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const R = require('../../src/games/beams/rules.js');
const A = require('../../src/games/beams/ai.js');
const T = require('../../src/games/shared/troops.js');
const M = require('../../src/games/beams/meta.js');
const deal = (seed, tune) => { E.setTune('beams', tune || null); try { return E.newMini('beams', E.makeRng(seed)); } finally { E.setTune('beams', null); } };
const widths = (tune, n) => { const c = Object.assign({ wheel: 5, grow: 'round' }, tune); return Array.from({ length: n }, (_, k) => R.beamWheel(c, k)); };

test('beams: the wheel: only a 1 to start, a number more every round up to 5, or every spin if the admin says so', () => {
  assert.deepEqual(widths({}, 12), [1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 5, 5]);
  assert.deepEqual(widths({ grow: 'turn' }, 7), [1, 2, 3, 4, 5, 5, 5]);
  assert.deepEqual(widths({ wheel: 3 }, 8), [1, 1, 2, 2, 3, 3, 3, 3]);
  assert.equal(M.TUNE.find(t => t.k === 'grow').def, 'round'); assert.equal(M.explainVars({ grow: 'turn' }).growText, 'every spin');
});
test('beams: every number on the wheel is as likely as the next, and the spin is the move\'s rng alone', () => {
  const rng = E.makeRng('even'), n = [0, 0, 0, 0, 0], base = deal('even', { grow: 'turn' });
  for (let i = 0; i < 4; i++) R.apply(base, i % 2 ? 'O' : 'X', R.beamMoves(base)[0], rng);
  const at = R.beamMoves(base)[0];
  for (let i = 0; i < 10000; i++) { const m = JSON.parse(JSON.stringify(base)); R.apply(m, 'X', at, rng); n[m.num[at] - 1]++; assert.equal(m.last.w, 5); }
  assert.ok(n.every(v => Math.abs(v - 2000) < 200), n.join(' '));
  const a = JSON.parse(JSON.stringify(base)), b = JSON.parse(JSON.stringify(base)); R.apply(a, 'X', at, E.makeRng('s')); R.apply(b, 'X', at, E.makeRng('s')); assert.deepEqual(a, b);
});
test('beams: every field: pads to spare, each inside one to three rings and clear of their edges, apart', () => {
  for (const planets of [5, 7]) for (const total of [10, 12, 14, 16]) for (let s = 0; s < 12; s++) {
    const m = deal(`f${s}`, { planets, total }), at = `${planets}/${total}/${s}`;
    assert.equal(m.o.length, planets, at); assert.equal(m.total, total, at); assert.ok(m.c.length >= total && m.c.length <= total + 4, `${at}: ${m.c.length} pads`);
    m.c.forEach((c, i) => {
      const inside = m.o.map(([x, y, r], g) => (Math.hypot(x - c.x, y - c.y) < r ? g : -1)).filter(g => g >= 0);
      assert.deepEqual(c.r, inside, at); assert.ok(inside.length >= 1 && inside.length <= 3, at);
      for (let j = 0; j < i; j++) assert.ok(Math.hypot(c.x - m.c[j].x, c.y - m.c[j].y) >= 11.8, at);
    });
  }
});
test('beams: a square ends by its last spin; a locked ring is never lost; a taken pad and nonsense are refused', () => {
  for (let s = 0; s < 60; s++) {
    const rng = E.makeRng(`end${s}`), m = deal(`end${s}`, { total: [10, 12, 14, 16][s % 4], grow: s % 2 ? 'turn' : 'round' }), held = {}; let p = 'X', r, k = 0;
    do {
      r = R.apply(m, p, R.randomMove(m, p, rng), rng); k++;
      m.last.now.forEach((a, g) => { const lead = a[0] > a[1] ? 'X' : 'O'; if (held[g]) { assert.ok(a[2]); assert.equal(lead, held[g]); } else if (a[2]) held[g] = lead; });
      p = rng() < 0.5 ? 'X' : 'O';
    } while (r.outcome === 'continue');
    assert.ok(k <= m.total);
    if (r.note === 'locked') assert.ok(Object.values(held).filter(v => v === (r.winner || m.last.by)).length >= T.troopNeed(m.o.length));
  }
  const m = deal('bad'), rng = E.makeRng('bad'); R.apply(m, 'X', 0, rng); assert.equal(R.apply(m, 'O', 0, rng).reason, 'taken');
  for (const bad of [-1, 99, 0.5, null, '1']) assert.equal(R.apply(m, 'O', bad, rng).reason, 'bad');
});
test('beams: every level plays legal games to the end; a timeout plays nothing; the flash covers the spin and the landing', () => {
  for (const level of ['easy', 'normal', 'hard']) for (let s = 0; s < 4; s++) {
    const rng = E.makeRng(`${level}${s}`), m = deal(`p${s}`, { total: s % 2 ? 16 : 10 }); let p = 'X', r;
    do { r = E.applyMove(m, p, E.localBest(E.publicMini(m, p), p, rng, {}, { level, until: null }).move, rng); assert.ok(r.ok); p = p === 'X' ? 'O' : 'X'; } while (r.outcome === 'continue');
  }
  assert.equal(R.timeoutClose(deal('t'), 'X'), null);
  const g = deal('fl'); R.apply(g, 'X', 0, E.makeRng('fl')); const f = {}; R.moveFlash(0, 'X', null, null, g, f); const t = R.beamTimes(f.bm);
  assert.ok(t.stop < t.beam && t.beam < t.down && t.hit.every(h => h.t >= t.down && h.t < t.end) && R.flashMs(f) > t.end);
  const b = A.best(deal('first'), 'X', E.makeRng('b'), {}, { level: 'normal' }).move; assert.equal(deal('first').c[b].r.length, 3, 'the first pad is one inside three rings');
});
