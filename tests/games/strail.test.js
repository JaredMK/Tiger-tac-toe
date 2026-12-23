'use strict';
// Stack Trail: its rules and AI, test by test (npm test). The engine is the one the page and the server run.
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const R = require('../../src/games/strail/rules.js');
const A = require('../../src/games/strail/ai.js');
const M = require('../../src/games/strail/meta.js');
const clone = v => JSON.parse(JSON.stringify(v));
const mini = (o, tune) => { E.setTune('strail', tune || null); try { return Object.assign(E.newMini('strail', E.makeRng('skt')), clone(o || {})); } finally { E.setTune('strail', null); } };
const tray = (n, o) => { const st = Array(n * n).fill(''); for (const k in o) st[k] = o[k]; return st; };

test('strail: Admin only, shared, a brain game; its version; never held out of Find Match; a name and words of its own', () => {
  assert.deepEqual([M.release, M.placeholder, M.superChaos, M.format, M.category], ['admin', false, false, 'shared', 'brain']);
  assert.ok(E.cmpVersion(E.CLIENT_VERSION, M.minVersion) >= 0); assert.ok(E.TYPES.includes('strail') && E.TEST_TYPES.includes('strail')); assert.ok(!E.FIND_MATCH_HOLD.includes('strail'));
  const words = JSON.stringify([M.info, M.explainer, M.lineupBlurb]).toLowerCase();
  for (const w of ['qawale', 'pebble', 'gigamic']) assert.ok(!words.includes(w), w);
  assert.ok(M.lineupBlurb.length <= 120);
});
test('strail: the deal: a 4 by 4 tray, two plain stones and a chip on each corner (X and O on opposite corners), 10 chips each', () => {
  const m = mini();
  assert.deepEqual([m.n, m.L, m.left, m.moves, m.last], [4, 4, { X: 10, O: 10 }, 0, null]);
  assert.deepEqual(m.st.map((s, k) => [k, s]).filter(e => e[1]), [[0, 'NNX'], [3, 'NNO'], [12, 'NNO'], [15, 'NNX']]);
  const p = mini(null, { own: 'off', start: 3, chips: 6, size: 5, line: 5 });
  assert.deepEqual([p.n, p.L, p.left.X, p.st[0], p.st[4], p.st[20], p.st[24], p.st.filter(Boolean).length], [5, 5, 6, 'NNN', 'NNN', 'NNN', 'NNN', 4]);
  assert.equal(mini(null, { line: 5 }).L, 4);                     // (never longer than the tray's side)
});
test('strail: a move tops a stack, lifts it and leaves its chips bottom first along the walk, the mover\'s own last', () => {
  const m = mini();
  const r = R.apply(m, 'X', { c: 0, path: [1, 2, 6, 7] }, null);
  assert.deepEqual([r.ok, r.outcome, r.note], [true, 'continue', 'move']);
  assert.deepEqual([m.st[0], m.st[1], m.st[2], m.st[6], m.st[7]], ['', 'N', 'N', 'X', 'X']);
  assert.deepEqual([m.left, m.moves, m.last.by, m.last.c, m.last.path, m.last.pre[0], m.last.win], [{ X: 9, O: 10 }, 1, 'X', 0, [1, 2, 6, 7], 'NNX', []]);
  const o = R.apply(m, 'O', { c: 1, path: [0, 4] }, null); assert.ok(o.ok);   // a stack of one: its stone, then O's chip
  assert.deepEqual([m.st[1], m.st[0], m.st[4]], ['', 'N', 'O']);
  const b = mini(); assert.ok(R.apply(b, 'X', { c: 0, path: [1, 5, 4, 0] }, null).ok);   // the walk may turn and come back round to where it began
  assert.deepEqual([b.st[1], b.st[5], b.st[4], b.st[0]], ['N', 'N', 'X', 'X']);
});
test('strail: refused, nothing changed: an empty spot, a walk too short or long, a step not beside, straight back, off the tray, junk', () => {
  const m = mini(), was = clone(m);
  const bad = [null, 'x', 3, {}, { c: 5, path: [6] }, { c: 0, path: [1, 2, 6] }, { c: 0, path: [1, 2, 6, 7, 11] }, { c: 0, path: [5, 6, 7, 11] }, { c: 0, path: [1, 0, 1, 2] }, { c: 0, path: [1, 2, 1, 0] },
    { c: 0, path: [-1, 0, 1, 2] }, { c: 3, path: [4, 5, 6, 7] }, { c: 0, path: [1, 2, 3, 4] }, { c: 0, path: '1267' }, { c: 0, path: [1, 2, 6, 7.5] }, { c: 16, path: [15] }, { c: '0', path: [1, 2, 6, 7] }];
  for (const b of bad) { assert.equal(R.apply(m, 'X', b, null).ok, false, JSON.stringify(b)); assert.deepEqual(m, was); }
  assert.deepEqual(R.sktNext(4, 0, []), [1, 4]); assert.deepEqual(R.sktNext(4, 0, [1]), [2, 5]); assert.deepEqual(R.sktNext(4, 0, [1, 5]), [6, 9, 4]);
});
test('strail: four tops in a row take the square; a line for the other player alone is theirs; a line for both is the mover\'s', () => {
  const near = mini({ st: tray(4, { 0: 'X', 1: 'X', 2: 'X', 7: 'N' }) });
  assert.equal(R.apply(near, 'X', { c: 7, path: [3, 2] }, null).outcome, 'continue');   // the stone on 3, X's chip on 2: three tops still
  const w = mini({ st: tray(4, { 0: 'X', 1: 'X', 2: 'X', 6: 'N' }) }), r = R.apply(w, 'X', { c: 6, path: [7, 3] }, null);
  assert.deepEqual([r.outcome, r.winner, r.note, w.last.win, w.winCells], ['win', undefined, 'line', [0, 1, 2, 3], [0, 1, 2, 3]]);
  const under = mini({ st: tray(4, { 0: 'X', 1: 'X', 2: 'XN', 3: 'X' }) });   // a chip under another does not count
  assert.equal(R.sktLine(under.st, 4, 4, 'X').length, 0);
  const g = mini({ st: tray(4, { 0: 'O', 5: 'O', 10: 'O', 14: 'O' }) }), rg = R.apply(g, 'X', { c: 14, path: [15, 11] }, null);   // X walks O's chip onto 15
  assert.deepEqual([rg.outcome, rg.winner, rg.note, g.last.win], ['win', 'O', 'gift', [0, 5, 10, 15]]);
  const both = { 0: 'O', 5: 'O', 10: 'O', 3: 'X', 6: 'X', 9: 'X' };   // O needs 15, X needs 12
  const bx = mini({ st: tray(4, Object.assign({ 11: 'ONN' }, both)) }), rx = R.apply(bx, 'X', { c: 11, path: [15, 14, 13, 12] }, null);
  assert.deepEqual([rx.outcome, rx.winner, rx.note, bx.last.win], ['win', undefined, 'line', [3, 6, 9, 12]]);
  const bo = mini({ st: tray(4, Object.assign({ 8: 'XNN' }, both)) }), ro = R.apply(bo, 'O', { c: 8, path: [12, 13, 14, 15] }, null);
  assert.deepEqual([ro.outcome, ro.winner, ro.note, bo.last.win], ['win', undefined, 'line', [0, 5, 10, 15]]);
});
test('strail: out of chips: that player cannot move here; both out is a draw; nothing is ever under way', () => {
  const m = mini({ left: { X: 0, O: 1 } });
  assert.deepEqual([R.canMove(m, 'X'), R.canMove(m, 'O')], [false, true]);
  assert.equal(R.apply(m, 'X', { c: 0, path: [1, 2, 6, 7] }, null).ok, false);
  const r = R.apply(m, 'O', { c: 3, path: [2, 1, 5, 6] }, null);
  assert.deepEqual([r.ok, r.outcome, r.note], [true, 'draw', 'tie']);
  assert.equal(R.timeoutClose(mini(), 'X'), null);
  assert.deepEqual(R.publicView(m), m);
});
test('strail: the flash carries the whole move; its time covers every step', () => {
  const m = mini(), fl = {}; R.apply(m, 'X', { c: 0, path: [1, 2, 6, 7] }, null); R.moveFlash(null, 'X', null, null, m, fl);
  assert.deepEqual(fl.sk, m.last); assert.notEqual(fl.sk, m.last);
  assert.equal(R.sktMs(fl.sk), R.SKT.place + R.SKT.lift + 4 * R.SKT.step);
  assert.equal(R.flashMs(fl, 0, false), R.sktMs(fl.sk) + R.SKT.hold); assert.equal(R.flashMs(fl, 4, true), R.sktMs(fl.sk) + R.SKT.hold + R.SKT.win);
});
test('strail: every walk is found; a tall stack\'s are sampled; a random move is always taken', () => {
  const m = mini();
  const all = R.sktPaths(m.st, 4, 0); assert.ok(all.length > 10 && all.every(p => R.sktPathOk(m.st, 4, 0, p)));
  assert.equal(new Set(all.map(p => p.join())).size, all.length);
  const tall = tray(4, { 5: 'NNXOXON' }), some = R.sktPaths(tall, 4, 5, 30, E.makeRng('p'));
  assert.equal(some.length, 30); assert.ok(some.every(p => R.sktPathOk(tall, 4, 5, p)));
  const rng = E.makeRng('rm'), from = a => a[Math.floor(rng() * a.length)];
  for (let g = 0; g < 60; g++) {
    const q = mini(); let p = 'X', r = null, n = 0;
    do { if (!R.canMove(q, p)) { p = p === 'X' ? 'O' : 'X'; continue; } r = R.apply(q, p, R.randomMove(q, p, rng, from), rng); assert.ok(r.ok); p = p === 'X' ? 'O' : 'X'; n++; } while (r.outcome === 'continue' && n < 40);
    assert.notEqual(r.outcome, 'continue'); assert.equal(q.st.join('').length, 12 + n);
  }
});
test('strail: the computer takes a line it can make, and Normal and Hard do not hand one over', () => {
  const win = mini({ st: tray(4, { 0: 'X', 1: 'X', 2: 'X', 6: 'N' }) });
  for (const level of ['easy', 'normal', 'hard']) {
    const b = A.best(R.publicView(win), 'X', E.makeRng('w' + level), null, { level, until: null });
    const c = clone(win), r = R.apply(c, 'X', b.move, null); assert.deepEqual([r.outcome, r.winner], ['win', undefined], level);
  }
  const risk = mini({ st: tray(4, { 0: 'O', 4: 'O', 8: 'O', 13: 'N', 3: 'NN', 15: 'X' }) });   // O wins with a chip on 12 unless X sees to it
  for (const level of ['normal', 'hard']) for (let i = 0; i < 6; i++) {
    const c = clone(risk), b = A.best(R.publicView(c), 'X', E.makeRng(level + i), null, { level, until: null });
    assert.ok(R.apply(c, 'X', b.move, null).ok);
    assert.equal(R.sktLine(c.st, 4, 4, 'O').length, 0);
  }
  assert.equal(A.needs(R.publicView(win), 'X'), 1); assert.equal(A.needs(R.publicView(mini()), 'X'), 2);
  const wm = A.worse(R.publicView(mini()), 'X', E.makeRng('ws'), { best: { c: 0, path: [1, 2, 6, 7] } });
  assert.ok(wm && R.sktPathOk(mini().st, 4, wm.c, wm.path));
});
test('strail: whole squares by every level end, in a line or a draw', () => {
  for (const level of ['easy', 'normal', 'hard']) for (let g = 0; g < 6; g++) {
    const m = mini(), rng = E.makeRng(level + g); let p = g % 2 ? 'O' : 'X', r = null, n = 0;
    do { if (!R.canMove(m, p)) { p = p === 'X' ? 'O' : 'X'; continue; } const b = A.best(R.publicView(m), p, rng, null, { level, until: null }); r = R.apply(m, p, b.move, rng); assert.ok(r.ok, level); p = p === 'X' ? 'O' : 'X'; n++; } while (r.outcome === 'continue' && n < 30);
    assert.notEqual(r.outcome, 'continue');
  }
});
