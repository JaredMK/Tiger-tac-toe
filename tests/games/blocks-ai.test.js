'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const R = require('../../src/games/blocks/rules.js');
const A = require('../../src/games/blocks/ai.js');
const empty = (n = 8, w = 6) => Array.from({ length: n }, () => Array(w).fill(0));
function withI() {
  for (let k = 0; k < 1000; k++) {
    const m = E.newMini('blocks', E.makeRng('battle-ai-' + k));
    m.v = 3;
    if (R.KINDS[R.blockKind(m, 'X', 0)].id === 'I') {
      m.grid.X = empty(m.rows, m.cols); m.grid.O = empty(m.rows, m.cols);
      return m;
    }
  }
  throw Error('No I piece fixture');
}
test('blocks battle AI keeps a surviving placement even when most columns top out', () => {
  const m = withI();
  m.grid.X = Array.from({ length: m.rows }, () => Array.from({ length: m.cols }, (_, x) => x ? 30 : 0));
  for (const level of ['easy', 'normal', 'hard']) for (let k = 0; k < 8; k++) {
    const b = A.best(m, 'X', E.makeRng(level + k), {}, { level });
    const t = R.blockTry(m.grid.X, R.blockKind(m, 'X', 0), b.move.r, b.move.c);
    assert.equal(t.over, false, level + ' uses the open shaft');
    assert.equal(b.qLose, 0);
  }
});
test('blocks battle AI recognizes junk topout rather than a line target as its winning move', () => {
  const m = withI(); m.lines.X = 100;
  m.grid.X[0] = Array.from({ length: m.cols }, (_, x) => x < 4 ? 0 : 30);
  let b = A.best(m, 'X', E.makeRng('not-finished'), {}, { level: 'hard' });
  assert.equal(b.q, 0, 'cumulative lines do not claim a battle square');
  m.grid.O[m.rows - 1][m.cols - 1] = 30;
  for (const level of ['easy', 'normal', 'hard']) {
    b = A.best(m, 'X', E.makeRng('finish'), {}, { level });
    const t = R.blockTry(m.grid.X, R.blockKind(m, 'X', 0), b.move.r, b.move.c);
    assert.equal(t.cleared.length, 1);
    assert.equal(b.q, 1, level + ' takes the immediate attack win');
    assert.equal(b.qLose, 0);
  }
});
test('blocks battle AI reports unavoidable topout and bases its progress on stack danger', () => {
  const m = withI();
  const before = A.needs(m, 'X');
  m.lines.X = 9999;
  assert.equal(A.needs(m, 'X'), before, 'old line-race totals do not set battle distance');
  m.grid.O[m.rows - 1][0] = 30;
  assert.ok(A.needs(m, 'X') < before);
  assert.equal(A.lead(m), 'X');
  m.grid.X = Array.from({ length: m.rows }, () => Array(m.cols).fill(30));
  const b = A.best(m, 'X', E.makeRng('over'), {}, { level: 'hard' });
  assert.equal(b.q, 0); assert.equal(b.qLose, 1);
  assert.equal(R.blockTry(m.grid.X, R.blockKind(m, 'X', 0), b.move.r, b.move.c).over, true);
});

test('blocks v4 computer counts two attack rows for each clear', () => {
  const m = E.newMini('blocks', E.makeRng('double-junk-ai'));
  assert.equal(m.v, 4);
  m.current.X = R.KINDS.findIndex(k => k.id === 'I');
  m.grid.X = empty(m.rows, m.cols);
  m.grid.O = empty(m.rows, m.cols);
  m.grid.X[0] = Array.from({ length: m.cols }, (_, x) => x < 4 ? 0 : 30);
  m.grid.O[m.rows - 2][0] = 30;
  for (const level of ['easy', 'normal', 'hard']) {
    const b = A.best(m, 'X', E.makeRng(level), {}, { level });
    assert.notEqual(b.move, 'hold', 'takes the immediate placement win');
    const t = R.blockTry(m.grid.X, R.blockKind(m, 'X', m.k.X), b.move.r, b.move.c);
    assert.equal(t.cleared.length, 1);
    assert.equal(b.q, 1);
  }
  const old = structuredClone(m);
  old.v = 3;
  // Keep the same I piece without changing the legacy piece-stream contract.
  for (let k = 0; k < 1000; k++) if (R.KINDS[R.blockKind(old, 'X', k)].id === 'I') { old.k.X = k; break; }
  assert.equal(A.best(old, 'X', E.makeRng('legacy'), {}, { level: 'normal' }).q, 0, 'one old attack row does not reach the second-highest row');
});

test('blocks v4 computer holds to survive, then places before holding again', () => {
  const m = E.newMini('blocks', E.makeRng('hold-survive'));
  m.current.X = R.KINDS.findIndex(k => k.id === 'O');
  m.held.X = R.KINDS.findIndex(k => k.id === 'I');
  m.grid.X = Array.from({ length: m.rows }, () => Array.from({ length: m.cols }, (_, x) => x ? 30 : 0));
  for (const level of ['easy', 'normal', 'hard']) {
    const state = structuredClone(m), before = state.k.X;
    const chosen = A.best(state, 'X', E.makeRng(level), {}, { level });
    assert.equal(chosen.move, 'hold', level + ' uses the stored I for the open shaft');
    assert.equal(chosen.q, 0, 'holding is not itself a win');
    assert.equal(chosen.qLose, 0);
    assert.equal(E.applyMove(state, 'X', chosen.move, E.makeRng('apply')).ok, true);
    assert.equal(state.k.X, before, 'hold does not count as a placed piece');
    const drop = A.best(state, 'X', E.makeRng(level + '-drop'), {}, { level });
    assert.equal(typeof drop.move, 'object', 'cannot repeat hold');
    assert.equal(R.blockTry(state.grid.X, R.blockKind(state, 'X', state.k.X), drop.move.r, drop.move.c).over, false);
    const result = E.applyMove(state, 'X', drop.move, E.makeRng('placed'));
    assert.equal(result.ok, true);
    assert.equal(state.k.X, before + 1);
    assert.equal(state.holdUsed.X, false, 'next placement can use Hold');
  }
});

test('blocks v4 computer leaves the public state unchanged while considering Hold', () => {
  const m = E.newMini('blocks', E.makeRng('hold-pure'));
  const before = structuredClone(m);
  for (const level of ['easy', 'normal', 'hard']) {
    const b = A.best(m, 'X', E.makeRng(level), {}, { level });
    assert.ok(b.move === 'hold' || (Number.isInteger(b.move.r) && Number.isInteger(b.move.c)));
    assert.deepEqual(m, before);
  }
});

test('blocks v4 computer can use an empty Hold slot to reach the next surviving piece', () => {
  const m = E.newMini('blocks', E.makeRng('hold-next-survive'));
  m.current.X = R.KINDS.findIndex(k => k.id === 'O');
  m.held.X = null;
  for (let n = 1; n < 1000; n++) {
    m.next.X = n;
    if (R.KINDS[R.blockKind(m, 'X', m.k.X + 1)].id === 'I') break;
  }
  assert.equal(R.KINDS[R.blockKind(m, 'X', m.k.X + 1)].id, 'I');
  m.grid.X = Array.from({ length: m.rows }, () => Array.from({ length: m.cols }, (_, x) => x ? 30 : 0));
  const before = structuredClone(m);
  const b = A.best(m, 'X', E.makeRng('next'), {}, { level: 'hard' });
  assert.equal(b.move, 'hold');
  assert.deepEqual(m, before, 'evaluating the empty slot does not consume the real next piece');
  E.applyMove(m, 'X', b.move, E.makeRng('next-apply'));
  assert.equal(R.KINDS[R.blockKind(m, 'X', m.k.X)].id, 'I');
  assert.equal(m.k.X, before.k.X);
  assert.equal(m.next.X, before.next.X + 1);
  assert.equal(R.KINDS[m.held.X].id, 'O');
});
