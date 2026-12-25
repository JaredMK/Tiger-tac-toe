'use strict';
// Roll Four: its rules, its computer and its settings (tests/games: `node --test tests/games/rollfour.test.js`).
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const R = require('../../src/games/rollfour/rules.js');
const A = require('../../src/games/rollfour/ai.js');
const M = require('../../src/games/rollfour/meta.js');

const T = 'rollfour';
const rng = () => E.makeRng('rollfour');
const clone = v => JSON.parse(JSON.stringify(v));
const mini = seed => E.newMini(T, E.makeRng('rollfour:' + (seed || 0)));
const pick = r => a => a[Math.floor(r() * a.length)];

test('Roll Four: admin only, its kind and its version', () => {
  assert.deepEqual([M.release, M.category, M.format, M.placeholder, M.superChaos], ['admin', 'luck', 'shared', false, false]);
  assert.equal(M.minVersion, '1.66.0'); assert.ok(E.cmpVersion(M.minVersion, E.CLIENT_VERSION) <= 0);
  assert.ok(M.lineupBlurb.length <= 120 && M.luckSkill >= 1 && M.luckSkill <= 5); assert.ok(M.explainer.play && M.explainer.win);
  assert.ok(!/\b(bet|wager|chip|jackpot|gambl|casino|slot)/i.test(JSON.stringify([M.info, M.explainer, M.lineupBlurb])));
});
test('Roll Four: the deal is the same from the same square, and nothing is hidden', () => {
  assert.deepEqual(mini('a'), mini('a')); const m = mini('a');
  assert.equal(E.secretOf(m), null); assert.deepEqual(clone(E.publicMini(m)), clone(E.publicMini(m, 'O')));
});
test('Roll Four: a bad move is refused and changes nothing', () => {
  const m = mini(), was = clone(m);
  for (const bad of ['x', -1, 99, null, { c: 1 }]) { const r = E.applyMove(m, 'X', bad, rng()); assert.equal(r.ok, false, JSON.stringify(bad)); assert.ok(r.reason); }
  assert.deepEqual(m, was);
});
test('Roll Four: a roll comes first, a die covers its own number or both their total, and a spent die is gone', () => {
  const m = mini();
  assert.equal(E.applyMove(m, 'X', 3, rng()).reason, 'noroll');
  const r = E.applyMove(m, 'X', 'roll', rng()); assert.ok(r.ok);
  if (r.again) {
    assert.equal(E.applyMove(clone(m), 'X', 'roll', rng()).reason, 'rolled');
    const d = R.r4Dice(m), cells = R.r4Cells(m, 'X', d); assert.ok(cells.length > 0);
    for (const c of cells) assert.ok(R.r4Values(d).includes(m.nums[c]), 'a cell on offer carries a die or the total');
    const off = m.nums.findIndex((v, i) => !cells.includes(i)); if (off >= 0) assert.equal(E.applyMove(clone(m), 'X', off, rng()).reason, 'nomatch');
    const c = cells[0], q = clone(m), a = E.applyMove(q, 'X', c, rng()); assert.ok(a.ok); assert.equal(R.r4Owner(q, c), 'X');
    if (q.nums[c] === d[0] + d[1] && d[0] !== d[1] || !a.again) assert.equal(R.r4Dice(q), null, 'the total spends both dice');
  } else assert.equal(r.note, 'none');
});
test('Roll Four: a bump takes the other piece off and locks the bumper; a locked piece is never on offer', () => {
  const m = mini(); m.dice = [m.nums[0], 7]; m.cells = 'O' + m.cells.slice(1);
  if (m.nums[0] <= 6) {
    assert.ok(R.r4Cells(m, 'X', R.r4Dice(m)).includes(0));
    const r = E.applyMove(m, 'X', 0, rng()); assert.ok(r.ok); assert.equal(r.note, 'bump'); assert.equal(R.r4Owner(m, 0), 'X'); assert.ok(R.r4Locked(m, 0));
    m.dice = [m.nums[0], m.nums[0]]; assert.ok(!R.r4Cells(m, 'O', R.r4Dice(m)).includes(0), 'safe for good');
  }
  E.setTune('rollfour', { bump: 'off' }); try { const q = E.newMini('rollfour', rng()); q.cells = 'O' + q.cells.slice(1); q.dice = [q.nums[0] <= 6 ? q.nums[0] : 1, 1]; assert.ok(!R.r4Cells(q, 'X', R.r4Dice(q)).includes(0)); } finally { E.setTune('rollfour', null); }
});
test('Roll Four: four in a row takes the square, and the line is named', () => {
  const m = mini(), n = m.n, row = [0, 1, 2, 3], cells = m.cells.split(''); row.slice(0, 3).forEach(i => { cells[i] = 'X'; }); m.cells = cells.join('');
  m.dice = [Math.min(6, m.nums[3]), 1]; if (m.nums[3] > 6) m.dice = [6, m.nums[3] - 6];
  const r = E.applyMove(m, 'X', 3, rng()); assert.equal(r.outcome, 'win'); assert.equal(r.note, 'line'); assert.deepEqual(r.cells, row); assert.equal(n, 5);
  assert.deepEqual(R.r4Line(m, 'X'), row); assert.equal(R.r4Line(m, 'O'), null);
});
test('Roll Four: random squares always end, every move with its flash and its time', () => {
  for (let i = 0; i < 150; i++) {
    const m = mini('r' + i), r = E.makeRng('rr' + i), from = pick(r); let p = 'X', out = null;
    for (let n = 0; n < 400 && !out; n++) {
      const mv = R.randomMove(m, p, r, from), o = E.applyMove(m, p, mv, r); assert.ok(o.ok, JSON.stringify([mv, o]));
      const f = {}; R.moveFlash(mv, p, null, null, m, f); assert.ok(Object.keys(f).length === 1); const ms = R.flashMs(f, 0, o.outcome === 'win'); assert.ok(ms > 0 && ms < 20000, String(ms));
      assert.doesNotThrow(() => JSON.stringify(E.publicMini(m)));
      if (o.outcome !== 'continue') out = o; else if (!o.again) p = p === 'X' ? 'O' : 'X';
    }
    assert.ok(out, 'square ' + i + ' ended');
  }
});
test('Roll Four: every level plays whole squares to an end with moves the rules take', () => {
  for (const level of ['easy', 'normal', 'hard']) for (let i = 0; i < 4; i++) {
    const m = mini(level + i), r = E.makeRng(level + i); let p = 'X', out = null;
    for (let n = 0; n < 400 && !out; n++) {
      const pm = E.publicMini(m, p); assert.ok(Number.isFinite(A.needs(pm, p)) && A.needs(pm, p) > 0);
      const b = E.localBest(pm, p, r, {}, { level, until: null }), o = E.applyMove(m, p, b.move, r); assert.ok(o.ok, level + ' ' + JSON.stringify([b.move, o]));
      if (o.outcome !== 'continue') out = o; else if (!o.again) p = p === 'X' ? 'O' : 'X';
    }
    assert.ok(out, level + ' ended');
  }
});
test('Roll Four: a player alone in the square brings it to an end', () => {
  let won = 0; const N = 12;
  for (let i = 0; i < N; i++) {
    const m = mini('solo' + i), r = E.makeRng('solo' + i); let out = null;
    for (let n = 0; n < 300 && !out; n++) { const b = E.localBest(E.publicMini(m, 'X'), 'X', r, {}, { level: 'hard', until: null }), o = E.applyMove(m, 'X', b.move, r); assert.ok(o.ok); if (o.outcome !== 'continue') out = o; }
    assert.ok(out, 'alone, it ended'); if (out.outcome === 'win' && (out.winner || 'X') === 'X') won++;
  }
  assert.ok(won >= 12, 'won alone ' + won + ' of ' + N);
});
