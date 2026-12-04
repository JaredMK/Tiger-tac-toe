'use strict';
// Fruit Merge: its rules, its physics and its AI, test by test (npm test). The engine is the one the page and the server run.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const E = require('../engine.js');
const R = require('../../src/games/fmerge/rules.js');
const A = require('../../src/games/fmerge/ai.js');
const M = require('../../src/games/fmerge/meta.js');
const clone = v => JSON.parse(JSON.stringify(v));
const mini = (seed, tune) => { E.setTune('fmerge', tune || null); try { return E.newMini('fmerge', E.makeRng('fm-' + (seed || 1))); } finally { E.setTune('fmerge', null); } };
const Q = R.FM.Q, C = { w: 100, pts: [0, 1, 3, 6, 10, 15, 21, 28] };
const at = (x, k) => [Math.round(x * Q), Math.round((R.FM.h - R.FM.R[k]) * Q), k];   // a fruit of kind k standing on the floor at x
const dropAt = (jx, k) => Math.round((jx - R.FM.R[k]) / (C.w - 2 * R.FM.R[k]) * 1000);   // the move that lets a fruit of kind k go over jar x

test('fmerge: Admin only, skill, shared, 1.44.0; its settings; never held out of Find Match (the server runs the drop itself)', () => {
  assert.deepEqual([M.release, M.category, M.minVersion, M.placeholder, M.superChaos, M.format, M.luckSkill], ['admin', 'skill', '1.44.0', false, false, 'shared', 4]);
  assert.ok(E.cmpVersion(E.CLIENT_VERSION, '1.44.0') >= 0); assert.ok(E.TYPES.includes('fmerge') && E.TEST_TYPES.includes('fmerge')); assert.ok(!E.FIND_MATCH_HOLD.includes('fmerge'));
  assert.deepEqual(M.TUNE.filter(f => !f.group.startsWith('Computer')).map(f => [f.k, f.def]), [['turns', 5], ['kinds', 3], ['p2', 1], ['p3', 3], ['p4', 6], ['p5', 10], ['p6', 15], ['p7', 21], ['p8', 28], ['width', 100], ['start', 8]]);
  assert.equal(M.info.name, 'Fruit Merge');
  for (const s of [M.info.name, M.info.hint, M.explainer.play, M.explainer.win, M.lineupBlurb]) assert.ok(!/suika|watermelon game/i.test(s), 'its own name and words');
  assert.equal(R.FM_KINDS, 8); assert.equal(R.FM_NAMES.length, 8);
  for (let k = 1; k < 8; k++) assert.ok(R.FM.R[k] > R.FM.R[k - 1] && R.FM.R[k] * R.FM.R[k] < 2 * R.FM.R[k - 1] * R.FM.R[k - 1], 'each kind bigger than the last, smaller than the two that made it');
});
test('fmerge: a fresh square: a seed, a jar of fruit at rest inside the walls (whole units, the small kinds), no points, no drops made', () => {
  for (let s = 1; s <= 25; s++) {
    const m = mini(s);
    assert.deepEqual([m.score, m.n, m.last, m.v], [{ X: 0, O: 0 }, { X: 0, O: 0 }, null, 1]);
    assert.ok(Number.isInteger(m.seed) && m.jar.length >= 1 && m.jar.length <= 8);
    for (const [x, y, k] of m.jar) {
      assert.ok(Number.isInteger(x) && Number.isInteger(y) && Number.isInteger(k) && k >= 0 && k < 8);
      const r = R.FM.R[k]; assert.ok(x / Q >= r - 0.02 && x / Q <= 100 - r + 0.02 && y / Q <= R.FM.h - r + 0.02 && y / Q > 0, 'inside the jar, under the rim');
    }
  }
  assert.equal(mini(3, { start: 0 }).jar.length, 0); assert.deepEqual(mini(7).jar, mini(7).jar, 'the same deal from the same rng');
});
test('fmerge: the fruit handed out comes from the public seed and the drop\'s number: the same for everyone, one of the smallest kinds', () => {
  const m = mini(2), seen = new Set();
  for (let n = 0; n < 60; n++) { const k = R.fmKind(m, n, 3); assert.equal(k, R.fmKind(clone(m), n, 3)); assert.ok(k >= 0 && k < 3); seen.add(k); }
  assert.equal(seen.size, 3);
  for (let n = 0; n < 20; n++) assert.equal(R.fmKind(m, n, 1), 0);
  const r = E.applyMove(m, 'X', { x: 500 }, E.makeRng('a')); assert.ok(r.ok); assert.equal(m.last.k, R.fmKind(Object.assign(clone(m), { n: { X: 0, O: 0 } }), 0, 3), 'the drop used the kind that was on show');
});
test('fmerge: a fruit dropped on one of its kind merges into the next kind and scores for the mover; on another kind it just lands', () => {
  const hit = R.fmSim(C, [at(50, 0)], 0, dropAt(50, 0), false);
  assert.deepEqual([hit.pts, hit.n, hit.jar.length, hit.jar[0][2]], [1, 1, 1, 1]);
  assert.deepEqual(hit.events.filter(e => e.kind === 'merge').map(e => [e.k, e.n, e.pts]), [[1, 1, 1]]);
  assert.ok(hit.events[0].kind === 'land' && hit.events[0].s < hit.events.find(e => e.kind === 'merge').s + 1, 'it lands, then merges');
  const miss = R.fmSim(C, [at(50, 1)], 0, dropAt(50, 0), false);
  assert.deepEqual([miss.pts, miss.n, miss.jar.length], [0, 0, 2]);
  const far = R.fmSim(C, [at(20, 0)], 0, dropAt(80, 0), false);
  assert.deepEqual([far.pts, far.jar.length], [0, 2], 'two of a kind apart do not merge');
});
test('fmerge: a merge can set off another: the chain scores too, each merge its own kind\'s points', () => {
  // a cherry waits beside where two blueberries will merge into a cherry: that cherry then merges with it into a grape
  const res = R.fmSim(C, [at(50, 0), at(50 + R.FM.R[0] + R.FM.R[1] + 0.2, 1)], 0, dropAt(50, 0), false);
  assert.deepEqual(res.events.filter(e => e.kind === 'merge').map(e => [e.k, e.n, e.pts]), [[1, 1, 1], [2, 2, 3]]);
  assert.deepEqual([res.pts, res.n, res.jar.length, res.jar[0][2]], [4, 2, 1, 2]);
  const m = mini(1); m.jar = [at(50, 0), at(50 + R.FM.R[0] + R.FM.R[1] + 0.2, 1)]; m.seed = 0;
  let n0 = 0; while (R.fmKind(m, n0, 3) !== 0) n0++;                   // a drop number that hands out a blueberry
  m.n = { X: Math.ceil(n0 / 2), O: Math.floor(n0 / 2) };
  const p = n0 % 2 ? 'O' : 'X', r = E.applyMove(m, p, { x: dropAt(50, 0) }, E.makeRng('z'));
  assert.deepEqual([r.ok, r.outcome, r.note], [true, 'continue', 'merged']); assert.equal(m.score[p], 4); assert.equal(m.score[p === 'X' ? 'O' : 'X'], 0, 'only the mover scores');
  assert.deepEqual([m.last.pts, m.last.n, m.last.before, m.last.after], [4, 2, 0, 4]);
});
test('fmerge: the biggest fruit never merges; a kind\'s points are the settings\'', () => {
  const two = R.fmSim(C, [at(50, 7)], 7, 500, false);
  assert.deepEqual([two.pts, two.n, two.jar.length], [0, 0, 2]);
  const res = R.fmSim({ w: 100, pts: [0, 7, 3, 6, 10, 15, 21, 28] }, [at(50, 0)], 0, dropAt(50, 0), false);
  assert.equal(res.pts, 7);
  const big = R.fmSim(C, [at(50, 6)], 6, 500, false); assert.deepEqual([big.pts, big.jar[0][2]], [28, 7]);
});
test('fmerge: the drop is its x alone: the same jar and the same x give the same result every time, frames or not; it always settles in time', () => {
  for (let s = 1; s <= 12; s++) {
    const m = mini(s), rng = E.makeRng('d' + s);
    let p = 'X';
    for (let i = 0; i < 10; i++) {
      const x = Math.floor(rng() * 1001), k = R.fmKind(m, R.fmDrops(m), 3), c = R.fmCfg(m);
      const a = R.fmSim(c, m.jar, k, x, false), b = R.fmSim(c, clone(m.jar), k, x, true);
      assert.deepEqual([a.jar, a.pts, a.n, a.steps], [b.jar, b.pts, b.n, b.steps]); assert.equal(b.frames.length, b.steps);
      assert.ok(a.steps >= R.FM.min && a.steps <= R.FM.cap && a.ms === Math.round(a.steps * 1000 / R.FM.hz));
      const r = E.applyMove(m, p, { x }, E.makeRng('other' + i));     // (the move draws nothing from its rng)
      assert.ok(r.ok); assert.deepEqual(m.jar, a.jar); assert.equal(m.last.pts, a.pts);
      for (const [fx, fy, fk] of m.jar) assert.ok(fx / Q >= R.FM.R[fk] - 0.02 && fx / Q <= 100 - R.FM.R[fk] + 0.02 && fy / Q <= R.FM.h - R.FM.R[fk] + 0.02);
      if (r.outcome !== 'continue') break;
      p = p === 'X' ? 'O' : 'X';
    }
  }
});
test('fmerge: the physics is plain arithmetic: no trigonometry, no random numbers, no clock in the rules', () => {
  const src = fs.readFileSync(path.join(__dirname, '../../src/games/fmerge/rules.js'), 'utf8').replace(/\/\/.*$/gm, '');
  for (const bad of ['Math.sin', 'Math.cos', 'Math.tan', 'Math.atan', 'Math.random', 'Math.pow', 'Math.exp', 'Math.log', 'Math.hypot', 'Date.now', 'performance']) assert.ok(!src.includes(bad), bad);
});
test('fmerge: the fruit at rest do not overlap (give or take the grid) and nothing is left in the air', () => {
  for (let s = 1; s <= 10; s++) {
    const m = mini(s), rng = E.makeRng('r' + s);
    for (let i = 0; i < 10 && (m.n.X < 5 || m.n.O < 5); i++) E.applyMove(m, i % 2 ? 'O' : 'X', { x: Math.floor(rng() * 1001) }, rng);
    for (let i = 0; i < m.jar.length; i++) for (let j = i + 1; j < m.jar.length; j++) {
      const a = m.jar[i], b = m.jar[j], d = Math.hypot(a[0] - b[0], a[1] - b[1]) / Q;
      assert.ok(d >= R.FM.R[a[2]] + R.FM.R[b[2]] - 0.6, `fruit ${i} and ${j} overlap by ${(R.FM.R[a[2]] + R.FM.R[b[2]] - d).toFixed(2)}`);
      if (a[2] === b[2] && a[2] < 7) assert.ok(d > R.FM.R[a[2]] * 2 + 0.2, 'two of a kind left touching');
    }
  }
});
test('fmerge: a bad move is refused and changes nothing', () => {
  const m = mini(4), before = clone(m);
  for (const bad of [null, 'drop', {}, { x: -1 }, { x: 1001 }, { x: 12.5 }, { x: '500' }, 500]) { const r = E.applyMove(m, 'X', bad, E.makeRng('b')); assert.equal(r.ok, false); assert.deepEqual(m, before); }
  for (const x of [0, 1000]) assert.ok(E.applyMove(clone(m), 'X', { x }, E.makeRng('b')).ok);
});
test('fmerge: each player has `turns` drops; both out: the more points wins, level points are a draw (the square resets)', () => {
  const end = (sx, so) => { const m = mini(5, { turns: 2, start: 0 }); m.n = { X: 2, O: 1 }; m.score = { X: sx, O: so }; m.jar = []; const r = E.applyMove(m, 'O', { x: 500 }, E.makeRng('e')); return [r.ok, r.outcome, r.winner || null, r.note]; };
  assert.deepEqual(end(5, 3), [true, 'win', 'X', 'most']); assert.deepEqual(end(2, 6), [true, 'win', 'O', 'most']); assert.deepEqual(end(4, 4), [true, 'draw', null, 'tie']);
  const m = mini(6, { turns: 2 });
  assert.ok(E.canMove(m, 'X') && E.canMove(m, 'O')); assert.equal(R.fmLeft(m, 'X'), 2);
  m.n.X = 2; assert.ok(!E.canMove(m, 'X') && E.canMove(m, 'O'));
  const before = clone(m), r = E.applyMove(m, 'X', { x: 500 }, E.makeRng('e'));
  assert.deepEqual([r.ok, r.reason], [false, 'nodrops']); assert.deepEqual(m, before);
});
test('fmerge: the square ends as soon as it is decided: a player out of drops with the other ahead loses it', () => {
  // X is out of drops and behind: O is ahead, nothing X can do: O's
  let m = mini(8, { turns: 3, start: 0 }); m.jar = []; m.n = { X: 2, O: 1 }; m.score = { X: 2, O: 5 };
  let r = E.applyMove(m, 'X', { x: 500 }, E.makeRng('e')); assert.deepEqual([r.outcome, r.winner, r.note], ['win', 'O', 'ahead']);
  // X is out of drops and ahead: O plays on; once O passes X it is O's at once, with drops in hand
  m = mini(8, { turns: 3, start: 0 }); m.jar = [at(50, 0)]; m.n = { X: 3, O: 0 }; m.score = { X: 0, O: 0 }; m.seed = 0;
  let n0 = 3; while (R.fmKind(m, n0, 3) !== 0) n0++;
  m.n.O = n0 - 3; assert.ok(m.n.O < 3, 'a blueberry comes in time');
  r = E.applyMove(m, 'O', { x: dropAt(50, 0) }, E.makeRng('e')); assert.deepEqual([r.outcome, r.winner, r.note], ['win', 'O', 'ahead']);
  // level with drops still to come: it goes on
  m = mini(8, { turns: 3, start: 0 }); m.jar = []; m.n = { X: 3, O: 1 }; m.score = { X: 2, O: 2 };
  r = E.applyMove(m, 'O', { x: 500 }, E.makeRng('e')); assert.deepEqual([r.outcome, r.note], ['continue', 'none']);
});
test('fmerge: a square always ends within its drops, whoever plays when', () => {
  for (let s = 1; s <= 30; s++) {
    const m = mini(s), rng = E.makeRng('w' + s);
    let done = null;
    for (let i = 0; i < 10 && !done; i++) {
      const can = ['X', 'O'].filter(p => E.canMove(m, p)); assert.ok(can.length, 'someone can still drop');
      const p = can[Math.floor(rng() * can.length)], r = E.applyMove(m, p, E.randomLegalMove(m, p, rng), rng);
      assert.ok(r.ok); if (r.outcome !== 'continue') done = r;
    }
    assert.ok(done, 'over within ten drops'); assert.ok(done.outcome === 'draw' ? m.score.X === m.score.O : m.score[done.winner] > m.score[done.winner === 'X' ? 'O' : 'X']);
  }
});
test('fmerge: nothing is hidden (the public view is the square); the flash carries the drop and replays to the same jar and points', () => {
  const m = mini(9);
  assert.deepEqual(E.publicMini(m, 'X'), m); assert.deepEqual(E.publicMini(m, 'O'), m);
  const rules = E.rulesOf('fmerge'); assert.ok(!rules.secret && !rules.hide && !rules.sidePart);
  const rng = E.makeRng('f');
  for (let i = 0; i < 6; i++) {
    const p = i % 2 ? 'O' : 'X', x = Math.floor(rng() * 1001), before = clone(m.jar);
    assert.ok(E.applyMove(m, p, { x }, rng).ok);
    const f = {}; R.moveFlash({ x }, p, null, null, m, f);
    assert.deepEqual([f.fm.by, f.fm.x, f.fm.from, f.fm.pts, f.fm.after, f.fm.score], [p, x, before, m.last.pts, m.score[p], m.score]);
    const rp = R.fmReplay(clone(f.fm));
    assert.deepEqual([rp.jar, rp.pts, rp.n, rp.ms], [m.jar, m.last.pts, m.last.n, f.fm.ms]); assert.equal(rp.frames.length, m.last.steps);
    assert.equal(R.flashMs(f, 0, false), f.fm.ms + R.FM.hold); assert.ok(R.flashMs(f, 0, true) > R.flashMs(f, 0, false));
  }
});
test('fmerge: the computer drops legally at every level, the same from the same rng; Normal takes a merge on offer; Hard keeps to its time', () => {
  for (const level of ['easy', 'normal', 'hard']) for (let s = 1; s <= 2; s++) {
    const m = mini(s);
    let p = 'X';
    for (let i = 0; i < 10; i++) {
      const pm = E.publicMini(m, p), b = E.localBest(pm, p, E.makeRng(`ai${s}${i}`), {}, { level, until: null }), b2 = E.localBest(clone(pm), p, E.makeRng(`ai${s}${i}`), {}, { level, until: null });
      assert.deepEqual(b.move, b2.move); assert.ok(R.fmMove(b.move), JSON.stringify(b.move));
      const r = E.applyMove(m, p, b.move, E.makeRng('x')); assert.ok(r.ok);
      if (r.outcome !== 'continue') break;
      p = p === 'X' ? 'O' : 'X';
    }
  }
  // one blueberry in the jar and a blueberry in hand: Normal and Hard (aiming true) let go over it
  const m = mini(1, { aiErr: 0, aiErrHard: 0 }); m.seed = 0; m.jar = [at(50, 0)];
  let n0 = 0; while (R.fmKind(m, n0, 3) !== 0) n0++;
  m.n = { X: Math.ceil(n0 / 2), O: Math.floor(n0 / 2) };
  const p = n0 % 2 ? 'O' : 'X';
  for (const level of ['normal', 'hard']) { const b = A.best(E.publicMini(m, p), p, E.makeRng('n'), {}, { level, until: null }), k = clone(m); assert.ok(E.applyMove(k, p, b.move, E.makeRng('n')).ok); assert.ok(k.last.pts >= 1, `${level} merges`); }
  const t0 = Date.now(), b = A.best(E.publicMini(mini(2), 'X'), 'X', E.makeRng('h'), {}, { level: 'hard', until: () => 0 });
  assert.ok(R.fmMove(b.move)); assert.ok(Date.now() - t0 < 1500, 'out of time, it still answers soon');
  assert.equal(A.needs(mini(1), 'X'), 5); const out = mini(1); out.n.X = 5; out.score = { X: 3, O: 1 }; assert.equal(A.needs(out, 'X'), 1); out.score = { X: 1, O: 3 }; assert.equal(A.needs(out, 'X'), 9);
});
test('fmerge: the settings: the drops each, the kinds handed out, the jar\'s width, the fruit it starts with', () => {
  const m = mini(1, { turns: 3, kinds: 1, width: 120, start: 4 }), c = R.fmCfg(m);
  assert.deepEqual([c.turns, c.kinds, c.w, c.start], [3, 1, 120, 4]); assert.ok(m.jar.length >= 1 && m.jar.length <= 4);
  assert.ok(m.jar.every(f => f[0] / Q <= 120));
  assert.equal(R.fmDropX(c, 0, 0), R.FM.R[0]); assert.ok(Math.abs(R.fmDropX(c, 0, 1000) - (120 - R.FM.R[0])) < 1e-9); assert.equal(R.fmDropX(c, 2, 500), 60);
  assert.equal(M.explainer.win.replace('{turns}', 5), 'You each get 5 drops. Most points wins.');
});
