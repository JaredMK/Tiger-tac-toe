'use strict';
// Coin Flip Race: its rules and AI, test by test (npm test). The engine is the one the page and the server run.
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const R = require('../../src/games/coinrace/rules.js');
const A = require('../../src/games/coinrace/ai.js');
const M = require('../../src/games/coinrace/meta.js');
const clone = v => JSON.parse(JSON.stringify(v));
const mini = (seed, tune) => { E.setTune('coinrace', tune || null); try { return E.newMini('coinrace', E.makeRng('cr-' + (seed || 1))); } finally { E.setTune('coinrace', null); } };
const seq = list => { let i = 0; return () => list[i++ % list.length]; };   // an rng that hands out the given draws in turn
const HIT = 0.1, MISS = 0.9;

test('coinrace: Admin only, luck, a race, 1.44.0; 10 coins each, all wrong side up; its settings', () => {
  assert.deepEqual([M.release, M.category, M.minVersion, M.placeholder, M.superChaos, M.format, M.luckSkill], ['admin', 'luck', '1.44.0', false, false, 'race', 1]);
  assert.deepEqual(M.AI_LEVELS, { miss: false });
  assert.ok(E.cmpVersion(E.CLIENT_VERSION, '1.44.0') >= 0); assert.ok(E.TYPES.includes('coinrace') && E.TEST_TYPES.includes('coinrace')); assert.ok(!E.FIND_MATCH_HOLD.includes('coinrace'));
  assert.deepEqual(M.TUNE.map(f => [f.k, f.def]), [['coins', 10], ['chance', 50], ['even', 'off']]);
  const m = mini();
  assert.deepEqual([m.n, m.up.X, m.up.O, m.turns, m.final, m.last], [10, Array(10).fill(0), Array(10).fill(0), { X: 0, O: 0 }, null, null]);
  for (const n of [6, 8, 12]) { const k = mini(1, { coins: n }); assert.equal(k.n, n); assert.equal(k.up.X.length, n); assert.equal(k.up.O.length, n); }
  assert.ok(E.TYPES.includes('coins'), 'Coin Flip (coins) is another game and stays');
});
test('coinrace: a flip tosses every wrong coin of the mover\'s and no other; a coin that lands right stays right for good', () => {
  const m = mini(), draws = [HIT, MISS, HIT, HIT, MISS, MISS, HIT, MISS, MISS, HIT];
  const r = E.applyMove(m, 'X', 'flip', seq(draws));
  assert.deepEqual([r.ok, r.outcome, r.note, !!r.again], [true, 'continue', 'flip', false]);
  assert.deepEqual(m.up.X, [1, 0, 1, 1, 0, 0, 1, 0, 0, 1]); assert.deepEqual(m.up.O, Array(10).fill(0), 'the other player\'s coins are never touched');
  assert.deepEqual(m.last, { by: 'X', tossed: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], res: [1, 0, 1, 1, 0, 0, 1, 0, 0, 1], from: 0, to: 5, n: 10 }); assert.deepEqual(m.turns, { X: 1, O: 0 });
  const r2 = E.applyMove(m, 'X', 'flip', seq([MISS, HIT, MISS, MISS, MISS]));
  assert.equal(r2.outcome, 'continue'); assert.deepEqual(m.last.tossed, [1, 4, 5, 7, 8], 'only the wrong ones are tossed'); assert.deepEqual(m.last.res, [0, 1, 0, 0, 0]);
  assert.deepEqual(m.up.X, [1, 0, 1, 1, 1, 0, 1, 0, 0, 1]); assert.deepEqual([m.last.from, m.last.to], [5, 6]);
  for (let i = 0; i < 30; i++) { const before = m.up.X.slice(), rr = E.applyMove(m, 'X', 'flip', E.makeRng('k' + i)); if (rr.outcome !== 'continue') break; before.forEach((v, k) => { if (v) assert.equal(m.up.X[k], 1); }); }
});
test('coinrace: anything but the flip is refused and changes nothing', () => {
  const m = mini(), was = clone(m);
  for (const bad of ['spin', 0, 1, null, undefined, {}, [], 'FLIP', { flip: 1 }]) assert.deepEqual(E.applyMove(m, 'X', bad, E.makeRng('b')), { ok: false, reason: 'bad' }, String(bad));
  assert.deepEqual(m, was); assert.equal(R.timeoutClose(m, 'X'), null);
});
test('coinrace: every coin right side up takes the square (the plain rule: no answer, whoever gets there first)', () => {
  const m = mini(); m.up.X = [1, 1, 1, 1, 1, 1, 1, 1, 0, 0]; m.turns = { X: 3, O: 2 };
  const miss = clone(m), r0 = E.applyMove(miss, 'X', 'flip', seq([HIT, MISS]));
  assert.equal(r0.outcome, 'continue'); assert.deepEqual(miss.up.X.slice(8), [1, 0]);
  const r = E.applyMove(m, 'X', 'flip', seq([HIT, HIT]));
  assert.deepEqual([r.outcome, r.note, r.winner], ['win', 'won', undefined]); assert.equal(R.raceRight(m, 'X'), 10); assert.equal(m.final, null);
  const o = mini(); o.up.O = [1, 1, 1, 1, 1, 1, 1, 1, 1, 0]; o.turns = { X: 3, O: 2 };
  assert.deepEqual(E.applyMove(o, 'O', 'flip', seq([HIT])).outcome, 'win');
});
test('coinrace: the chance a coin lands right is the setting', () => {
  for (const chance of [20, 50, 80]) {
    const m = mini(1, { chance, coins: 12 }), rng = E.makeRng('ch' + chance); let hits = 0, n = 0;
    for (let i = 0; i < 400; i++) { const c = clone(m); E.applyMove(c, 'X', 'flip', rng); hits += c.last.to; n += 12; }
    assert.ok(Math.abs(hits / n - chance / 100) < 0.03, `${chance}%: ${(100 * hits / n).toFixed(1)}%`);
  }
  const lo = mini(1, { chance: 20 }); E.applyMove(lo, 'X', 'flip', seq([0.19, 0.21])); assert.deepEqual(lo.last.res, [1, 0, 1, 0, 1, 0, 1, 0, 1, 0]);
});
test('coinrace: equal turns (a setting): the one who finishes having flipped more often waits for one answering flip: all right too is a draw, else theirs; the second to flip wins outright', () => {
  const start = () => { const m = mini(1, { even: 'on' }); m.up.X = [1, 1, 1, 1, 1, 1, 1, 1, 1, 0]; m.up.O = [1, 1, 1, 1, 1, 1, 1, 1, 0, 0]; m.turns = { X: 2, O: 2 }; return m; };
  const m = start(), r = E.applyMove(m, 'X', 'flip', seq([HIT]));
  assert.deepEqual([r.outcome, r.note, !!r.again], ['continue', 'reached', false]); assert.deepEqual(m.final, { by: 'X' });
  const tie = clone(m), rt = E.applyMove(tie, 'O', 'flip', seq([HIT, HIT]));
  assert.deepEqual([rt.outcome, rt.note], ['draw', 'tie']);
  const held = clone(m), rh = E.applyMove(held, 'O', 'flip', seq([HIT, MISS]));
  assert.deepEqual([rh.outcome, rh.note, rh.winner], ['win', 'held', 'X']);
  const un = clone(m), ru = E.applyMove(un, 'X', 'flip', seq([HIT]));   // the answer was never made (O played elsewhere): X's next move here takes it
  assert.deepEqual([ru.outcome, ru.note, ru.winner], ['win', 'unanswered', undefined]);
  const s = start(); s.up.X[9] = 0; s.up.O = [1, 1, 1, 1, 1, 1, 1, 1, 1, 0]; s.turns = { X: 3, O: 2 };   // O has flipped less often: finishing now is no extra turn
  assert.deepEqual(E.applyMove(s, 'O', 'flip', seq([HIT])).outcome, 'win');
  const off = mini(); off.up.X = [1, 1, 1, 1, 1, 1, 1, 1, 1, 0]; off.turns = { X: 2, O: 2 };
  assert.deepEqual(E.applyMove(off, 'X', 'flip', seq([HIT])).outcome, 'win', 'off (the default): first there takes it');
  assert.ok(M.explainVars({ even: 'on' }).evenText.length > 10); assert.equal(M.explainVars({ even: 'off' }).evenText, '');
});
test('coinrace: a square always ends, with and without equal turns; a player with nothing to flip has no move', () => {
  for (const even of ['off', 'on']) for (let g = 0; g < 200; g++) {
    const m = mini(g, { even }), rng = E.makeRng(`end-${even}-${g}`); let p = 'X', done = false;
    for (let k = 0; k < 400 && !done; k++) { const r = E.applyMove(m, p, 'flip', rng); assert.ok(r.ok); if (r.outcome !== 'continue') { done = true; if (r.outcome === 'win') assert.equal(R.raceRight(m, r.winner || p), 10); else assert.equal(even, 'on'); } p = p === 'X' ? 'O' : 'X'; }
    assert.ok(done);
  }
  const m = mini(); m.up.X = Array(10).fill(1);
  assert.deepEqual(E.applyMove(m, 'X', 'flip', E.makeRng('n')), { ok: false, reason: 'none' });
});
test('coinrace: nothing is hidden (the public view is the square); the flash carries which coins were tossed and how each landed', () => {
  const m = mini(); E.applyMove(m, 'X', 'flip', E.makeRng('f'));
  assert.deepEqual(E.publicMini(m, 'O'), m); assert.deepEqual(E.publicMini(m, 'X'), m);
  const f = {}; R.moveFlash('flip', 'X', null, null, m, f);
  assert.deepEqual(f.cr, m.last); assert.notEqual(f.cr, m.last); assert.equal(f.cr.tossed.length, f.cr.res.length);
  assert.equal(R.raceMs(f.cr), R.CRT.len + 9 * R.CRT.gap); assert.equal(R.flashMs(f, 0, false), R.raceMs(f.cr) + R.CRT.hold); assert.equal(R.flashMs(f, 0, true), R.raceMs(f.cr) + R.CRT.hold + R.CRT.win);
  assert.equal(R.raceMs({ tossed: [4], res: [1] }), Math.round(R.CRT.len * R.CRT.solo), 'a single last coin: the long toss');
});
test('coinrace: the computer flips at every level; its needs are the expected flips left', () => {
  const m = mini(); E.applyMove(m, 'X', 'flip', E.makeRng('a'));
  for (const level of ['easy', 'normal', 'hard']) for (const p of ['X', 'O']) {
    const b = E.localBest(E.publicMini(m, p), p, E.makeRng('ai' + level), {}, { level, until: () => 5 });
    assert.equal(b.move, 'flip'); assert.ok(b.q >= 0 && b.q <= 1); assert.ok(E.applyMove(clone(m), p, b.move, E.makeRng('z')).ok);
  }
  assert.equal(R.raceNeeds(0, 0.5), 0); assert.equal(R.raceNeeds(1, 0.5), 2); assert.ok(Math.abs(R.raceNeeds(2, 0.5) - 8 / 3) < 1e-9); assert.ok(Math.abs(R.raceNeeds(10, 0.5) - 4.7256) < 0.001);
  assert.equal(R.raceNeeds(1, 0.25), 4); assert.ok(R.raceNeeds(10, 0.35) > R.raceNeeds(10, 0.5));
  assert.ok(Math.abs(A.needs(E.publicMini(mini(), 'X'), 'X') - 4.7256) < 0.001);
  const one = mini(); one.up.O = [1, 1, 1, 1, 1, 1, 1, 1, 1, 0];
  assert.equal(A.needs(one, 'O'), 2); assert.equal(A.best(one, 'O', E.makeRng('q')).q, 0.5); assert.equal(A.best(one, 'X', E.makeRng('q')).q, Math.pow(0.5, 10));
  const ans = mini(1, { even: 'on' }); ans.up.X = Array(10).fill(1); ans.final = { by: 'X' }; ans.up.O = [1, 1, 1, 1, 1, 1, 1, 1, 0, 0];
  assert.deepEqual(A.best(ans, 'O', E.makeRng('q')), { move: 'flip', q: 0, qLose: 0.75 }); assert.equal(A.needs(ans, 'X'), 1); assert.equal(A.best(ans, 'X', E.makeRng('q')).q, 1);
});
test('coinrace: the last coin: flipped until it lands, the square is won; the other player can still move, the winner has nothing to flip', () => {
  const m = mini(); m.up.X = [1, 1, 1, 1, 1, 1, 1, 1, 1, 0];
  let r; for (let i = 0; i < 60; i++) { r = E.applyMove(m, 'X', 'flip', E.makeRng('w' + i)); if (r.outcome === 'win') break; }
  assert.equal(r.outcome, 'win'); assert.equal(R.canMove(m, 'O'), true); assert.equal(R.canMove(m, 'X'), false);
  assert.equal(R.randomMove(m, 'O', E.makeRng('r'), a => a[0], []), 'flip');
});
