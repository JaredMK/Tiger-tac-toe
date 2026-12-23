'use strict';
// Pool Soccer: its rules and AI, test by test (npm test). The engine is the one the page and the server run.
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const R = require('../../src/games/psoccer/rules.js');
const A = require('../../src/games/psoccer/ai.js');
const M = require('../../src/games/psoccer/meta.js');
const clone = v => JSON.parse(JSON.stringify(v));
const mini = (seed, tune) => { E.setTune('psoccer', tune || null); try { return E.newMini('psoccer', E.makeRng('ps-' + (seed || 1))); } finally { E.setTune('psoccer', null); } };
// A square set up by hand: every disc parked out of the way but the ones given, the ball where said.
function setup(tune, o) {
  const m = mini(1, tune), n = m.pcs.length / 2;
  for (let i = 0; i < n; i++) { m.pcs[i] = [6, 20 + i * 22]; m.pcs[n + i] = [94, 20 + i * 22]; }
  for (const [i, q] of Object.entries(o.pcs || {})) m.pcs[Number(i)] = q;
  m.ball = o.ball; m.n = { X: 1, O: 1 };                             // (each has had their first flick: the goals are open)
  return m;
}

test('psoccer: Admin only, skill, shared, 1.58.0; five discs a side in a mirrored kick-off, the ball on the centre spot', () => {
  assert.deepEqual([M.release, M.category, M.minVersion, M.placeholder, M.superChaos, M.format, M.luckSkill], ['admin', 'skill', '1.58.0', false, false, 'shared', 4]);
  assert.ok(E.cmpVersion(E.CLIENT_VERSION, '1.58.0') >= 0); assert.ok(E.TYPES.includes('psoccer') && E.TEST_TYPES.includes('psoccer'));
  const m = mini(), c = R.psCfg(m);
  assert.deepEqual([c.goals, c.pieces, c.maxTurns, c.gw], [1, 5, 12, 36]);
  assert.equal(m.pcs.length, 10); assert.deepEqual(m.ball, [50, 70]); assert.deepEqual(m.goals, { X: 0, O: 0 });
  for (let i = 0; i < 5; i++) { assert.deepEqual(m.pcs[5 + i], [m.pcs[i][0], R.PS.h - m.pcs[i][1]], 'O\'s discs mirror X\'s'); assert.ok(m.pcs[i][1] < 70); }
  for (const n of [3, 4]) { const s = mini(1, { pieces: n }); assert.equal(s.pcs.length, 2 * n); }
  for (const n of [3, 4, 5]) { const k = R.psKickoff(n).pcs; for (let i = 0; i < k.length; i++) for (let j = i + 1; j < k.length; j++) assert.ok(Math.hypot(k[i][0] - k[j][0], k[i][1] - k[j][1]) > 2 * 7, 'no two discs touch at the kick-off, at any disc size'); }
  assert.equal(E.rulesOf('psoccer').secret, undefined); assert.equal(E.rulesOf('psoccer').hide, undefined);
  assert.deepEqual(Object.fromEntries(M.TUNE.filter(f => R.PS_DEF[f.k] != null).map(f => [f.k, f.def])), R.PS_DEF, 'the rules\' own defaults are the settings\'');
});
test('psoccer: a move is { k, a, p }: anything else is refused and changes nothing', () => {
  const m = mini(), was = clone(m);
  for (const bad of [null, 3, 'x', [], {}, { k: 0, a: 900 }, { k: 5, a: 900, p: 50 }, { k: -1, a: 900, p: 50 }, { k: 0, a: 3600, p: 50 }, { k: 0, a: -1, p: 50 }, { k: 0, a: 900, p: 0 }, { k: 0, a: 900, p: 101 }, { k: 0, a: 900.5, p: 50 }, { k: 0, a: 900, p: 50, z: 1 }, { k: '0', a: 900, p: 50 }])
    assert.deepEqual(E.applyMove(m, 'X', bad, E.makeRng('b')), { ok: false, reason: 'bad' }, JSON.stringify(bad));
  assert.deepEqual(m, was);
  assert.equal(R.timeoutClose(m, 'X'), null);
});
test('psoccer: the motion is the same every time it is worked out, whatever the rng, and everything stays on the pitch', () => {
  const rng = E.makeRng('det');
  for (let g = 0; g < 12; g++) {
    const m = mini(g); let p = 'X';
    for (let t = 0; t < 14; t++) {
      const c = R.psCfgFor(m, p); assert.equal(!!c.shut, t < 2, 'shut for each player\'s own first flick alone');
      const mv = R.randomMove(m, p, rng), a = clone(m), b = clone(m);
      const ra = E.applyMove(a, p, mv, E.makeRng('one')), rb = E.applyMove(b, p, mv, E.makeRng('two'));
      assert.deepEqual(a, b); assert.deepEqual(ra, rb); assert.ok(ra.ok);
      const run = R.psRun(c, m.pcs, m.ball, R.psIndex(c, p, mv.k), mv.a, mv.p, true);
      assert.deepEqual(run.frames[run.frames.length - 1].slice(-2), run.ball, 'the frames end where the motion does');
      assert.ok(run.steps <= R.PS.cap && run.frames.length <= R.PS.cap / 2 + 3);
      for (const f of run.frames) for (let i = 0; i < 10; i++) assert.ok(f[2 * i] >= c.rp - 0.01 && f[2 * i] <= R.PS.w - c.rp + 0.01 && f[2 * i + 1] >= c.rp - 0.01 && f[2 * i + 1] <= R.PS.h - c.rp + 0.01, 'a disc never leaves the pitch (nor enters a goal)');
      E.applyMove(m, p, mv, rng);
      if (ra.outcome !== 'continue') break;
      assert.deepEqual(a.last.goal ? null : a.pcs, a.last.goal ? null : run.pcs);
      for (const q of m.pcs.concat([m.ball])) for (const v of q) assert.equal(v, Math.round(v * 100) / 100);
      if (!m.last.goal) { assert.ok(m.ball[0] >= c.rb - 0.01 && m.ball[0] <= R.PS.w - c.rb + 0.01); assert.ok(m.ball[1] >= -c.rb && m.ball[1] <= R.PS.h + c.rb); }
      p = p === 'X' ? 'O' : 'X';
    }
  }
});
test('psoccer: no first flick can score, for either side, with 3, 4 or 5 discs (every disc, every degree, ten powers)', () => {
  for (const n of [3, 4, 5]) {
    const m = mini(1, { pieces: n }), c = R.psCfg(m);
    for (const p of ['X', 'O']) for (let k = 0; k < n; k++) for (let a = 0; a < 3600; a += 10) for (let pw = 10; pw <= 100; pw += 10) {
      const r = R.psRun(c, m.pcs, m.ball, R.psIndex(c, p, k), a, pw, false);
      assert.notEqual(r.goal, p, `${n} discs: ${p}'s disc ${k} at ${a / 10} degrees, power ${pw}`);
    }
  }
});
test('psoccer: the goals are shut for each player\'s own first flick: in front of an open goal it cannot win (or lose), and the next one can', () => {
  const at = p => (p === 'X' ? [[50, 125], { 4: [50, 105] }, 900] : [[50, 15], { 9: [50, 35] }, 2700]);   // a tap-in up the pitch
  for (const p of ['X', 'O']) for (const own of [false, true]) {
    const q = p === 'X' ? 'O' : 'X', [ball, pcs0, a] = at(own ? q : p), i = p === 'X' ? 4 : 9, pcs = { [i]: Object.values(pcs0)[0] }, mv = { k: 4, a, p: 80 };
    const m = setup(null, { ball, pcs }); m.n[p] = 0;                  // (the other player has flicked before or not: it is this player's first that counts)
    assert.ok(R.psShut(m, p) && !R.psShut(m, q));
    const before = clone(m), r = E.applyMove(m, p, mv, E.makeRng('g'));
    assert.deepEqual([r.ok, r.outcome, r.note], [true, 'continue', 'move'], `${p}${own ? ' at its own goal' : ''}`);
    assert.deepEqual(m.goals, { X: 0, O: 0 }); assert.equal(m.last.goal, null); assert.equal(m.last.shut, true); assert.ok(!R.psShut(m, p));
    assert.ok(m.ball[1] >= 3.49 && m.ball[1] <= R.PS.h - 3.49, 'the ball stays on the pitch');
    const flash = {}; R.moveFlash(mv, p, null, null, m, flash); const s = flash.ps;
    const again = R.psRun(s.cfg, s.was.pcs, s.was.ball, R.psIndex(s.cfg, p, 4), s.a, s.p, true);
    assert.equal(again.goal, null); assert.deepEqual([again.pcs, again.ball], [m.pcs, m.ball], 'replayed from the flash, it bounces back too'); assert.ok(again.ev.some(e => e[1] === 'w'));
    const next = clone(before); next.n[p] = 1;                         // the very same flick as a second one
    const r2 = E.applyMove(next, p, mv, E.makeRng('g')); assert.equal(r2.outcome, 'win'); assert.equal(r2.winner, own ? q : undefined); assert.equal(next.last.shut, undefined);
  }
});
test('psoccer: whatever the computer opens with, no first flick of the second player\'s scores', () => {
  const rng = E.makeRng('second');
  for (const level of ['easy', 'normal', 'hard']) for (let g = 0; g < 5; g++) {
    const m = mini(g); E.applyMove(m, 'X', E.localBest(E.publicMini(m, 'X'), 'X', rng, {}, { level, until: null }).move, rng);
    for (let k = 0; k < 5; k++) for (let a = 0; a < 3600; a += 50) for (const pw of [50, 75, 100]) { const s = clone(m), r = E.applyMove(s, 'O', { k, a, p: pw }, rng); assert.equal(r.outcome, 'continue'); assert.equal(s.last.goal, null); }
  }
});
test('psoccer: a ball wholly over the other goal line wins the square; over your own it is the other player\'s (an own goal)', () => {
  const m = setup(null, { ball: [50, 125], pcs: { 4: [50, 105] } });
  const r = E.applyMove(m, 'X', { k: 4, a: 900, p: 80 }, E.makeRng('g'));
  assert.deepEqual([r.ok, r.outcome, r.winner, r.note], [true, 'win', undefined, 'goal']);
  assert.deepEqual(m.goals, { X: 1, O: 0 }); assert.equal(m.last.goal, 'X'); assert.ok(m.ball[1] > R.PS.h + 3.5);
  const own = setup(null, { ball: [50, 15], pcs: { 4: [50, 35] } });
  const r2 = E.applyMove(own, 'X', { k: 4, a: 2700, p: 80 }, E.makeRng('g'));
  assert.deepEqual([r2.ok, r2.outcome, r2.winner, r2.note], [true, 'win', 'O', 'gift']); assert.deepEqual(own.goals, { X: 0, O: 1 });
  const o = setup(null, { ball: [50, 15], pcs: { 9: [50, 35] } });
  const r3 = E.applyMove(o, 'O', { k: 4, a: 2700, p: 80 }, E.makeRng('g'));
  assert.deepEqual([r3.outcome, r3.winner, r3.note], ['win', undefined, 'goal']);
  // beside the goal: the end wall, no goal; a disc flicked at the mouth bounces off the goal line
  const wide = setup(null, { ball: [20, 125], pcs: { 4: [20, 105] } });
  assert.equal(E.applyMove(wide, 'X', { k: 4, a: 900, p: 100 }, E.makeRng('g')).outcome, 'continue'); assert.equal(wide.last.goal, null);
  const disc = setup(null, { ball: [90, 70], pcs: { 4: [50, 120] } });
  E.applyMove(disc, 'X', { k: 4, a: 900, p: 100 }, E.makeRng('g')); assert.ok(disc.pcs[4][1] <= R.PS.h - 5.5 + 0.01 && disc.pcs[4][1] < 120, 'it came back off the line');
  // a goalpost: the ball aimed at it comes back
  const c = R.psCfg(disc), post = setup(null, { ball: [50 - c.gw / 2, 125], pcs: { 4: [50 - c.gw / 2, 105] } });
  const ev = R.psRun(c, post.pcs, post.ball, 4, 900, 90, true).ev.map(e => e[1]);
  assert.ok(ev.includes('p') && ev.includes('k'));
});
test('psoccer: with more goals to win, a goal puts everything back to the kick-off and the turn passes; first to the goals takes it', () => {
  const m = setup({ goals: 2 }, { ball: [50, 125], pcs: { 4: [50, 105] } }), k = R.psKickoff(5);
  const r = E.applyMove(m, 'X', { k: 4, a: 900, p: 80 }, E.makeRng('g'));
  assert.deepEqual([r.outcome, r.again, r.note], ['continue', undefined, 'goal']);
  assert.deepEqual(m.pcs, k.pcs); assert.deepEqual(m.ball, k.ball); assert.deepEqual(m.goals, { X: 1, O: 0 }); assert.deepEqual(m.ko, { X: 0, O: 0 }); assert.equal(m.n.X, 2);
  m.ball = [50, 125]; m.pcs[4] = [50, 105]; m.pcs[5] = [10, 90]; m.pcs[6] = [20, 90];
  const r2 = E.applyMove(m, 'X', { k: 4, a: 900, p: 80 }, E.makeRng('g'));
  assert.deepEqual([r2.outcome, r2.note], ['win', 'goal']); assert.deepEqual(m.goals, { X: 2, O: 0 });
});
test('psoccer: the turns run out with no goal: level is a draw, else the side ahead takes it', () => {
  const m = mini(1, { maxTurns: 3 }); let p = 'X', r = null;
  for (let t = 0; t < 6; t++) { r = E.applyMove(m, p, { k: 0, a: p === 'X' ? 0 : 1800, p: 10 }, E.makeRng('t')); if (t < 5) assert.equal(r.outcome, 'continue'); p = p === 'X' ? 'O' : 'X'; }
  assert.deepEqual([r.outcome, r.note], ['draw', 'tie']); assert.equal(m.last.out, true);
  const a = mini(1, { maxTurns: 3, goals: 2 }); a.goals.O = 1; p = 'X';
  for (let t = 0; t < 6; t++) { r = E.applyMove(a, p, { k: 0, a: p === 'X' ? 0 : 1800, p: 10 }, E.makeRng('t')); p = p === 'X' ? 'O' : 'X'; }
  assert.deepEqual([r.outcome, r.winner, r.note], ['win', undefined, 'ahead'], 'O, the last to move, was ahead');
  const b = mini(1, { maxTurns: 3, goals: 2 }); b.goals.X = 1; p = 'X';
  for (let t = 0; t < 6; t++) { r = E.applyMove(b, p, { k: 0, a: p === 'X' ? 0 : 1800, p: 10 }, E.makeRng('t')); p = p === 'X' ? 'O' : 'X'; }
  assert.deepEqual([r.outcome, r.winner, r.note], ['win', 'X', 'ahead']);
});
test('psoccer: a disc gives the lighter ball more speed than it keeps, along the line through their centres; power and friction do what they say', () => {
  const m = setup(null, { ball: [50, 70], pcs: { 4: [50, 40] } }), c = R.psCfg(m);
  const r = R.psRun(c, m.pcs, m.ball, 4, 900, 60, false);
  assert.equal(r.ball[0], 50, 'a straight strike sends the ball straight on'); assert.ok(r.ball[1] > 90); assert.ok(r.pcs[4][1] < r.ball[1] - 9 && r.pcs[4][1] > 58, 'the disc follows on slowly');
  const far = p => R.psRun(c, setup(null, { ball: [90, 10], pcs: { 4: [50, 20] } }).pcs, [90, 10], 4, 900, p, false).pcs[4][1] - 20;
  assert.ok(far(40) > far(20) * 3 && far(20) > far(10) * 3, 'the roll goes with the square of the speed');
  const slow = R.psCfg(mini(1, { friction: 200 }));
  assert.ok(R.psRun(slow, m.pcs, m.ball, 4, 900, 60, false).ball[1] < r.ball[1]);
  assert.ok(Math.abs(R.dsin(0.5) - Math.sin(0.5)) < 1e-12 && Math.abs(R.dcos(2.5) - Math.cos(2.5)) < 1e-12);
});
test('psoccer: the flash carries the places before the move, so the move can be played again from it; nothing is hidden', () => {
  const m = mini(), before = clone(m), mv = { k: 4, a: 880, p: 70 };
  assert.ok(E.applyMove(m, 'X', mv, E.makeRng('f')).ok);
  const flash = {}; R.moveFlash(mv, 'X', null, null, m, flash);
  const s = flash.ps, c = R.psCfgFor(before, 'X');
  assert.deepEqual(s.was, { pcs: before.pcs, ball: before.ball }); assert.deepEqual([s.by, s.k, s.a, s.p, s.goal], ['X', 4, 880, 70, null]); assert.deepEqual(s.to, { X: 0, O: 0 });
  assert.deepEqual(s.cfg, { pieces: 5, friction: 100, power: 100, rp: 5.5, rb: 3.5, gw: 36, shut: true });
  assert.deepEqual(R.psRun(s.cfg, s.was.pcs, s.was.ball, R.psIndex(s.cfg, 'X', s.k), s.a, s.p, false).ball, m.ball, 'from the flash alone');
  const again = R.psRun(c, s.was.pcs, s.was.ball, R.psIndex(c, 'X', s.k), s.a, s.p, true);
  assert.deepEqual(again.pcs, m.pcs); assert.deepEqual(again.ball, m.ball); assert.equal(again.steps, s.steps);
  assert.ok(R.flashMs(flash, 0, false) > R.PST.pre && R.flashMs(flash, 0, false) < 12000);
  assert.deepEqual(E.publicMini(m, 'O'), m); assert.deepEqual(E.publicMini(m, 'X'), m);
});
test('psoccer: the computer makes a legal flick at every level, from every place, and Hard keeps to its time', () => {
  const rng = E.makeRng('ai');
  for (const level of ['easy', 'normal', 'hard']) for (let g = 0; g < 4; g++) {
    const m = mini(g, g % 2 ? { pieces: 3 + (g % 3) } : null), c = R.psCfg(m); let p = 'X';
    for (let t = 0; t < 8; t++) {
      const b = E.localBest(E.publicMini(m, p), p, rng, {}, { level, until: null });
      assert.ok(R.psOk(b.move, c), `${level}: ${JSON.stringify(b.move)}`); assert.ok(b.q >= 0 && b.q <= 1);
      assert.ok(Number.isFinite(A.needs(E.publicMini(m, p), p)) && A.needs(E.publicMini(m, p), p) >= 1);
      const r = E.applyMove(m, p, b.move, rng); assert.ok(r.ok); if (r.outcome !== 'continue') break;
      p = p === 'X' ? 'O' : 'X';
    }
  }
  const m = mini(), t0 = Date.now(), b = A.best(m, 'X', rng, {}, { level: 'hard', until: () => 0 });
  assert.ok(R.psOk(b.move, R.psCfg(m))); assert.ok(Date.now() - t0 < 400, 'out of time: its first candidate');
  // a ball in front of an open goal: Normal and Hard find the goal (before their error)
  const open = setup({ aiAng: 0, aiPow: 0, aiAngHard: 0, aiPowHard: 0 }, { ball: [50, 120], pcs: { 4: [44, 96] } });
  for (const level of ['normal', 'hard']) { const s = clone(open), mv = A.best(s, 'X', E.makeRng('o'), {}, { level, until: null }).move; assert.equal(E.applyMove(s, 'X', mv, rng).outcome, 'win', level); }
});

test('the shot clock counts the flicks left from the kick-off', () => {
  const c = { maxTurns: 12 };
  assert.equal(R.psShotsLeft({ ko: { X: 0, O: 0 } }, c), 24);
  assert.equal(R.psShotsLeft({ ko: { X: 5, O: 4 } }, c), 15);
  assert.equal(R.psShotsLeft({ ko: { X: 14, O: 11 } }, c), 1);   // a side past its share counts nothing more
  assert.equal(R.psShotsLeft({ ko: { X: 12, O: 12 } }, c), 0);
});
