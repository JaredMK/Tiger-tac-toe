'use strict';
// Fish Frenzy: its rules and AI, test by test (npm test). The engine is the one the page and the server run.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const E = require('../engine.js');
const R = require('../../src/games/frenzy/rules.js');
const A = require('../../src/games/frenzy/ai.js');
const M = require('../../src/games/frenzy/meta.js');
const { timeoutClose } = require('../../src/core/board.js');
const { onlineCheck } = require('../../src/core/verify.js');
const clone = v => JSON.parse(JSON.stringify(v));
const mini = (seed, tune) => { E.setTune('frenzy', tune || null); try { return E.newMini('frenzy', E.makeRng('ff-' + (seed || 1))); } finally { E.setTune('frenzy', null); } };
const go = (m, p, seed, level) => R.frenzyAi(m, p, E.makeRng('go-' + seed), R.frenzyHand(m, level || 'normal'));
const Q = R.FF.Q, STOP = { log: '', steps: 1, end: 'stop', n: 0 };
// A round's start with no fish to come but the ones a test puts in.
const quiet = (m, p) => { const sim = R.frenzyStart(m, p); sim.list = []; return sim; };
const put = (sim, t, x, y) => { const f = { n: sim.n, t, r: Math.round(R.FF.R[t] * Q), dir: 1, v: 0, x0: x, y0: y, amp: 0, P: 100, ph: 0 }; sim.fish.push({ f, id: 100 + sim.fish.length, x, y, r: f.r, t, dir: 1 }); return sim.fish[sim.fish.length - 1]; };

test('frenzy: Admin only, skill, a race, real time, a 60 s turn, 1.44.0; its settings; never the other game\'s name', () => {
  assert.deepEqual([M.release, M.category, M.minVersion, M.placeholder, M.superChaos, M.realTime, M.turnSecs, M.format], ['admin', 'skill', '1.44.0', false, false, true, 60, 'race']);
  assert.equal(M.info.name, 'Fish Frenzy'); assert.equal(M.explainer.name, 'Fish Frenzy');
  assert.ok(E.TYPES.includes('frenzy') && E.TEST_TYPES.includes('frenzy') && E.TIMED_RUN_TYPES.includes('frenzy'));
  assert.ok(!E.FIND_MATCH_HOLD.includes('frenzy'), 'the server plays the round through again: not held out of Find Match');
  for (const k of ['win', 'target', 'sizeTarget', 'shrink', 'even', 'grow', 'rate', 'fish', 'small', 'big', 'speed', 'secs', 'aiReact', 'aiErr', 'aiCare', 'aiReactHard', 'aiErrEasy']) assert.ok(M.TUNE.some(f => f.k === k), k);
  const def = k => M.TUNE.find(f => f.k === k).def;
  assert.deepEqual([def('win'), def('target'), def('sizeTarget'), def('shrink'), def('even'), def('secs')], ['points', 120, 80, 50, 'off', 15]);
  for (const f of ['rules.js', 'ai.js', 'meta.js', 'view.js']) assert.ok(!new RegExp('fish' + 'y', 'i').test(fs.readFileSync(path.join(__dirname, '../../src/games/frenzy', f), 'utf8')), f);
  const m = mini(1); assert.deepEqual(m.total, { X: 0, O: 0 }); assert.deepEqual(m.tries, { X: 0, O: 0 }); assert.equal(m.final, null);
  const v = M.explainVars({ win: 'points', target: 120, even: 'off' }); assert.equal(v.winText, 'First to 120 points.'); assert.equal(v.evenText, '');
  const s = M.explainVars({ win: 'size', sizeTarget: 80, shrink: 50, even: 'on' }); assert.equal(s.winText, 'First to grow to size 80.'); assert.ok(/shrinks it by 50%/.test(s.keepText) && /one round to answer/.test(s.evenText));
});
test('frenzy: a round\'s fish: from the seed, the player and the round, the same wherever worked out; whole numbers; the first three food', () => {
  for (let s = 0; s < 30; s++) {
    const m = mini(s), c = R.frenzyCfg(m), a = R.frenzyFish(m, 'X');
    assert.deepEqual(a, R.frenzyFish(clone(m), 'X'), 'the same wherever it is worked out');
    assert.notDeepEqual(a, R.frenzyFish(m, 'O'), 'a sea each');
    const m2 = clone(m); m2.tries.X = 1; assert.notDeepEqual(a, R.frenzyFish(m2, 'X'), 'every round its own');
    assert.ok(a.length > 25 && a.length < 80, `about 3 a second for 15 s (${a.length})`);
    assert.deepEqual(a.slice(0, 3).map(f => f.t), [0, 0, 0]);
    let n = -1;
    for (const f of a) {
      for (const k of ['n', 't', 'r', 'v', 'x0', 'y0', 'amp', 'P', 'ph']) assert.ok(Number.isInteger(f[k]), k);
      assert.ok(f.n >= n && f.n < R.frenzyMaxSteps(c)); n = f.n;
      assert.equal(f.r, Math.round(R.FF.R[f.t] * Q)); assert.ok(f.dir === 1 || f.dir === -1);
      const at = R.frenzyAt(f, f.n); assert.ok(f.dir > 0 ? at[0] < 0 : at[0] > R.FF.W * Q, 'it sets out off the edge');
      for (let k = 0; k < 400; k += 37) { const y = R.frenzyAt(f, f.n + k)[1]; assert.ok(Math.abs(y - f.y0) <= f.amp + 1, 'its bob within its reach'); }
    }
  }
  const small = mini(1, { small: 90, big: 0 }), big = mini(1, { small: 5, big: 80 }), share = (m, t) => { const l = R.frenzyFish(m, 'X'); return l.filter(f => f.t >= t).length / l.length; };
  assert.ok(share(small, 3) === 0 && share(big, 3) > 0.5, 'the size mix is the setting');
});
test('frenzy: the fish swims to the finger at its speed and stops there; a finger off the sea is held to its edge', () => {
  const m = mini(7), sim = quiet(m, 'X');
  R.frenzyStep(sim, R.frenzyCell(90, 20));
  for (let k = 0; k < 200; k++) { const x0 = sim.x, y0 = sim.y; R.frenzyStep(sim, null); assert.ok(Math.hypot(sim.x - x0, sim.y - y0) <= sim.hv + 1, 'never faster than its speed'); }
  assert.deepEqual([sim.x, sim.y], [90 * Q, 20 * Q]); assert.equal(sim.end, null);
  assert.equal(sim.hv, Math.round(60 * Q / R.FF.hz), 'the setting, in units a second');
  assert.equal(R.frenzyCell(-5, 500), 120 * 101); assert.equal(R.frenzyCell(100, 0), 100);
});
test('frenzy: a smaller fish is eaten: its points, the fish grows, and a size that has just become food is told; a bigger one ends the round, what was eaten standing', () => {
  const m = mini(3), sim = quiet(m, 'X'), R0 = R.frenzySize(sim);
  assert.equal(R0, R.FF.r0 * Q); assert.ok(R.FF.R[1] * Q < R0 && R.FF.R[2] * Q > R0, 'the two smallest sizes are food from the start');
  const a = put(sim, 0, sim.x + 300, sim.y);
  R.frenzyStep(sim, null);
  assert.deepEqual([sim.got, sim.ate, sim.end, sim.fish.length], [1, 1, null, 0]); assert.deepEqual(sim.ev, [['eat', a.id, a.x, a.y, 1]]);
  assert.equal(R.frenzySize(sim), R0 + 14, 'a point grows it by the setting');
  const far = put(sim, 1, sim.x + 3000, sim.y); R.frenzyStep(sim, null); assert.equal(sim.got, 1, 'out of reach: not eaten'); assert.ok(sim.fish.includes(far));
  far.f.x0 = sim.x + 200; R.frenzyStep(sim, null); assert.equal(sim.got, 3, 'the second size is worth 2');
  // a middle fish is a danger until the fish has outgrown it
  const g = quiet(m, 'X'), mid = put(g, 2, g.x + 4000, g.y); R.frenzyStep(g, null); assert.equal(g.end, null);
  g.got = 9; R.frenzyStep(g, null); assert.ok(R.frenzySize(g) < mid.r, 'still smaller');
  const bite = put(g, 0, g.x, g.y + 100); R.frenzyStep(g, null);
  assert.ok(R.frenzySize(g) > mid.r); assert.deepEqual(g.ev.map(e => e[0]), ['eat', 'grow'], 'the middle size has just become food'); assert.ok(bite.out);
  mid.f.x0 = g.x + 300; R.frenzyStep(g, null); assert.deepEqual([g.got, g.end], [13, null], 'and is eaten, for 3');
  const giant = put(g, 4, g.x + 500, g.y); R.frenzyStep(g, null);
  assert.deepEqual([g.end, g.by, g.got], ['eaten', giant.id, 13]); assert.deepEqual(g.ev.map(e => e[0]), ['eaten']);
  const n = g.n; R.frenzyStep(g, null); assert.equal(g.n, n, 'a round that has ended does not go on');
  // a fish exactly its size is not food
  const e = quiet(m, 'X'); e.got = 0; const same = put(e, 0, e.x + 100, e.y); same.r = R.frenzySize(e); R.frenzyStep(e, null); assert.equal(e.end, 'eaten');
  assert.ok(R.frenzyR(R.frenzyCfg(m), 10000) <= R.FF.rmax * Q, 'never bigger than the biggest it is drawn');
});
test('frenzy: a round ends when its time is up, or at the target; a fish leaves the sea at the far edge', () => {
  const m = mini(4), sim = quiet(m, 'X'), max = R.frenzyMaxSteps(R.frenzyCfg(m));
  assert.equal(max, 15 * 60);
  for (let k = 0; k < max + 5; k++) R.frenzyStep(sim, null);
  assert.deepEqual([sim.end, sim.n, sim.got], ['time', max, 0]);
  const t = mini(4); t.total.X = 119; const s2 = quiet(t, 'X'); put(s2, 0, s2.x + 100, s2.y); R.frenzyStep(s2, null); assert.equal(s2.end, 'top');
  const o = R.frenzyStart(mini(5), 'X'); let seen = 0, max2 = 0;
  for (let k = 0; k < 400 && !o.end; k++) { R.frenzyStep(o, R.frenzyCell(50, 119)); seen = Math.max(seen, o.si); max2 = Math.max(max2, o.fish.length); }
  assert.ok(seen > 10 && max2 < seen, 'fish set out and are gone again');
});
test('frenzy: a round is its inputs: played through again it is the same; a made-up result is refused', () => {
  for (let s = 0; s < 12; s++) {
    const m = mini(40 + s), r = go(m, s % 2 ? 'O' : 'X', s), p = s % 2 ? 'O' : 'X';
    const ch = R.frenzyCheck(m, p, r.move); assert.equal(ch.why, null); assert.deepEqual([ch.sim.got, ch.sim.n, ch.end], [r.move.n, r.move.steps, r.move.end]);
    assert.ok(typeof r.move.log === 'string' && R.frenzyUnlog(r.move.log, r.move.steps).length > 0, 'a real log of places');
    assert.deepEqual(R.frenzyCheck(m, p, Object.assign({}, r.move, { n: r.move.n + 5 })), { why: 'replay' });
    assert.deepEqual(R.frenzyCheck(m, p, Object.assign({}, r.move, { end: r.move.end === 'time' ? 'eaten' : 'time' })), { why: 'replay' });
    assert.deepEqual(R.frenzyCheck(m, p === 'X' ? 'O' : 'X', r.move).why, 'replay', 'the other player\'s sea is another');
  }
  const m = mini(2);
  for (const bad of [null, 'x', {}, { log: '', steps: 0, end: 'stop', n: 0 }, { log: '', steps: 5, end: 'won', n: 0 }, { log: '', steps: 99999, end: 'time', n: 0 }, { log: 'zz!', steps: 5, end: 'stop', n: 0 }, { log: '', steps: 2.5, end: 'stop', n: 0 }]) assert.deepEqual(R.frenzyCheck(m, 'X', bad), { why: 'bad' }, JSON.stringify(bad));
  assert.equal(E.applyMove(clone(m), 'X', { log: '', steps: 5, end: 'time', n: 0 }, E.makeRng('a')).ok, false, 'not out of time after 5 steps');
  const left = E.applyMove(m, 'X', STOP, E.makeRng('a')); assert.deepEqual([left.ok, left.outcome, left.note, m.tries.X], [true, 'continue', 'stop', 1], 'a round left at once: nothing eaten, the turn passes');
});
test('frenzy, win by points: a round\'s points go on the total; being eaten keeps them; first to the target takes the square', () => {
  const rng = E.makeRng('a');
  for (let s = 0; s < 8; s++) {
    const m = mini(60 + s), r = go(m, 'X', s), res = E.applyMove(m, 'X', r.move, rng);
    assert.deepEqual([res.ok, res.outcome, res.note], [true, 'continue', r.move.end]); assert.deepEqual([m.total.X, m.tries.X, m.total.O], [r.move.n, 1, 0]);
    assert.deepEqual([m.last.by, m.last.from, m.last.to, m.last.n, m.last.lost, m.last.try, m.last.win], ['X', 0, r.move.n, r.move.n, 0, 0, 'points']);
    const r2 = go(m, 'X', 's' + s), n1 = m.total.X; E.applyMove(m, 'X', r2.move, rng); assert.equal(m.total.X, n1 + r2.move.n, 'the next round starts small again and adds on');
    assert.equal(R.frenzyStart(m, 'X').g0, 0);
  }
  const m = mini(70); m.total.X = 110; let res, k = 0;
  do { res = E.applyMove(m, 'X', go(m, 'X', 'w' + k++).move, rng); } while (res.outcome === 'continue' && k < 20);
  assert.deepEqual([res.outcome, res.note, m.last.end], ['win', 'won', 'top']); assert.equal(m.total.X, 120 + (m.total.X - 120)); assert.ok(m.total.X >= 120 && m.total.X < 128, 'the round stops at the target');
});
test('frenzy, win by size: the fish keeps its size between rounds, loses its share when eaten, and wins at the size target', () => {
  const rng = E.makeRng('a'), T = { win: 'size' };
  let eaten = 0, kept = 0;
  for (let s = 0; s < 30 && (!eaten || !kept); s++) {
    const m = mini(80 + s, T); m.total.X = 20; const r = go(m, 'X', s), res = E.applyMove(m, 'X', r.move, rng);
    assert.equal(res.ok, true); assert.equal(m.last.win, 'size');
    if (r.move.end === 'eaten') { eaten++; assert.equal(m.last.lost, Math.floor((20 + r.move.n) * 0.5)); assert.equal(m.total.X, 20 + r.move.n - m.last.lost); }
    else { kept++; assert.deepEqual([m.last.lost, m.total.X], [0, 20 + r.move.n]); }
    assert.equal(R.frenzyStart(m, 'X').g0, m.total.X, 'the next round starts at the size kept');
  }
  assert.ok(eaten && kept);
  const c = R.frenzyCfg(mini(1, T)); assert.equal(R.frenzyR(c, 0), R.FF.r0 * Q); assert.ok(Math.abs(R.frenzyR(c, 80) - R.FF.top * Q) <= 1, 'at the target just under the biggest fish'); assert.ok(R.FF.top < R.FF.R[4]);
  assert.equal(R.frenzyTarget(mini(1, T)), 80); assert.equal(R.frenzyTarget(mini(1)), 120);
  const m = mini(90, T); m.total.X = 79; const sim = R.frenzyStart(m, 'X'); assert.equal(sim.goal, 80);
  const none = mini(91, { win: 'size', shrink: 0 }); none.total.X = 30; let r; for (let k = 0; k < 40; k++) { r = go(none, 'X', 'e' + k); if (r.move.end === 'eaten') break; }
  assert.equal(r.move.end, 'eaten'); E.applyMove(none, 'X', r.move, rng); assert.equal(none.total.X, 30 + r.move.n, 'no shrink: nothing lost');
});
test('frenzy: equal turns: the first to get there with a round in hand waits for the answer; passed, level, held, unanswered', () => {
  const rng = E.makeRng('a'), T = { even: 'on', target: 10 };
  const reach = s => { const m = mini(s, T); let res, k = 0; do { res = E.applyMove(m, 'X', go(m, 'X', 'r' + k++, 'hard').move, rng); if (res.note !== 'reached') E.applyMove(m, 'O', STOP, rng); } while (res.note !== 'reached' && k < 30); assert.deepEqual([res.outcome, res.note], ['continue', 'reached']); assert.deepEqual(m.final, { by: 'X', total: m.total.X }); return m; };
  const a = reach(31); assert.equal(R.frenzyGoal(a, 'O'), a.total.X + 1, 'the answer stops one past the leader');
  a.total.O = a.total.X; const ra = E.applyMove(a, 'O', STOP, rng); assert.deepEqual([ra.outcome, ra.note], ['draw', 'tie']);
  const b = reach(32); const rb = E.applyMove(b, 'O', STOP, rng); assert.deepEqual([rb.outcome, rb.winner, rb.note], ['win', 'X', 'held']);
  const c = reach(33); c.total.O = c.total.X + 1; const rc = E.applyMove(c, 'O', Object.assign({}, STOP, { end: 'top' }), rng); assert.deepEqual([rc.outcome, rc.winner, rc.note], ['win', undefined, 'passed']);
  const d = reach(34); const rd = E.applyMove(d, 'X', STOP, rng); assert.deepEqual([rd.outcome, rd.winner, rd.note], ['win', undefined, 'unanswered']);
  const e = mini(35, T); assert.equal(R.frenzyGoal(e, 'X'), 1e9, 'the one who would be a round ahead plays the round out'); E.applyMove(e, 'X', STOP, rng); assert.equal(R.frenzyGoal(e, 'O'), 10);
  e.total.O = 9; let re, k = 0; do { re = E.applyMove(e, 'O', go(e, 'O', 'o' + k++, 'hard').move, rng); if (re.outcome === 'continue') E.applyMove(e, 'X', STOP, rng); } while (re.outcome === 'continue' && k < 30);
  assert.deepEqual([re.outcome, re.note], ['win', 'won'], 'the second to move gets there with the rounds level: the square at once');
  const off = mini(36, { target: 1 }); let ro, j = 0; do { ro = E.applyMove(off, 'X', go(off, 'X', 'f' + j++).move, rng); } while (ro.outcome === 'continue' && j < 10); assert.equal(ro.outcome, 'win', 'off (the default): the square at once');
  const bf = R.frenzyBefore(b, b.last); assert.deepEqual([bf.total.O, bf.tries.O, bf.final], [b.last.from, b.last.try, { by: 'X', total: b.total.X }], 'the square as it was before the round, for its replay');
});
test('frenzy: the computer plays a legal round at every level from what is public, and a better hand scores more', () => {
  const N = 40, avg = { easy: 0, normal: 0, hard: 0 };
  for (const level of ['easy', 'normal', 'hard']) for (let s = 0; s < N; s++) {
    const m = mini(200 + s), b = A.best(E.publicMini(m, 'X'), 'X', E.makeRng('ai' + level + s), {}, { level, until: null });
    const res = E.applyMove(m, 'X', b.move, E.makeRng('a')); assert.equal(res.ok, true, level); avg[level] += m.total.X / N;
  }
  assert.ok(avg.hard > avg.normal && avg.normal > avg.easy, JSON.stringify(avg));
  const m = mini(1); assert.ok(A.needs(m, 'X') >= 3); m.total.X = 119; assert.equal(A.needs(m, 'X'), 1);
  const rm = R.randomMove(mini(5), 'O', E.makeRng('r')); assert.equal(E.applyMove(mini(5), 'O', rm, E.makeRng('a')).ok, true);
});
test('frenzy: online: a round no longer than the turn has lasted, with its log; no timeout from a phone; a timeout plays nothing', () => {
  const m = mini(9); let r, k = 0; do { r = go(m, 'X', 'on' + k++); } while (r.move.steps < 300);
  const T = 1e12, ms = Math.round(r.move.steps * 1000 / 60);
  assert.equal(onlineCheck(m, 'X', r.move, T, T - ms - 1000), null); assert.deepEqual(onlineCheck(m, 'X', r.move, T, T - ms + E.RUN.clockSlackMs + 1), { why: 'fast' });
  const noLog = Object.assign({}, r.move); delete noLog.log; assert.deepEqual(onlineCheck(m, 'X', noLog, T, T - 60000), { why: 'log' }); assert.deepEqual(onlineCheck(m, 'X', 'auto', T, T - 60000), { why: 'auto' });
  assert.equal(R.timeoutClose(m, 'O'), null); assert.equal(timeoutClose(m, 'O'), null);
  const au = E.applyMove(m, 'X', 'auto', E.makeRng('a')); assert.deepEqual([au.ok, au.outcome, au.note, m.total.X, m.tries.X, m.last.auto], [true, 'continue', 'out', 0, 1, true]);
});
test('frenzy: the record and the flash: nothing hidden, the inputs off the square, the flash whole; its time on show', () => {
  const m = mini(11), r = go(m, 'X', 1); E.applyMove(m, 'X', r.move, E.makeRng('a'));
  const pub = R.publicView(m); assert.equal(pub.last.log, undefined); assert.equal(m.last.log, r.move.log); assert.deepEqual(pub.total, m.total); assert.equal(pub.seed, m.seed);
  const f = {}; R.moveFlash(r.move, 'X', null, null, m, f);
  assert.deepEqual([f.ff.by, f.ff.log, f.ff.steps, f.ff.end, f.ff.n, f.ff.from, f.ff.to, f.ff.target], ['X', r.move.log, r.move.steps, r.move.end, r.move.n, 0, m.total.X, 120]);
  const again = R.frenzyReplay(R.frenzyBefore(m, f.ff), 'X', R.frenzyUnlog(f.ff.log, f.ff.steps), f.ff.steps); assert.deepEqual([again.got, again.end || 'stop'], [f.ff.n, f.ff.end], 'the other phone replays the round from the flash');
  assert.equal(R.frenzyRaw(f.ff), Math.round(r.move.steps * 1000 / 60)); assert.ok(R.frenzyMs(f.ff) <= R.FF.replayMax);
  assert.equal(R.flashMs(f), R.FF.pre + R.frenzyMs(f.ff) + R.FF.end[r.move.end] + 500); assert.equal(R.flashMs({ ff: { auto: true } }), 500); assert.equal(R.flashMs({ ff: f.ff, timeout: true }, 0, true), 1000);
});
