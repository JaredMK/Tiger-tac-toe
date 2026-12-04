'use strict';
// Maze Paint: its rules and AI, test by test (npm test). The engine is the one the page and the server run.
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const R = require('../../src/games/mpaint/rules.js');
const A = require('../../src/games/mpaint/ai.js');
const M = require('../../src/games/mpaint/meta.js');
const clone = v => JSON.parse(JSON.stringify(v));
const mini = (seed, tune) => { E.setTune('mpaint', tune || null); try { return E.newMini('mpaint', E.makeRng('mp-' + (seed == null ? 1 : seed))); } finally { E.setTune('mpaint', null); } };
// A hand-made shared maze (rows of text), X's ball and O's.
const made = (rows, x, o, tune) => { const m = mini(1, tune); m.w = rows[0].length; m.h = rows.length; m.mz = { S: rows.join('') }; m.at = { X: x, O: o }; m.n = { X: 0, O: 0 }; return m; };
const other = p => (p === 'X' ? 'O' : 'X');
const rng = () => E.makeRng('mp-play');

test('mpaint: Admin only, brain, shared, 1.44.0; its settings and their defaults', () => {
  assert.deepEqual([M.release, M.category, M.minVersion, M.placeholder, M.superChaos, M.format], ['admin', 'brain', '1.44.0', false, false, 'shared']);
  assert.ok(E.cmpVersion(E.CLIENT_VERSION, '1.44.0') >= 0); assert.ok(E.TYPES.includes('mpaint') && E.TEST_TYPES.includes('mpaint'));
  assert.deepEqual(M.TUNE.map(f => f.k), ['boards', 'w', 'h', 'walls', 'route', 'rolls', 'raceRolls', 'over', 'even']);
  const t = E.tuneLive('mpaint'); assert.deepEqual([t.boards, t.w, t.h, t.rolls, t.raceRolls, t.over, t.even], ['shared', 7, 8, 2, 5, 'on', 'on']);
  assert.ok(!E.rulesOf('mpaint').secret && !E.rulesOf('mpaint').hide, 'nothing hidden: a roll shows at once online');
});
test('mpaint: the explainer follows the settings', () => {
  const d = M.explainVars({ boards: 'shared', rolls: 2, raceRolls: 5, over: 'on', even: 'on' });
  assert.match(d.boardText, /share one maze/); assert.equal(d.rollsText, '2 rolls'); assert.match(d.overText, /paint over it, once/); assert.match(d.winText, /more than half/);
  const off = M.explainVars({ boards: 'shared', rolls: 1, over: 'off' }); assert.equal(off.rollsText, 'one roll'); assert.match(off.overText, /stays painted/);
  const r = M.explainVars({ boards: 'race', rolls: 2, raceRolls: 5, even: 'on' });
  assert.match(r.boardText, /your own maze/); assert.equal(r.rollsText, '5 rolls'); assert.equal(r.overText, ''); assert.match(r.winText, /whole maze.*fewer rolls wins/);
  assert.doesNotMatch(M.explainVars({ boards: 'race', raceRolls: 5, even: 'off' }).winText, /fewer rolls/);
  for (const k of ['boardText', 'rollsText', 'overText', 'winText']) assert.ok((M.explainer.play + M.explainer.win).includes(`{${k}}`));
});
test('mpaint: a roll runs until a wall or the edge; the path starts with the cell the ball leaves', () => {
  const g = ['....', '.#..', '....'].join('');
  assert.deepEqual(R.mpRoll(g, 4, 3, 8, 'e'), [8, 9, 10, 11]);
  assert.deepEqual(R.mpRoll(g, 4, 3, 8, 'n'), [8, 4, 0]);
  assert.deepEqual(R.mpRoll(g, 4, 3, 9, 'n'), [9], 'a wall right there: no move');
  assert.deepEqual(R.mpRoll(g, 4, 3, 8, 'w'), [8]); assert.deepEqual(R.mpRoll(g, 4, 3, 8, 's'), [8]);
  assert.deepEqual(R.mpRoll(g, 4, 3, 1, 's'), [1]); assert.deepEqual(R.mpRoll(g, 4, 3, 7, 'w'), [7, 6]);
});
test('mpaint: the deal (shared): a sound maze of an odd count, a ball each at opposite corners, deterministic, quick', () => {
  for (let s = 0; s < 80; s++) {
    const m = mini(s);
    assert.equal(m.boards, 'shared'); assert.equal(m.mz.S.length, m.w * m.h); assert.deepEqual([m.w, m.h], [7, 8]);
    assert.ok(/^[.#]+$/.test(m.mz.S), 'walls and unpainted floor alone');
    const open = R.mpOpen(m.mz.S); assert.equal(open % 2, 1, 'an odd count of open cells: somebody always ends with more than half'); assert.ok(open >= 24, `open enough (${open})`);
    assert.notEqual(m.at.X, m.at.O); assert.ok(m.mz.S[m.at.X] === '.' && m.mz.S[m.at.O] === '.');
    assert.ok(Math.floor(m.at.X / m.w) > Math.floor(m.at.O / m.w), 'X starts low, O high');
    assert.ok(R.mpSound(m.mz.S, m.w, m.h, m.at.X) && R.mpSound(m.mz.S, m.w, m.h, m.at.O), 'every cell can be painted from wherever either ball comes to rest');
    assert.deepEqual([m.n, m.k, m.turns, m.run, m.final, m.last], [{ X: 0, O: 0 }, { X: 0, O: 0 }, { X: 0, O: 0 }, null, null, null]);
    assert.equal(R.mpGoal(m, 'X'), (open + 1) / 2); assert.equal(R.mpGoal(m, 'O'), (open + 1) / 2);
    assert.ok(R.mpWays(m, 'X').length > 0 && R.mpWays(m, 'O').length > 0);
  }
  assert.deepEqual(mini(7), mini(7), 'the same rng deals the same maze');
  assert.notDeepEqual(mini(7).mz, mini(8).mz);
  const t0 = Date.now(); for (let s = 0; s < 40; s++) { mini(s); mini(s, { boards: 'race' }); }
  assert.ok((Date.now() - t0) / 80 < 50, 'a deal well under 50 ms');
});
test('mpaint: the deal (race): a maze each, never the same, as long for the solver and about as big; every size and wall setting deals something sound', () => {
  let dsolve = 0, dopen = 0;
  for (let s = 0; s < 60; s++) {
    const m = mini(s, { boards: 'race' });
    assert.equal(m.boards, 'race'); assert.deepEqual(Object.keys(m.mz).sort(), ['O', 'X']); assert.notEqual(m.mz.X, m.mz.O);
    for (const p of ['X', 'O']) { assert.ok(R.mpSound(m.mz[p], m.w, m.h, m.at[p])); assert.equal(R.mpGoal(m, p), R.mpOpen(m.mz[p])); }
    dsolve += Math.abs(R.mpSolve(m.mz.X, m.w, m.h, m.at.X) - R.mpSolve(m.mz.O, m.w, m.h, m.at.O)); dopen += Math.abs(R.mpOpen(m.mz.X) - R.mpOpen(m.mz.O));
  }
  assert.ok(dsolve / 60 <= 0.6, `the solver's rolls match (${dsolve / 60} apart on average)`); assert.ok(dopen / 60 <= 2.5, `about as many cells (${dopen / 60} apart)`);
  for (const t of [{ w: 4, h: 4, walls: 5 }, { w: 4, h: 4, walls: 40 }, { w: 8, h: 9, walls: 40 }, { w: 8, h: 9, walls: 5 }, { w: 5, h: 6, walls: 25 }]) for (const boards of ['shared', 'race']) for (let s = 0; s < 8; s++) {
    const m = mini(s, Object.assign({ boards }, t));
    assert.deepEqual([m.w, m.h], [t.w, t.h]);
    for (const k of Object.keys(m.mz)) for (const p of k === 'S' ? ['X', 'O'] : [k]) assert.ok(R.mpSound(m.mz[k], m.w, m.h, m.at[p]), `sound: ${JSON.stringify(t)} ${boards}`);
  }
});
test('mpaint: the solver paints any dealt maze whole, and says nothing is left', () => {
  for (let s = 0; s < 30; s++) {
    const m = mini(s); let g = m.mz.S, pos = m.at.X, n = 0;
    for (; n < 300; n++) { const d = R.mpNext(g, m.w, m.h, pos, 'X', false); if (!d) break; const path = R.mpRoll(g, m.w, m.h, pos, d); g = R.mpPaint(g, path, 'X', false); pos = path[path.length - 1]; }
    assert.ok(!g.includes('.'), 'every cell painted'); assert.equal(n, R.mpSolve(m.mz.S, m.w, m.h, m.at.X));
  }
});
test('mpaint: a roll paints the cell it leaves and every cell it crosses; a turn is two rolls; a roll into a wall is refused', () => {
  const m = made(['.....', '.###.', '.....'], 10, 4);
  assert.deepEqual(E.applyMove(clone(m), 'X', 'w', rng()).ok, false);
  assert.equal(E.applyMove(clone(m), 'X', 'w', rng()).reason, 'wall');
  for (const bad of ['x', '', null, 7, { d: 'n' }, 'north', 'constructor', 'end']) assert.equal(E.applyMove(clone(m), 'X', bad, rng()).ok, false, `refused: ${JSON.stringify(bad)}`);
  let r = E.applyMove(m, 'X', 'e', rng());
  assert.deepEqual([r.ok, r.outcome, r.again, r.note], [true, 'continue', true, 'paint']);
  assert.equal(m.mz.S, ['.....', '.###.', 'XXXXX'].join('')); assert.equal(m.at.X, 14); assert.deepEqual(m.n, { X: 5, O: 0 });
  assert.deepEqual(m.run, { by: 'X', left: 1 }); assert.deepEqual(m.turns, { X: 1, O: 0 }); assert.equal(m.k.X, 1);
  assert.deepEqual(m.last, { by: 'X', d: 'e', b: 'S', path: [10, 11, 12, 13, 14], was: '.....', from: 0, to: 5, ofrom: 0, oto: 0, left: 1, k: 1 });
  r = E.applyMove(m, 'X', 'w', rng());
  assert.deepEqual([r.outcome, !!r.again, r.note], ['continue', false, 'roll'], 'the second roll ends the turn; back over its own paint: nothing new');
  assert.equal(m.run, null); assert.deepEqual(m.n, { X: 5, O: 0 }); assert.deepEqual(m.turns, { X: 1, O: 0 });
});
test('mpaint: painting over: once, then the cell is dry and stays; counts follow', () => {
  const m = made(['.....', '.###.', '.....'], 10, 4);
  E.applyMove(m, 'X', 'e', rng()); E.applyMove(m, 'X', 'n', rng());   // X: the bottom row, then up the right side
  assert.equal(m.mz.S, ['....X', '.###X', 'XXXXX'].join('')); assert.deepEqual(m.n, { X: 7, O: 0 });
  let r = E.applyMove(m, 'O', 's', rng());                           // O rolls down X's column: painted over, dry
  assert.equal(m.mz.S, ['....o', '.###o', 'XXXXo'].join('')); assert.deepEqual(m.n, { X: 4, O: 3 }); assert.equal(r.again, true);
  assert.deepEqual([m.last.from, m.last.to, m.last.ofrom, m.last.oto, m.last.was], [0, 3, 7, 4, 'XXX']);
  E.applyMove(m, 'O', 'w', rng());
  assert.equal(m.mz.S, ['....o', '.###o', 'ooooo'].join('')); assert.deepEqual(m.n, { X: 0, O: 7 });
  E.applyMove(m, 'X', 'w', rng());                                   // X (still at the top right) cannot take a dry cell back: only the new ones count
  assert.equal(m.mz.S, ['XXXXo', '.###o', 'ooooo'].join('')); assert.deepEqual(m.n, { X: 4, O: 7 });
  assert.equal(R.mpGain(m.mz.S, [14, 13, 12], 'X', true), 0, 'dry paint is nobody\'s to take');
  assert.equal(R.mpGain('XO.xo', [0, 1, 2, 3, 4], 'O', true), 2); assert.equal(R.mpGain('XO.xo', [0, 1, 2, 3, 4], 'O', false), 1);
  assert.equal(R.mpCount('XOxo.#x', 'X'), 3); assert.equal(R.mpCount('XOxo.#x', 'O'), 2);
});
test('mpaint: painting over off: a painted cell stays its painter\'s', () => {
  const m = made(['.....', '.###.', '.....'], 10, 4, { over: 'off' });
  E.applyMove(m, 'X', 'e', rng()); E.applyMove(m, 'X', 'n', rng());
  E.applyMove(m, 'O', 's', rng());
  assert.equal(m.mz.S, ['....X', '.###X', 'XXXXX'].join('')); assert.deepEqual(m.n, { X: 7, O: 0 }); assert.equal(m.at.O, 14);
});
test('mpaint: shared: more than half takes the square, on the roll that does it', () => {
  const m = made(['.....', '.###.', '.....'], 10, 4);                // 12 open: 7 takes it
  assert.equal(R.mpGoal(m, 'X'), 7);
  E.applyMove(m, 'X', 'e', rng());
  const r = E.applyMove(m, 'X', 'n', rng());
  assert.deepEqual([r.outcome, r.note, r.winner], ['win', 'half', undefined]); assert.equal(m.run, null); assert.equal(m.n.X, 7);
  const f = {}; R.moveFlash('n', 'X', null, null, m, f); assert.deepEqual(f.mp, m.last); assert.notEqual(f.mp, m.last);
  assert.ok(R.flashMs(f, 0, true) > R.flashMs(f, 0, false)); assert.equal(R.flashMs(f, 0, false), 2 * R.MPT.cell + R.MPT.thunk + R.MPT.hold);
  assert.equal(R.flashMs({}, 0, false), 0);
});
test('mpaint: a turn out of time ends where it stands; nothing under way: nothing', () => {
  const m = made(['.....', '.###.', '.....'], 10, 4);
  assert.equal(R.timeoutClose(m, 'X'), null);
  E.applyMove(m, 'X', 'e', rng());
  assert.equal(R.timeoutClose(m, 'X'), 'end'); assert.equal(R.timeoutClose(m, 'O'), null);
  assert.equal(E.applyMove(clone(m), 'O', 'end', rng()).ok, false);
  const r = E.applyMove(m, 'X', 'end', rng());
  assert.deepEqual([r.ok, r.outcome, r.note, !!r.again], [true, 'continue', 'end', false]); assert.equal(m.run, null);
  const f = {}; R.moveFlash('end', 'X', null, null, m, f); assert.equal(f.mp, undefined);
  const one = made(['.....', '.###.', '.....'], 10, 4, { rolls: 1 });
  const r1 = E.applyMove(one, 'X', 'n', rng()); assert.equal(!!r1.again, false); assert.equal(one.run, null);
});
test('mpaint: a race: each paints their own maze; the first to paint it all wins; equal turns let the second player answer', () => {
  const race = (tune) => { const m = mini(1, Object.assign({ boards: 'race', raceRolls: 2 }, tune)); m.w = 3; m.h = 2; m.mz = { X: '...' + '..#', O: '...' + '#..' }; m.at = { X: 3, O: 5 }; return m; };
  // X: '...' over '..#' from the bottom left; O: '...' over '#..' from the bottom right. Each needs three rolls.
  let m = race();
  assert.deepEqual([R.mpGoal(m, 'X'), R.mpGoal(m, 'O')], [5, 5]);
  E.applyMove(m, 'X', 'e', rng()); assert.equal(m.mz.X, '...XX#'); assert.equal(m.mz.O, '...#..', 'the other maze is untouched');
  E.applyMove(m, 'X', 'n', rng()); assert.equal(m.mz.X, '.X.XX#'); assert.equal(m.run, null);
  E.applyMove(m, 'O', 'w', rng()); E.applyMove(m, 'O', 'n', rng()); assert.equal(m.mz.O, '.O.#OO');
  E.applyMove(m, 'X', 'w', rng());
  let r = E.applyMove(m, 'X', 'e', rng());
  assert.equal(m.mz.X, 'XXXXX#'); assert.deepEqual([r.outcome, r.note, !!r.again], ['continue', 'reached', false], 'the first mover is done: the other player has their turn to answer');
  assert.deepEqual(m.final, { by: 'X', k: 4 });
  const tie = clone(m); E.applyMove(tie, 'O', 'w', rng()); r = E.applyMove(tie, 'O', 'e', rng());
  assert.deepEqual([r.outcome, r.note], ['draw', 'tie'], 'done in as many rolls: a draw');
  const held = clone(m); r = E.applyMove(held, 'O', 'e', rng()); assert.equal(r.again, true); r = E.applyMove(held, 'O', 's', rng());
  assert.deepEqual([r.outcome, r.winner, r.note], ['win', 'X', 'held'], 'not done after as many rolls: the leader takes it');
  const gone = clone(m); E.applyMove(gone, 'O', 'e', rng()); r = E.applyMove(gone, 'O', 'end', rng());
  assert.deepEqual([r.outcome, r.winner, r.note], ['win', 'X', 'held'], 'the answering turn out of time: the leader takes it');
  const never = clone(m); never.final = { by: 'X', k: 4 }; r = E.applyMove(never, 'X', 'w', rng());
  assert.deepEqual([r.outcome, r.note], ['win', 'unanswered']);
  // the second mover done first in fewer rolls passes; the second mover simply done first wins outright
  m = race(); E.applyMove(m, 'X', 'e', rng()); E.applyMove(m, 'X', 'w', rng());
  E.applyMove(m, 'O', 'w', rng()); E.applyMove(m, 'O', 'n', rng());
  E.applyMove(m, 'X', 'n', rng()); E.applyMove(m, 'X', 's', rng());
  E.applyMove(m, 'O', 'w', rng()); r = E.applyMove(m, 'O', 'e', rng());
  assert.deepEqual([r.outcome, r.note, r.winner], ['win', 'all', undefined], 'the second mover done with turns level: theirs at once');
  // equal turns off: the first to finish takes it at once
  m = race({ even: 'off' }); for (const d of ['e', 'n']) E.applyMove(m, 'X', d, rng()); for (const d of ['w', 'n']) E.applyMove(m, 'O', d, rng());
  E.applyMove(m, 'X', 'w', rng()); r = E.applyMove(m, 'X', 'e', rng());
  assert.deepEqual([r.outcome, r.note], ['win', 'all']);
  // an answer in fewer rolls passes the leader
  m = race(); m.final = { by: 'X', k: 9 }; m.mz.X = 'XXXXX#'; m.n.X = 5; m.turns = { X: 2, O: 1 }; m.k = { X: 9, O: 2 }; m.mz.O = '.O.#OO'; m.n.O = 3; m.at.O = 1;
  E.applyMove(m, 'O', 'w', rng()); r = E.applyMove(m, 'O', 'e', rng());
  assert.deepEqual([r.outcome, r.note, r.winner], ['win', 'passed', undefined]); assert.deepEqual(m.last.ans, { k: 4, fk: 9 });
});
test('mpaint: nothing hidden: the public view is the square, and a move plays the same under any rng', () => {
  const m = mini(3); assert.deepEqual(E.publicMini(m, 'X'), m); assert.deepEqual(E.publicMini(m, 'O'), m);
  const a = clone(m), b = clone(m), d = R.mpWays(m, 'X')[0];
  E.applyMove(a, 'X', d, E.makeRng('a')); E.applyMove(b, 'X', d, E.makeRng('b')); assert.deepEqual(a, b);
});
test('mpaint: the computer makes legal rolls at every level on both boards and finishes its squares; Hard keeps to its time', () => {
  for (const tune of [null, { boards: 'race' }, { over: 'off' }, { rolls: 1 }, { boards: 'race', even: 'off' }]) for (const lv of ['easy', 'normal', 'hard']) for (let s = 0; s < (lv === 'hard' ? 3 : 6); s++) {
    const m = mini(s, tune), r = E.makeRng(`mp-ai-${lv}-${s}`); let p = 'X', done = false;
    for (let k = 0; k < 1500 && !done; k++) {
      const pm = E.publicMini(m, p), b = E.localBest(pm, p, r, {}, { level: lv, until: null });
      assert.ok(R.mpWays(m, p).includes(b.move), `a legal roll (${lv}): ${JSON.stringify(b.move)}`); assert.ok(b.q > 0 && b.q < 1);
      const res = E.applyMove(m, p, b.move, r); assert.ok(res.ok);
      if (res.outcome !== 'continue') done = true; else if (!res.again) p = other(p);
    }
    assert.ok(done, `the square ended (${lv}, ${JSON.stringify(tune)})`);
  }
  const m = mini(2), t0 = Date.now(); let calls = 0;
  const b = A.best(m, 'X', E.makeRng('h'), {}, { level: 'hard', until: () => { calls++; return 40 - (Date.now() - t0); } });
  assert.ok(R.mpWays(m, 'X').includes(b.move)); assert.ok(calls > 0); assert.ok(Date.now() - t0 < 400, 'within its time');
  const out = A.best(m, 'X', E.makeRng('h'), {}, { level: 'hard', until: () => 0 }); assert.ok(R.mpWays(m, 'X').includes(out.move), 'no time at all: still a legal roll');
  assert.ok(A.needs(m, 'X') >= 1);
});
test('mpaint: Normal takes the roll that paints most; Hard takes the square when a roll does it and looks at the reply', () => {
  const m = made(['.....', '.###.', '.....'], 10, 4);
  assert.equal(A.best(m, 'X', E.makeRng('n'), {}, { level: 'normal' }).move, 'e', 'five cells, not three');
  E.applyMove(m, 'X', 'e', rng());
  assert.equal(A.best(m, 'X', E.makeRng('n'), {}, { level: 'hard' }).move, 'n', 'the roll that takes the square');
  assert.equal(A.best(m, 'X', E.makeRng('n'), {}, { level: 'normal' }).move, 'n');
  // nothing to paint from here: the first roll of the shortest way to paint
  const far = made(['XXX..', 'X###.', 'XXXXX'], 10, 14, { over: 'off' });
  assert.equal(A.best(far, 'X', E.makeRng('n'), {}, { level: 'normal' }).move, 'n');
});
