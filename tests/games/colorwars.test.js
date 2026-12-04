'use strict';
// Color Wars: its rules and AI, test by test (npm test). The engine is the one the page and the server run.
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const R = require('../../src/games/colorwars/rules.js');
const A = require('../../src/games/colorwars/ai.js');
const M = require('../../src/games/colorwars/meta.js');
const clone = v => JSON.parse(JSON.stringify(v));
const mini = (seed, tune) => { E.setTune('colorwars', tune || null); try { return E.newMini('colorwars', E.makeRng('cw-' + (seed || 1))); } finally { E.setTune('colorwars', null); } };
// A field from rows of two characters a cell: '..' empty, 'X3' X's circle of 3 dots.
const field = (rows, goal) => { const cells = rows.join(' ').split(/\s+/), n = rows.length; return { type: 'colorwars', v: 1, n, th: 4, goal: goal || 0, own: cells.map(c => (c === '..' ? null : c[0])), dots: cells.map(c => (c === '..' ? 0 : Number(c[1]))), last: null }; };
const show = m => { const out = []; for (let r = 0; r < m.n; r++) out.push(m.own.slice(r * m.n, (r + 1) * m.n).map((v, c) => (v ? v + m.dots[r * m.n + c] : '..')).join(' ')); return out; };

test('colorwars: Admin only, brain, shared, 1.44.0; a 5x5 field by default, three circles of 3 dots each, O\'s the same as X\'s turned half way round, nothing touching', () => {
  assert.deepEqual([M.release, M.category, M.minVersion, M.placeholder, M.superChaos, M.format, M.luckSkill], ['admin', 'brain', '1.44.0', false, false, 'shared', 5]);
  assert.ok(E.cmpVersion(E.CLIENT_VERSION, '1.44.0') >= 0); assert.ok(E.TYPES.includes('colorwars') && E.TEST_TYPES.includes('colorwars'));
  for (let s = 0; s < 200; s++) {
    const m = mini(s);
    assert.deepEqual([m.n, m.th, m.goal, m.own.length], [5, 4, 9, 25]);
    const xs = R.cwMoves(m.own, 'X'), os = R.cwMoves(m.own, 'O');
    assert.equal(xs.length, 3); assert.deepEqual(os.slice().sort((a, b) => a - b), xs.map(k => 24 - k).sort((a, b) => a - b), 'the same start, turned half way round');
    for (const k of xs.concat(os)) { assert.equal(m.dots[k], 3); assert.ok(R.cwNbrs(5, k).every(j => !m.own[j]), 'no two circles side by side'); }
    for (const k of xs) for (const j of os) assert.ok(Math.abs(Math.floor(k / 5) - Math.floor(j / 5)) + Math.abs(k % 5 - j % 5) >= R.CW_APART, 'the two sides start apart');
    assert.equal(m.dots.reduce((a, b) => a + b, 0), 18);
  }
  const four = mini(1, { size: 4, start: 2, sdots: 2, burst: 3, goal: 7 }); assert.deepEqual([four.n, four.th, four.goal, R.cwCount(four.own, 'X'), R.cwCount(four.own, 'O')], [4, 3, 7, 2, 2]); assert.ok(four.dots.every(d => d === 0 || d === 2));
  const six = mini(1, { size: 6, start: 4, goal: 0 }); assert.deepEqual([six.n, six.goal, R.cwCount(six.own, 'X')], [6, 0, 4]);
  assert.equal(mini(1, { sdots: 9 }).dots.find(d => d), 3, 'the starting dots stay under the burst count'); assert.equal(mini(1, { goal: 2 }).goal, 5, 'a goal is never within a tap of the start');
});
test('colorwars: a tap on your own circle adds a dot; at 4 it bursts into its neighbours on the field, taking them; nothing else is a move', () => {
  const m = field(['X1 .. ..', '.. X3 O2', '.. .. ..']);
  assert.deepEqual(E.applyMove(m, 'X', 0, E.makeRng('a')), { ok: true, outcome: 'continue', note: 'dot' });
  assert.deepEqual(show(m), ['X2 .. ..', '.. X3 O2', '.. .. ..']); assert.equal(m.last.w, 0);
  for (const bad of [1, 5, 9, -1, 2.5, null, 'x', { c: 1 }]) assert.deepEqual(E.applyMove(clone(m), 'X', bad, E.makeRng('b')), { ok: false, reason: 'bad' }, String(bad));
  assert.deepEqual(E.applyMove(clone(m), 'O', 4, E.makeRng('b')), { ok: false, reason: 'bad' }, 'never the other player\'s circle');
  const r = E.applyMove(m, 'X', 4, E.makeRng('c'));                    // the middle bursts: up, right (O's, taken, now 3), down, left
  assert.deepEqual(r, { ok: true, outcome: 'win', note: 'all' }, 'O\'s only circle taken: the square is X\'s');
  assert.deepEqual(show(m), ['X2 X1 ..', 'X1 .. X3', '.. X1 ..']);
  const c = field(['X3 ..', '.. O1']); E.applyMove(c, 'X', 0, E.makeRng('d'));
  assert.deepEqual(show(c), ['.. X1', 'X1 O1'], 'a corner sends two dots: the ones off the field are gone');
});
test('colorwars: a chain runs wave by wave, every full circle of a wave bursting together; it stops the moment the other side has no circle; it always comes to rest', () => {
  const m = field(['X3 X3 ..', '.. .. ..', '.. .. O1']);
  const r = E.applyMove(m, 'X', 0, E.makeRng('a'));                    // wave 1: the corner (X at 1 goes to 4, cell 3 to 1); wave 2: cell 1 bursts
  assert.equal(r.outcome, 'continue'); assert.equal(m.last.w, 2);
  assert.deepEqual(show(m), ['X1 .. X1', 'X1 X1 ..', '.. .. O1']);
  const p = R.cwPlay(field(['X3 X3 ..', '.. .. ..', '.. .. O1']).own, [3, 3, 0, 0, 0, 0, 0, 0, 1], 3, 4, 'X', 0, 0, true);
  assert.deepEqual(p.waves.map(w => w.b), [[0], [1]]); assert.deepEqual(p.waves[0].got, [1, 3]); assert.deepEqual(p.waves[1].got, [2, 4, 0]);
  const both = field(['X3 X4 X3', '.. .. ..', '.. .. O1']); both.dots[1] = 3;
  const q = R.cwPlay(both.own, [3, 3, 3, 0, 0, 0, 0, 0, 1], 3, 4, 'X', 1, 0, true);   // the middle of the top row bursts into both corners: they burst together in wave 2
  assert.deepEqual(q.waves.map(w => w.b), [[1], [0, 2]]); assert.equal(q.dots[1], 2, 'a cell two bursts land on in one wave takes both dots');
  const stop = field(['X3 O3 ..', '.. .. ..', '.. .. ..']);
  const s = R.cwPlay(stop.own, stop.dots, 3, 4, 'X', 0, 0);
  assert.equal(s.won, true); assert.equal(s.waves.length, 1, 'O\'s last circle taken in wave 1: the chain stops there'); assert.deepEqual([s.own[1], s.dots[1]], ['X', 3], 'and a circle left over the count stands one under it');
  for (let g = 0; g < 300; g++) {                                       // random full fields: every chain ends under the cap with every circle under the count
    const rng = E.makeRng('chain' + g), n = 4 + (g % 3), own = [], dots = [];
    for (let k = 0; k < n * n; k++) { own.push(rng() < 0.5 ? 'X' : 'O'); dots.push(1 + Math.floor(rng() * 3)); }
    const k = own.indexOf('X'), res = R.cwPlay(own, dots, n, 4, 'X', k, 0);
    assert.ok(res.waves.length < R.CW.maxWaves, 'the chain came to rest by itself'); assert.ok(res.dots.every((d, i) => (res.own[i] ? d >= 1 && d <= 3 : d === 0)));
    assert.deepEqual(R.cwPlay(own, dots, n, 4, 'X', k, 0), res, 'the same move, the same field: nothing by chance');
  }
  const wild = R.cwPlay(Array(36).fill('X').map((v, i) => (i === 35 ? 'O' : 'X')), Array(36).fill(2), 6, 3, 'X', 14, 0);   // a burst count of 3 makes dots: cut at the cap if it never rests
  assert.ok(wild.waves.length <= R.CW.maxWaves); assert.ok(wild.dots.every((d, i) => (wild.own[i] ? d >= 1 && d <= 2 : d === 0)));
});
test('colorwars: the goal: the mover takes the square once the chain rests with that many circles; with none, only by taking every circle', () => {
  const m = field(['X3 .. .. ..', '.. .. X3 ..', '.. .. .. ..', '.. .. .. O2'], 6);
  assert.equal(E.applyMove(m, 'X', 0, E.makeRng('a')).outcome, 'continue'); assert.equal(R.cwCount(m.own, 'X'), 3);
  E.applyMove(m, 'O', 15, E.makeRng('b'));
  const r = E.applyMove(m, 'X', 6, E.makeRng('c'));
  assert.deepEqual(r, { ok: true, outcome: 'win', note: 'goal' }); assert.equal(R.cwCount(m.own, 'X'), 6); assert.deepEqual(m.last.to, { X: 6, O: 1 });
  const none = field(['X3 .. .. ..', '.. .. X3 ..', '.. .. .. ..', '.. .. .. O2'], 0);
  E.applyMove(none, 'X', 0, E.makeRng('a')); E.applyMove(none, 'O', 15, E.makeRng('b'));
  assert.equal(E.applyMove(none, 'X', 6, E.makeRng('c')).outcome, 'continue', 'no goal: six circles win nothing');
  let goalWins = 0, allWins = 0;
  for (let s = 0; s < 300; s++) {                                       // whole squares at random: every one ends, the mover always has a circle to tap, the winner holds the goal or the other side nothing
    const g = mini(100 + s), rng = E.makeRng('g' + s); let t = 'X', out = null;
    for (let k = 0; k < 600 && !out; k++) {
      const mv = E.randomLegalMove(g, t, rng); assert.notEqual(mv, null, 'the player on the move always has a circle');
      const res = E.applyMove(g, t, mv, rng); assert.equal(res.ok, true); assert.equal(res.winner, undefined);
      if (res.outcome !== 'continue') { out = res; const mine = R.cwCount(g.own, t), theirs = R.cwCount(g.own, t === 'X' ? 'O' : 'X'); if (res.note === 'all') { allWins++; assert.equal(theirs, 0); } else { goalWins++; assert.equal(res.note, 'goal'); assert.ok(mine >= 9 && theirs > 0); } }
      else { assert.ok(R.cwCount(g.own, 'X') > 0 && R.cwCount(g.own, 'O') > 0 && R.cwCount(g.own, t) < 9); t = t === 'X' ? 'O' : 'X'; }
    }
    assert.ok(out, 'the square ended');
  }
  assert.ok(goalWins > 0 && allWins >= 0);
});
test('colorwars: the flash carries the move whole for the other phone (the field before, the tap, the waves\' count); nothing hidden; its length follows the waves; no timeout move', () => {
  const m = field(['X3 X3 ..', '.. .. ..', '.. .. O1']); m.goal = 9; E.applyMove(m, 'X', 0, E.makeRng('a'));
  const flash = { kind: 'move', by: 'X', square: 0, type: 'colorwars' }; R.moveFlash(0, 'X', null, 0, m, flash);
  assert.deepEqual(flash.cw, m.last); assert.deepEqual(flash.cw, { by: 'X', at: 0, n: 3, th: 4, goal: 9, pre: { own: 'XX......O', dots: '330000001' }, w: 2, from: { X: 2, O: 1 }, to: { X: 4, O: 1 } });
  const again = R.cwReplay(flash.cw); assert.deepEqual([again.own, again.dots], [m.own, m.dots], 'the flash alone plays the move again'); assert.equal(again.waves.length, 2); assert.ok(again.waves.every(w => w.own && w.dots));
  assert.equal(R.flashMs(flash, 4, false), R.CW.pop + 2 * R.CW.wave + R.CW.hold); assert.equal(R.flashMs(flash, 4, true), R.CW.pop + 2 * R.CW.wave + R.CW.hold + R.CW.win);
  assert.deepEqual(E.publicMini(m), m); assert.equal(R.timeoutClose(m, 'X'), null); assert.equal(R.secret, undefined); assert.equal(R.hide, undefined);
});
test('colorwars: the computer: a legal move at every level; Normal takes a win, and does not load a circle beside one of the other side\'s that is one dot short; Hard beats Normal; needs falls as the other side shrinks', () => {
  for (const level of ['easy', 'normal', 'hard']) for (let s = 0; s < 12; s++) {
    const g = mini(300 + s), rng = E.makeRng(level + s); let t = 'X';
    for (let k = 0; k < 400; k++) { const b = E.localBest(E.publicMini(g, t), t, rng, {}, { level, until: null }); assert.equal(g.own[b.move], t, `${level}: one of its own circles`); const res = E.applyMove(g, t, b.move, rng); assert.equal(res.ok, true); if (res.outcome !== 'continue') break; t = t === 'X' ? 'O' : 'X'; }
  }
  const win = field(['X3 O2 ..', '.. .. X1', '.. .. ..']);
  for (let s = 0; s < 10; s++) assert.equal(A.best(E.publicMini(win), 'X', E.makeRng('w' + s), {}, { level: 'normal' }).move, 0, 'the burst that takes the last circle');
  const trap = field(['.. .. .. ..', '.. X2 O3 ..', '.. .. .. ..', 'X1 .. .. O1'], 0);   // loading the circle beside O's full one (5 to 3 dots) only feeds its burst: the far one is the tap
  for (let s = 0; s < 10; s++) assert.equal(A.best(E.publicMini(trap), 'X', E.makeRng('t' + s), {}, { level: 'normal' }).move, 12);
  let hard = 0, games = 0;
  for (let s = 0; s < 24; s++) for (const hs of ['X', 'O']) {
    const g = mini(500 + s), rng = E.makeRng('h' + s + hs); let t = 'X', out = null;
    for (let k = 0; k < 400 && !out; k++) { const b = A.best(E.publicMini(g), t, rng, {}, { level: t === hs ? 'hard' : 'normal', until: null }); const res = E.applyMove(g, t, b.move, rng); if (res.outcome !== 'continue') out = t; else t = t === 'X' ? 'O' : 'X'; }
    games++; if (out === hs) hard++;
  }
  assert.ok(hard / games >= 0.6, `Hard beats Normal (${hard} of ${games})`);
  const done = A.best(E.publicMini(win), 'X', E.makeRng('u'), {}, { level: 'hard', until: () => 0 }); assert.equal(win.own[done.move], 'X', 'Hard out of time still answers with a legal move');
  const fresh = mini(); assert.equal(A.needs(E.publicMini(fresh), 'X'), 2); const late = field(['X1 X1 X1', 'X1 .. ..', '.. .. O1']); assert.equal(A.needs(late, 'X'), 1); assert.equal(A.needs(late, 'O'), 3);
});
