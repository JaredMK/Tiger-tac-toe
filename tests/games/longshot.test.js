'use strict';
// Long Shot (December 2026): its rules and computer (npm test).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const E = require('../engine.js');
const R = require('../../src/games/longshot/rules.js');
const M = require('../../src/games/longshot/meta.js');
const A = require('../../src/games/longshot/ai.js');

const LS = R.LS, clone = x => JSON.parse(JSON.stringify(x));
// A square with a course of our making (things: [kind, x, y] in order), both cannons at the start.
const course = (it, len = 800) => { const m = E.newMini('longshot', E.makeRng('c')); m.it = it.length ? it : [['t', 790, 0]]; m.len = len; m.at = { X: 0, O: 0 }; return m; };
const fly = (m, mv, from = 0) => R.lsFly(R.lsCfg(m), m.it, from, mv);

test('longshot: Admin only, skill, shared; its settings; the deal: a course in order, nothing near the start or the finish, things on a level kept apart', () => {
  assert.deepEqual([M.release, M.category, M.placeholder, M.info.name, M.format], ['admin', 'skill', false, 'Long Shot', 'shared']);
  assert.ok(E.cmpVersion(M.minVersion, E.CLIENT_VERSION) <= 0);
  for (const f of E.gameFields('longshot')) assert.equal(R.LS_DEF[f.k], f.def, `${f.k}: the rules' default is the setting's`);
  for (let g = 0; g < 200; g++) {
    const m = E.newMini('longshot', E.makeRng('d' + g));
    assert.deepEqual([m.v, m.len, m.at, m.n, m.sp, m.final, m.last], [3, 2000, { X: 0, O: 0 }, { X: 0, O: 0 }, 0, null, null]);
    assert.ok(Number.isInteger(m.seed));
    const count = k => m.it.filter(q => q[0] === k).length;
    assert.deepEqual(['s', 't', 'k', 'b', 'r'].map(count), [20, 11, 10, 17, 4]);
    for (let i = 0; i < m.it.length; i++) {
      const q = m.it[i]; assert.ok(Number.isInteger(q[1]) && Number.isInteger(q[2]) && q[1] >= LS.first && q[1] <= m.len - LS.tail, `at ${q[1]}`);
      if (i) assert.ok(q[1] >= m.it[i - 1][1], 'in order along the course');
      assert.ok('stk'.includes(q[0]) ? q[2] === 0 : q[2] >= 9 && q[2] <= 27, `${q[0]} at height ${q[2]}`);
    }
    for (const lvl of ['stk', 'br']) { const xs = m.it.filter(q => lvl.includes(q[0])).map(q => q[1]); for (let i = 1; i < xs.length; i++) assert.ok(xs[i] - xs[i - 1] >= 11, `two on a level ${xs[i] - xs[i - 1]} apart`); }
  }
});

test('longshot: the two sweeps: each runs there and back between its ends, both from the same moment; a square from before is dealt again', () => {
  assert.deepEqual([0, 250, 500, 750, 1000, 1250].map(ms => R.lsWave(ms, 1000)), [0, 0.5, 1, 0.5, 0, 0.5]);
  const c = R.lsCfg(E.newMini('longshot', E.makeRng('sw'))); assert.deepEqual([c.aimMs, c.powMs], [1700, 1100]);
  let lo = [99, 999], hi = [0, 0], turned = 0, was = null;
  for (let ms = 0; ms < 6000; ms += 7) { const s = R.lsSweep(c, ms); assert.ok(R.lsOk(s), JSON.stringify(s)); lo = [Math.min(lo[0], s.a), Math.min(lo[1], s.p)]; hi = [Math.max(hi[0], s.a), Math.max(hi[1], s.p)]; if (was && Math.abs(s.a - was.a) > 2) turned++; was = s; }
  assert.deepEqual([lo, hi, turned], [[LS.amin, LS.pmin], [LS.amax, LS.pmax], 0], 'every angle and power can be stopped on, and the barrel never jumps');
  assert.equal(R.stale({ v: 2 }), true); assert.equal(R.stale(E.newMini('longshot', E.makeRng('st'))), false);
});

test('longshot: a move is an angle and a power, whole numbers in range; anything else is refused and changes nothing', () => {
  const m = E.newMini('longshot', E.makeRng('v')), was = clone(m);
  for (const bad of [null, 5, 'fire', [], {}, { a: 45 }, { a: 45, p: 80, x: 1 }, { a: 45.5, p: 80 }, { a: 9, p: 80 }, { a: 81, p: 80 }, { a: 45, p: 19 }, { a: 45, p: 101 }, { a: '45', p: 80 }, 'claim']) {
    assert.deepEqual(R.apply(m, 'X', bad, E.makeRng('r')), { ok: false, reason: 'bad' }, JSON.stringify(bad)); assert.deepEqual(m, was);
  }
  assert.ok(R.apply(m, 'X', { a: 10, p: 20 }, E.makeRng('r')).ok);
});

test('longshot: the flight: the same launch twice is the same to the last bit; on bare ground it bounces, slides and stops, always forward; more power goes farther', () => {
  const m = course([]);
  const a = fly(m, { a: 45, p: 100 }), b = fly(m, { a: 45, p: 100 });
  assert.deepEqual(a, b); assert.equal(a.end, 'stop'); assert.deepEqual(a.used, []); assert.ok(a.x > 140 && a.x < 200, `a bare full shot goes ${a.x}`);
  assert.ok(fly(m, { a: 45, p: 60 }).x < fly(m, { a: 45, p: 80 }).x && fly(m, { a: 45, p: 80 }).x < a.x);
  for (let ang = LS.amin; ang <= LS.amax; ang += 7) for (let p = LS.pmin; p <= LS.pmax; p += 16) { const f = fly(m, { a: ang, p }, 300); assert.ok(f.x >= 300 + LS.min && f.n < LS.cap && f.end === 'stop', `${ang}, ${p}: ${f.x}`); }
  const tr = {}; R.lsFly(R.lsCfg(m), m.it, 0, { a: 45, p: 100 }, tr);
  assert.equal(tr.path.length, 2 * (a.n + 2)); for (let i = 2; i < tr.path.length; i += 2) assert.ok(tr.path[i] >= tr.path[i - 2], 'never backwards');
  assert.ok(tr.ev.some(e => e[1] === 'bounce') && tr.ev[tr.ev.length - 1][1] === 'stop');
  const src = fs.readFileSync(path.join(__dirname, '../../src/games/longshot/rules.js'), 'utf8');
  assert.ok(!/Math\.(sin|cos|tan|atan|atan2|pow|exp|log|random)\b/.test(src), 'plain arithmetic alone: the same on every phone and the server');
});

test('longshot: the things: spikes stop a cat dead, a trampoline throws it on, a keg and a sky bomb blast it farther and are used up, a rocket carries it', () => {
  const bare = course([]), base = fly(bare, { a: 45, p: 100 }), land = (() => { const tr = {}; R.lsFly(R.lsCfg(bare), bare.it, 0, { a: 45, p: 100 }, tr); return tr.ev.find(e => e[1] === 'bounce')[2]; })();
  const at = Math.round(land);
  const sp = fly(course([['s', at, 0]]), { a: 45, p: 100 }); assert.equal(sp.end, 'spike'); assert.equal(sp.hits.s, 1); assert.ok(Math.abs(sp.x - land) < 1 && sp.x < base.x);
  const tp = fly(course([['t', at, 0]]), { a: 45, p: 100 }); assert.equal(tp.hits.t, 1); assert.ok(tp.x > base.x, `a trampoline: ${tp.x} against ${base.x}`); assert.deepEqual(tp.used, []);
  const kg = fly(course([['k', at + 2, 0]]), { a: 45, p: 100 }); assert.equal(kg.hits.k, 1); assert.deepEqual(kg.used, [0]); assert.ok(kg.x > base.x + 15, `a keg: ${kg.x}`);
  // a sky bomb and a rocket on the way up
  const tr = {}; R.lsFly(R.lsCfg(bare), bare.it, 0, { a: 45, p: 100 }, tr); const k = 60, px = Math.round(tr.path[2 * k]), py = Math.round(tr.path[2 * k + 1]);
  const bm = fly(course([['b', px, py]]), { a: 45, p: 100 }); assert.equal(bm.hits.b, 1); assert.deepEqual(bm.used, [0]); assert.ok(bm.x > base.x + 5, `a sky bomb: ${bm.x}`);
  const rk = fly(course([['r', px, py]]), { a: 45, p: 100 }); assert.equal(rk.hits.r, 1); assert.deepEqual(rk.used, [0]); assert.ok(rk.x > base.x + 10, `a rocket: ${rk.x}`);
  // a slide into spikes stops there; a low shot over them is fine
  const far = fly(course([['s', Math.round(base.x) - 3, 0]]), { a: 45, p: 100 }); assert.equal(far.end, 'spike'); assert.ok(far.x <= base.x);
});

test('longshot: a launch moves the cannon to where the cat stopped; what was used up is replaced near where it stood, by the square\'s seed alone', () => {
  const m = course([['k', 20, 0], ['s', 400, 0], ['t', 500, 0]]), twin = clone(m);
  const r = R.apply(m, 'X', { a: 12, p: 100 }, E.makeRng('one')), r2 = R.apply(twin, 'X', { a: 12, p: 100 }, E.makeRng('another'));
  assert.ok(r.ok && r.outcome === 'continue'); assert.deepEqual(m, twin, 'nothing by chance at a move');
  assert.equal(m.last.hits.k, 1); assert.equal(m.at.X, m.last.to); assert.ok(m.at.X > 20); assert.deepEqual([m.at.O, m.n, m.sp], [0, { X: 1, O: 0 }, 1]);
  const kegs = m.it.filter(q => q[0] === 'k'); assert.equal(kegs.length, 1, 'a new keg for the one used up');
  assert.ok(Math.abs(kegs[0][1] - 20) <= LS.near && kegs[0][1] >= LS.first && Math.abs(kegs[0][1] - m.at.X) >= 10 && Math.abs(kegs[0][1] - m.at.O) >= 10, `the new keg at ${kegs[0][1]}`);
  assert.deepEqual(m.last.it0, [['k', 20, 0], ['s', 400, 0], ['t', 500, 0]], 'the course as it was rides the move');
  assert.deepEqual(m.it.map(q => q[1]), m.it.map(q => q[1]).slice().sort((a, b) => a - b));
  // the next launch starts where the cat stopped
  const from = m.at.X; R.apply(m, 'X', { a: 45, p: 100 }, E.makeRng('r')); assert.equal(m.last.from, from); assert.ok(m.at.X > from);
});

test('longshot: over the line with as many launches as the other player wins at once; a player alone always gets there', () => {
  for (let g = 0; g < 40; g++) {
    const m = E.newMini('longshot', E.makeRng('solo' + g)), rng = E.makeRng('s' + g); let r = null, n = 0;
    // O never plays: X launches at random until the square is X's (over the line with a launch more: the answer never comes, X's next move takes it)
    for (; n < 400; n++) { r = E.applyMove(m, 'X', R.randomMove(m, 'X', rng), rng); assert.ok(r.ok); if (r.outcome !== 'continue') break; }
    assert.equal(r.outcome, 'win'); assert.equal(r.winner || 'X', 'X'); assert.equal(r.note, 'unanswered'); assert.ok(m.final && m.final.by === 'X' && m.at.X >= m.len);
  }
  const m = course([], 80); m.n = { X: 0, O: 1 };
  const r = R.apply(m, 'X', { a: 45, p: 100 }, E.makeRng('r')); assert.deepEqual([r.outcome, r.note], ['win', 'finish']); assert.ok(m.at.X >= 80 && !m.final);
});

test('longshot: equal turns: over the line with a launch more waits for one answer: farther takes it, short of it leaves it, never made it is claimed; off, the line wins at once', () => {
  const start = () => { const m = course([], 80); assert.deepEqual(R.apply(m, 'X', { a: 45, p: 90 }, E.makeRng('r')).note, 'reached'); return m; };
  let m = start(); const x = m.final.x; assert.deepEqual(m.final, { by: 'X', x: m.at.X }); assert.ok(x >= 80 && m.last.reached === 1);
  assert.ok(R.lsWaits(m, 'X') && !R.lsWaits(m, 'O'));
  let r = R.apply(m, 'O', { a: 45, p: 100 }, E.makeRng('r')); assert.deepEqual([r.outcome, r.note, r.winner], ['win', 'passed', undefined]); assert.ok(m.at.O > x && m.last.ans === x);
  m = start(); r = R.apply(m, 'O', { a: 45, p: 60 }, E.makeRng('r')); assert.deepEqual([r.outcome, r.note, r.winner], ['win', 'held', 'X']);
  m = start(); m.at.O = m.final.x - R.lsFly(R.lsCfg(m), m.it, 0, { a: 45, p: 90 }).x; r = R.apply(m, 'O', { a: 45, p: 90 }, E.makeRng('r'));
  if (m.at.O === m.final.x) assert.deepEqual([r.outcome, r.note], ['draw', 'tie']);
  m = start(); assert.equal(R.randomMove(m, 'X', E.makeRng('r')), 'claim'); r = R.apply(m, 'X', 'claim', E.makeRng('r')); assert.deepEqual([r.outcome, r.note], ['win', 'unanswered']); assert.deepEqual(m.last, { by: 'X', claim: 1 });
  m = start(); assert.equal(R.apply(m, 'O', 'claim', E.makeRng('r')).ok, false);
  E.setTune('longshot', { even: 'off' });
  try { const m2 = E.newMini('longshot', E.makeRng('off')); m2.it = [['t', 790, 0]]; m2.len = 80; const r2 = R.apply(m2, 'X', { a: 45, p: 90 }, E.makeRng('r')); assert.deepEqual([r2.outcome, r2.note], ['win', 'finish']); } finally { E.setTune('longshot', null); }
});

test('longshot: nothing is hidden and the flash carries the launch with the course as it was; its time covers the flight', () => {
  const st = E.newMatch(E.makeRng('fl'), { games: ['longshot'] }); st.turn = 'X';
  const mini = st.squares[4].mini; assert.deepEqual(R.publicView(mini), mini);
  assert.ok(E.playMove(st, 4, { a: 40, p: 90 }, E.makeRng('s')).ok);
  const f = st.flash, l = f.ls; assert.ok(l && l.by === 'X' && l.a === 40 && l.p === 90 && Array.isArray(l.it0) && l.len === 2000);
  const T = R.lsTimes(l); assert.equal(T.fire, R.LST.pre); assert.ok(Math.abs(T.fly - l.n / LS.hz * 1000) < 1e-6); assert.equal(R.flashMs(f), T.end); assert.ok(T.end > T.land);
  assert.equal(R.flashMs({ ls: { by: 'X', claim: 1 } }), 0); assert.equal(R.timeoutClose(mini, 'X'), null);
});

test('longshot: the computer: a legal launch at every level, claims an unanswered line, and aims better the higher its level', () => {
  for (const level of ['easy', 'normal', 'hard']) for (let g = 0; g < 6; g++) {
    const m = E.newMini('longshot', E.makeRng('ai' + g)), b = A.best(E.publicMini(m, 'X'), 'X', E.makeRng(level + g), {}, { level });
    assert.ok(R.lsOk(b.move), JSON.stringify(b.move)); assert.ok(b.q >= 0 && b.q <= 1);
  }
  const m = course([], 80); R.apply(m, 'X', { a: 45, p: 90 }, E.makeRng('r'));
  assert.deepEqual(A.best(m, 'X', E.makeRng('c'), {}, { level: 'normal' }), { move: 'claim', q: 1 }); assert.equal(A.needs(m, 'X'), 1);
  const fresh = E.newMini('longshot', E.makeRng('n')); assert.equal(A.needs(fresh, 'X'), 4); fresh.at.X = 1700; assert.equal(A.needs(fresh, 'X'), 1);
  // the mean gain of a first launch by level, over 40 courses
  const gain = level => { let sum = 0; for (let g = 0; g < 40; g++) { const mm = E.newMini('longshot', E.makeRng('lv' + g)), b = A.best(mm, 'X', E.makeRng(level + ':' + g), {}, { level }); sum += R.lsFly(R.lsCfg(mm), mm.it, 0, b.move).x; } return sum / 40; };
  const e = gain('easy'), n = gain('normal'), h = gain('hard'); assert.ok(e < n && n < h, `easy ${e.toFixed(0)}, normal ${n.toFixed(0)}, hard ${h.toFixed(0)}`);
});

test('longshot: whole squares between two computers always end, and the record stays sound', () => {
  for (let g = 0; g < 30; g++) {
    const rng = E.makeRng('whole' + g), m = E.newMini('longshot', rng); let p = 'X', done = false;
    for (let k = 0; k < 200 && !done; k++) {
      const r = E.applyMove(m, p, E.localBest(E.publicMini(m, p), p, rng, {}, { level: ['easy', 'normal', 'hard'][g % 3] }).move, rng); assert.ok(r.ok);
      assert.ok(m.it.length > 0 && m.it.every(q => q.length === 3 && 'stkbr'.includes(q[0]) && Number.isInteger(q[1]) && Number.isInteger(q[2])));
      assert.ok(m.at.X >= 0 && m.at.O >= 0 && !/undefined|NaN|null,/.test(JSON.stringify(m.at)));
      assert.deepEqual(JSON.parse(JSON.stringify(m)), m, 'the record round-trips');
      done = r.outcome !== 'continue'; p = p === 'X' ? 'O' : 'X';
    }
    assert.ok(done, 'the square ended');
  }
});
