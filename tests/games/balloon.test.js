'use strict';
// Balloon Launch (December 2026): its rules and computer (npm test).
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const R = require('../../src/games/balloon/rules.js');
const A = require('../../src/games/balloon/ai.js');
const M = require('../../src/games/balloon/meta.js');

const at = v => () => v;                                          // an rng that always says v (0.999: never a burst; 0: a burst wherever one can be)
const fresh = seed => E.newMini('balloon', E.makeRng(seed || 'a'));

test('balloon: Admin only, luck, its settings; no gambling words', () => {
  assert.deepEqual([M.release, M.category, M.minVersion, M.placeholder], ['admin', 'luck', '1.66.0', false]);
  const c = R.balloonCfg(fresh());
  assert.deepEqual([c.target, c.safe, c.pop0, c.step, c.cap, c.max, c.every], [20, 1, 8, 8, 90, 10, 2]);
  const words = JSON.stringify([M.info, M.explainer, M.lineupBlurb, M.TUNE.map(t => t.label)]).toLowerCase();
  for (const w of ['bet', 'wager', 'gambl', 'jackpot', 'casino']) assert.ok(!words.includes(w), w);
});

test('balloon: the more air, the higher it gets: points rise with every pump, and each pump is worth at least the last', () => {
  const c = R.balloonCfg(fresh());
  let was = 0, step = 0;
  for (let n = 1; n <= c.max; n++) { const p = R.balloonPts(c, n); assert.ok(p - was >= step && p > was, `pump ${n}`); step = p - was; was = p; }
  assert.equal(R.balloonTop(c), R.balloonPts(c, c.max));
  assert.equal(R.balloonPop(c, 1), 0, 'the first pump is safe');
  for (let n = 2; n <= c.max; n++) assert.ok(R.balloonPop(c, n) > R.balloonPop(c, n - 1) && R.balloonPop(c, n) <= c.cap, `risk at pump ${n}`);
});

test('balloon: a pump holds the turn; letting go banks the height; a burst loses the air and ends the turn', () => {
  const m = fresh('b');
  assert.equal(E.applyMove(m, 'X', 'go', at(0.999)).ok, false, 'nothing to let go');
  let r = E.applyMove(m, 'X', 'pump', at(0));
  assert.ok(r.ok && r.again && r.note === 'pump', 'the first pump never bursts');
  assert.equal(E.applyMove(m, 'O', 'pump', at(0.999)).ok, false, 'the other player waits while a balloon is on the pump');
  r = E.applyMove(m, 'X', 'pump', at(0.999)); assert.ok(r.again);
  r = E.applyMove(m, 'X', 'pump', at(0.999)); assert.equal(m.turn.n, 3);
  const c = R.balloonCfg(m);
  r = E.applyMove(m, 'X', 'go', at(0));
  assert.ok(r.ok && !r.again && r.note === 'go'); assert.equal(m.bank.X, R.balloonPts(c, 3)); assert.equal(m.turn, null);
  assert.deepEqual([m.last.kind, m.last.n, m.last.pts], ['go', 3, R.balloonPts(c, 3)]);
  E.applyMove(m, 'O', 'pump', at(0.999));
  r = E.applyMove(m, 'O', 'pump', at(0));
  assert.ok(r.ok && !r.again && r.note === 'pop'); assert.equal(m.bank.O, 0); assert.equal(m.turn, null); assert.equal(m.last.kind, 'pop');
  assert.notEqual(m.last.k, undefined);
});

test('balloon: a full balloon can only be let go; enough to win can only be let go; the target takes the square', () => {
  const m = fresh('c'); m.tune = Object.assign({}, m.tune, { target: 30 }); const c = R.balloonCfg(m); assert.equal(c.target, 30);
  for (let i = 0; i < c.max; i++) assert.ok(E.applyMove(m, 'X', 'pump', at(0.999)).ok, `pump ${i + 1}`);
  assert.equal(E.applyMove(m, 'X', 'pump', at(0.999)).ok, false, 'full');
  const r = E.applyMove(m, 'X', 'go', at(0.5));
  assert.ok(r.ok && r.outcome === 'win', 'a full balloon is worth 30');
  const m2 = fresh('d'); m2.bank.O = c.target - 2;
  E.applyMove(m2, 'O', 'pump', at(0.999)); E.applyMove(m2, 'O', 'pump', at(0.999));
  assert.equal(E.applyMove(m2, 'O', 'pump', at(0.999)).ok, false, 'enough already');
  assert.equal(E.applyMove(m2, 'O', 'go', at(0.5)).outcome, 'win');
});

test('balloon: out of time with air held, the balloon is let go; with none, nothing is played', () => {
  const m = fresh('e');
  assert.equal(R.timeoutClose(m, 'X') || null, null);
  E.applyMove(m, 'X', 'pump', at(0.999));
  assert.equal(R.timeoutClose(m, 'X'), 'go');
});

test('balloon: one player alone always wins the square in the end (the other never plays there)', () => {
  for (let s = 0; s < 40; s++) {
    const m = fresh('solo' + s), rng = E.makeRng('r' + s); let won = false;
    for (let i = 0; i < 2000 && !won; i++) { const pm = E.publicMini(m, 'X'), mvx = A.best(pm, 'X', rng, null, { level: 'normal' }).move, r = E.applyMove(m, 'X', mvx, rng); assert.ok(r.ok, String(mvx)); won = r.outcome === 'win'; }
    assert.ok(won, 'square ' + s);
  }
});

test('balloon: the flash carries the move alone, and its time covers the flight or the burst', () => {
  const m = fresh('f'); E.applyMove(m, 'X', 'pump', at(0.999));
  E.applyMove(m, 'X', 'pump', at(0.999)); const f = { note: 'pump' }; R.moveFlash('pump', 'X', null, null, m, f);
  assert.deepEqual([f.bl.kind, f.bl.n], ['pump', 2]); assert.equal(R.flashMs(f), R.BAL.pump);
  E.applyMove(m, 'X', 'go', at(0.5)); const f2 = { note: 'go' }; R.moveFlash('go', 'X', null, null, m, f2);
  assert.equal(f2.bl.kind, 'go'); assert.ok(R.flashMs(f2) >= R.BAL.off + R.balloonFly(f2.bl.pts) + R.BAL.hang + R.BAL.count);
  assert.ok(R.balloonFly(30) > R.balloonFly(2) && R.balloonFly(999) <= R.BAL.flyMax, 'a fuller balloon flies longer');
});

test('balloon: the computer by level: Easy lets go sooner than Normal; Hard never pumps a full balloon; all let go with enough', () => {
  const m = fresh('g'), c = R.balloonCfg(m), rng = E.makeRng('h');
  const moveAt = (n, level, bank) => { const q = JSON.parse(JSON.stringify(m)); q.turn = n ? { by: 'X', n } : null; if (bank) q.bank = bank; return A.best(E.publicMini(q, 'X'), 'X', rng, null, { level }).move; };
  for (const lv of ['easy', 'normal', 'hard']) { assert.equal(moveAt(0, lv), 'pump', lv + ' starts'); assert.equal(moveAt(c.max, lv), 'go', lv + ' full'); assert.equal(moveAt(4, lv, { X: c.target - 2, O: 0 }), 'go', lv + ' enough'); }
  assert.equal(moveAt(c.aiGoEasy, 'easy'), 'go'); assert.equal(moveAt(c.aiGoEasy, 'normal'), 'pump'); assert.equal(moveAt(c.aiGo, 'normal'), 'go');
  assert.ok(A.needs(E.publicMini(m, 'X'), 'X') > 1);
});
