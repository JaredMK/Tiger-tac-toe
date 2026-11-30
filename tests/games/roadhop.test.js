'use strict';
// Road Hop: its rules and AI, test by test (npm test). The engine is the one the page and the server run.
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const R = require('../../src/games/roadhop/rules.js');
const A = require('../../src/games/roadhop/ai.js');
const M = require('../../src/games/roadhop/meta.js');
const { timeoutClose } = require('../../src/core/board.js');
const { onlineCheck } = require('../../src/core/verify.js');
const clone = v => JSON.parse(JSON.stringify(v));
const mini = (seed, tune) => { E.setTune('roadhop', tune || null); try { return E.newMini('roadhop', E.makeRng('rh-' + (seed || 1))); } finally { E.setTune('roadhop', null); } };
const go = (m, p, seed, level) => R.rhAi(m, p, E.makeRng('go-' + seed), R.rhHand(m, level || 'normal'));
const empty = m => { const c = clone(m); c.tune = Object.assign({}, c.tune); return c; };
// A road with no cars near: every lane's cars parked off the far end (for tests of the hops themselves).
const quiet = seed => { const m = mini(seed, { cars: 1, speed: 40 }); return m; };

test('roadhop: Admin only, skill, a race, real time, a 60 s turn, 1.39.0; its settings; a road each with the same squares for their own tokens and the other player\'s', () => {
  assert.deepEqual([M.release, M.category, M.minVersion, M.placeholder, M.superChaos, M.realTime, M.turnSecs, M.format], ['admin', 'skill', '1.39.0', false, false, true, 60, 'race']);
  assert.ok(E.TYPES.includes('roadhop') && E.TEST_TYPES.includes('roadhop') && E.TIMED_RUN_TYPES.includes('roadhop'));
  for (const k of ['target', 'speed', 'lanes', 'cars', 'ownTokens', 'oppTokens', 'maxSecs']) assert.ok(M.TUNE.some(f => f.k === k), k);
  assert.deepEqual([M.TUNE.find(f => f.k === 'target').def, M.TUNE.find(f => f.k === 'speed').def], [3, 100]);
  for (let s = 0; s < 60; s++) {
    const m = mini(s), cells = t => t.map(x => x[0] + ',' + x[1]).join(' ');
    assert.equal(m.lanes, 5); assert.deepEqual(m.bank, { X: 0, O: 0 }); assert.equal(m.tok.X.length, 5); assert.equal(cells(m.tok.X), cells(m.tok.O), 'the same squares on both roads');
    assert.deepEqual(m.tok.X.map(t => t[2]), ['X', 'X', 'O', 'O', 'O']); assert.deepEqual(m.tok.O.map(t => t[2]), ['O', 'O', 'X', 'X', 'X'], 'each road: its player\'s own two, the other player\'s three');
    assert.equal(new Set(m.tok.X.map(t => t[0] + ',' + t[1])).size, 5); for (const t of m.tok.X) assert.ok(t[0] >= 1 && t[0] <= 5 && t[1] >= 0 && t[1] < R.RH.cols && !(t[0] === 1 && t[1] === 3), 'in a lane, never straight ahead of the start');
    assert.ok(R.rhOpen(m.lanes, m.tok.X, 'X') && R.rhOpen(m.lanes, m.tok.O, 'O'), 'every own token can be reached, and the far kerb');
  }
  assert.equal(R.rhOpen(5, [[3, 0, 'X'], [3, 1, 'O'], [2, 0, 'O'], [4, 0, 'O']], 'X'), false, 'a token walled in by the other player\'s is no road to deal');
});
test('roadhop: the same inputs give the same attempt (the phone, the server, a replay), step for step; the lanes are the square\'s, the cars\' places the attempt\'s', () => {
  for (let s = 0; s < 12; s++) {
    const m = mini(100 + s), r = go(m, 'X', s), log = R.rhUnlog(r.move.log, r.move.steps);
    assert.ok(log, 'the inputs read back');
    const a = R.rhReplay(m, 'X', log, r.move.steps), b = R.rhReplay(clone(m), 'X', log, r.move.steps);
    assert.deepEqual([a.n, a.x, a.y, a.carry, a.end], [r.sim.n, r.sim.x, r.sim.y, r.sim.carry, r.sim.end]); assert.deepEqual([b.n, b.x, b.y, b.end], [a.n, a.x, a.y, a.end]);
    assert.equal(R.rhCheck(m, 'X', r.move).why, null);
  }
  const m = mini(3); assert.deepEqual(R.rhLanes(m), R.rhLanes(clone(m))); assert.equal(R.rhLanes(m).length, 5); assert.ok(R.rhLanes(m).every((l, i, a) => !i || l.dir === -a[i - 1].dir), 'the lanes run in turn one way and the other');
  assert.notEqual(R.rhPhase(m, 'X', 0), R.rhPhase(m, 'X', 1)); assert.notEqual(R.rhPhase(m, 'X', 0), R.rhPhase(m, 'O', 0));
});
test('roadhop: a hop is one square, then a pause; the edges stop it; one of your own tokens is picked up; the far kerb banks what you carry and new tokens are laid', () => {
  const m = quiet(5); m.tok.X = [[1, 3, 'X'], [2, 3, 'X']]; m.tok.O = [];
  const sim = R.rhStart(m, 'X'); for (const l of sim.lanes) for (const c of l.cars) { c.x0 = 0; c.len = 1; } sim.lanes.forEach(l => { l.v = 0; }); sim.phase = 9000;   // (the cars out of the way)
  R.rhStep(sim, 3); assert.deepEqual([sim.x, sim.y, sim.last], [2, 0, 'hop']);
  R.rhStep(sim, 0); assert.deepEqual([sim.x, sim.y], [2, 0], 'not before the pause is up'); for (let k = 0; k < R.RH.hop; k++) R.rhStep(sim, null); assert.deepEqual([sim.x, sim.y], [2, 1]);
  const s2 = R.rhStart(m, 'X'); s2.lanes = sim.lanes; s2.phase = 9000; R.rhStep(s2, 2); assert.deepEqual([s2.x, s2.y, s2.last], [3, 0, 'edge'], 'never off the near kerb');
  const s3 = R.rhStart(m, 'X'); s3.lanes = sim.lanes; s3.phase = 9000;
  const hop = d => { R.rhStep(s3, d); for (let k = 0; k < R.RH.hop && !s3.end; k++) R.rhStep(s3, null); };
  hop(0); assert.equal(s3.carry, 1); hop(0); assert.equal(s3.carry, 2); hop(0); hop(0); hop(0); hop(0);
  assert.equal(s3.end, 'home'); assert.equal(s3.carry, 2);
  const r = go(mini(8), 'X', 1, 'hard'); void r;
  let banked = null;
  for (let s = 0; s < 60 && !banked; s++) { const g = mini(200 + s), a = go(g, 'X', s, 'hard'); if (a.move.end === 'home' && a.move.got > 0) banked = { g, a, before: clone(g) }; }
  assert.ok(banked, 'the computer banks a token within a few squares');
  const res = E.applyMove(banked.g, 'X', banked.a.move, E.makeRng('a'));
  assert.deepEqual([res.ok, res.outcome, res.note], [true, 'continue', 'bank']); assert.equal(banked.g.bank.X, banked.a.move.got); assert.deepEqual(banked.g.bank.O, 0); assert.deepEqual(banked.g.tok.O, banked.before.tok.O, 'the other road untouched');
  assert.equal(banked.g.tok.X.filter(t => t[2] === 'X').length, 2, 'as many of the player\'s own laid again'); assert.ok(R.rhOpen(5, banked.g.tok.X, 'X')); assert.equal(banked.g.n.X, 1);
  assert.deepEqual(R.rhBefore(banked.g, banked.g.last).tok.X.map(t => t.join()).sort(), banked.before.tok.X.map(t => t.join()).sort(), 'the road as it was, for the replay');
  assert.equal(E.publicMini(banked.g).last.log, undefined, 'the inputs do not ride the square');
});
test('roadhop: a car ends the attempt and drops what was carried; so does the other player\'s token; the tokens lie where they were; time runs out', () => {
  let car = null, opp = null;
  for (let s = 0; s < 300 && !car; s++) { const g = mini(400 + s), a = go(g, 'X', s, 'easy'); if (a.move.end === 'car' && a.move.got > 0) car = { g, a, before: clone(g) }; }
  assert.ok(car, 'a careless hand is hit while carrying');
  const res = E.applyMove(car.g, 'X', car.a.move, E.makeRng('a'));
  assert.deepEqual([res.ok, res.outcome, res.note], [true, 'continue', 'car']); assert.equal(car.g.bank.X, 0); assert.deepEqual(car.g.tok, car.before.tok, 'dropped: the tokens are where they were'); assert.equal(car.g.last.got, car.a.move.got); assert.equal(car.g.last.banked, 0);
  const m = quiet(6); m.tok.X = [[1, 3, 'O']];
  const pairs = [[0, 0]], sim = R.rhReplay(m, 'X', pairs, 5); assert.equal(sim.end, 'opp'); opp = { log: R.rhLog(pairs), steps: sim.n, end: 'opp', got: 0 };
  const r2 = E.applyMove(m, 'X', opp, E.makeRng('b')); assert.deepEqual([r2.ok, r2.note], [true, 'opp']);
  const t = mini(7, { maxSecs: 6 }), still = R.rhReplay(t, 'X', [], 9999); assert.equal(still.end, 'time'); assert.equal(still.n, 360);
  assert.equal(E.applyMove(t, 'X', { log: '', steps: 360, end: 'time', got: 0 }, E.makeRng('c')).ok, true);
  const left = mini(9), stop = E.applyMove(left, 'X', { log: '', steps: 30, end: 'stop', got: 0 }, E.makeRng('d')); assert.deepEqual([stop.ok, stop.note], [true, 'stop'], 'left part way: nothing banked');
  assert.equal(timeoutClose(mini(9), 'X'), null);
});
test('roadhop: an attempt that is not as said is refused; online it is held to its inputs and to the time the turn has lasted', () => {
  const m = mini(21), r = go(m, 'X', 21), mv = r.move;
  assert.equal(E.applyMove(clone(m), 'X', Object.assign({}, mv, { got: mv.got + 1 }), E.makeRng('x')).reason, 'replay');
  assert.equal(E.applyMove(clone(m), 'X', Object.assign({}, mv, { end: mv.end === 'home' ? 'car' : 'home' }), E.makeRng('x')).reason, 'replay');
  assert.equal(E.applyMove(clone(m), 'X', Object.assign({}, mv, { steps: mv.steps + 3 }), E.makeRng('x')).reason, 'replay');
  for (const bad of [null, 'go', 5, {}, Object.assign({}, mv, { log: 'zz' }), Object.assign({}, mv, { end: 'won' }), Object.assign({}, mv, { steps: 99999 }), Object.assign({}, mv, { steps: 0 })]) assert.equal(E.applyMove(clone(m), 'X', bad, E.makeRng('x')).ok, false, JSON.stringify(bad));
  assert.equal(E.applyMove(clone(m), 'X', mv, E.makeRng('x')).ok, true);
  const ms = E.timedRunMs(m, 'X', mv); assert.equal(ms, Math.round(mv.steps * 1000 / R.RH.hz));
  assert.equal(onlineCheck(m, 'X', mv, ms + 2000, 0), null); assert.deepEqual(onlineCheck(m, 'X', { steps: mv.steps, end: mv.end, got: mv.got }, ms + 2000, 0), { why: 'log' }); assert.deepEqual(onlineCheck(m, 'X', 'auto', 1000, 0), { why: 'auto' });
  const long = Object.assign({}, mv, { steps: 600 }); assert.deepEqual(onlineCheck(m, 'X', long, 1000, 0), { why: 'fast' }, 'longer than the turn has lasted');
});
test('roadhop: first to bank the target wins; the computer\'s attempt is taken from the public square at every level; Hard gets across more often than Easy', () => {
  const m = mini(31); m.bank.X = 2; let won = null;
  for (let s = 0; s < 80 && !won; s++) { const c = clone(m), a = go(c, 'X', 600 + s, 'hard'), res = E.applyMove(c, 'X', a.move, E.makeRng('w')); if (res.outcome === 'win') won = { c, res }; }
  assert.ok(won); assert.equal(won.res.note, 'won'); assert.equal(won.c.bank.X, 3);
  const home = { easy: 0, hard: 0 };
  for (let s = 0; s < 120; s++) for (const level of ['easy', 'hard']) { const g = mini(700 + s), b = A.best(E.publicMini(g, 'X'), 'X', E.makeRng('b' + s), {}, { level }); assert.equal(E.applyMove(g, 'X', b.move, E.makeRng('c')).ok, true); home[level] += b.move.end === 'home' ? 1 : 0; }
  assert.ok(home.hard > home.easy, JSON.stringify(home));
  assert.ok(A.needs(E.publicMini(m), 'X') < A.needs(E.publicMini(mini(31)), 'X'));
  assert.equal(E.applyMove(mini(41), 'X', E.randomLegalMove(mini(41), 'X', E.makeRng('r')), E.makeRng('r2')).ok, true);
});
