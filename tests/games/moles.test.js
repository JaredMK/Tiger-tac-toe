'use strict';
// Mole Bonk: its rules and AI, test by test (npm test). The engine is the one the page and the server run.
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const R = require('../../src/games/moles/rules.js');
const A = require('../../src/games/moles/ai.js');
const M = require('../../src/games/moles/meta.js');
const { timeoutClose } = require('../../src/core/board.js');
const clone = v => JSON.parse(JSON.stringify(v));
const mini = (seed, tune) => { E.setTune('moles', tune || null); try { return E.newMini('moles', E.makeRng('ml-' + (seed || 1))); } finally { E.setTune('moles', null); } };
const all = (items, k, share) => items.map((it, i) => (it.k === k ? [i, Math.round(it.up * (share == null ? 0.5 : share))] : null)).filter(Boolean);

test('moles: Admin only, skill, a timed round, 1.38.0, held out of Find Match, never in Super Chaos; its start', () => {
  assert.deepEqual([M.release, M.category, M.minVersion, M.placeholder, M.realTime, M.superChaos, M.format], ['admin', 'skill', '1.38.0', false, true, false, 'race']);
  assert.ok(E.cmpVersion(E.CLIENT_VERSION, '1.38.0') >= 0); assert.ok(E.TYPES.includes('moles') && E.TEST_TYPES.includes('moles')); assert.ok(E.FIND_MATCH_HOLD.includes('moles'));
  assert.ok(M.explainer.name && M.explainer.play && M.explainer.win); assert.match(M.explainVars({ bombs: 'on' }).bombText, /bomb/); assert.equal(M.explainVars({ bombs: 'off' }).bombText, '');
  const m = mini();
  assert.deepEqual([m.type, m.score, m.n, m.last], ['moles', { X: 0, O: 0 }, { X: 0, O: 0 }, null]); assert.ok(Number.isInteger(m.seed));
  assert.equal(E.canMove(m, 'X'), true); assert.equal(timeoutClose(m, 'X'), null);
});
test('moles: every admin setting is in TUNE: the holes, the spawn interval and its randomness, the time up and its randomness, the warning, the three spawn shares, the target, the bomb switch, the round, the computer by level', () => {
  const keys = M.TUNE.map(f => f.k);
  for (const k of ['holes', 'gap', 'jitter', 'up', 'upJitter', 'tell', 'wOwn', 'wOpp', 'wBomb', 'target', 'bombs', 'secs', 'aiHit', 'aiOops', 'aiBomb', 'aiHitHard', 'aiHitEasy']) assert.ok(keys.includes(k), k);
  for (const f of M.TUNE) assert.ok(['Board', 'Rules', 'Timing', 'Computer: Normal', 'Computer: Hard', 'Computer: Easy'].includes(f.group), f.group);
  const c = R.moleCfg(mini(1, { holes: 4, gap: 600, jitter: 20, up: 800, upJitter: 0, tell: 200, wOwn: 3, wOpp: 1, wBomb: 2, target: 6, secs: 6 }));
  assert.deepEqual([c.holes, c.gap, c.jitter, c.up, c.upJitter, c.tell, c.w, c.target, c.secs, c.bombs], [4, 600, 0.2, 800, 0, 200, [3, 1, 2], 6, 6, true]);
  assert.deepEqual(R.moleCfg(mini(1, { bombs: 'off' })).w, [5, 4, 0], 'bombs off: none in the bag, whatever their share');
});
test('moles: the bag: a round\'s kinds are the settings\' exact shares (largest remainders), never a roll a mole', () => {
  const c = R.moleCfg(mini()), n = R.moleCount(c);
  assert.equal(n, 7); assert.deepEqual(R.moleBag(c, n), [3, 3, 1]);
  assert.deepEqual(R.moleBag(c, 10), [5, 4, 1]); assert.deepEqual(R.moleBag(c, 20), [10, 8, 2]);
  assert.deepEqual(R.moleBag({ w: [5, 4, 0] }, 7), [4, 3, 0]); assert.deepEqual(R.moleBag({ w: [1, 0, 0] }, 6), [6, 0, 0]);
  assert.deepEqual(R.moleBag({ w: [1, 9, 9] }, 3), [1, 1, 1], 'always one of the mover\'s own'); assert.deepEqual(R.moleBag({ w: [0, 0, 0] }, 4), [4, 0, 0]);
  for (let k = 3; k < 40; k++) { const b = R.moleBag(c, k); assert.equal(b[0] + b[1] + b[2], k); }
});
test('moles: the spawns are fair: every round of X and of O holds the same bag; only the order, the holes and the timing differ; the first is never a bomb; the same wherever it is worked out', () => {
  const m = mini(7), c = R.moleCfg(m), bag = R.moleBag(c, R.moleCount(c)), orders = new Set();
  for (let k = 0; k < 150; k++) for (const p of ['X', 'O']) {
    m.n[p] = k;
    const items = R.moleRound(m, p), by = [0, 0, 0];
    for (const it of items) by[it.k] += 1;
    assert.deepEqual(by, bag, `round ${k} of ${p}`); assert.notEqual(items[0].k, 2);
    assert.deepEqual(R.moleRound(clone(m), p), items, 'the phone and the server deal the same round');
    orders.add(items.map(it => it.k).join(''));
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      assert.ok(it.h >= 0 && it.h < c.holes && it.t >= 0 && it.t + it.up <= c.secs * 1000, 'in a hole, within the round');
      assert.ok(it.up >= c.up * (1 - c.upJitter / 2) - 1 && it.up <= c.up * (1 + c.upJitter / 2) + 1, 'up for its time, give or take the setting');
      if (i) assert.ok(it.t >= items[i - 1].t, 'in the order they come up');
      for (let j = 0; j < i; j++) if (items[j].h === it.h) assert.ok(items[j].t + items[j].up + R.MOLE.sink <= it.t, 'never two moles in one hole at once');
    }
  }
  assert.ok(orders.size > 30, 'the order is drawn afresh each round');
  m.n = { X: 0, O: 0 };
  assert.notDeepEqual(R.moleRound(m, 'X'), R.moleRound(m, 'O'), 'X\'s round is not O\'s: nothing to learn by watching');
});
test('moles: the holes: rows of up to three, all on the field, never on top of each other', () => {
  for (let n = 3; n <= 9; n++) {
    const hs = R.moleHoles(n); assert.equal(hs.length, n);
    for (const h of hs) assert.ok(h.x >= 15 && h.x <= 85 && h.y >= 45 && h.y <= 104, `${n}: ${JSON.stringify(h)}`);
    for (let a = 0; a < n; a++) for (let b = 0; b < a; b++) assert.ok(Math.abs(hs[a].x - hs[b].x) >= 29 || Math.abs(hs[a].y - hs[b].y) >= 20);
  }
});
test('moles: your own mole is a point for you; the other player\'s is a point for THEM; the round counts', () => {
  const m = mini(11), items = R.moleRound(m, 'X'), mine = all(items, 0), theirs = all(items, 1);
  const res = E.applyMove(m, 'X', { hit: mine.concat(theirs.slice(0, 2)) }, E.makeRng('a'));
  assert.deepEqual([res.ok, res.outcome, res.note], [true, 'continue', 'round']);
  assert.deepEqual(m.score, { X: 3, O: 2 }); assert.deepEqual(m.n, { X: 1, O: 0 });
  assert.deepEqual([m.last.by, m.last.own, m.last.gave, m.last.bomb, m.last.end, m.last.from, m.last.to, m.last.ofrom, m.last.oto], ['X', 3, 2, false, null, 0, 3, 0, 2]);
  assert.equal(m.last.seq.length, 5); assert.deepEqual(m.last.of, [3, 3, 1]);
  const none = E.applyMove(m, 'O', { hit: [] }, E.makeRng('b'));
  assert.deepEqual([none.ok, none.note], [true, 'none']); assert.deepEqual(m.score, { X: 3, O: 2 }); assert.equal(m.n.O, 1);
});
test('moles: a bomb mole ends the round there: what was bonked before it stands, what came after it does not count', () => {
  const m = mini(13), items = R.moleRound(m, 'X'), b = items.findIndex(it => it.k === 2);
  assert.ok(b > 0);
  const hit = items.map((it, i) => [i, 10]).filter(([i]) => items[i].k !== 1), before = items.slice(0, b).filter(it => it.k === 0).length;
  const res = E.applyMove(m, 'X', { hit }, E.makeRng('a'));
  assert.deepEqual([res.ok, res.outcome, res.note], [true, 'continue', 'bomb']);
  assert.equal(m.score.X, before); assert.equal(m.last.bomb, true); assert.equal(m.last.end, 'bomb'); assert.equal(m.last.seq[m.last.seq.length - 1], 2);
  const off = mini(13, { bombs: 'off' });
  assert.ok(R.moleRound(off, 'X').every(it => it.k !== 2), 'bombs off: none come up');
});
test('moles: first to the target wins, the round ending on that bonk; the other player\'s moles can take THEM there (the square is theirs)', () => {
  const m = mini(17); m.score = { X: 8, O: 9 };
  const items = R.moleRound(m, 'X'), mine = all(items, 0), theirs = all(items, 1);
  const win = clone(m), r1 = E.applyMove(win, 'X', { hit: mine }, E.makeRng('a'));
  assert.deepEqual([r1.outcome, r1.note, r1.winner], ['win', 'won', undefined]); assert.equal(win.score.X, 10); assert.equal(win.last.own, 2, 'it stopped at the target'); assert.equal(win.last.end, 'won');
  const gift = clone(m), r2 = E.applyMove(gift, 'X', { hit: theirs.slice(0, 1) }, E.makeRng('b'));
  assert.deepEqual([r2.outcome, r2.winner, r2.note], ['win', 'O', 'gift']); assert.equal(gift.score.O, 10); assert.equal(gift.last.end, 'gift');
  const early = clone(m), first = Math.min(mine[0][0], theirs[0][0]), r3 = E.applyMove(early, 'X', { hit: mine.concat(theirs) }, E.makeRng('c'));   // both in one round: whichever bonk came first in time settles it
  assert.equal(r3.outcome, 'win'); assert.ok(early.last.end === 'won' || early.last.end === 'gift'); assert.ok(first >= 0);
});
test('moles: a round that is not as it could have been is refused: a mole not in it, one bonked twice, a bonk before it was up or after it dropped, a bad shape', () => {
  const m = mini(19), items = R.moleRound(m, 'X');
  for (const bad of [null, 'go', {}, { hit: 'x' }, { hit: [[99, 10]] }, { hit: [[0, 10], [0, 20]] }, { hit: [[0, -1]] }, { hit: [[0, items[0].up + 1]] }, { hit: [[0.5, 10]] }, { hit: [[0, 1.5]] }, { hit: [0] }, { hit: Array.from({ length: items.length + 1 }, (_, i) => [0, i]) }]) {
    assert.deepEqual(E.applyMove(clone(m), 'X', bad, E.makeRng('x')), { ok: false, reason: 'bad' }, JSON.stringify(bad));
  }
  assert.equal(E.applyMove(clone(m), 'X', { hit: [[0, 0], [1, items[1].up]] }, E.makeRng('x')).ok, true, 'the moment it starts up to the moment it starts down');
});
test('moles: the flash carries the round\'s result for the other phone (never a stream of it); its length follows what was bonked', () => {
  const m = mini(23), items = R.moleRound(m, 'O');
  E.applyMove(m, 'O', { hit: all(items, 0) }, E.makeRng('f'));
  const flash = { kind: 'move', by: 'O', square: 0, type: 'moles' }; R.moveFlash(null, 'O', null, 0, m, flash);
  assert.deepEqual(flash.ml, m.last); assert.equal(flash.ml.seq.length, 3);
  assert.equal(R.flashMs(flash, 4, false), R.moleShowMs(flash.ml) + R.MOLE.hold); assert.equal(R.moleShowMs(flash.ml), R.MOLE.pre + 3 * R.MOLE.show + 250);
  assert.equal(R.flashMs({ type: 'moles' }, 4, false), 0);
  assert.deepEqual(E.publicMini(m), m, 'nothing hidden');
});
test('moles: the computer: its round is taken; Hard bonks more of its own and fewer of the other player\'s than Normal, Normal than Easy; needs falls with the score', () => {
  const tally = { easy: [0, 0], normal: [0, 0], hard: [0, 0] };
  for (let s = 0; s < 300; s++) for (const level of ['easy', 'normal', 'hard']) {
    const m = mini(100 + s), b = A.best(E.publicMini(m), 'X', E.makeRng('b' + s + level), {}, { level });
    assert.equal(E.applyMove(m, 'X', b.move, E.makeRng('c')).ok, true);
    tally[level][0] += m.last.own; tally[level][1] += m.last.gave;
  }
  assert.ok(tally.hard[0] > tally.normal[0] && tally.normal[0] > tally.easy[0], JSON.stringify(tally));
  assert.ok(tally.hard[1] < tally.normal[1] && tally.normal[1] < tally.easy[1], JSON.stringify(tally));
  const m = mini(3); assert.ok(A.needs(m, 'X') > 1);
  const near = clone(m); near.score.X = 9; assert.equal(A.needs(near, 'X'), 1); near.score.X = 10; assert.equal(A.needs(near, 'X'), 0);
  const r = E.randomLegalMove(m, 'X', E.makeRng('r'));
  assert.equal(E.applyMove(clone(m), 'X', r, E.makeRng('r2')).ok, true, 'a careless round is still a round');
});
