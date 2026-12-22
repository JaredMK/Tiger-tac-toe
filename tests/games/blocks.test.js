'use strict';
// Block Drop (the second December 2026 batch): its rules and computer (npm test).
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const R = require('../../src/games/blocks/rules.js');
const M = require('../../src/games/blocks/meta.js');

// The rules tests below were written on the five-piece 6x14 battle (the defaults until 21 December 2026); they keep it
// so their hand-built boards stand. The current defaults are checked where noted, with the tuning cleared.
const PACE = { battleCols: 6, battleRows: 14, battlePieces: 5 };
E.setTune('blocks', PACE);
const rows = (...r) => r.reverse().map(s => s.split('').map(ch => (ch === '.' ? 0 : 1)));   // a grid written top row first
const oldBoard = m => { m.rows = 8; m.grid.X = m.grid.X.slice(0, 8); m.grid.O = m.grid.O.slice(0, 8); return m; };
const v1 = m => { delete m.v; return oldBoard(m); };
const v2 = m => oldBoard(Object.assign(m, { v: 2 }));   // a square dealt before the tetrominoes (its pieces of two, three and four cells): the hand-built boards below are written for them
const pad = (g, n) => { while (g.length < n) g.push(Array(g[0].length).fill(0)); return g; };
// a square whose next pieces for `p` are the kinds asked for (found by trying seeds)
const withKinds = (p, kinds, tune) => { for (let s = 0; s < 20000; s++) { const m = v1(E.newMini('blocks', E.makeRng('k' + s))); if (kinds.every((k, i) => R.blockKind(m, p, i) === k)) return m; } throw new Error('no such square'); };

test('blocks: Admin only, brain; allowed in Find Match (the server makes the same move); its settings; pieces of its own', () => {
  assert.deepEqual([M.release, M.category, M.placeholder, !!M.realTime], ['admin', 'brain', false, false]);
  assert.ok(E.versionOk(M.minVersion));
  assert.ok(!E.FIND_MATCH_HOLD.includes('blocks'));
  assert.deepEqual(E.gameFields('blocks').map(f => f.k), ['battlePieces', 'battleGaps', 'pieces', 'lines', 'battleCols', 'cols', 'battleRows', 'rows', 'even', 'junk', 'aiLookEasy', 'aiLookNormal', 'aiLookHard', 'aiLooseEasy', 'aiLooseNormal', 'aiLooseHard', 'aiShareEasy', 'aiShareNormal', 'aiShareHard']);
  E.setTune('blocks', null); const m = E.newMini('blocks', E.makeRng('a')), c = R.blocksCfg(m); E.setTune('blocks', PACE);
  assert.deepEqual([m.cols, m.rows, c.lines, c.pieces, c.junk, c.even, E.secretOf(m)], [7, 16, 4, 3, true, false, null], 'the battle defaults: 3 pieces a turn on 7 by 16');
  assert.equal(m.v, 4, 'dealt with the seven tetrominoes');
  assert.deepEqual(R.KINDS.slice(4).map(k => [k.id, k.rot.length, k.rot[0].length]), [['I', 2, 4], ['O', 1, 4], ['T', 4, 4], ['S', 2, 4], ['Z', 2, 4], ['J', 4, 4], ['L', 4, 4]]);
  for (const k of R.KINDS.slice(4)) for (const rot of k.rot) { assert.equal(new Set(rot.map(q => q.join())).size, 4); assert.equal(Math.min(...rot.map(q => q[0])), 0); assert.equal(Math.min(...rot.map(q => q[1])), 0); }
  const seen = {}; for (let k = 0; k < 7000; k++) { const i = R.blockKind(m, 'X', k); seen[i] = (seen[i] || 0) + 1; }
  assert.deepEqual(Object.keys(seen).map(Number).sort((a, b) => a - b), [4, 5, 6, 7, 8, 9, 10]);
  for (const n of Object.values(seen)) assert.ok(Math.abs(n / 7000 - 1 / 7) < 0.02, 'each tetromino as often as another');
  const old = v1(E.newMini('blocks', E.makeRng('a'))), oseen = [0, 0, 0, 0]; for (let k = 0; k < 4000; k++) oseen[R.blockKind(old, 'X', k)]++;
  oseen.forEach((n, i) => assert.ok(Math.abs(n / 4000 - R.KINDS[i].w / 8) < 0.03, `a square from before: ${R.KINDS[i].id} comes up by its weight`));
  assert.equal(R.blockJunk(m), 30); assert.equal(R.blockJunk(old), 9);
  assert.notDeepEqual(Array.from({ length: 12 }, (_, k) => R.blockKind(m, 'X', k)), Array.from({ length: 12 }, (_, k) => R.blockKind(m, 'O', k)), 'each player their own run of pieces');
});

test('blocks: a piece falls straight down and rests on what is there; a full row clears; a piece that will not fit fills the board', () => {
  const g = pad(rows('#.....', '##.###'), 8);
  assert.deepEqual(R.blockRest(g, R.blockCells(0, 0), 2), [[2, 0], [3, 1]].map(([x, y]) => [x, y]).slice(0, 0).concat([[2, 1], [3, 1]]), 'a flat two over the gap rests on the block beside it');
  assert.deepEqual(R.blockRest(g, R.blockCells(0, 1), 2), [[2, 0], [2, 1]], 'upright, it drops into the gap');
  assert.equal(R.blockRest(g, R.blockCells(1, 0), 4), null, 'off the side'); assert.equal(R.blockRest(g, R.blockCells(1, 0), -1), null);
  let t = R.blockTry(g, 0, 1, 2);
  assert.deepEqual([t.cleared, t.over, t.grid[0].join(''), t.grid[1].join('')], [[0], false, '101000', '000000'], 'the full row goes and what was over it comes down');
  const tall = pad(rows('#.....', '#.....', '#.....', '#.....', '#.....', '#.....', '#.....'), 8);
  t = R.blockTry(tall, 0, 1, 0); assert.deepEqual([t.over, t.grid.flat().some(v => v)], [true, false], 'over the top: the board is cleared');
  assert.equal(R.blockPlaces(g, 2).length, 4 * 5); assert.equal(R.blockPlaces(g, 3).length, 5);
});

test('blocks: three pieces a turn; rows count; first to 4 with equal turns off; the turn out of time ends where it stands', () => {
  E.setTune('blocks', { ...PACE, even: 'off' });
  try {
    const m = withKinds('X', [1, 1, 3]);                             // three in a line twice, then a square
    let r = E.applyMove(m, 'X', { r: 0, c: 0 }, E.makeRng('x'));
    assert.deepEqual([r.outcome, r.note, r.again, m.run, m.last.at, m.k.X], ['continue', 'place', true, { by: 'X', left: 2 }, [[0, 0], [1, 0], [2, 0]], 1]);
    assert.equal(E.applyMove(m, 'O', 'end', E.makeRng('x')).ok, false);
    r = E.applyMove(m, 'X', { r: 0, c: 3 }, E.makeRng('x'));
    assert.deepEqual([r.note, r.again, m.lines.X, m.last.cleared, m.grid.X.flat().some(v => v), m.last.was[0].join('')], ['line', true, 1, [0], false, '222000']);
    assert.equal(R.timeoutClose(m, 'X'), 'end'); assert.equal(R.timeoutClose(m, 'O'), null);
    r = E.applyMove(m, 'X', 'end', E.makeRng('x')); assert.deepEqual([r.ok, !!r.again, m.run], [true, false, null]);
    for (const bad of [null, {}, { r: 0 }, { r: 5, c: 0 }, { r: 0, c: 9 }, { r: 0, c: 1.5 }, 'x']) assert.equal(E.applyMove(m, 'O', bad, E.makeRng('x')).ok, false, JSON.stringify(bad));
    m.lines.X = 3; m.grid.X[0] = [1, 1, 1, 1, 0, 0];
    r = E.applyMove(m, 'X', { r: 0, c: 4 }, E.makeRng('x')); assert.deepEqual([r.outcome, r.note, m.lines.X], ['win', 'won', 4]);
    const o = v1(E.newMini('blocks', E.makeRng('o'))); o.lines.O = 2; o.grid.O = pad(rows('#.....', '#.....', '#.....', '#.....', '#.....', '#.....', '#.....', '#.....'), 8);
    r = E.applyMove(o, 'O', { r: R.blockKind(o, 'O', 0) === 0 ? 1 : 0, c: 0 }, E.makeRng('x'));
    assert.deepEqual([r.note, !!r.again, o.lines.O, o.last.over, o.grid.O.flat().some(v => v), o.run], ['over', false, 1, true, false, null], 'the board filled: cleared, a row lost, the turn over');
  } finally { E.setTune('blocks', PACE); }
});

test('blocks: equal turns: the first to move reaching the target is answered: fewer pieces wins, then the cleaner board, then a draw; unanswered, it is theirs', () => {
  const set = (m, p, k, grid0) => { m.lines[p] = 3; m.k[p] = k; m.grid[p][0] = grid0.slice(); };
  const fill = (m, p) => { const kind = R.blockKind(m, p, m.k[p]), w = R.blockWide(R.blockCells(kind, 0)); m.grid[p][0] = Array.from({ length: 6 }, (_, x) => (x < w ? 0 : 1)); if (kind === 3) m.grid[p][1] = [0, 0, 1, 1, 1, 1]; return { r: 0, c: 0 }; };
  const reach = (kx, ko) => { const m = v1(E.newMini('blocks', E.makeRng('e' + kx + ko))); m.turns = { X: 2, O: 2 }; set(m, 'X', kx, [0, 0, 0, 0, 0, 0]); set(m, 'O', ko, [0, 0, 0, 0, 0, 0]); const r = E.applyMove(m, 'X', fill(m, 'X'), E.makeRng('x')); return [m, r]; };
  let [m, r] = reach(7, 6);
  assert.deepEqual([r.outcome, r.note, !!r.again, m.final.by, m.final.k, m.run], ['continue', 'reached', false, 'X', 8, null], 'X has had a turn more: O answers');
  r = E.applyMove(m, 'O', fill(m, 'O'), E.makeRng('x')); assert.deepEqual([r.outcome, r.winner, r.note, m.last.ans.k], ['win', undefined, 'passed', 7], 'O got there in fewer pieces');
  [m, r] = reach(7, 8); r = E.applyMove(m, 'O', fill(m, 'O'), E.makeRng('x')); assert.deepEqual([r.outcome, r.winner, r.note], ['win', 'X', 'held'], 'O needed more pieces');
  [m, r] = reach(7, 7); r = (() => { const mv = fill(m, 'O'); m.grid.O[3] = [0, 0, 0, 0, 0, 1]; return E.applyMove(m, 'O', mv, E.makeRng('x')); })(); assert.deepEqual([r.outcome, r.winner], ['win', 'X'], 'as many pieces: X\'s board is the cleaner');
  [m, r] = reach(7, 7); const left = m.final.left; r = E.applyMove(m, 'O', fill(m, 'O'), E.makeRng('x')); if (m.last.ans.left === left) assert.deepEqual([r.outcome, r.note], ['draw', 'tie']);
  [m, r] = reach(7, 2); for (let k = 0; k < 3; k++) { m.grid.O = m.grid.O.map(() => [0, 0, 0, 0, 0, 0]); m.lines.O = 0; r = E.applyMove(m, 'O', { r: 0, c: 0 }, E.makeRng('x')); }
  assert.deepEqual([r.outcome, r.winner, r.note], ['win', 'X', 'held'], 'the answering turn fell short');
  [m, r] = reach(7, 2); r = E.applyMove(m, 'X', { r: 0, c: 0 }, E.makeRng('x')); assert.deepEqual([r.outcome, r.note], ['win', 'unanswered']);
  [m, r] = reach(7, 2); m.lines.O = 0; E.applyMove(m, 'O', { r: 0, c: 0 }, E.makeRng('x')); r = E.applyMove(m, 'O', 'end', E.makeRng('x')); assert.deepEqual([r.outcome, r.winner], ['win', 'X'], 'the answer ran out of time');
  const t = v1(E.newMini('blocks', E.makeRng('s'))); t.turns = { X: 3, O: 2 }; set(t, 'O', 6, [0, 0, 0, 0, 0, 0]); r = E.applyMove(t, 'O', fill(t, 'O'), E.makeRng('x')); assert.deepEqual([r.outcome, r.note], ['win', 'won'], 'the second to move, level on turns: theirs at once');
});

test('blocks: junk rows; the computer by level; the flash; whole squares end', () => {
  E.setTune('blocks', { ...PACE, junk: 'on' });
  try {
    const m = withKinds('X', [3]); m.grid.X[0] = [0, 0, 1, 1, 1, 1]; m.grid.X[1] = [0, 0, 1, 1, 1, 1]; m.grid.O[0] = [1, 0, 0, 0, 0, 0];
    const r = E.applyMove(m, 'X', { r: 0, c: 0 }, E.makeRng('j'));
    assert.deepEqual([m.lines.X, m.last.junk, m.grid.O[0].filter(v => v === 9).length, m.grid.O[1].join(''), r.note], [2, 1, 5, '100000', 'line'], 'two rows with one piece: a junk row in under the other stack, one gap in it');
  } finally { E.setTune('blocks', PACE); }
  const rowsOf = level => { let s = 0; for (let g = 0; g < 60; g++) { const m = v2(E.newMini('blocks', E.makeRng('q' + g))), rng = E.makeRng(level + g); for (let k = 0; k < 12; k++) { m.final = null; m.lines.X = Math.min(m.lines.X, 3); const before = m.lines.X; E.applyMove(m, 'X', E.localBest(E.publicMini(m), 'X', rng, {}, { level }).move, rng); s += Math.max(0, m.lines.X - before); } } return s / 60; };
  const e = rowsOf('easy'), n = rowsOf('normal'), h = rowsOf('hard');
  assert.ok(e < n && n <= h + 0.3, `rows in 12 pieces: easy ${e.toFixed(2)} < normal ${n.toFixed(2)} <= hard ${h.toFixed(2)}`);
  const st = E.newMatch(E.makeRng('i'), { games: ['blocks'] });
  v2(st.squares[4].mini);
  assert.ok(E.playMove(st, 4, { r: 0, c: 0 }, E.makeRng('s')).ok);
  assert.deepEqual(Object.keys(st.flash.bd).sort(), ['at', 'by', 'c', 'cleared', 'from', 'hit', 'junk', 'kind', 'left', 'over', 'r', 'to', 'was']);
  assert.ok(E.playMs(st.flash) >= R.BLOCKS.fall);
  let ends = 0;
  for (let g = 0; g < 90; g++) { const rng = E.makeRng('w' + g), t = v2(E.newMini('blocks', rng)); let q = 'X'; for (let k = 0; k < 3000; k++) { const r = E.applyMove(t, q, E.localBest(E.publicMini(t), q, rng, {}, { level: ['easy', 'normal', 'hard'][g % 3] }).move, rng); assert.ok(r.ok, r.reason); if (r.outcome !== 'continue') { ends++; break; } if (!r.again) q = q === 'X' ? 'O' : 'X'; } }
  assert.equal(ends, 90);
});

const battleWith = kind => {
  for (let k = 0; k < 1000; k++) {
    const mini = E.newMini('blocks', E.makeRng('battle' + k));
    if (R.blockKind(mini, 'X', 0) === kind) return mini;
  }
  throw Error('missing battle piece');
};
test('blocks battle: five pieces per turn, timeouts end the current run and malformed moves do not mutate', () => {
  const m = battleWith(4);
  assert.equal(R.blocksCfg(m).pieces, 5);
  const before = JSON.stringify(m);
  for (const bad of [null, {}, { r: 4, c: 0 }, { r: 0, c: -1 }, { r: 0, c: 99 }]) {
    assert.equal(E.applyMove(m, 'X', bad, E.makeRng('bad')).ok, false);
    assert.equal(JSON.stringify(m), before);
  }
  const r = E.applyMove(m, 'X', { r: 0, c: 0 }, E.makeRng('drop'));
  assert.equal(r.again, true); assert.equal(m.run.left, 4);
  const held = JSON.stringify(m);
  assert.equal(E.applyMove(m, 'O', { r: 0, c: 0 }, E.makeRng('bad')).ok, false);
  assert.equal(JSON.stringify(m), held);
  assert.equal(R.timeoutClose(m, 'X'), 'end');
  assert.equal(E.applyMove(m, 'X', 'end', E.makeRng('end')).outcome, 'continue');
  assert.equal(m.run, null); assert.equal(m.over, null);
});
test('blocks battle: every cleared row attacks, with seeded holes and uncapped clear totals', () => {
  const m = battleWith(4), copy = structuredClone(m);
  for (const q of [m, copy]) { q.grid.X[0] = [0, 0, 0, 0, 1, 1]; q.grid.O[0][0] = 1; q.lines.X = 99; }
  const r = E.applyMove(m, 'X', { r: 0, c: 0 }, E.makeRng('attack'));
  const s = E.applyMove(copy, 'X', { r: 0, c: 0 }, E.makeRng('attack'));
  assert.deepEqual(m, copy); assert.deepEqual(r, s);
  assert.equal(r.outcome, 'continue'); assert.equal(m.lines.X, 100);
  assert.equal(m.last.junk, 2); assert.equal(m.sent.X, 2);
  assert.equal(m.grid.O[0].filter(v => v === 30).length, 3);
  assert.equal(m.grid.O[2][0], 1);
  assert.equal(m.grid.O[0].filter(v => v === 0).length, 3);
  assert.equal(m.final, null);
  const two = battleWith(5);
  two.grid.X[0] = two.grid.X[1] = [0, 0, 1, 1, 1, 1];
  E.applyMove(two, 'X', { r: 0, c: 0 }, E.makeRng('double'));
  assert.equal(two.last.junk, 4); assert.equal(two.sent.X, 4);
  assert.equal(two.grid.O.slice(0, 4).flat().filter(v => v === 30).length, 12);
});
test('blocks battle: raising occupied cells over the ceiling wins and a failed placement loses', () => {
  const m = battleWith(4);
  m.grid.X[0] = [0, 0, 0, 0, 1, 1]; m.grid.O[m.rows - 1][5] = 1;
  let r = E.applyMove(m, 'X', { r: 0, c: 0 }, E.makeRng('top'));
  assert.deepEqual([r.outcome, r.winner, m.over, m.run, m.last.hit, m.last.topped], ['win', 'X', 'O', null, true, 'O']);
  const n = battleWith(4); n.grid.X[n.rows - 1][0] = 1;
  const was = structuredClone(n.grid.X);
  r = E.applyMove(n, 'X', { r: 0, c: 0 }, E.makeRng('self'));
  assert.deepEqual([r.outcome, r.winner, n.over, n.last.junk, n.run], ['win', 'O', 'X', 0, null]);
  assert.deepEqual(n.grid.X, was, 'topout never clears the failed stack');
  assert.equal(n.sent.X, 0);
});
test('blocks battle: top cells safely rise below the ceiling and legacy help retains the line-race rules', () => {
  const g = Array.from({ length: 8 }, () => Array(6).fill(0)); g[6][2] = 7;
  const original = structuredClone(g), a = R.blockGarbage(g, [[1]]);
  assert.equal(a.over, false); assert.equal(a.grid[7][2], 7); assert.deepEqual(g, original);
  assert.equal(R.blockGarbage(g, [[1], [4]]).over, true);
  assert.equal(M.explainerFor({ v: 2 }).win.includes('First to clear'), true);
  assert.match(M.explainerFor({ v: 3 }).play, /one junk row/);
  assert.equal(M.explainerFor({ v: 4 }), null);
});

test('blocks battle: a full run releases the turn after its fifth piece and attack time includes the rise', () => {
  const m = battleWith(4);
  for (let k = 0; k < 5; k++) {
    const kind = R.blockKind(m, 'X', m.k.X);
    const choices = R.blockPlaces(m.grid.X, kind).map(move => ({ move, t: R.blockTry(m.grid.X, kind, move.r, move.c) })).filter(q => !q.t.over);
    choices.sort((a, b) => Math.max(...a.t.at.map(q => q[1])) - Math.max(...b.t.at.map(q => q[1])));
    const r = E.applyMove(m, 'X', choices[0].move, E.makeRng('piece' + k));
    assert.equal(r.outcome, 'continue');
    assert.equal(!!r.again, k < 4);
    assert.equal(m.run?.left ?? 0, 4 - k);
  }
  assert.equal(m.turns.X, 1); assert.equal(m.k.X, 5);
  const a = battleWith(4); a.grid.X[0] = [0, 0, 0, 0, 1, 1];
  E.applyMove(a, 'X', { r: 0, c: 0 }, E.makeRng('attack-time'));
  const bd = a.last;
  assert.equal(R.flashMs({ bd }, 0, false), R.BLOCKS.fall + R.BLOCKS.clear + R.BLOCKS.sink + R.BLOCKS.hold);
});
test('blocks battle: old saved tuning does not override new battle pacing, while explicit battle settings apply', () => {
  E.setTune('blocks', { pieces: 1, rows: 5, cols: 5, lines: 1, junk: 'off', even: 'on' });   // old saved tuning, no battle keys
  try {
    const m = E.newMini('blocks', E.makeRng('old-admin-settings'));
    assert.equal(m.rows, 16); assert.equal(m.cols, 7); assert.equal(R.blocksCfg(m).pieces, 3);
    assert.equal(m.grid.X.length, 16);
    m.v = 2; m.rows = 5; m.grid.X = m.grid.X.slice(0, 5); m.grid.O = m.grid.O.slice(0, 5);
    assert.equal(R.blocksCfg(m).pieces, 1); assert.equal(R.blocksCfg(m).lines, 1);
  } finally { E.setTune('blocks', PACE); }
  E.setTune('blocks', { battlePieces: 4, battleRows: 20 });
  try {
    const m = E.newMini('blocks', E.makeRng('custom-battle'));
    assert.equal(m.rows, 20); assert.equal(R.blocksCfg(m).pieces, 4);
    assert.equal(m.grid.X.length, 20);
  } finally { E.setTune('blocks', PACE); }
});

test('blocks hold: reserve, next queue, one swap per placement and unchanged five-piece budget', () => {
  const m = E.newMini('blocks', E.makeRng('reserve')), other = structuredClone(m);
  const first = R.blockKind(m, 'X', 0), second = R.blockKind(m, 'X', 1), third = R.blockKind(m, 'X', 2);
  const preview = R.blockHold(m, 'X');
  assert.equal(m.held.X, null, 'preview helper is pure');
  assert.equal(preview.current.X, second);
  let r = E.applyMove(m, 'X', 'hold', E.makeRng('unused'));
  assert.deepEqual([r.ok, r.again, m.held.X, R.blockKind(m, 'X', m.k.X), R.blockKind(m, 'X', m.k.X + 1), m.k.X, m.run.left, m.turns.X], [true, true, first, second, third, 0, 5, 1]);
  assert.deepEqual(m.grid, other.grid);
  assert.equal(m.last.hold, true);
  assert.equal(m.last.action, 'hold');
  assert.equal(R.flashMs({ bd: m.last }), R.BLOCKS.hold);
  const held = JSON.stringify(m);
  assert.equal(E.applyMove(m, 'X', 'hold', E.makeRng('unused')).ok, false);
  assert.equal(E.applyMove(m, 'O', 'hold', E.makeRng('unused')).ok, false);
  assert.equal(JSON.stringify(m), held);
  assert.equal(R.blockCanHold(m, 'X'), false);
  r = E.applyMove(m, 'X', { r: 0, c: 0 }, E.makeRng('drop'));
  assert.equal(r.ok, true); assert.equal(m.k.X, 1); assert.equal(m.run.left, 4);
  assert.equal(m.turns.X, 1); assert.equal(R.blockCanHold(m, 'X'), true);
  const cursor = m.next.X;
  assert.equal(m.current.X, third);
  r = E.applyMove(m, 'X', 'hold', E.makeRng('unused'));
  assert.equal(r.ok, true);
  assert.deepEqual([m.current.X, m.held.X, m.next.X, m.k.X, m.run.left], [first, third, cursor, 1, 4]);
});
test('blocks hold: ending or reopening a turn cannot refresh hold before a drop', () => {
  const m = E.newMini('blocks', E.makeRng('hold-reset'));
  E.applyMove(m, 'X', 'hold', E.makeRng('unused'));
  assert.equal(R.timeoutClose(m, 'X'), 'end');
  E.applyMove(m, 'X', 'end', E.makeRng('unused'));
  const reopened = JSON.parse(JSON.stringify(m));
  const before = JSON.stringify(reopened);
  assert.equal(R.blockCanHold(reopened, 'X'), false);
  assert.equal(E.applyMove(reopened, 'X', 'hold', E.makeRng('unused')).ok, false);
  assert.equal(JSON.stringify(reopened), before);
  assert.equal(E.applyMove(reopened, 'X', { r: 0, c: 0 }, E.makeRng('drop')).ok, true);
  assert.equal(R.blockCanHold(reopened, 'X'), true);
  assert.equal(reopened.turns.X, 2);
  const old = E.newMini('blocks', E.makeRng('v3')); old.v = 3;
  const oldBefore = JSON.stringify(old);
  assert.equal(E.applyMove(old, 'X', 'hold', E.makeRng('unused')).ok, false);
  assert.equal(JSON.stringify(old), oldBefore);
  assert.equal(R.blockCanHold(old, 'X'), false);
});
test('blocks v4: a four-line clear sends eight rows and v3 retains its one-row attack', () => {
  const m = battleWith(4);
  for (let i = 0; i < 4; i++) m.grid.X[i] = [0, 1, 1, 1, 1, 1];
  const old = structuredClone(m); old.v = 3;
  // Both start with I in the vertical orientation.
  assert.equal(R.blockKind(old, 'X', old.k.X), 4);
  E.applyMove(m, 'X', { r: 1, c: 0 }, E.makeRng('eight'));
  E.applyMove(old, 'X', { r: 1, c: 0 }, E.makeRng('eight'));
  assert.deepEqual([m.lines.X, m.sent.X, m.last.junk, m.last.holes.length], [4, 8, 8, 8]);
  assert.equal(m.grid.O.slice(0, 8).flat().filter(v => v === 30).length, 24);
  assert.equal(old.grid.O.slice(0, 4).flat().filter(v => v === 30).length, 20, 'a saved one-row battle keeps a single gap');
  assert.deepEqual([old.lines.X, old.sent.X, old.last.junk], [4, 4, 4]);
});

test('blocks battle: a junk row has as many gaps as the admin sets, in different columns, and never empties the row', () => {
  const seen = new Set();
  for (const [set, want] of [[null, 3], [1, 1], [2, 2], [3, 3], [6, 5]]) {   // (a board 6 wide keeps one block a row)
    for (let i = 0; i < 40; i++) {
      const m = battleWith(5);
      if (set != null) m.tune = { ...m.tune, battleGaps: set };
      m.grid.X[0] = m.grid.X[1] = [0, 0, 1, 1, 1, 1];
      E.applyMove(m, 'X', { r: 0, c: 0 }, E.makeRng(`gaps:${i}`));
      assert.equal(m.last.junk, 4);
      m.last.holes.forEach((gaps, k) => {
        assert.equal(new Set(gaps).size, want);
        const row = m.grid.O[m.last.junk - 1 - k];
        assert.deepEqual(row.flatMap((v, x) => (v ? [] : [x])), gaps);
        if (want === 3) seen.add(gaps.join());
      });
    }
  }
  assert.equal(seen.size, 20, 'every choice of 3 columns of 6 comes up');
  const say = n => M.explainVars({ battleGaps: n, battleCols: 7 }).gapText;
  assert.deepEqual([say(1), say(2), say(3)], ['a gap', '2 gaps', '3 gaps']);
});
