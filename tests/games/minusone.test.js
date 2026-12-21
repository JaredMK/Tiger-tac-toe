'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const R = require('../../src/games/minusone/rules.js');
const A = require('../../src/games/minusone/ai.js');
const H = require('../../src/games/minusone/house.js');

function fresh(settings = {}) {
  E.setTune('minusone', settings);
  try { const m = E.newMini('minusone', E.makeRng('fresh')); delete m.mode; return m; }
  finally { E.setTune('minusone', null); }
}
const pair = s => ({ hands: [...s] });
function ok(m, p, move) {
  const r = E.applyMove(m, p, move, E.makeRng('move'));
  assert.ok(r.ok, JSON.stringify(move));
  assert.ok(!r.again);
  return r;
}
function reject(m, p, move) {
  const before = structuredClone(m);
  assert.equal(E.applyMove(m, p, move, E.makeRng('bad')).ok, false);
  assert.deepEqual(m, before);
}
function reveal(m, x, o) {
  ok(m, 'X', pair(x));
  ok(m, 'O', pair(o));
  assert.equal(m.phase, 'keep');
  assert.deepEqual(m.hands, { X: [...x], O: [...o] });
  assert.equal(m.revealed.kind, 'reveal');
}
function keep(m, x, o) {
  ok(m, 'X', { keep: x });
  const result = ok(m, 'O', { keep: o });
  assert.equal(m.revealed.kind, 'showdown');
  return result;
}

test('both commitments are private, irreversible and playable in either order', () => {
  const m = fresh();
  ok(m, 'O', pair('pp'));
  assert.deepEqual(m.ready, { X: false, O: true });
  assert.equal(E.canMove(m, 'O'), false);
  assert.equal(E.canMove(m, 'X'), true);
  assert.equal(E.randomLegalMove(m, 'O', E.makeRng(7)), null);
  for (const p of ['X', 'O', null]) {
    const pm = E.publicMini(m, p);
    assert.equal(pm.hands, null);
    assert.equal('pending' in pm, false);
    assert.doesNotMatch(JSON.stringify(pm), /"p"/);
  }
  reject(m, 'O', pair('ss'));
  ok(m, 'X', pair('rs'));
  assert.deepEqual(m.hands, { O: ['p', 'p'], X: ['r', 's'] });
  ok(m, 'X', { keep: 1 });
  assert.equal(m.revealed.kind, 'reveal');
  assert.equal('keep' in m.last, false);
  assert.equal('pending' in E.publicMini(m, 'O'), false);
  reject(m, 'X', { keep: 0 });
  ok(m, 'O', { keep: 0 });
  assert.deepEqual(m.score, { X: 1, O: 0 });
  assert.equal(m.phase, 'throw');
  assert.equal(m.hands, null);
  assert.deepEqual(m.revealed.keep, { X: 1, O: 0 });
  assert.equal(A.lead(m), 'X');
  ok(m, 'O', pair('rp'));
  assert.equal(m.last.kind, 'commit');
  assert.equal(m.revealed.kind, 'showdown');
});

test('first to three, including a win by the first of the two keepers', () => {
  const m = fresh();
  assert.equal(A.lead(m), '');
  for (let i = 1; i <= 3; i++) {
    reveal(m, 'rp', 'ss');
    const r = keep(m, 0, 1);
    assert.equal(m.score.X, i);
    assert.equal(r.outcome, i < 3 ? 'continue' : 'win');
    if (i === 3) assert.equal(r.winner, 'X');
  }
});

test('default ties reset throws, optional replay offers one more choice unless all hands match', () => {
  const m = fresh();
  reveal(m, 'rp', 'rs');
  keep(m, 0, 0);
  assert.deepEqual(m.score, { X: 0, O: 0 });
  assert.equal(m.phase, 'throw');
  const r = fresh({ tie: 'replay' });
  reveal(r, 'pp', 'pp'); keep(r, 1, 0);
  assert.equal(r.phase, 'throw');
  reveal(r, 'rs', 'rp'); keep(r, 0, 0);
  assert.equal(r.phase, 'keep');
  assert.ok(r.replay);
  keep(r, 0, 0);
  assert.equal(r.phase, 'throw');
  assert.deepEqual(r.score, { X: 0, O: 0 });
  reveal(r, 'rp', 'rs'); keep(r, 0, 0); keep(r, 1, 1);
  assert.deepEqual(r.score, { X: 0, O: 1 });
  assert.equal(A.lead(r), 'O');
});

test('reject wrong-phase and malformed commits, enforce three distinct signs, snapshot reveal speed', () => {
  const m = fresh({ goal: 1, hands: 3, identical: 'off', speed: 700 });
  for (const v of [null, [], 'rps', { keep: 0 }, pair('rss'), pair('rs'), pair('rzs'), pair('rspr'),
    { hands: ['p', 'r', null] }, { ...pair('rps'), keep: 2 }]) reject(m, 'X', v);
  reveal(m, 'rsp', 'spr');
  assert.equal(m.last.ms, 700);
  assert.ok(m.last.t.show < m.last.t.end);
  for (const v of [pair('rps'), { keep: 3 }, { keep: -1 }, { keep: 1.5 }, { keep: '0' }, { keep: true }]) reject(m, 'X', v);
  const r = keep(m, 2, 0);
  assert.equal(r.winner, 'O');
  assert.equal(r.outcome, 'win');
  assert.equal(m.last.ms, 700);
  assert.ok(m.last.t.pull < m.last.t.hit && m.last.t.hit < m.last.t.end);
});

test('bonus awards the weaker winning choice only, and is off by default', () => {
  for (const [settings, goal] of [[{}, 1], [{ bonus: 'on' }, 2]]) {
    const m = fresh(settings);
    reveal(m, 'pr', 'rs');
    assert.ok(R.weak(m.hands.X, m.hands.O, 0));
    keep(m, 0, 0);
    assert.equal(m.score.X, goal);
    reveal(m, 'pr', 'rs'); keep(m, 1, 1);
    assert.equal(m.score.X, goal + 1);
  }
});

test('Easy is random, Normal avoids certain losses and setting overrides match level', () => {
  const m = fresh({ skill: 'easy' }), n = fresh({ skill: 'normal' }), rng = E.makeRng('levels'), easy = new Set();
  reveal(m, 'rs', 'pp'); reveal(n, 'rs', 'pp');
  for (let i = 0; i < 60; i++) {
    const pm = E.publicMini(m, 'X');
    const choice = level => E.localBest(pm, 'X', rng, {}, { level }).move.keep;
    easy.add(choice('easy'));
    assert.equal(A.best(E.publicMini(n, 'X'), 'X', rng, {}, { level: 'normal' }).move.keep, 1);
  }
  assert.equal(easy.size, 2);
  const h = fresh({ skill: 'hard', hands: 3 });
  for (let i = 0; i < 20; i++) assert.equal(new Set(A.best(h, 'X', rng, {}, { level: 'easy' }).move.hands).size, 3);
});

// Check both sides against EVERY pure response. Their guaranteed scores must sum
// to zero for a minimax equilibrium. Includes duplicates and unequal bonus values.
test('Hard keep mixtures are optimal for every revealed pair and triple', () => {
  const signs = ['r', 'p', 's'];
  const pairs = signs.flatMap(a => signs.map(b => [a, b]));
  const triples = pairs.flatMap(p => signs.map(a => [...p, a]));
  function floor(a, b, cfg) {
    const mix = A.keepMix(a, b, cfg);
    assert.ok(mix.every(x => x >= 0 && x <= 1));
    assert.ok(Math.abs(mix.reduce((x, y) => x + y) - 1) < 1e-9);
    return Math.min(...b.map((y, j) => a.reduce((total, x, i) => {
      const d = R.judge(x, y);
      return total + mix[i] * d * (d > 0 ? R.points(a, b, i, cfg) : R.points(b, a, j, cfg));
    }, 0)));
  }
  for (const bonus of [false, true]) for (const pool of [pairs, triples]) for (const a of pool) for (const b of pool) {
    assert.ok(Math.abs(floor(a, b, { bonus }) + floor(b, a, { bonus })) < 1e-9);
  }
});

test('Hard random keeps have exact endpoints and use the original mix otherwise', () => {
  const cfg = { skill: 'hard', unique: 15, bonus: false };
  const sequence = values => { let i = 0; return () => { assert.ok(i < values.length, 'no unexpected RNG draw'); return values[i++]; }; };
  for (const mine of [['r', 's'], ['r', 'p', 's']]) {
    const theirs = mine.map(() => 'p'), best = mine.indexOf('s');
    assert.equal(A.chooseKeep(mine, theirs, { ...cfg, hardRandom: 0 }, true, sequence([.4])), best, '0% retains original one-draw calculated mix');
    for (let i = 0; i < mine.length; i++) {
      const random = (i + .5) / mine.length;
      assert.equal(A.chooseKeep(mine, theirs, { ...cfg, hardRandom: 100 }, true, sequence([random])), i, '100% selects any legal hand uniformly');
      assert.equal(H.chooseHouseKeep(mine, theirs, { ...cfg, hardRandom: 100 }, sequence([random])), i, 'server house uses the same decision');
    }
    assert.equal(A.chooseKeep(mine, theirs, { ...cfg, hardRandom: 10 }, true, sequence([.099, 0])), 0, 'below 10% chooses a random hand even if it loses');
    assert.equal(A.chooseKeep(mine, theirs, { ...cfg, hardRandom: 10 }, true, sequence([.1, .4])), best, 'at the boundary uses the calculated mix');
  }
  const mine = ['r', 's'], theirs = ['p', 'p'];
  for (const skill of ['easy', 'normal']) {
    const rng0 = E.makeRng(skill), rng100 = E.makeRng(skill);
    for (let i = 0; i < 100; i++) assert.equal(
      H.chooseHouseKeep(mine, theirs, { ...cfg, skill, identical: true, hardRandom: 0 }, rng0),
      H.chooseHouseKeep(mine, theirs, { ...cfg, skill, identical: true, hardRandom: 100 }, rng100),
      'Hard setting does not change other difficulties or their RNG draws');
  }
});

test('Hard random chance snapshots with the square and applies to shared computer players', () => {
  assert.equal(R.minusCfg(fresh()).hardRandom, 10);
  for (const value of [0, 100]) {
    const m = fresh({ skill: 'hard', hardRandom: value });
    reveal(m, 'rs', 'pp');
    E.setTune('minusone', { hardRandom: 50 });
    try {
      assert.equal(R.minusCfg(m).hardRandom, value, 'new admin settings do not alter an existing square');
      assert.equal(A.best(E.publicMini(m, 'X'), 'X', () => 0, {}, { level: 'hard' }).move.keep, value ? 0 : 1);
    } finally { E.setTune('minusone', null); }
  }
  assert.equal(R.minusCfg(fresh({ hardRandom: -5 })).hardRandom, 0);
  assert.equal(R.minusCfg(fresh({ hardRandom: 105 })).hardRandom, 100);
});

test('Hard default random-keeps distribution matches a 10% uniform override', () => {
  const cfg = { skill: 'hard', unique: 15, bonus: false, hardRandom: 10 }, n = 20000;
  for (const mine of [['r', 's'], ['r', 'p', 's']]) {
    const theirs = mine.map(() => 'p'), best = mine.indexOf('s'), rng = E.makeRng('hard-random-' + mine.length);
    const counts = mine.map(() => 0);
    for (let i = 0; i < n; i++) counts[H.chooseHouseKeep(mine, theirs, cfg, rng)]++;
    const expected = .1 * (mine.length - 1) / mine.length;
    const departures = (n - counts[best]) / n;
    assert.ok(Math.abs(departures - expected) < .008, JSON.stringify({ counts, departures, expected }));
    console.log(`Minus One Hard 10% override, ${mine.length} hands: ${counts.join('/')} keeps in ${n} decisions; ${(departures * 100).toFixed(2)}% depart from the otherwise certain best hand`);
  }
});

test('computer mode holds the keep in server secrets and scores only the active human', () => {
  const rng = E.makeRng('house'), m = E.newMini('minusone', rng);
  assert.equal(m.mode, 'computer');
  const reveal = R.apply(m, 'O', { hands: ['r','s'] }, rng);
  assert.ok(reveal.again); assert.equal(m.owner, 'O');
  const secret = R.secret(m); assert.ok(Number.isInteger(secret.houseKeep));
  const pub = E.publicMini(m, 'X');
  assert.ok(!Object.hasOwn(pub, 'houseKeep'));
  assert.equal(R.apply(m, 'X', { keep: 0 }, rng).ok, false);
  const hands = m.hands, keep = m.houseKeep, result = R.apply(m, 'O', { keep: 0 }, rng);
  const d = R.judge(hands.O[0], hands.X[keep]);
  assert.equal(m.score.X, 0); assert.equal(m.score.O, d > 0 ? 1 : 0);
  assert.ok(result.ok); assert.ok(!result.again); assert.equal(m.phase, 'throw');
  assert.equal(m.last.winner, d > 0 ? 'O' : d < 0 ? 'computer' : null);
});
test('computer hands respect identical-off, keep cannot be chosen by client, timeout releases the square', () => {
  E.setTune('minusone', { skill: 'easy', identical: 'off', hands: 3 });
  try {
    const rng = E.makeRng('no-double');
    for (let k = 0; k < 40; k++) {
      const m = E.newMini('minusone', rng);
      assert.equal(R.apply(m, 'X', { hands: ['r','p','s'], houseKeep: 0 }, rng).ok, false);
      assert.ok(R.apply(m, 'X', { hands: ['r','p','s'] }, rng).again);
      assert.equal(new Set(m.hands.O).size, 3);
      R.timeoutClose(m, 'X');
      assert.equal(m.phase, 'throw'); assert.equal(m.owner, null); assert.ok(!Object.hasOwn(m, 'houseKeep'));
      assert.ok(R.canMove(m, 'O'));
    }
  } finally { E.setTune('minusone', null); }
});
