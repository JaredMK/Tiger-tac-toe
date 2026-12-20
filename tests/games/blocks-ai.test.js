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
