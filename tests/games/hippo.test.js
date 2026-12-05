'use strict';
// Hippo Gobble (the December 2026 rework: the hippo fixed at its bank, lunging): its rules and AI, test by test
// (npm test). The engine is the one the page and the server run.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const E = require('../engine.js');
const R = require('../../src/games/hippo/rules.js');
const A = require('../../src/games/hippo/ai.js');
const M = require('../../src/games/hippo/meta.js');
const { timeoutClose } = require('../../src/core/board.js');
const { onlineCheck } = require('../../src/core/verify.js');
const clone = v => JSON.parse(JSON.stringify(v));
const mini = (seed, tune) => { E.setTune('hippo', tune || null); try { return E.newMini('hippo', E.makeRng('hp-' + (seed || 1))); } finally { E.setTune('hippo', null); } };
const go = (m, p, seed, level) => R.hippoAi(m, p, E.makeRng('go-' + seed), R.hippoHand(m, level || 'normal'));
const Q = R.HIP.Q, MID = R.HIP.aims;
// A round's start with every piece parked in the top corner, still (for tests of single bites).
const quiet = (m, p) => { const sim = R.hippoStart(m, p); for (const b of sim.balls) { b.x = sim.rad; b.y = sim.rad; b.vx = 0; b.vy = 0; } return sim; };
// One lunge played to its snap: the steps' events.
const lunge = (sim, v) => { const ev = []; R.hippoStep(sim, v); ev.push(...sim.ev); for (let k = 1; k < sim.out; k++) { R.hippoStep(sim, null); ev.push(...sim.ev); } return ev; };
const rest = sim => { while (!R.hippoReady(sim) && !sim.end) R.hippoStep(sim, null); };

test('hippo: Admin only, skill, a race, real time, a 60 s turn, 1.44.0; its settings; v 2, and a square from before is dealt again', () => {
  assert.deepEqual([M.release, M.category, M.minVersion, M.placeholder, M.superChaos, M.realTime, M.turnSecs, M.format], ['admin', 'skill', '1.44.0', false, false, true, 60, 'race']);
  assert.equal(M.info.name, 'Hippo Gobble'); assert.equal(M.explainer.name, 'Hippo Gobble');
  assert.ok(E.TYPES.includes('hippo') && E.TEST_TYPES.includes('hippo') && E.TIMED_RUN_TYPES.includes('hippo'));
  assert.ok(!E.FIND_MATCH_HOLD.includes('hippo'), 'the server plays the round through again: not held out of Find Match');
  for (const k of ['secs', 'balls', 'hazards', 'speed', 'reach', 'bite', 'aim', 'lunge', 'cooldown', 'penalty', 'boards', 'even', 'aiReact', 'aiErr', 'aiCare', 'aiReactHard', 'aiErrEasy']) assert.ok(M.TUNE.some(f => f.k === k), k);
  const def = k => M.TUNE.find(f => f.k === k).def;
  assert.deepEqual([def('secs'), def('balls'), def('hazards'), def('penalty'), def('boards'), def('even'), def('reach'), def('bite'), def('cooldown')], [8, 12, 12, 1, 'race', 'off', 52, 28, 900]);
  for (const f of ['rules.js', 'ai.js', 'meta.js', 'view.js']) assert.ok(!/hungry/i.test(fs.readFileSync(path.join(__dirname, '../../src/games/hippo', f), 'utf8')), f);
  const m = mini(1); assert.deepEqual([m.v, m.ate, m.n, m.final], [2, { X: 0, O: 0 }, { X: 0, O: 0 }, null]);
  assert.equal(R.stale(m), false); assert.equal(R.stale({ type: 'hippo', seed: 5, ate: { X: 3, O: 1 }, n: { X: 1, O: 1 }, final: null, last: null }), true, 'the swimming hippo\'s square: dealt again');
  const old = { id: 'st', turn: 'X', squares: Array.from({ length: 9 }, (_, i) => ({ owner: null, mini: i ? E.newMini('ttt', E.makeRng('t' + i)) : { type: 'hippo', seed: 5, ate: { X: 3, O: 1 }, n: { X: 1, O: 1 }, final: null, last: null } })) };
  const full = E.fullState({ state: clone(old) }); assert.deepEqual([full.squares[0].mini.type, full.squares[0].mini.v, full.squares[0].mini.ate], ['hippo', 2, { X: 0, O: 0 }], 'as the record is read');
  const txt = M.explainer.play + M.explainer.win; for (const k of ['{secs}', '{balls}', '{penaltyText}']) assert.ok(txt.includes(k), k);
  assert.match(M.explainVars({ penalty: 1, aim: 34 }).penaltyText, /one of yours goes back/); assert.match(M.explainVars({ penalty: 0, aim: 0 }).penaltyText, /spat back out/); assert.equal(M.explainVars({ penalty: 1, aim: 0 }).aimText, '');
});
test('hippo: a round\'s start: the player\'s food left and the other mark\'s, all over the pond above the bank, moving; the hippo ready', () => {
  for (let s = 0; s < 40; s++) {
    const m = mini(s);
    for (const p of ['X', 'O']) {
      const sim = R.hippoStart(m, p);
      assert.equal(sim.balls.filter(b => b.k === 0).length, 12); assert.equal(sim.balls.filter(b => b.k === 1).length, 12);
      assert.equal(R.hippoReady(sim), true); assert.deepEqual([sim.L, sim.cool, sim.end], [null, 0, null]);
      for (const b of sim.balls) {
        assert.ok(Number.isInteger(b.x) && Number.isInteger(b.y) && Number.isInteger(b.vx) && Number.isInteger(b.vy) && (b.vx || b.vy), 'whole numbers, moving');
        assert.ok(b.x >= sim.rad && b.x <= sim.W - sim.rad && b.y >= sim.rad && b.y <= R.HIP.floor * Q - sim.rad, 'in the pond, above the bank');
        const v = Math.hypot(b.vx, b.vy) * R.HIP.hz / Q; assert.ok(v > 24 * 0.75 && v < 24 * 1.25, `its speed about the setting (${v.toFixed(1)})`);
      }
    }
    assert.notDeepEqual(R.hippoStart(m, 'X').balls, R.hippoStart(m, 'O').balls, 'a pond each');
    const m2 = clone(m); m2.n.X = 1; assert.notDeepEqual(R.hippoStart(m, 'X').balls, R.hippoStart(m2, 'X').balls, 'every round its own');
    assert.deepEqual(R.hippoStart(m, 'X').balls, R.hippoStart(clone(m), 'X').balls, 'the same wherever it is worked out');
  }
  const all = []; for (let s = 0; s < 30; s++) for (const b of R.hippoStart(mini(s), 'X').balls) all.push(b);
  assert.ok(all.some(b => b.x < 25 * Q) && all.some(b => b.x > 75 * Q) && all.some(b => b.y < 20 * Q) && all.some(b => b.y > 75 * Q), 'everywhere');
});
test('hippo: the food bounces off the banks and never leaves the pond; the round ends on its timer; a round with no lunge eats nothing', () => {
  const m = mini(7), sim = R.hippoStart(m, 'X'); let turns = 0;
  while (!sim.end) { const b = sim.balls[20], vx = b.vx, vy = b.vy; R.hippoStep(sim, null); if (b.vx !== vx || b.vy !== vy) turns++; for (const q of sim.balls) assert.ok(q.x >= sim.rad && q.x <= sim.W - sim.rad && q.y >= sim.rad && q.y <= sim.F - sim.rad); }
  assert.ok(turns >= 1, 'a piece comes back off the banks'); assert.deepEqual([sim.end, sim.n, sim.ate, sim.lunges], ['time', 8 * 60, 0, 0]);
  const n = sim.n; R.hippoStep(sim, MID); assert.equal(sim.n, n, 'over: nothing more');
  assert.equal(R.hippoMaxSteps(R.hippoCfg(mini(7, { secs: 10 }))), 600, 'the round timer is the setting');
});
test('hippo: the hippo never moves: a lunge lands `reach` out from its neck, aimed to the side by the tap, never further than the aim setting', () => {
  const m = mini(2), c = R.hippoCfg(m), px = R.HIP.px * Q, py = R.HIP.py * Q;
  assert.deepEqual(R.hippoBite(c, MID), [px, py - 52 * Q], 'straight ahead');
  for (let v = 0; v <= 2 * MID; v++) { const [x, y] = R.hippoBite(c, v); assert.ok(Math.abs(Math.hypot(x - px, y - py) - 52 * Q) <= 1, 'always its reach from the neck'); assert.ok(Math.abs(x - px) <= 34 * Q && y < py && Number.isInteger(x) && Number.isInteger(y)); }
  assert.deepEqual(R.hippoBite(c, 0)[0], px - 34 * Q); assert.deepEqual(R.hippoBite(c, 2 * MID)[0], px + 34 * Q); assert.deepEqual(R.hippoBite(c, 99), R.hippoBite(c, 2 * MID));
  assert.equal(R.hippoAim(c, 50, 40), MID, 'a tap straight ahead'); assert.ok(R.hippoAim(c, 20, 60) < MID && R.hippoAim(c, 80, 60) > MID, 'a tap to a side aims that way');
  assert.equal(R.hippoAim(c, 0, 100), 0); assert.equal(R.hippoAim(c, 100, 100), 2 * MID, 'held to what it can reach'); assert.equal(R.hippoAim(c, 10, 109), MID, 'a tap level with the hippo: straight ahead');
  const [bx, by] = R.hippoBite(c, R.hippoAim(c, 70, 65)), d = Math.hypot(70 - R.HIP.px, R.HIP.py - 65), want = [R.HIP.px + (70 - R.HIP.px) * 52 / d, R.HIP.py - (R.HIP.py - 65) * 52 / d];
  assert.ok(Math.hypot(bx / Q - want[0], by / Q - want[1]) < 2, 'the bite lands on the line from the hippo through the tap');
  const straight = R.hippoCfg(mini(2, { aim: 0 })); assert.equal(R.hippoAim(straight, 5, 40), MID); assert.deepEqual(R.hippoBite(straight, 3), R.hippoBite(straight, MID), 'aim 0: straight ahead only');
  const far = R.hippoCfg(mini(2, { reach: 70, bite: 30 })); assert.deepEqual(R.hippoBite(far, MID), [px, py - 70 * Q]); assert.equal(R.hippoStart(mini(2, { bite: 30 }), 'X').R, Math.round((15 + R.HIP.ball / 2) * Q), 'reach and bite width are settings');
  const sim = quiet(m, 'X'); R.hippoStep(sim, 5);
  assert.deepEqual(R.hippoMouth(sim, 0).slice(2), [0]); const at = R.hippoMouth(sim, sim.out); assert.deepEqual([Math.round(at[0]), Math.round(at[1]), at[2]], [sim.L.bx, sim.L.by, 1], 'the head is at the bite when the jaws snap');
  assert.equal(R.hippoMouth(sim, sim.out + R.HIP.hold + R.HIP.back)[2], 0, 'and back at rest after');
});
test('hippo: a bite: food in the wide bite zone when the jaws snap is caught; its own mark is eaten for good; outside the zone, or before the snap, nothing', () => {
  const m = mini(3), sim = quiet(m, 'X'), own = sim.balls.filter(b => b.k === 0), [bx, by] = R.hippoBite(sim.c, MID);
  own[0].x = bx; own[0].y = by; own[1].x = bx + sim.R - 20; own[1].y = by; own[2].x = bx; own[2].y = by - sim.R - 40;
  R.hippoStep(sim, MID); assert.deepEqual(sim.ev, [['lunge', -1]]); assert.equal(sim.ate, 0, 'nothing until the jaws snap'); assert.equal(R.hippoReady(sim), false);
  for (let k = 1; k < sim.out - 1; k++) { R.hippoStep(sim, null); assert.deepEqual(sim.ev, []); }
  R.hippoStep(sim, null);
  assert.deepEqual(sim.ev, [['eat', sim.balls.indexOf(own[0])], ['eat', sim.balls.indexOf(own[1])]], 'both in the zone, in one bite');
  assert.deepEqual([own[0].on, own[1].on, own[2].on, sim.ate, sim.got, sim.end], [false, false, true, 2, 2, null]);
  rest(sim); assert.deepEqual(lunge(sim, 0).map(e => e[0]), ['lunge', 'miss'], 'a bite on empty water');
  assert.equal(sim.lunges, 2);
});
test('hippo: the lunge cooldown: a tap before it is over does nothing; the wait is the setting', () => {
  const m = mini(4), sim = quiet(m, 'X');
  R.hippoStep(sim, MID); const n0 = sim.n - 1;
  for (let k = 0; k < 20; k++) { R.hippoStep(sim, 3); assert.ok(!sim.ev.some(e => e[0] === 'lunge')); }
  assert.equal(sim.lunges, 1); assert.equal(sim.L === null || sim.L.v === MID, true, 'the lunge under way is the first tap\'s');
  rest(sim); assert.equal(sim.n - n0, Math.round(900 * 60 / 1000), 'ready again 900 ms after the tap');
  R.hippoStep(sim, 3); assert.equal(sim.lunges, 2);
  const quick = R.hippoStart(mini(4, { cooldown: 200, lunge: 100 }), 'X'); assert.equal(quick.cd, quick.out + R.HIP.hold + R.HIP.back, 'never shorter than the lunge itself'); assert.equal(quick.out, 6);
});
test('hippo: the other mark in a bite is a penalty and never ends the round: one of its own goes back into the pond (the default); 0: none; 2: two; nothing eaten: nothing to put back', () => {
  const m = mini(5), sim = quiet(m, 'X'), own = sim.balls.filter(b => b.k === 0), haz = sim.balls.filter(b => b.k === 1), [bx, by] = R.hippoBite(sim.c, MID);
  haz[0].x = bx; haz[0].y = by; haz[0].vx = 20; haz[0].vy = 30;
  assert.deepEqual(lunge(sim, MID).map(e => e[0]), ['lunge', 'bite']); assert.deepEqual([sim.end, sim.ate, sim.bites, sim.spat, sim.balls.length], [null, 0, 1, 0, 24], 'nothing eaten yet: nothing to put back; the round goes on');
  assert.equal(haz[0].on, true, 'the other mark stays in the pond'); assert.ok(haz[0].vy < 0, 'spat out, up the pond');
  haz[0].x = sim.rad; haz[0].y = sim.rad; haz[0].vx = 0; haz[0].vy = 0; rest(sim);
  own[0].x = bx; own[0].y = by; own[1].x = bx + 300; own[1].y = by; lunge(sim, MID); assert.equal(sim.ate, 2); rest(sim);
  haz[0].x = bx; haz[0].y = by; own[2].x = bx - 300; own[2].y = by;
  const ev = lunge(sim, MID).map(e => e[0]); assert.deepEqual(ev, ['lunge', 'eat', 'bite', 'spit'], 'its own first, then the penalty');
  assert.deepEqual([sim.end, sim.ate, sim.got, sim.bites, sim.spat, sim.balls.length], [null, 2, 3, 2, 1, 25]);
  const back = sim.balls[24]; assert.deepEqual([back.k, back.on], [0, true], 'the piece put back is its own mark, in play'); assert.ok(back.vy < 0 && Number.isInteger(back.vx) && Number.isInteger(back.vy));
  assert.ok(sim.n < sim.max, 'the round is still on'); assert.ok(!R.HIP_ENDS.includes('bite'));
  const none = quiet(mini(5, { penalty: 0 }), 'O'), o0 = none.balls.filter(b => b.k === 0), h0 = none.balls.find(b => b.k === 1);
  o0[0].x = bx; o0[0].y = by; lunge(none, MID); rest(none); h0.x = bx; h0.y = by; lunge(none, MID); assert.deepEqual([none.ate, none.spat, none.bites, none.end], [1, 0, 1, null], 'penalty 0: nothing put back');
  const two = quiet(mini(5, { penalty: 2 }), 'X'), o2 = two.balls.filter(b => b.k === 0), h2 = two.balls.filter(b => b.k === 1);
  for (const k of [0, 1, 2]) { o2[k].x = bx + k * 100; o2[k].y = by; } lunge(two, MID); rest(two); assert.equal(two.ate, 3);
  h2[0].x = bx; h2[0].y = by; h2[1].x = bx + 200; h2[1].y = by; lunge(two, MID);
  assert.deepEqual([two.ate, two.spat, two.bites, two.balls.length], [0, 3, 2, 27], 'two of the other mark, two each: all three it had go back, never below none');
  assert.equal(R.hippoCfg(mini(5, { penalty: 'end' })).penalty, 1, 'the old setting reads as the default');
});
test('hippo: the same inputs give the same round (the phone, the server, a replay), step for step; a round as sent is checked', () => {
  for (let s = 0; s < 12; s++) {
    const m = mini(100 + s), r = go(m, 'X', s), log = R.hippoUnlog(r.move.log, r.move.steps);
    assert.ok(log && log.length > 0, 'the lunges read back'); assert.equal(typeof r.move.log, 'string'); assert.equal(log.length, r.sim.lunges);
    const a = R.hippoReplay(m, 'X', log, r.move.steps), b = R.hippoReplay(clone(m), 'X', log, r.move.steps);
    assert.deepEqual([a.n, a.ate, a.got, a.spat, a.end], [r.sim.n, r.sim.ate, r.sim.got, r.sim.spat, r.sim.end]); assert.deepEqual(clone(b.balls), clone(a.balls));
    assert.equal(R.hippoCheck(m, 'X', r.move).why, null);
    assert.equal(R.hippoCheck(m, 'X', Object.assign({}, r.move, { got: r.move.got + 1 })).why, 'replay', 'a meal that was not made');
    assert.equal(R.hippoCheck(m, 'X', Object.assign({}, r.move, { end: r.move.end === 'won' ? 'time' : 'won' })).why, 'replay');
    assert.ok(R.hippoCheck(m, 'X', Object.assign({}, r.move, { steps: r.move.steps + 5 })).why, 'steps past its end');
  }
  const m = mini(5);
  for (const bad of [null, 'x', {}, { log: '', steps: -1, end: 'stop', got: 0 }, { log: '', steps: 1.5, end: 'stop', got: 0 }, { log: '', steps: 5, end: 'boom', got: 0 }, { log: '', steps: 5, end: 'bite', got: 0 }, { log: 7, steps: 5, end: 'stop', got: 0 }, { log: '1:zzzzz', steps: 5, end: 'stop', got: 0 }, { log: '1:15', steps: 5, end: 'stop', got: 0 }, { log: '', steps: 8 * 60 + 50, end: 'time', got: 0 }]) assert.ok(R.hippoCheck(m, 'X', bad).why, JSON.stringify(bad));
  assert.equal(E.applyMove(clone(m), 'X', { log: '', steps: 5, end: 'won', got: 12 }, E.makeRng('a')).ok, false);
  const left = E.applyMove(m, 'X', { log: '', steps: 5, end: 'stop', got: 0 }, E.makeRng('a')); assert.deepEqual([left.ok, left.outcome, left.note], [true, 'continue', 'none'], 'a round left at once: nothing eaten, the turn passes');
  assert.equal(m.n.X, 1);
});
test('hippo: progress is kept between turns: the next round has that many fewer; the other mark\'s count stays (a pond each)', () => {
  const m = mini(11); let total = 0;
  for (let k = 0; k < 4 && total < 12; k++) {
    const r = go(m, 'X', 'k' + k), res = E.applyMove(m, 'X', r.move, E.makeRng('a'));
    assert.equal(res.ok, true); total = m.ate.X; assert.equal(total, r.sim.ate); assert.equal(m.n.X, k + 1);
    assert.deepEqual([m.last.by, m.last.to, m.last.steps, m.last.try, m.last.lunges], ['X', total, r.move.steps, k, r.sim.lunges]);
    if (res.outcome !== 'continue') break;
    const next = R.hippoStart(m, 'X'); assert.equal(next.balls.filter(b => b.k === 0).length, 12 - total); assert.equal(next.balls.filter(b => b.k === 1).length, 12);
  }
  assert.ok(total > 0); assert.equal(m.ate.O, 0);
});
test('hippo: first to eat all of their own takes the square, the round ending on that bite; one shared pond: the other mark is what the other player has left', () => {
  const m = mini(21, { balls: 3, hazards: 0, secs: 45 }), r = go(m, 'X', 1), res = E.applyMove(m, 'X', r.move, E.makeRng('a'));
  assert.deepEqual([r.move.end, res.outcome, res.note, m.ate.X], ['won', 'win', 'won', 3]); assert.ok(r.move.steps < 45 * 60);
  const sh = mini(22, { boards: 'shared', balls: 6 });
  assert.equal(R.hippoStart(sh, 'X').balls.filter(b => b.k === 1).length, 6); sh.ate.O = 4;
  assert.equal(R.hippoStart(sh, 'X').balls.filter(b => b.k === 1).length, 2, 'the other player has two left: two in this pond'); assert.equal(R.hippoStart(sh, 'O').balls.filter(b => b.k === 1).length, 6);
  assert.equal(R.hippoHazards(sh, 'X'), 2);
});
test('hippo: equal turns (a setting, a pond each): the first to clear with a round more played waits for one answer; both clear: a draw; else the first\'s; never answered: the first\'s', () => {
  const T = { balls: 3, hazards: 0, even: 'on', secs: 45 }, rng = E.makeRng('a');
  const start = s => { const m = mini(s, T), r = go(m, 'X', 1), res = E.applyMove(m, 'X', r.move, rng); assert.deepEqual([res.outcome, res.note, m.final], ['continue', 'reached', { by: 'X' }]); return m; };
  const a = start(31), ra = E.applyMove(a, 'O', go(a, 'O', 2).move, rng); assert.deepEqual([ra.outcome, ra.note, a.final], ['draw', 'tie', null]);
  const b = start(32), rb = E.applyMove(b, 'O', { log: '', steps: 0, end: 'stop', got: 0 }, rng); assert.deepEqual([rb.outcome, rb.winner, rb.note], ['win', 'X', 'held']);
  const c = start(33), again = go(c, 'X', 3); assert.deepEqual([again.move.steps, again.move.end], [0, 'won'], 'nothing left to eat');
  const rc = E.applyMove(c, 'X', again.move, rng); assert.deepEqual([rc.outcome, rc.winner, rc.note], ['win', undefined, 'unanswered']);
  const d = mini(34, T); E.applyMove(d, 'X', { log: '', steps: 0, end: 'stop', got: 0 }, rng); E.applyMove(d, 'O', go(d, 'O', 1).move, rng); assert.equal(d.final, null);   // (O clears as the second to move: the rounds are level, no answer owed)
  const off = mini(36, { balls: 3, hazards: 0, secs: 45 }), ro = E.applyMove(off, 'X', go(off, 'X', 1).move, rng); assert.equal(ro.outcome, 'win', 'off (the default): the square at once');
  assert.equal(R.hippoCfg(mini(37, { even: 'on', boards: 'shared' })).even, false, 'one shared pond: no equal turns');
});
test('hippo: the computer plays a legal round at every level, and a better hand gains more', () => {
  const avg = { easy: 0, normal: 0, hard: 0 }, N = 80;
  for (const level of ['easy', 'normal', 'hard']) for (let s = 0; s < N; s++) {
    const m = mini(200 + s), b = A.best(E.publicMini(m, 'X'), 'X', E.makeRng('ai' + level + s), {}, { level, until: null });
    const res = E.applyMove(m, 'X', b.move, E.makeRng('a')); assert.equal(res.ok, true, level); avg[level] += m.ate.X / N;
    assert.ok(b.move.steps <= 8 * 60 && b.move.steps > 0);
  }
  assert.ok(avg.hard > avg.normal && avg.normal > avg.easy, JSON.stringify(avg));
  assert.ok(avg.normal > 1.5 && avg.normal < 9, `a round gains a few (${avg.normal.toFixed(1)})`);
  const m = mini(1); assert.ok(A.needs(m, 'X') >= 1); m.ate.X = 11; assert.equal(A.needs(m, 'X'), 1);
  const rnd = R.randomMove(mini(2), 'O', E.makeRng('r')); assert.equal(R.hippoCheck(mini(2), 'O', rnd).why, null);
});
test('hippo: nothing hidden; the inputs ride the move, not the square; the flash carries the round; a timeout plays nothing; the server holds a round to the turn\'s time', () => {
  const m = mini(41), r = go(m, 'X', 9);
  const T = 1e12, ms = Math.round(r.move.steps * 1000 / R.HIP.hz);
  assert.equal(R.hippoRaw(r.move), ms);
  assert.equal(onlineCheck(m, 'X', r.move, T, T - ms - 1000), null); assert.deepEqual(onlineCheck(m, 'X', r.move, T, T - ms + E.RUN.clockSlackMs + 1), { why: 'fast' });
  const noLog = Object.assign({}, r.move); delete noLog.log; assert.deepEqual(onlineCheck(m, 'X', noLog, T, T - 60000), { why: 'log' }); assert.deepEqual(onlineCheck(m, 'X', 'auto', T, T - 60000), { why: 'auto' });
  const res = E.applyMove(m, 'X', r.move, E.makeRng('a')); assert.equal(res.ok, true);
  assert.equal(m.last.log, r.move.log); assert.equal(E.publicMini(m, 'O').last.log, undefined); assert.deepEqual(E.publicMini(m, 'O').ate, m.ate);
  const f = {}; R.moveFlash(r.move, 'X', null, null, m, f);
  assert.deepEqual([f.hg.by, f.hg.steps, f.hg.to, f.hg.from, f.hg.try, f.hg.of], ['X', r.move.steps, m.ate.X, 0, 0, 12]); assert.equal(f.hg.log, r.move.log);
  const before = R.hippoBefore(m, f.hg); assert.deepEqual([before.ate.X, before.n.X], [0, 0]); assert.equal(R.hippoCheck(before, 'X', r.move).why, null, 'the replay starts from the square as it was');
  assert.ok(R.flashMs(f, 0, false) >= 500 + R.hippoMs(f.hg)); assert.ok(R.hippoMs(f.hg) <= R.HIP.replayMax); assert.ok(R.flashMs(f, 0, true) > R.flashMs(f, 0, false));
  assert.equal(R.timeoutClose(m, 'O'), null); assert.equal(timeoutClose(m, 'O'), null);
});
