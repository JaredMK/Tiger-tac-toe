'use strict';
// Marble Toss (the roll of December 2026, v 3): its rules and computer, and the flick games' shared arithmetic (npm test).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const E = require('../engine.js');
const R = require('../../src/games/marble/rules.js');
const M = require('../../src/games/marble/meta.js');
const F = require('../../src/games/shared/flick.js');

const flat = () => 0.5;
const fresh = seed => E.newMini('marble', E.makeRng(seed || 'a'));
test('marble: Admin only, skill; its settings; the deal: the layout\'s holes with their points, every hole clear of the start strip', () => {
  assert.deepEqual([M.release, M.category, M.placeholder], ['admin', 'skill', false]);
  assert.ok(E.cmpVersion(M.minVersion, '1.62.0') >= 0 && E.cmpVersion(M.minVersion, E.CLIENT_VERSION) <= 0);
  assert.deepEqual(E.gameFields('marble').map(f => f.k), ['marbles', 'target', 'drop', 'pull', 'layout', 'v1', 'v2', 'v3', 'hole', 'rim', 'friction', 'bounce', 'slow', 'power', 'flickMin', 'flickMax', 'aiAng', 'aiPow', 'aiAngHard', 'aiPowHard', 'aiAngEasy', 'aiPowEasy']);
  const m = fresh(), c = R.marbleCfg(m);
  assert.deepEqual([m.v, m.lay, m.holes.length, c.target, c.marbles, m.holes.map(h => h.v)], [3, 'classic', 7, 13, 2, [1, 1, 2, 2, 2, 2, 4]]);
  const rimMax = M.TUNE.find(f => f.k === 'rim').max;
  for (const lay of Object.keys(R.LAYOUTS)) R.LAYOUTS[lay].forEach(([x, y, k], i) => {
    assert.ok(Math.min(x, 100 - x, y, 120 - y) - R.RAD[k] >= rimMax, `${lay}: hole ${i} clear of the widest start strip`);
    R.LAYOUTS[lay].forEach(([x2, y2, k2], j) => { if (j > i) assert.ok(Math.hypot(x - x2, y - y2) >= R.RAD[k] + R.RAD[k2] + 1, `${lay}: holes ${i} and ${j} apart`); });
  });
  E.setTune('marble', { layout: 'ladder', hole: 120 }); try { const t = fresh('b'); assert.deepEqual([t.lay, t.holes.length, t.holes[0].r], ['ladder', 5, 13.2]); } finally { E.setTune('marble', null); }
  assert.equal(E.secretOf(m), null);
});

test('flick: a swipe\'s angle and speed become the move; what is not a move', () => {
  assert.deepEqual(F.flickMove(0.2, 0.95, { flickMin: 0.3, flickMax: 1.6 }), { a: 0.2, p: 0.5 });
  assert.deepEqual(F.flickMove(-2, 9, null), { a: -0.75, p: 1 }); assert.deepEqual(F.flickMove(0, 0.1, null), { a: 0, p: 0 });
  for (const bad of [null, {}, { a: 0 }, { a: 1, p: 0.5 }, { a: 0, p: 1.2 }, { a: '0', p: 0.5 }, { a: NaN, p: 0.5 }, 'x']) assert.equal(F.flickOk(bad), false, JSON.stringify(bad));
  assert.equal(F.flickOk({ a: -0.75, p: 0 }), true);
});

test('marble: a marble is set down anywhere along the walls, on any side, never in the middle; what is not a toss', () => {
  const m = fresh(), c = R.marbleCfg(m);
  for (const [x, y] of [[5, 60], [95, 60], [50, 5], [50, 115], [10, 10], [90, 110], [3.4, 3.4]]) assert.equal(R.marbleStartOk(c, x, y), true, `${x}, ${y}`);
  for (const [x, y] of [[50, 60], [20, 40], [1, 60], [50, 119], [NaN, 5], [-4, 5]]) assert.equal(R.marbleStartOk(c, x, y), false, `${x}, ${y}`);
  assert.deepEqual(R.marbleSnap(c, 50, 80), [50, 110]); assert.deepEqual(R.marbleSnap(c, 30, 60), [10, 60]); assert.deepEqual(R.marbleSnap(c, 80, 55), [90, 55]);
  assert.deepEqual(R.marbleSnap(c, 6, 30), [6, 30], 'a place already in the strip stays'); assert.deepEqual(R.marbleSnap(c, -9, 200), [3.4, 116.6]);
  for (let k = 0; k < 300; k++) { const rng = E.makeRng('s' + k), q = R.marbleSnap(c, rng() * 140 - 20, rng() * 160 - 20); assert.ok(R.marbleStartOk(c, q[0], q[1]), q.join()); }
  const lo = R.marbleFlick(c, 50, 110, 0, -1, 0), hi = R.marbleFlick(c, 50, 110, 0, -9, 1), mid = R.marbleFlick(c, 50, 110, 3, -4, 0.5);
  assert.deepEqual([lo.dy, hi.dy], [-c.vmin, -c.vmax]); assert.ok(Math.abs(Math.hypot(mid.dx, mid.dy) ** 2 - (c.vmin ** 2 + c.vmax ** 2) / 2) < 40, 'even steps of power are even steps of the roll\'s length');
  assert.equal(R.marbleFlick(c, 50, 110, 0, 0, 1), null);
  for (const ok of [lo, hi, mid, R.marbleShot(c, 10, 60, 50, 60, 80)]) assert.equal(R.marbleOk(c, ok), true, JSON.stringify(ok));
  for (const bad of [null, {}, 'go', { a: 0, p: 0.5 }, { x: 50, y: 60, dx: 0, dy: -80 }, { x: 50, y: 110, dx: 0, dy: -5 }, { x: 50, y: 110, dx: 0, dy: -400 }, { x: 50, y: 110, dx: '0', dy: -80 }, { x: 50, y: 110, dx: NaN, dy: -80 }, { x: 50, y: 110, dx: 0 }]) {
    assert.equal(R.marbleOk(c, bad), false, JSON.stringify(bad)); assert.equal(E.applyMove(fresh(), 'X', bad, flat).ok, false, JSON.stringify(bad));
  }
});

test('marble: the roll is plain arithmetic, the same every time: it slows evenly, bounces off the walls and stays on the table', () => {
  const src = fs.readFileSync(path.join(__dirname, '../../src/games/marble/rules.js'), 'utf8').replace(/\/\/.*$/gm, '');
  assert.ok(!/Math\.(random|sin|cos|tan|atan2?|exp|pow|log)\b/.test(src), 'only + - * / and the square root, nothing by chance');
  const m = fresh(), c = R.marbleCfg(m), none = [];
  const soft = R.marbleRun(c, none, 10, 60, 70, 0); assert.ok(Math.abs(soft.x - (10 + 70 * 70 / (2 * c.mu))) < 1 && soft.ev.length === 0, `a roll with no wall in its way stops v²/2μ on (${soft.x})`);
  const wall = R.marbleRun(c, none, 50, 110, 0, -150); assert.deepEqual(wall.ev.map(e => e[1]), ['w', 'w'].slice(0, wall.ev.length)); assert.ok(wall.ev.length >= 1 && wall.ev[0][2] > 60 && wall.y > R.MARB.r, 'off the far wall and back');
  const tr = []; const b = R.marbleRun(c, m.holes, 12, 10, 97, 113, tr); assert.deepEqual(b, R.marbleRun(c, m.holes, 12, 10, 97, 113));
  assert.equal(tr.length % 2, 0); assert.ok(Math.abs(tr[tr.length - 2] - b.x) < 0.06 && Math.abs(tr[tr.length - 1] - b.y) < 0.06, 'the trace ends where the roll does');
  const rng = E.makeRng('roll');
  for (let k = 0; k < 400; k++) {
    const [sx, sy] = R.marbleSnap(c, rng() * 100, rng() * 120), mv = R.marbleShot(c, sx, sy, rng() * 100, rng() * 120, c.vmin + rng() * (c.vmax - c.vmin)), t = [], r = R.marbleRun(c, m.holes, mv.x, mv.y, mv.dx, mv.dy, t);
    assert.ok(r.steps < R.MARB.cap, 'every roll ends');
    for (let i = 0; i < t.length; i += 2) assert.ok(t[i] >= R.MARB.r - 1e-6 && t[i] <= 100 - R.MARB.r + 1e-6 && t[i + 1] >= R.MARB.r - 1e-6 && t[i + 1] <= 120 - R.MARB.r + 1e-6, 'never through a wall');
    for (let i = 2; i < t.length; i += 2) assert.ok(Math.hypot(t[i] - t[i - 2], t[i + 1] - t[i - 1]) < 4, 'never a jump');
    if (r.hole >= 0) assert.ok(Math.hypot(r.x - m.holes[r.hole].x, r.y - m.holes[r.hole].y) <= m.holes[r.hole].r + 0.1, 'it drops inside its hole');
  }
});

test('marble: a slow marble over a hole drops in and scores; a fast one rolls over it; the softest toss cannot reach a hole from beside it', () => {
  const m = fresh(), c = R.marbleCfg(m), four = m.holes[6], two = m.holes[3];
  const toRest = (sx, sy, h, past) => R.marbleShot(c, sx, sy, h.x, h.y, Math.sqrt(2 * c.mu * (Math.hypot(h.x - sx, h.y - sy) + (past || 0))));
  let r = E.applyMove(m, 'X', toRest(10, 60, four), flat);
  assert.deepEqual([r.outcome, r.note, r.again, m.last.hole, m.last.pts, m.score.X, m.last.left, m.run], ['continue', 'in', true, 6, 4, 4, 1, { by: 'X', left: 1 }]);
  assert.ok(m.last.t > 300 && m.last.t < 12000 && Math.hypot(m.last.ex - four.x, m.last.ey - four.y) <= four.r);
  const fast = fresh('f'); r = E.applyMove(fast, 'X', R.marbleShot(c, 10, 42, two.x, two.y, 150), flat);
  assert.ok(fast.last.hole !== 3 && fast.last.ev.some(e => e[1] === 'r'), 'too fast: over the hole and on');
  const near = fresh('n'); E.applyMove(near, 'X', R.marbleShot(c, 10, 42, 27, 42, c.vmin), flat); assert.equal(near.last.hole, -1, 'no tap-in from beside a hole');
  E.setTune('marble', { drop: 10, pull: 0 }); try { const t = fresh('x'); E.applyMove(t, 'X', toRest(10, 60, four, 8), flat); assert.equal(t.last.hole, -1, 'a marble still rolling at speed never drops'); } finally { E.setTune('marble', null); }
});

test('marble: a turn is its marbles; a turn out of time ends there; first to the target; one player alone can win the square', () => {
  E.setTune('marble', { marbles: 3 });
  try {
    const m = fresh('t'), c = R.marbleCfg(m), miss = R.marbleShot(c, 5, 5, 5, 100, 70);
    let r = E.applyMove(m, 'X', miss, flat); assert.deepEqual([r.note, r.again, m.last.hole, m.last.pts, m.last.left, m.last.k], ['miss', true, -1, 0, 2, 1]);
    assert.equal(E.applyMove(m, 'O', 'end', flat).ok, false, 'no turn of O\'s to end');
    E.applyMove(m, 'X', miss, flat); r = E.applyMove(m, 'X', miss, flat); assert.deepEqual([!!r.again, m.run, m.n.X], [false, null, 3], 'the third marble ends the turn');
    r = E.applyMove(m, 'O', miss, flat); assert.deepEqual([m.run, r.again], [{ by: 'O', left: 2 }, true]);
    assert.equal(R.timeoutClose(m, 'O'), 'end'); assert.equal(R.timeoutClose(m, 'X'), null);
    r = E.applyMove(m, 'O', 'end', flat); assert.deepEqual([r.ok, !!r.again, m.run], [true, false, null]);
  } finally { E.setTune('marble', null); }
  const w = fresh('w'), c = R.marbleCfg(w), four = w.holes[6]; w.score.X = c.target - 3;
  const r = E.applyMove(w, 'X', R.marbleShot(c, 10, 60, four.x, four.y, Math.sqrt(2 * c.mu * 40)), flat);
  assert.deepEqual([r.outcome, w.score.X, w.run], ['win', c.target, null]);
  for (let g = 0; g < 30; g++) {                                   // O never plays here: X still takes it
    const rng = E.makeRng('solo' + g), t = E.newMini('marble', rng); let won = false;
    for (let k = 0; k < 600 && !won; k++) { const q = E.applyMove(t, 'X', E.localBest(E.publicMini(t), 'X', rng, {}, { level: 'normal' }).move, rng); assert.ok(q.ok); won = q.outcome === 'win'; }
    assert.ok(won, 'won alone');
  }
});

test('marble: a square from before the roll is laid again, its points kept; the flash; nothing hidden', () => {
  const old = fresh('o'); old.v = 2; old.holes = old.holes.slice(0, 3); old.score = { X: 5, O: 2 }; old.last = { by: 'O', a: 0, p: 0.4 };
  assert.equal(R.stale(old), true); assert.equal(R.stale(fresh()), false);
  const c = R.marbleCfg(old); assert.ok(E.applyMove(old, 'X', R.marbleShot(c, 5, 5, 5, 100, 70), flat).ok);
  assert.deepEqual([old.v, old.holes.length, old.score.O, old.last.by], [3, 7, 2, 'X']);
  const st = E.newMatch(E.makeRng('i'), { games: ['marble'] }), mini = st.squares[4].mini, cc = R.marbleCfg(mini);
  assert.ok(E.playMove(st, 4, R.marbleShot(cc, 50, 110, 50, 60, 90), E.makeRng('s')).ok);
  assert.deepEqual(Object.keys(st.flash.mb).sort(), ['by', 'dx', 'dy', 'ev', 'ex', 'ey', 'from', 'hole', 'k', 'left', 'pts', 't', 'to', 'x', 'y']);
  assert.ok(E.playMs(st.flash) >= R.marbleRollMs(st.flash.mb));
  assert.deepEqual(E.publicMini(mini), JSON.parse(JSON.stringify(mini)));
});

test('marble: the computer tosses from the strip at a hole, surer by level; its mistake is a toss at another hole; whole squares end with a winner', () => {
  const A = require('../../src/games/marble/ai.js');
  const pts = level => { let s = 0; for (let k = 0; k < 900; k++) { const t = fresh('q'), rng = E.makeRng(level + k), mv = E.localBest(E.publicMini(t), 'X', rng, {}, { level }).move; assert.ok(R.marbleOk(R.marbleCfg(t), mv)); E.applyMove(t, 'X', mv, rng); s += t.last.pts; } return s / 900; };
  const e = pts('easy'), n = pts('normal'), h = pts('hard');
  assert.ok(e < n && n < h, `points a marble: easy ${e.toFixed(2)} < normal ${n.toFixed(2)} < hard ${h.toFixed(2)}`);
  const t = fresh('wv'), c = R.marbleCfg(t);
  for (let k = 0; k < 40; k++) { const w = A.worse(E.publicMini(t), 'X', E.makeRng('w' + k), { diff: 'easy' }); assert.ok(w && R.marbleOk(c, w), JSON.stringify(w)); }
  assert.ok(A.needs(E.publicMini(t), 'X') >= 1); t.score.X = c.target; assert.equal(A.needs(E.publicMini(t), 'X'), 0);
  let wins = 0;
  for (let g = 0; g < 90; g++) { const rng = E.makeRng('w' + g), s = E.newMini('marble', rng); let q = 'X'; for (let k = 0; k < 900; k++) { const r = E.applyMove(s, q, E.localBest(E.publicMini(s), q, rng, {}, { level: ['easy', 'normal', 'hard'][g % 3] }).move, rng); assert.ok(r.ok); if (r.outcome === 'win') { wins++; break; } if (!r.again) q = q === 'X' ? 'O' : 'X'; } }
  assert.equal(wins, 90);
});
