'use strict';
// Echo: its rules and AI, test by test (npm test). The engine is the one the page and the server run.
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
E.setPhysics(require('../physics.js'));   // Mini Golf, Pool and Bowling are dealt only with their physics

const lcg = seed => () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
const bank = n => ({ questions: Array.from({ length: n }, (_, i) => ({ id: 'q' + i, cat: i % 2 ? 'Science' : 'History', q: `Question ${i}?`, a: 'Right ' + i, wrong: ['Wrong a' + i, 'Wrong b' + i, 'Wrong c' + i] })) });
test.before(() => E.setTriviaBank(bank(40)));

/* ===================================== Echo ===================================== */
const bet = (m, p, n, rng) => E.applyMove(m, p, { bet: n }, rng || lcg(n + 3));
test('echo (the bet): a turn is the bet and then the attempt; a pattern made scores the bet, a slip scores nothing; first to the target, alone too', () => {
  const m = E.newMini('echo', lcg(2));
  assert.equal(m.v, 2); assert.deepEqual(m.pts, { X: 0, O: 0 }); assert.equal(m.bet, null);
  for (const bad of [{ bet: 3 }, { bet: 16 }, { bet: 4.5 }, { bet: '5' }, [0, 1, 2, 3], 'auto', 7, null]) assert.equal(E.applyMove(m, 'X', bad, lcg(1)).ok, false, `refused before a bet: ${JSON.stringify(bad)}`);
  assert.deepEqual(bet(m, 'X', 6), { ok: true, outcome: 'continue', note: 'bet', again: true });
  assert.equal(m.bet.by, 'X'); assert.equal(m.bet.n, 6); assert.equal(m.bet.seq.length, 6); assert.ok(m.bet.seq.every(k => k >= 0 && k < 4));
  assert.equal(E.applyMove(m, 'X', { bet: 5 }, lcg(1)).ok, false, 'no second bet');
  for (const bad of [[0, 1, 2, 3, 0, 1, 2], 'pass', [-1], [4]]) assert.equal(E.applyMove(m, 'X', bad).ok, false, `refused: ${JSON.stringify(bad)}`);
  const seq = m.bet.seq.slice();
  const r = E.applyMove(m, 'X', seq);
  assert.equal(r.ok, true); assert.equal(r.note, 'pass'); assert.ok(!r.again, 'the turn ends');
  assert.equal(m.pts.X, 6); assert.equal(m.bet, null); assert.deepEqual([m.last.len, m.last.pass, m.last.from, m.last.to], [6, true, 0, 6]);
  // a slip, a short attempt and a timeout score nothing
  bet(m, 'X', 15); const s2 = m.bet.seq.slice();
  assert.equal(E.applyMove(m, 'X', s2.slice(0, 2).concat((s2[2] + 1) % 4)).note, 'fail'); assert.deepEqual([m.last.failAt, m.pts.X], [2, 6]);
  bet(m, 'X', 4); assert.equal(E.applyMove(m, 'X', m.bet.seq.slice(0, 3)).note, 'fail'); assert.equal(m.last.failAt, 3);
  bet(m, 'X', 4); assert.equal(E.rulesOf('echo').timeoutClose(m, 'X'), 'auto'); assert.equal(E.applyMove(m, 'X', 'auto').note, 'fail'); assert.equal(m.pts.X, 6);
  assert.equal(E.rulesOf('echo').timeoutClose(m, 'X'), null, 'nothing begun: nothing played for a player out of time');
  // one player alone reaches the target; the other never plays here
  let out = null, turns = 0;
  while (!out || out.outcome !== 'win') { bet(m, 'X', 7, lcg(turns + 50)); out = E.applyMove(m, 'X', m.bet.seq.slice()); turns++; assert.ok(turns < 10); }
  assert.ok(m.pts.X >= 25); assert.equal(m.pts.O, 0);
});
test('echo (the bet): the pattern is drawn with the bet and is not on the square before it; an old square is dealt again; the computer by level', () => {
  const m = E.newMini('echo', lcg(3));
  assert.ok(!JSON.stringify(m).includes('seq'), 'no pattern before a bet');
  assert.equal(E.rulesOf('echo').stale({ type: 'echo', level: { X: 1, O: 0 }, base: [0, 1, 2, 3] }), true);
  assert.equal(E.rulesOf('echo').stale(m), false);
  const rng = lcg(9), sum = { easy: 0, normal: 0, hard: 0 }, n = 600;
  for (const level of ['easy', 'normal', 'hard']) {
    for (let k = 0; k < n; k++) {
      const mm = E.newMini('echo', lcg(k + 1));
      const b = E.localBest(E.publicMini(mm), 'O', rng, undefined, { level });
      assert.ok(b.move && Number.isInteger(b.move.bet) && b.move.bet >= 4 && b.move.bet <= 15, `a bet: ${JSON.stringify(b.move)}`);
      assert.equal(E.applyMove(mm, 'O', b.move, rng).again, true);
      const plan = E.localBest(E.publicMini(mm), 'O', rng, undefined, { level }), taps = E.cpuEcho(mm, 'O', plan.move, rng);
      const r = E.applyMove(mm, 'O', taps);
      assert.equal(r.ok, true); sum[level] += mm.pts.O;
    }
  }
  assert.ok(sum.hard > sum.normal && sum.normal > sum.easy, `points a turn rise with the level: ${JSON.stringify(sum)}`);
});
test('echo: someone else\'s attempt replays as it looked (the pattern, a beat, their taps), and the move\'s time includes it; a bet is a short flash', () => {
  const A = E.echoAim({ seq: [0, 1, 2, 3, 0, 1], taps: [0, 1, 3] });
  assert.equal(A.play, 6 * E.ECHO.step); assert.equal(A.t0, A.play + E.ECHO.gap);
  assert.deepEqual([0, 1, 2].map(A.tap), [A.t0, A.t0 + E.ECHO.tap, A.t0 + 2 * E.ECHO.tap]);
  assert.equal(A.end, A.tap(2) + E.ECHO.gap, 'the result a beat after the last tap');
  const st = E.newMatch(lcg(4), { games: Object.fromEntries(E.TYPES.map(t => [t, t === 'echo'])) });
  const p = st.turn;
  assert.equal(E.playMove(st, 4, { bet: 5 }, lcg(5)).ok, true);
  assert.equal(st.flash.echo.bet, 5); assert.equal(E.playMs(st.flash), E.ECHO.bet);
  E.endFlash(st); assert.equal(st.turn, p, 'the turn is held for the attempt');
  E.playMove(st, 4, st.squares[4].mini.bet.seq.slice(), lcg(6));
  assert.equal(st.flash.echo.seq.length, 5);
  assert.equal(E.playMs(st.flash), E.echoAim(st.flash.echo).end + E.ECHO.result + (st.flash.kind === 'claim' ? 600 : 0));
});
test('echo: the admin\'s settings: the bets allowed, the target and the pace', () => {
  E.setTune('echo', { minBet: 3, maxBet: 8, target: 10, step: 600 });
  try {
    const m = E.newMini('echo', lcg(2));
    assert.equal(E.applyMove(m, 'X', { bet: 9 }, lcg(1)).ok, false); assert.equal(E.applyMove(m, 'X', { bet: 3 }, lcg(1)).ok, true);
    E.applyMove(m, 'X', m.bet.seq.slice());
    E.applyMove(m, 'X', { bet: 8 }, lcg(2)); assert.equal(E.applyMove(m, 'X', m.bet.seq.slice()).outcome, 'win');
    const st = E.newMatch(lcg(4), { games: Object.fromEntries(E.TYPES.map(t => [t, t === 'echo'])) });
    E.playMove(st, 4, { bet: 3 }, lcg(5)); E.endFlash(st); E.playMove(st, 4, st.squares[4].mini.bet.seq.slice(), lcg(5));
    assert.equal(st.flash.echo.step, 600); assert.equal(E.echoAim(st.flash.echo).play, 3 * 600);
  } finally { E.setTune('echo', null); }
});
