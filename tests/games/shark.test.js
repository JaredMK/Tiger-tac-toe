'use strict';
// Shark Snack: its rules and AI, test by test (npm test). The engine is the one the page and the server run.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const E = require('../engine.js');
const R = require('../../src/games/shark/rules.js');
const A = require('../../src/games/shark/ai.js');
const M = require('../../src/games/shark/meta.js');
const { timeoutClose } = require('../../src/core/board.js');
const { onlineCheck } = require('../../src/core/verify.js');
const clone = v => JSON.parse(JSON.stringify(v));
const mini = (seed, tune) => { E.setTune('shark', tune || null); try { return E.newMini('shark', E.makeRng('sk-' + (seed || 1))); } finally { E.setTune('shark', null); } };
const go = (m, p, seed, level) => R.sharkAi(m, p, E.makeRng('go-' + seed), R.sharkHand(m, level || 'normal'));
const Q = R.SHK.Q;
// A round's start with every ball parked in a far corner, still (for tests of single meetings).
const quiet = (m, p) => { const sim = R.sharkStart(m, p); for (const b of sim.balls) { b.x = sim.rad; b.y = sim.rad; b.vx = 0; b.vy = 0; } return sim; };

test('shark: Admin only, skill, a race, real time, a 60 s turn, 1.44.0; its settings; never the other game\'s name', () => {
  assert.deepEqual([M.release, M.category, M.minVersion, M.placeholder, M.superChaos, M.realTime, M.turnSecs, M.format], ['admin', 'skill', '1.44.0', false, false, true, 60, 'race']);
  assert.equal(M.info.name, 'Shark Snack'); assert.equal(M.explainer.name, 'Shark Snack');
  assert.ok(E.TYPES.includes('shark') && E.TEST_TYPES.includes('shark') && E.TIMED_RUN_TYPES.includes('shark'));
  assert.ok(!E.FIND_MATCH_HOLD.includes('shark'), 'the server plays the round through again: not held out of Find Match');
  for (const k of ['secs', 'balls', 'hazards', 'speed', 'shark', 'mouth', 'penalty', 'stun', 'boards', 'even', 'aiReact', 'aiErr', 'aiCare', 'aiReactHard', 'aiErrEasy']) assert.ok(M.TUNE.some(f => f.k === k), k);
  const def = k => M.TUNE.find(f => f.k === k).def;
  assert.deepEqual([def('secs'), def('balls'), def('hazards'), def('penalty'), def('boards'), def('even')], [8, 16, 12, 1, 'race', 'off']);
  for (const f of ['rules.js', 'ai.js', 'meta.js', 'view.js']) assert.ok(!/hungry/i.test(fs.readFileSync(path.join(__dirname, '../../src/games/shark', f), 'utf8')), f);
  const m = mini(1); assert.deepEqual(m.ate, { X: 0, O: 0 }); assert.deepEqual(m.n, { X: 0, O: 0 }); assert.equal(m.final, null);
});
test('shark: a round\'s start: the player\'s balls left and the other colour\'s, in the pond, away from the shark, moving; the same for both players in number', () => {
  for (let s = 0; s < 40; s++) {
    const m = mini(s);
    for (const p of ['X', 'O']) {
      const sim = R.sharkStart(m, p);
      assert.equal(sim.balls.filter(b => b.k === 0).length, 16); assert.equal(sim.balls.filter(b => b.k === 1).length, 12);
      assert.deepEqual([sim.hx, sim.hy], [50 * Q, 55 * Q]);
      for (const b of sim.balls) {
        assert.ok(Number.isInteger(b.x) && Number.isInteger(b.y) && Number.isInteger(b.vx) && Number.isInteger(b.vy) && (b.vx || b.vy), 'whole numbers, moving');
        assert.ok(b.x >= sim.rad && b.x <= sim.W - sim.rad && b.y >= sim.rad && b.y <= sim.H - sim.rad, 'in the pond');
        assert.ok(Math.hypot(b.x - sim.hx, b.y - sim.hy) >= R.SHK.clear * Q - 1, 'clear of the shark');
        const v = Math.hypot(b.vx, b.vy) * R.SHK.hz / Q; assert.ok(v > 24 * 0.75 && v < 24 * 1.25, `its speed about the setting (${v.toFixed(1)})`);
      }
    }
    assert.notDeepEqual(R.sharkStart(m, 'X').balls, R.sharkStart(m, 'O').balls, 'a pond each');
    const m2 = clone(m); m2.n.X = 1; assert.notDeepEqual(R.sharkStart(m, 'X').balls, R.sharkStart(m2, 'X').balls, 'every round its own');
    assert.deepEqual(R.sharkStart(m, 'X').balls, R.sharkStart(clone(m), 'X').balls, 'the same wherever it is worked out');
  }
});
test('shark: the balls bounce off the banks and never leave the pond; the shark swims to the finger at its speed and stops there', () => {
  const m = mini(7, { penalty: 0, stun: 0, secs: 45 }), sim = R.sharkStart(m, 'X'), ball = sim.balls[0], lim = sim.hv + 1;
  for (const b of sim.balls) if (b.k === 0) b.on = false;          // (nothing to eat: the motion alone; a wrong bite costs nothing here)
  let turns = 0;
  R.sharkStep(sim, R.sharkCell(90, 20));
  for (let k = 0; k < 1500; k++) {
    const x0 = sim.hx, y0 = sim.hy, vx = sim.balls[20].vx, vy = sim.balls[20].vy; R.sharkStep(sim, null);
    assert.ok(Math.hypot(sim.hx - x0, sim.hy - y0) <= lim, 'never faster than its speed');
    if (sim.balls[20].vx !== vx || sim.balls[20].vy !== vy) turns++;
    for (const b of sim.balls) assert.ok(b.x >= sim.rad && b.x <= sim.W - sim.rad && b.y >= sim.rad && b.y <= sim.H - sim.rad);
  }
  assert.ok(turns >= 3, 'a ball comes back off the banks'); assert.equal(ball.on, false); assert.equal(sim.end, null);
  assert.deepEqual([sim.hx, sim.hy], [90 * Q, 20 * Q], 'at the finger');
  assert.ok(Math.abs(sim.hv * R.SHK.hz / Q - 28) < 1, 'the setting, in units a second');
  assert.equal(R.sharkCell(-5, 500), 110 * 101, 'a finger off the pond is held to its edge'); assert.equal(R.sharkCell(100, 0), 100);
});
test('shark: its own colour is eaten for good; the other colour never ends the round: one of its own swims back out (the default) and it is stunned', () => {
  const m = mini(3), sim = quiet(m, 'X'), own = sim.balls.find(b => b.k === 0), haz = sim.balls.find(b => b.k === 1);
  own.x = sim.hx + sim.R - 10; own.y = sim.hy;                     // just inside the mouth's reach
  R.sharkStep(sim, null);
  assert.equal(own.on, false); assert.deepEqual([sim.ate, sim.got, sim.end], [1, 1, null]); assert.deepEqual(sim.ev, [['eat', sim.balls.indexOf(own)]]);
  const far = sim.balls.find(b => b.k === 0 && b.on); far.x = sim.hx + sim.R + 30; far.y = sim.hy;
  R.sharkStep(sim, null); assert.equal(far.on, true, 'just out of reach: not eaten'); assert.deepEqual(sim.ev, []);
  haz.x = sim.hx; haz.y = sim.hy - sim.R + 10; haz.vx = 30; haz.vy = 0;
  R.sharkStep(sim, null);
  assert.deepEqual([sim.end, sim.ate, sim.bites, sim.spat, sim.balls.length], [null, 0, 1, 1, 29], 'the round goes on; one of its own is back in the sea'); assert.equal(haz.on, true, 'the other colour stays in the sea');
  assert.deepEqual(sim.ev.map(e => e[0]), ['bite', 'spit']); assert.ok(sim.stun > 0);
  const back = sim.balls[28]; assert.deepEqual([back.k, back.on, back.safe], [0, true, true], 'the fish coughed out is its own colour, and not eaten again at once');
  R.sharkStep(sim, null); assert.deepEqual([sim.bites, sim.end], [1, null], 'the fish just bitten is not bitten again while it is still at the mouth');
  assert.ok(!R.SHK_ENDS.includes('bite'), 'no round ends on a wrong bite');
});
test('shark: the penalty setting: 0 costs the stun alone, 2 sends two back; nothing eaten yet: nothing to cough back; nothing is eaten while stunned', () => {
  const none = mini(4, { penalty: 0, stun: 500 }), sim = quiet(none, 'X'), own = sim.balls.filter(b => b.k === 0), haz = sim.balls.find(b => b.k === 1), stun = Math.round(500 * R.SHK.hz / 1000);
  own[0].x = sim.hx; own[0].y = sim.hy; R.sharkStep(sim, null); assert.equal(sim.ate, 1);
  haz.x = sim.hx; haz.y = sim.hy; R.sharkStep(sim, null);
  assert.deepEqual([sim.end, sim.ate, sim.spat, sim.stun, sim.balls.length], [null, 1, 0, stun, 28], 'penalty 0: the stun alone');
  own[1].x = sim.hx; own[1].y = sim.hy; R.sharkStep(sim, null); assert.equal(own[1].on, true, 'stunned: its mouth is shut');
  own[1].x = sim.rad; own[1].y = sim.rad; haz.x = sim.rad; haz.y = sim.rad;
  for (let k = 0; k < stun - 1; k++) R.sharkStep(sim, R.sharkCell(60, 55)); assert.deepEqual([sim.hx, sim.hy, sim.stun], [50 * Q, 55 * Q, 0], 'stunned: it does not move');
  const two = mini(4, { penalty: 2 }), s2 = quiet(two, 'O'), h2 = s2.balls.find(b => b.k === 1), o2 = s2.balls.filter(b => b.k === 0);
  h2.x = s2.hx; h2.y = s2.hy; h2.vx = 20; h2.vy = 10; R.sharkStep(s2, null); assert.deepEqual([s2.ate, s2.spat, s2.bites, s2.balls.length], [0, 0, 1, 28], 'nothing eaten yet: nothing to cough back');
  h2.x = s2.rad; h2.y = s2.rad; h2.vx = 0; h2.vy = 0; while (s2.stun > 0) R.sharkStep(s2, null); R.sharkStep(s2, null);
  for (const k of [0, 1, 2]) { o2[k].x = s2.hx; o2[k].y = s2.hy; } R.sharkStep(s2, null); assert.equal(s2.ate, 3);
  h2.x = s2.hx; h2.y = s2.hy; h2.vx = 20; h2.vy = 10; R.sharkStep(s2, null);
  assert.deepEqual([s2.ate, s2.spat, s2.end, s2.balls.length], [1, 2, null, 30]); assert.deepEqual(s2.ev.map(e => e[0]), ['bite', 'spit', 'spit']);
  assert.notDeepEqual([s2.balls[28].vx, s2.balls[28].vy], [s2.balls[29].vx, s2.balls[29].vy], 'the two swim off different ways');
  const one = mini(4, { penalty: 2 }), s3 = quiet(one, 'X'), h3 = s3.balls.find(b => b.k === 1), o3 = s3.balls.find(b => b.k === 0);
  o3.x = s3.hx; o3.y = s3.hy; R.sharkStep(s3, null); h3.x = s3.hx; h3.y = s3.hy; h3.vx = 9; h3.vy = 9; R.sharkStep(s3, null);
  assert.deepEqual([s3.ate, s3.spat], [0, 1], 'only one eaten: only one to send back');
  assert.equal(R.sharkCfg(mini(4, { penalty: 9 })).penalty, 3); assert.equal(R.sharkCfg(mini(4, { penalty: 'end' })).penalty, 1, 'an old setting reads as the default');
});
test('shark: the same inputs give the same round (the phone, the server, a replay), step for step; a round as sent is checked', () => {
  for (let s = 0; s < 12; s++) {
    const m = mini(100 + s), r = go(m, 'X', s), log = R.sharkUnlog(r.move.log, r.move.steps);
    assert.ok(log, 'the inputs read back'); assert.equal(typeof r.move.log, 'string');
    const a = R.sharkReplay(m, 'X', log, r.move.steps), b = R.sharkReplay(clone(m), 'X', log, r.move.steps);
    assert.deepEqual([a.n, a.hx, a.hy, a.ate, a.end], [r.sim.n, r.sim.hx, r.sim.hy, r.sim.ate, r.sim.end]); assert.deepEqual(clone(b.balls), clone(a.balls));
    assert.equal(R.sharkCheck(m, 'X', r.move).why, null);
    assert.equal(R.sharkCheck(m, 'X', Object.assign({}, r.move, { got: r.move.got + 1 })).why, 'replay', 'a meal that was not made');
    assert.equal(R.sharkCheck(m, 'X', Object.assign({}, r.move, { end: r.move.end === 'won' ? 'time' : 'won' })).why, 'replay');
    assert.ok(['replay', 'bad'].includes(R.sharkCheck(m, 'X', Object.assign({}, r.move, { steps: r.move.steps + 5 })).why), 'steps past its end');
  }
  const m = mini(5);
  for (const bad of [null, 'x', {}, { log: '', steps: -1, end: 'stop', got: 0 }, { log: '', steps: 1.5, end: 'stop', got: 0 }, { log: '', steps: 5, end: 'boom', got: 0 }, { log: 7, steps: 5, end: 'stop', got: 0 }, { log: '1:zzzzz', steps: 5, end: 'stop', got: 0 }, { log: '', steps: 8 * 60 + 50, end: 'time', got: 0 }]) assert.ok(R.sharkCheck(m, 'X', bad).why, JSON.stringify(bad));
  assert.equal(E.applyMove(clone(m), 'X', { log: '', steps: 5, end: 'won', got: 16 }, E.makeRng('a')).ok, false);
  const left = E.applyMove(m, 'X', { log: '', steps: 5, end: 'stop', got: 0 }, E.makeRng('a')); assert.deepEqual([left.ok, left.outcome, left.note], [true, 'continue', 'none'], 'a round left at once: nothing eaten, the turn passes');
  assert.equal(m.n.X, 1);
});
test('shark: what is eaten stays eaten: the next round has that many fewer; the other colour\'s count stays (a pond each)', () => {
  const m = mini(11); let total = 0;
  for (let k = 0; k < 4 && total < 16; k++) {
    const r = go(m, 'X', 'k' + k), res = E.applyMove(m, 'X', r.move, E.makeRng('a'));
    assert.equal(res.ok, true); total = m.ate.X; assert.equal(total, r.sim.ate); assert.equal(m.n.X, k + 1);
    assert.deepEqual([m.last.by, m.last.to, m.last.steps, m.last.try], ['X', total, r.move.steps, k]);
    if (res.outcome !== 'continue') break;
    const next = R.sharkStart(m, 'X'); assert.equal(next.balls.filter(b => b.k === 0).length, 16 - total); assert.equal(next.balls.filter(b => b.k === 1).length, 12);
  }
  assert.ok(total > 0); assert.equal(m.ate.O, 0);
});
test('shark: first to eat all of their own takes the square; one shared pond: the other colour is what the other player has left', () => {
  const m = mini(21, { balls: 3, hazards: 0 }), r = go(m, 'X', 1), res = E.applyMove(m, 'X', r.move, E.makeRng('a'));
  assert.deepEqual([r.move.end, res.outcome, res.note, m.ate.X], ['won', 'win', 'won', 3]);
  const sh = mini(22, { boards: 'shared', balls: 6 });
  assert.equal(R.sharkStart(sh, 'X').balls.filter(b => b.k === 1).length, 6); sh.ate.O = 4;
  assert.equal(R.sharkStart(sh, 'X').balls.filter(b => b.k === 1).length, 2, 'the other player has two left: two in this pond'); assert.equal(R.sharkStart(sh, 'O').balls.filter(b => b.k === 1).length, 6);
  assert.equal(R.sharkHazards(sh, 'X'), 2);
});
test('shark: equal turns (a setting, a pond each): the first to clear with a round more played waits for one answer; both clear: a draw; else the first\'s; never answered: the first\'s', () => {
  const T = { balls: 3, hazards: 0, even: 'on' }, rng = E.makeRng('a');
  const start = s => { const m = mini(s, T), r = go(m, 'X', 1), res = E.applyMove(m, 'X', r.move, rng); assert.deepEqual([res.outcome, res.note, m.final], ['continue', 'reached', { by: 'X' }]); return m; };
  const a = start(31), ra = E.applyMove(a, 'O', go(a, 'O', 2).move, rng); assert.deepEqual([ra.outcome, ra.note, a.final], ['draw', 'tie', null]);
  const b = start(32), rb = E.applyMove(b, 'O', { log: '', steps: 0, end: 'stop', got: 0 }, rng); assert.deepEqual([rb.outcome, rb.winner, rb.note], ['win', 'X', 'held']);
  const c = start(33), again = go(c, 'X', 3); assert.deepEqual([again.move.steps, again.move.end], [0, 'won'], 'nothing left to eat');
  const rc = E.applyMove(c, 'X', again.move, rng); assert.deepEqual([rc.outcome, rc.winner, rc.note], ['win', undefined, 'unanswered']);
  const d = mini(34, T); E.applyMove(d, 'X', { log: '', steps: 0, end: 'stop', got: 0 }, rng); E.applyMove(d, 'O', go(d, 'O', 1).move, rng); assert.equal(d.final, null);   // (O clears as the second to move: the rounds are level, no answer owed)
  const e = mini(35, T); E.applyMove(e, 'X', { log: '', steps: 0, end: 'stop', got: 0 }, rng); const re = E.applyMove(e, 'O', go(e, 'O', 1).move, rng); assert.deepEqual([re.outcome, re.note], ['win', 'won']);
  const off = mini(36, { balls: 3, hazards: 0 }), ro = E.applyMove(off, 'X', go(off, 'X', 1).move, rng); assert.equal(ro.outcome, 'win', 'off (the default): the square at once');
  assert.equal(R.sharkCfg(mini(37, { even: 'on', boards: 'shared' })).even, false, 'one shared pond: no equal turns');
});
test('shark: the computer plays a legal round at every level, and a better hand eats more', () => {
  const avg = { easy: 0, normal: 0, hard: 0 }, N = 60;
  for (const level of ['easy', 'normal', 'hard']) for (let s = 0; s < N; s++) {
    const m = mini(200 + s), b = A.best(E.publicMini(m, 'X'), 'X', E.makeRng('ai' + level + s), {}, { level, until: null });
    const res = E.applyMove(m, 'X', b.move, E.makeRng('a')); assert.equal(res.ok, true, level); avg[level] += m.ate.X / N;
    assert.ok(b.move.steps <= 8 * 60 && b.move.steps > 0);
  }
  assert.ok(avg.hard > avg.normal && avg.normal > avg.easy, JSON.stringify(avg));
  assert.ok(avg.normal > 2 && avg.normal < 11, `a round eats a few (${avg.normal.toFixed(1)})`);
  const m = mini(1); assert.ok(A.needs(m, 'X') >= 1); m.ate.X = 15; assert.equal(A.needs(m, 'X'), 1);
  const rnd = R.randomMove(mini(2), 'O', E.makeRng('r')); assert.equal(R.sharkCheck(mini(2), 'O', rnd).why, null);
});
test('shark: nothing hidden; the inputs ride the move, not the square; the flash carries the round; a timeout plays nothing; the server holds a round to the turn\'s time', () => {
  const m = mini(41), r = go(m, 'X', 9);
  const T = 1e12, ms = Math.round(r.move.steps * 1000 / R.SHK.hz);
  assert.equal(R.sharkRaw(r.move), ms);
  assert.equal(onlineCheck(m, 'X', r.move, T, T - ms - 1000), null); assert.deepEqual(onlineCheck(m, 'X', r.move, T, T - ms + E.RUN.clockSlackMs + 1), { why: 'fast' });
  const noLog = Object.assign({}, r.move); delete noLog.log; assert.deepEqual(onlineCheck(m, 'X', noLog, T, T - 60000), { why: 'log' }); assert.deepEqual(onlineCheck(m, 'X', 'auto', T, T - 60000), { why: 'auto' });
  const res = E.applyMove(m, 'X', r.move, E.makeRng('a')); assert.equal(res.ok, true);
  assert.equal(m.last.log, r.move.log); assert.equal(E.publicMini(m, 'O').last.log, undefined); assert.deepEqual(E.publicMini(m, 'O').ate, m.ate);
  const f = {}; R.moveFlash(r.move, 'X', null, null, m, f);
  assert.deepEqual([f.sk.by, f.sk.steps, f.sk.to, f.sk.from, f.sk.try, f.sk.of], ['X', r.move.steps, m.ate.X, 0, 0, 16]); assert.equal(f.sk.log, r.move.log);
  const before = R.sharkBefore(m, f.sk); assert.deepEqual([before.ate.X, before.n.X], [0, 0]); assert.equal(R.sharkCheck(before, 'X', r.move).why, null, 'the replay starts from the square as it was');
  assert.ok(R.flashMs(f, 0, false) >= 500 + R.sharkMs(f.sk)); assert.ok(R.sharkMs(f.sk) <= R.SHK.replayMax); assert.ok(R.flashMs(f, 0, true) > R.flashMs(f, 0, false));
  assert.equal(R.timeoutClose(m, 'O'), null); assert.equal(timeoutClose(m, 'O'), null);
});
