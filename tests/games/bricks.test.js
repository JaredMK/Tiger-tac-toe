'use strict';
// Brick Break: its rules and AI, test by test (npm test). The engine is the one the page and the server run.
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const R = require('../../src/games/bricks/rules.js');
const A = require('../../src/games/bricks/ai.js');
const M = require('../../src/games/bricks/meta.js');
const { timeoutClose } = require('../../src/core/board.js');
const { onlineCheck } = require('../../src/core/verify.js');
E.setPhysics(require('../physics.js'));
const clone = v => JSON.parse(JSON.stringify(v));
const mini = seed => E.newMini('bricks', E.makeRng('brk-' + (seed || 1)));
const go = (m, p, seed, level) => R.brkAi(m, p, E.makeRng('go-' + seed), R.brkHand(m, level || 'normal'));

/* ===================================== Brick Break ===================================== */
const depthOf = (m, k) => R.brkCfg(m).rows - Math.floor(k / R.brkCfg(m).cols);
const withTune = (t, fn) => { E.setTune('bricks', t); try { return fn(); } finally { E.setTune('bricks', null); } };
const separate = seed => withTune({ boards: 'separate' }, () => mini(seed));
test('bricks: a square deals ONE shared 5x7 wall, whole, with 5 target bricks each, no goes taken, its serves seeded', () => {
  const m = mini();
  assert.equal(m.type, 'bricks'); assert.equal(m.v, 2); assert.deepEqual(Object.keys(m.wall), ['S']); assert.equal(m.wall.S.length, 35);
  assert.ok(m.wall.S.every(b => b === 1)); assert.equal(R.brkShared(m), true); assert.equal(R.brkWall(m, 'X'), R.brkWall(m, 'O'));
  assert.deepEqual(m.tries, { X: 0, O: 0 }); assert.equal(m.last, null);
  assert.equal(m.seed.X, m.seed.O); assert.ok(Number.isInteger(m.seed.X));
  assert.equal(m.tg.X.length, 5); assert.equal(m.tg.O.length, 5);
  assert.equal(R.brkTotal(m, 'X'), 5); assert.equal(R.brkLeft(m, 'X'), 5); assert.equal(R.brkBroken(m, 'O'), 0);
  assert.deepEqual(R.brkCfg(m), E.tuneLive('bricks'), 'dealt with the defaults'); assert.deepEqual(Object.fromEntries(M.TUNE.map(f => [f.k, R.brkCfg(m)[f.k]])), Object.fromEntries(M.TUNE.map(f => [f.k, f.def])), 'its own settings at their defaults');
  assert.equal(E.canMove(m, 'X'), true);
});
test('bricks: the targets: never in the row nearest the paddle; a shared wall mirrors X\'s and O\'s (the same depths, the same distances from the sides), none in the middle column, no X brick against an O brick; even spread shares them over the rows', () => {
  for (let s = 0; s < 200; s++) {
    const m = mini(1000 + s), cols = 7, X = m.tg.X, O = m.tg.O, all = new Set(X.concat(O));
    assert.equal(all.size, 10, 'ten different cells');
    for (const k of all) { assert.ok(depthOf(m, k) >= 2 && depthOf(m, k) <= 5, 'depth 2 to 5: never the first row'); assert.notEqual(k % cols, 3, 'none in the middle column'); }
    assert.deepEqual(X.map(k => Math.floor(k / cols) * cols + (cols - 1 - (k % cols))).sort((a, b) => a - b), O, 'O\'s are X\'s, mirrored left to right');
    assert.deepEqual(R.brkLayout(m, 'X').depths.slice().sort(), R.brkLayout(m, 'O').depths.slice().sort(), 'the same depths');
    for (const a of X) for (const b of O) assert.ok(Math.abs(Math.floor(a / cols) - Math.floor(b / cols)) + Math.abs((a % cols) - (b % cols)) !== 1, 'no X brick lies against an O brick');
    const per = [2, 3, 4, 5].map(d => X.filter(k => depthOf(m, k) === d).length);
    assert.ok(Math.max(...per) - Math.min(...per) <= 1, `even: ${per} (5 over 4 rows: one row takes two)`);
    assert.deepEqual(R.brkOwners(m, 'X').filter(Boolean).length, 10); assert.equal(R.brkOwners(m, 'X')[X[0]], 'X'); assert.equal(R.brkOwners(m, 'O')[O[0]], 'O');
  }
});
test('bricks: the targets are tunable: how many, the depth range, the spread (even, random, one clump), and as many as fit', () => {
  const deal = (t, seed, shared) => R.brkDeal(Object.assign({}, E.tuneLive('bricks'), t), E.makeRng('d' + seed), shared !== false);
  for (let s = 0; s < 60; s++) {
    for (const k of deal({ depthMin: 4, depthMax: 5 }, s).X) assert.ok(5 - Math.floor(k / 7) >= 4, 'buried deep: rows 4 and 5 only');
    for (const k of deal({ depthMin: 2, depthMax: 2 }, s).X) assert.equal(5 - Math.floor(k / 7), 2, 'shallow: the second row only');
    assert.equal(deal({ depthMin: 2, depthMax: 2 }, s).X.length, 3, 'a shared row holds three pairs: as many as fit');
    assert.equal(deal({ depthMin: 1, depthMax: 1 }, s).X.every(k => Math.floor(k / 7) === 3), true, 'the first row is never allowed: a depth of 1 reads 2');
    assert.equal(deal({ targets: 3 }, s).X.length, 3); assert.equal(deal({ targets: 12 }, s).X.length, 12, 'twelve pairs in rows 2 to 5');
    const cl = deal({ spread: 'cluster' }, s, false).X, near = k => cl.some(j => j !== k && Math.abs(Math.floor(j / 7) - Math.floor(k / 7)) + Math.abs((j % 7) - (k % 7)) === 1);
    assert.ok(cl.every(near), 'a clump: every target touches another');
    const sep = deal({}, s, false); assert.deepEqual(sep.X, sep.O, 'a wall each: the same cells on both');
    assert.equal(new Set(deal({ spread: 'random' }, s).X).size, 5);
  }
  const rows = new Set(); for (let s = 0; s < 80; s++) for (const k of deal({ spread: 'random' }, s).X) rows.add(Math.floor(k / 7));
  assert.deepEqual([...rows].sort(), [0, 1, 2, 3], 'random reaches every allowed row');
  assert.deepEqual(deal({ cols: 6, depthMin: 2, depthMax: 2 }, 1).X.length, 2, 'an even wall: the two middle columns hold none');
});
test('bricks: split sides (sides: split): X\'s targets all on the left half, O\'s all on the right, mirror images, with every spread; mixed puts them on both halves', () => {
  const deal = (t, seed) => R.brkDeal(Object.assign({}, E.tuneLive('bricks'), t), E.makeRng('s' + seed), true);
  let mixedBoth = false;
  for (let s = 0; s < 60; s++) for (const cols of [7, 6, 9]) for (const spread of ['even', 'random', 'cluster']) {
    const d = deal({ sides: 'split', spread, cols, targets: 6 }, s), mid = (cols - 1) / 2;
    assert.ok(d.X.length > 0 && d.X.every(k => k % cols < mid), 'X on the left half');
    assert.ok(d.O.every(k => k % cols > mid), 'O on the right half');
    const mirror = d.X.map(k => k - (k % cols) + (cols - 1 - (k % cols))).sort((a, b) => a - b);
    assert.deepEqual(mirror, d.O, 'mirror images');
    const m = deal({ cols, spread }, s); if (m.X.some(k => k % cols < mid) && m.X.some(k => k % cols > mid)) mixedBoth = true;
  }
  assert.ok(mixedBoth, 'mixed (the default) still mixes the halves');
});
test('bricks: a wall each (boards: separate): two walls, each with its own player\'s targets on the same cells', () => {
  const m = separate(2);
  assert.deepEqual(Object.keys(m.wall), ['X', 'O']); assert.equal(R.brkShared(m), false); assert.deepEqual(m.tg.X, m.tg.O); assert.equal(m.tg.X.length, 5);
  assert.deepEqual(R.brkOwners(m, 'X').filter(Boolean), Array(5).fill('X')); assert.deepEqual(R.brkOwners(m, 'O').filter(Boolean), Array(5).fill('O'));
  const r = go(m, 'X', 2), res = E.applyMove(m, 'X', r.move, E.makeRng('a'));
  assert.equal(res.ok, true); assert.ok(m.wall.O.every(b => b === 1), 'O\'s wall untouched'); assert.equal(m.wall.X.filter(b => !b).length, r.move.n);
});
test('bricks: the serve is the same for the same square, player and go, and differs between them', () => {
  const m = mini(3), a = R.brkServe(m, 'X'), b = R.brkServe(clone(m), 'X');
  assert.equal(a, b);
  assert.ok(Math.abs(a) >= R.BRK.serve[0] * Math.PI / 180 - 1e-9 && Math.abs(a) <= R.BRK.serve[1] * Math.PI / 180 + 1e-9, 'within the serve angles');
  const seen = new Set();
  for (let k = 0; k < 8; k++) for (const p of ['X', 'O']) seen.add(R.brkServe(m, p, k).toFixed(6));
  assert.ok(seen.size > 8, 'different goes, different serves');
  const sim = R.brkStart(m, 'X');
  for (let n = 0; n < 200; n++) { R.brkStep(sim, null); if (sim.last === 'serve') break; }
  assert.equal(sim.last, 'serve'); assert.ok(sim.vy > 0 && Math.abs(sim.t - R.BRK.grace) < 0.02, 'served upward once the grace is up');
});
test('bricks: the same inputs give the same go (the phone, the server, a replay), step for step, and it passes the check', () => {
  for (let s = 0; s < 10; s++) {
    const m = mini(100 + s), r = go(m, 'X', s);
    const log = R.brkUnlog(r.move.log, r.move.steps);
    assert.ok(log, 'the inputs read back');
    const a = R.brkReplay(m, 'X', log, r.move.steps), b = R.brkReplay(clone(m), 'X', log, r.move.steps);
    assert.deepEqual([a.n, a.x, a.y, a.broke, a.end], [r.sim.n, r.sim.x, r.sim.y, r.sim.broke, r.sim.end], 'the replay ends exactly where the go did');
    assert.deepEqual([b.n, b.x, b.y, b.broke], [a.n, a.x, a.y, a.broke]);
    assert.equal(R.brkCheck(m, 'X', r.move).why, null);
  }
});
test('bricks: a go that is not as said is refused: a wrong count, a wrong end, extra steps, a bad log, too long', () => {
  const m = mini(7), r = go(m, 'X', 7), mv = r.move;
  assert.equal(E.applyMove(clone(m), 'X', Object.assign({}, mv, { n: mv.n + 1 }), E.makeRng('x')).reason, 'replay');
  assert.equal(E.applyMove(clone(m), 'X', Object.assign({}, mv, { end: mv.end === 'miss' ? 'out' : 'miss' }), E.makeRng('x')).reason, 'replay');
  assert.equal(E.applyMove(clone(m), 'X', Object.assign({}, mv, { steps: mv.steps + 5 }), E.makeRng('x')).reason, 'replay');
  assert.equal(E.applyMove(clone(m), 'X', Object.assign({}, mv, { log: 'zz' }), E.makeRng('x')).reason, 'bad');
  assert.equal(E.applyMove(clone(m), 'X', Object.assign({}, mv, { steps: R.brkMaxSteps(R.brkCfg(m)) + 1 }), E.makeRng('x')).reason, 'bad');
  for (const bad of [null, 'roll', 5, { fing: true }, { log: mv.log }, ['x']]) assert.equal(E.applyMove(clone(m), 'X', bad, E.makeRng('x')).ok, false);
  assert.equal(E.applyMove(clone(m), 'X', mv, E.makeRng('x')).ok, true, 'as sent: taken');
});
test('bricks: a go breaks bricks off the shared wall for both, which stay broken; only the mover\'s own targets fall to it; the goes count', () => {
  const m = mini(11), r = go(m, 'X', 11), res = E.applyMove(m, 'X', r.move, E.makeRng('a'));
  assert.equal(res.ok, true); assert.equal(res.outcome, 'continue');
  assert.ok(r.move.n > 0, 'the hand breaks something from a fresh wall');
  assert.equal(m.wall.S.filter(b => !b).length, r.move.n); assert.equal(R.brkBroken(m, 'O'), 0, 'O\'s targets stand: X\'s ball bounces off them');
  for (const k of m.tg.O) assert.equal(m.wall.S[k], 1);
  assert.equal(R.brkBroken(m, 'X'), r.sim.got.X); assert.equal(res.note, r.sim.got.X ? 'up' : 'none');
  assert.deepEqual(m.tries, { X: 1, O: 0 });
  assert.equal(m.last.by, 'X'); assert.equal(m.last.from, 0); assert.equal(m.last.to, r.sim.got.X); assert.equal(m.last.ofrom, 0); assert.equal(m.last.oto, 0); assert.equal(m.last.n, r.move.n); assert.equal(m.last.try, 0); assert.deepEqual(m.last.broke, r.sim.broke); assert.equal(m.last.log, r.move.log);
  for (const k of r.sim.broke) assert.equal(m.wall.S[k], 0);
  const before = m.wall.S.slice(), r2 = go(m, 'O', 12), res2 = E.applyMove(m, 'O', r2.move, E.makeRng('b'));
  assert.equal(res2.ok, true);
  for (let k = 0; k < 35; k++) if (!before[k]) assert.equal(m.wall.S[k], 0, 'a broken brick stays broken, for both');
  for (const k of m.tg.X) assert.equal(m.wall.S[k], before[k], 'O\'s ball breaks none of X\'s targets');
  const pv = E.publicMini(m);
  assert.equal(pv.last.log, undefined, 'the inputs do not ride the square'); assert.deepEqual(pv.wall, m.wall); assert.deepEqual(pv.tg, m.tg);
});
test('bricks: the other player\'s brick is solid: the ball bounces off it (a block), and it stands', () => {
  const m = mini(13), k = m.tg.O.find(c => Math.floor(c / 7) === Math.max(...m.tg.O.map(c2 => Math.floor(c2 / 7))));   // O's target nearest the paddle
  for (let i = Math.floor(k / 7) + 1; i < 5; i++) m.wall.S[i * 7 + (k % 7)] = 0;                                       // (the way to it opened)
  const sim = R.brkStart(m, 'X'); sim.flying = true; sim.x = ((k % 7) + 0.5) * sim.bw; sim.y = 6; sim.vx = 0; sim.vy = 8; sim.t = 1; sim.n = 120;
  let seen = null;
  for (let n = 0; n < 200 && !seen; n++) { R.brkStep(sim, sim.x); if (sim.last === 'block' || sim.last === 'brick') seen = sim.last; }
  assert.equal(seen, 'block'); assert.equal(sim.hit, k); assert.equal(sim.wall[k], 1); assert.ok(sim.vy < 0, 'it comes back down'); assert.deepEqual(sim.broke, []);
  const mine = R.brkStart(m, 'O'); mine.flying = true; mine.x = sim.bw * ((k % 7) + 0.5); mine.y = 6; mine.vx = 0; mine.vy = 8; mine.t = 1; mine.n = 120;
  for (let n = 0; n < 200 && mine.last !== 'brick'; n++) R.brkStep(mine, mine.x);
  assert.equal(mine.hit, k); assert.equal(mine.hitOwn, 'O'); assert.equal(mine.wall[k], 0, 'its owner\'s ball breaks it'); assert.equal(mine.got.O, 1); assert.equal(mine.tl.O, 4);
});
test('bricks: the last of your own targets broken wins the square, the go ending there; a timed-out go (auto) changes nothing but counts the go', () => {
  const m = mini(21), keep = m.tg.X[m.tg.X.length - 1];
  for (const k of m.tg.X) if (k !== keep) m.wall.S[k] = 0;            // one target left for X
  for (let i = Math.floor(keep / 7) + 1; i < 5; i++) m.wall.S[i * 7 + (keep % 7)] = 0;
  assert.equal(R.brkLeft(m, 'X'), 1);
  let won = null;
  for (let s = 0; s < 30 && !won; s++) { const mm = clone(m), r = go(mm, 'X', 200 + s, 'hard'), res = E.applyMove(mm, 'X', r.move, E.makeRng('w')); if (res.outcome === 'win') { won = { res, mm, r }; } }
  assert.ok(won, 'the last target goes within a few goes');
  assert.equal(won.res.note, 'clear'); assert.equal(won.res.winner, undefined); assert.equal(won.r.move.end, 'clear'); assert.equal(won.r.sim.won, 'X'); assert.equal(R.brkLeft(won.mm, 'X'), 0); assert.equal(won.mm.last.won, 'X');
  assert.equal(R.brkLeft(won.mm, 'O'), 5, 'O\'s targets untouched'); assert.ok(won.mm.wall.S.some(b => b), 'the wall need not be cleared');
  const t = clone(m), res = E.applyMove(t, 'X', 'auto', E.makeRng('t'));
  assert.deepEqual([res.ok, res.outcome, res.note], [true, 'continue', 'out']);
  assert.deepEqual(t.wall, m.wall); assert.equal(t.tries.X, 1); assert.equal(t.last.auto, true);
  assert.equal(timeoutClose(m, 'X'), null, 'a go under way when the time runs out: nothing more is played (the turn passes, not a miss; the go is not sent)');
});
test('bricks: theirs: break (a setting): any ball breaks any brick, a target counts for its owner, and breaking the other player\'s last one hands them the square', () => {
  const m = withTune({ theirs: 'break' }, () => mini(23)), keep = m.tg.O.find(c => Math.floor(c / 7) === Math.max(...m.tg.O.map(c2 => Math.floor(c2 / 7))));
  for (const k of m.tg.O) if (k !== keep) m.wall.S[k] = 0;            // one target left for O, the way to it open, X to play
  for (let k = 0; k < 35; k++) if (k !== keep && !m.tg.X.includes(k) && (k % 7) === (keep % 7)) m.wall.S[k] = 0;
  const sim = R.brkStart(m, 'X'); assert.equal(sim.solid, false);
  let gift = null;
  for (let s = 0; s < 60 && !gift; s++) { const mm = clone(m), r = go(mm, 'X', 500 + s, 'easy'); if (r.sim.won === 'O') gift = { mm, r, res: E.applyMove(mm, 'X', r.move, E.makeRng('g')) }; }
  assert.ok(gift, 'a careless ball finds it');
  assert.deepEqual([gift.res.ok, gift.res.outcome, gift.res.winner, gift.res.note], [true, 'win', 'O', 'gift']);
  assert.equal(gift.mm.last.won, 'O'); assert.equal(gift.mm.last.oto, 5); assert.equal(gift.r.move.end, 'clear');
});
test('bricks: a square from before (a wall each, no targets) plays on by its old rule: every brick a target, clear your wall', () => {
  const m = { type: 'bricks', seed: { X: 5, O: 5 }, wall: { X: Array(35).fill(1), O: Array(35).fill(1) }, tries: { X: 0, O: 0 }, last: null };
  assert.equal(R.brkTotal(m, 'X'), 35); assert.equal(R.brkLeft(m, 'X'), 35); assert.equal(R.brkShared(m), false);
  const r = go(m, 'X', 5), res = E.applyMove(m, 'X', r.move, E.makeRng('o'));
  assert.equal(res.ok, true); assert.equal(R.brkBroken(m, 'X'), r.move.n); assert.equal(m.last.to, r.move.n);
  m.wall.X = m.wall.X.map((b, k) => (k === 30 ? 1 : 0));
  let won = false;
  for (let s = 0; s < 20 && !won; s++) { const mm = clone(m), g = go(mm, 'X', 700 + s, 'hard'); won = E.applyMove(mm, 'X', g.move, E.makeRng('p')).outcome === 'win'; }
  assert.ok(won, 'the wall cleared wins it');
});
test('bricks: the moves ride the flash for the other phone: the inputs, the bricks broken, the result; its length', () => {
  const m = mini(31), r = go(m, 'O', 31), st = { squares: [{ owner: null, mini: m }] };
  E.applyMove(m, 'O', r.move, E.makeRng('f'));
  const flash = { kind: 'move', by: 'O', next: 'O', square: 0, type: 'bricks', note: 'up', pass: null, timeout: false };
  R.moveFlash(r.move, 'O', null, 0, m, flash);
  assert.equal(flash.brk.by, 'O'); assert.equal(flash.brk.log, r.move.log); assert.deepEqual(flash.brk.broke, r.sim.broke); assert.equal(flash.brk.total, 5); assert.equal(flash.brk.shared, true); assert.deepEqual(flash.brk.at, { X: 0, O: r.sim.got.O }); assert.equal(flash.brk.n, r.move.n);
  assert.equal(R.flashMs(flash, 4, false), R.brkMs(flash.brk) + R.BRK.end[r.move.end] + 500, 'the replay, its end, then the result');
  assert.equal(R.brkRaw(flash.brk), Math.round(r.move.steps * R.BRK.step * 1000));
  assert.equal(R.flashMs({ type: 'bricks', timeout: true, brk: { auto: true } }, 4, false), 500);
  assert.equal(E.repMove(r.move), undefined, 'the move is its inputs: never pressed as a control');
  void st;
});
test('bricks: online the server\'s check holds a go to its inputs and to the time the turn has lasted (core/verify.js TIMED_RUN_TYPES), then the rules play it through again; no auto from a phone', () => {
  const m = mini(41), r = go(m, 'X', 41), ms = E.timedRunMs(m, 'X', r.move);
  assert.equal(ms, Math.round(r.move.steps * R.BRK.step * 1000));
  assert.equal(onlineCheck(m, 'X', r.move, ms + 1000, 0), null, 'a go within the turn');
  assert.deepEqual(onlineCheck(m, 'X', r.move, 1000, 0), { why: 'fast' }, 'a go longer than the turn has lasted');
  assert.deepEqual(onlineCheck(m, 'X', { steps: r.move.steps, n: r.move.n, end: r.move.end }, ms + 1000, 0), { why: 'log' }, 'a go without its inputs');
  assert.deepEqual(onlineCheck(m, 'X', 'auto', 1000, 0), { why: 'auto' });
});
test('bricks: the computer: Hard breaks more of its targets than Normal, Normal more than Easy; Hard aims at its own (brkAimCol); its move applies; needs falls as the wall goes', () => {
  const avg = a => a.reduce((x, y) => x + y, 0) / a.length, n = { easy: [], normal: [], hard: [] };
  for (let s = 0; s < 40; s++) for (const level of ['easy', 'normal', 'hard']) n[level].push(go(mini(300 + s), 'X', 300 + s, level).sim.got.X);
  { const m0 = mini(77), sim = R.brkStart(m0, 'X'), cx = R.brkAimCol(sim, 5), j = Math.floor(cx / sim.bw); assert.ok(m0.tg.X.some(k => k % 7 === j), 'Hard\'s column holds one of its own targets'); }
  assert.ok(avg(n.hard) > avg(n.normal) && avg(n.normal) > avg(n.easy), `hard ${avg(n.hard)} > normal ${avg(n.normal)} > easy ${avg(n.easy)}`);
  const m = mini(51), pm = E.publicMini(m);
  for (const level of ['easy', 'normal', 'hard']) {
    const b = A.best(pm, 'X', E.makeRng('b' + level), {}, { level });
    assert.ok(b.move && typeof b.move.log === 'string' && b.q > 0);
    assert.equal(E.applyMove(clone(m), 'X', b.move, E.makeRng('c')).ok, true, 'from the public square: the same go the full one takes');
  }
  assert.equal(A.needs(pm, 'X'), 5 / A.BRK_GAIN.shared);
  const half = clone(m); for (const k of half.tg.X.slice(0, 3)) half.wall.S[k] = 0;
  assert.ok(A.needs(half, 'X') < A.needs(m, 'X')); assert.equal(A.needs(half, 'O'), A.needs(m, 'O'));
  assert.equal(A.needs(separate(51), 'X'), 5 / A.BRK_GAIN.separate);
  assert.equal(A.needs({ type: 'bricks', wall: { X: [0, 0, 1], O: [1, 1, 1] } }, 'X'), 1);
  const r = E.randomLegalMove(m, 'X', E.makeRng('r'));
  assert.equal(E.applyMove(clone(m), 'X', r, E.makeRng('r2')).ok, true, 'a careless go is still a go');
});
test('bricks: the ball never leaves the field, never skims level for ever, and a go ends by a miss, the wall cleared or the time', () => {
  for (let s = 0; s < 6; s++) {
    const m = mini(400 + s), sim = R.brkStart(m, 'X'), cfg = R.brkCfg(m);
    while (!sim.end) {
      R.brkStep(sim, 5 + 4 * Math.sin(sim.t * 0.7));
      assert.ok(sim.x >= R.BRK.r - 1e-9 && sim.x <= R.BRK.w - R.BRK.r + 1e-9 && sim.y <= R.BRK.h - R.BRK.r + 1e-9);
      if (sim.flying) assert.ok(Math.abs(sim.vy) >= R.brkSpeed(cfg, sim.t) * 0.18 - 1e-9, 'never level');
    }
    assert.ok(['miss', 'clear', 'out'].includes(sim.end));
    assert.ok(sim.t <= cfg.runSecs + R.BRK.step * 2);
  }
});
test('bricks: its settings (TUNE) are dealt into the square: the wall\'s size, the ball, the paddle, the computer\'s hand', () => {
  E.setTune('bricks', { rows: 3, cols: 4, speed: 10, paddle: 3, runSecs: 12, aiReact0: 50, aiReact1: 50, aiAim: 0, aiLapse: 0 });
  const m = E.newMini('bricks', E.makeRng('tune'));
  E.setTune('bricks', null);
  assert.equal(m.wall.S.length, 12); assert.equal(R.brkCfg(m).speed, 10); assert.equal(R.brkStart(m, 'X').half, 1.5);
  assert.deepEqual(R.brkHand(m, 'normal'), { react: [0.05, 0.05], aim: 0, lapse: 0, steer: false });
  assert.equal(m.tg.X.length, 2, 'three rows of four: a pair in each of rows 2 and 3 (the outer columns), as many as fit');
  const r = go(m, 'X', 1, 'hard'), res = E.applyMove(m, 'X', r.move, E.makeRng('t'));
  assert.equal(res.ok, true); assert.ok(r.move.steps * R.BRK.step <= 12 + 0.1);
  assert.equal(R.brkMaxSteps(R.brkCfg(m)), 12 * 120 + R.BRK.slackSteps);
});
test('bricks: meta: admin only, 1.38.0, a 60 s turn, real time, not in Super Chaos, the explainer in the house format', () => {
  assert.equal(M.release, 'admin'); assert.equal(M.minVersion, '1.38.0'); assert.equal(M.turnSecs, 60); assert.equal(M.realTime, true); assert.equal(M.superChaos, false); assert.equal(M.category, 'skill');
  assert.ok(M.explainer.name && M.explainer.play && M.explainer.win);
  assert.ok(E.TEST_TYPES.includes('bricks') && E.TYPES.includes('bricks'));
});
