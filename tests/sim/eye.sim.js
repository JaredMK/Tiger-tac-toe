'use strict';
// Simulations: the ten judge-by-eye games (slow, never part of npm test: `npm run sim -- eye`). They share their scoring
// (games/shared/eye.js: 5, 3 and 1 points, first to 10, equal turns), so they come out alike. Croc Bite also scores 10
// exactly right and 7 within 1 degree (25 December 2026, Jared): 2.7 turns each (median 3; 3.1 before), first mover 49%, levels 69-70%. Leftover Pizza scores the same 10 and 7 (26 December 2026, Jared) and plays to 12, not 10: at 10 it ran 2.5 turns each (median 2); at 12, 3.1 turns each (median 3), first mover 50%, levels 67-70%. The computer's error is a
// stand-in for a person's eye, my estimate and not measured: real play decides each game's bands.
// 500 squares each, Normal v Normal: 3.1 to 3.4 turns each (median 3), first mover 46-54%. The levels: 70-75%.
const test = require('node:test');
const assert = require('node:assert/strict');
const { duel, line } = require('./duel.js');
const { pairing } = require('./levels.js');
for (const t of ['safetynet', 'crocbite', 'fullhouse', 'tippytray', 'rampup', 'lumberjack', 'leftover', 'patiojob', 'marchband', 'birdsong']) {
  test(`${t}: 500 squares at Normal, and the levels against each other`, async () => {
    const r = duel(t, 'normal', 'normal', 500); console.log(line(t, r));
    assert.equal(r.open, 0); assert.ok(r.first >= 0.43 && r.first <= 0.6, `first mover ${r.first}`); assert.ok(r.eachMed >= 3 && r.eachMed <= 6, `median turns ${r.eachMed}`);
    for (const [a, b] of [['hard', 'normal'], ['normal', 'easy']]) { const l = await pairing(t, a, b, 1500, null, {}); console.log(`    ${a} v ${b}: ${(100 * l.hiRate).toFixed(1)}%`); assert.ok(l.hiRate > 0.62 && l.hiRate < 0.8, `${a} v ${b} ${l.hiRate}`); }
  });
}
