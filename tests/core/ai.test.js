'use strict';
// The computer's levels (src/core/aiw.js, ai.js, mc2.js; docs/ai.md): one engine, each level its settings; the weights'
// limits; the levels in Play Local's setup; the match search (the playouts) and its tempo rules, which choose the
// square for a level without the trained judgment: those tests switch Hard's judgment off (`searching`). The judgment
// itself: tests/core/judge.test.js. Plain node --test.
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');

const lcg = seed => () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
const ttt = cells => ({ type: 'ttt', cells: cells.slice(), last: null });
const T = (...c) => ttt(Array.from({ length: 9 }, (_, i) => c[i] || null));
const clone = x => JSON.parse(JSON.stringify(x));
const games = ['ttt', 'c4', 'hilo', 'pig', 'coins', 'hunt', 'bs', 'memory', 'snakes'];
// Hard choosing by the playouts, as it does with its trained judgment off or with a game on the board it was not trained on.
function searching(fn) { E.setAiWeights({ hardJudge: 0 }); try { return fn(); } finally { E.setAiWeights(null); } }
function board(squares, owners, turn) {
  const st = E.newMatch(lcg(3), { games });
  squares.forEach((m, i) => { if (m) st.squares[i].mini = typeof m === 'string' ? E.newMini(m, lcg(i + 1)) : m; });
  (owners || []).forEach((o, i) => { st.squares[i].owner = o || null; });
  st.turn = turn || 'X';
  return st;
}
test('levels: the three, normal for anything else; the weights checked against their limits, the defaults when unset', () => {
  assert.deepEqual(E.LEVELS, ['easy', 'normal', 'hard']);
  for (const v of ['hard', 'nope', null, undefined, 3]) assert.equal(E.levelOf(v), v === 'hard' ? 'hard' : 'normal');
  E.setAiWeights(null); assert.deepEqual(E.aiWeights(), E.AI_DEFAULTS);
  E.setAiWeights({ attack: 9, defend: 'x', explore: 0.5, hardSearch: 123, easyMistake: 45, junk: 1 });
  const w = E.aiWeights();
  assert.equal(w.attack, E.AI_DEFAULTS.attack, 'out of range: the default'); assert.equal(w.defend, E.AI_DEFAULTS.defend); assert.equal(w.explore, 0.5); assert.equal(w.hardSearch, 120, 'on its step'); assert.equal(w.junk, undefined);
  assert.deepEqual(E.levelCfg('easy'), { search: 0, sharp: 0, mistake: 0.45, risk: 0, judge: false }, 'a level\'s own settings');
  assert.deepEqual(E.levelCfg('hard'), { search: 120, sharp: 1, mistake: 0, risk: 0, judge: true }, 'Hard: its trained judgment, unless switched off');
  E.setAiWeights({ hardJudge: 0, normalJudge: 1, easyJudge: 7 });
  assert.deepEqual(['hard', 'normal', 'easy'].map(l => E.levelCfg(l).judge), [false, true, false], 'the judgment is a switch a level: 1 on, 0 off, anything else the default');
  E.setAiWeights(null);
});
test('levels: Play Local keeps the level with the setup and the match carries it; Normal is the default', () => {
  const st = E.newState(lcg(1));
  assert.equal(E.normLocal(st.setup).level, 'normal');
  st.setup.local = { pick: 'X', p2: 'cpu', n1: '', n2: '', level: 'hard' };
  E.seatLocal(st.setup, lcg(2)); st.setup.games = Object.fromEntries(E.TYPES.map(t => [t, t === 'ttt']));
  assert.ok(E.startMatch(st, lcg(3)));
  assert.equal(st.cpu, 'O'); assert.equal(st.cpuLevel, 'hard');
  st.setup.local.p2 = 'human'; E.seatLocal(st.setup, lcg(2)); E.startMatch(st, lcg(3));
  assert.equal(st.cpuLevel, null, 'no computer, no level');
  assert.equal(E.newMatch(lcg(4), { games: ['ttt'], players: { X: 'human', O: 'cpu' }, level: 'easy' }).cpuLevel, 'easy');
});
test('levels: Normal plays exactly as before, whatever the weights; Easy makes careless moves; Hard never does', () => {
  E.setAiWeights({ attack: 2.5, defend: 0.3 });
  const a = E.cpuMove(board(['ttt', 'ttt', T('X', 'X')], [], 'X'), lcg(9), null, { level: 'normal' });
  E.setAiWeights(null);
  const b = E.cpuMove(board(['ttt', 'ttt', T('X', 'X')], [], 'X'), lcg(9));
  assert.deepEqual([a.square, a.move], [b.square, b.move], 'the weights are the Hard computer\'s');
  let careless = 0;
  for (let k = 0; k < 200; k++) { const m = E.cpuMove(board(['ttt', 'ttt', 'ttt'], [], 'X'), E.makeRng('easy' + k), null, { level: 'easy' }); if (m.careless) careless++; }
  assert.ok(careless > 30 && careless < 90, `Easy: careless about 30% of the time (${careless} of 200)`);
  for (let k = 0; k < 40; k++) assert.ok(!E.cpuMove(board(['ttt', 'ttt', 'ttt'], [], 'X'), lcg(k + 1), null, { level: 'hard' }).careless, 'Hard: never careless');
});
test('levels: Hard takes a match-winning square and blocks one, like Normal; with its judgment off it chooses by playouts, deterministic from the rng', () => {
  const win = board(['ttt', 'ttt', T('X', 'X'), 'ttt', 'ttt', T('O', 'O')], ['X', 'X', null, 'O', 'O'], 'X');
  const m = E.cpuMove(win, lcg(5), null, { level: 'hard' });
  assert.equal(m.square, 2); assert.equal(m.move, 2);
  const block = board([T('X', 'X', null, 'O', 'O'), 'ttt', 'ttt', 'ttt', 'ttt', T('O', 'O')], [null, null, null, 'O', 'O'], 'X');
  const mb = E.cpuMove(block, lcg(5), null, { level: 'hard' });
  assert.equal(mb.square, 5); assert.equal(mb.move, 2);
  E.setTune('c4', { aiMissHard: 0 }); const st = board(['ttt', 'c4', 'hilo', 'pig', 'coins', 'hunt', 'bs', 'memory', 'snakes'], [], 'X'); E.setTune('c4', null);   // (Four in a Row's Hard without its own mistakes: they cut the playouts short)
  searching(() => {
    E.localForget(); const h1 = E.cpuMove(st, lcg(11), null, { level: 'hard' });
    E.localForget(); const h2 = E.cpuMove(st, lcg(11), null, { level: 'hard' });
    assert.deepEqual([h1.square, h1.move, h1.mc], [h2.square, h2.move, h2.mc], 'the same rng, the same choice');
    assert.ok(h1.mc.n > 9 * 24 && h1.mc.n <= 9 * E.AI_DEFAULTS.hardSearch, `its playouts without a clock (${h1.mc.n})`);
    assert.ok(Math.max(...h1.mc.each) > Math.min(...h1.mc.each), 'more for the squares still in doubt');
    assert.equal(h1.mc.p.length, 9); assert.ok(h1.mc.p.every(p => p >= 0 && p <= 1));
    const open = st.squares.map((s, i) => (s.owner ? -1 : i)).filter(i => i >= 0);
    assert.ok(h1.mc.p[open.indexOf(h1.square)] >= Math.max(...h1.mc.p) - 0.0051, 'a square with the best playouts');
    const h3 = E.cpuMove(st, lcg(99), null, { level: 'hard' });   // (the squares' tactics kept from the decision before: the same position)
    assert.ok(h3 && h3.mc.n > 0);
  });
});
test('the match search compares the candidates on the same luck: the difference between two of them is known from fewer playouts', () => {
  E.setTune('c4', { aiMissHard: 0 }); const st = board(['ttt', 'c4', 'hilo', 'pig', 'coins', 'hunt', 'bs', 'memory', 'snakes'], [null, 'X', null, null, 'O'], 'X'); E.setTune('c4', null);
  let PB = null, ST = null;
  searching(() => E.cpuMove(st, lcg(4), null, { level: 'hard', seen: (s, me, pool, style) => { PB = E.mc2Problem(s, me, pool); ST = style; } }));
  E.localForget();
  assert.ok(PB && PB.K >= 5, 'the decision as the search is given it');
  const P = { playouts: 1, explore: E.AI_DEFAULTS.explore, fresh: E.AI_DEFAULTS.fresh, prog: E.AI_DEFAULTS.prog, drop: 0, halve: [] };
  const spread = indep => {                                       // the variance of (candidate a - candidate b) over single rounds, averaged over the pairs
    let total = 0, pairs = 0;
    for (let a = 0; a + 1 < PB.K; a += 2) {
      const rng = E.makeRng('luck' + a), two = Object.assign({}, PB, { K: 2, sq: PB.sq.slice(a, a + 2), q: PB.q.slice(a, a + 2), ql: PB.ql.slice(a, a + 2), kind: PB.kind.slice(a, a + 2), ax: PB.ax.slice(a, a + 2), ao: PB.ao.slice(a, a + 2) });
      let sum = 0, sq = 0; const R = 600;
      for (let r = 0; r < R; r++) { const v = E.mc2Values(two, rng, Object.assign({}, P, { indep }), ST, 1), d = v[0] - v[1]; sum += d; sq += d * d; }
      total += sq / R - (sum / R) ** 2; pairs++;
    }
    return total / pairs;
  };
  const same = spread(0), apart = spread(1);
  assert.ok(same < apart * 2 / 3, `the same luck: a spread of ${same.toFixed(3)} against ${apart.toFixed(3)} with luck of their own`);
  const a = E.mc2Values(PB, E.makeRng('v'), P, ST, 300), b = E.mc2Values(PB, E.makeRng('v'), P, ST, 300);
  assert.deepEqual(Array.from(a), Array.from(b), 'the same rng, the same values');
  assert.ok(Array.from(a).every(v => v >= 0 && v <= 1));
});
test('levels: Hard keeps to its time budget with a clock, and still answers', () => {
  E.setTune('c4', { aiMissHard: 0 }); const st = board(['ttt', 'c4', 'hilo', 'pig', 'coins', 'hunt', 'bs', 'memory', 'snakes'], [], 'X'); E.setTune('c4', null);   // (Four in a Row's Hard without its own mistakes: they cut the playouts short)
  searching(() => {
    const m = E.cpuMove(st, lcg(2), null, { level: 'hard', clock: () => performance.now(), budget: 30 });
    E.localForget();
    assert.ok(m && m.mc && m.mc.n < 9 * E.AI_DEFAULTS.hardSearch, `fewer playouts in 30 ms (${m.mc.n})`);   // (none at all when the squares' own searches used the budget: then the best-scored square, as Normal)
    assert.ok(E.playMove(clone(st), m.square, m.move, lcg(2)).ok, 'and a legal move');
  });
  for (const judge of [1, 0]) {
    E.setAiWeights({ hardJudge: judge }); E.localForget();
    try {
      const real = Date.now();
      for (let k = 0; k < 5; k++) assert.ok(E.cpuMove(st, lcg(k), null, { level: 'hard', clock: Date.now, budget: 300 }));
      assert.ok(Date.now() - real < 5 * 450, `five decisions inside their budgets, the judgment ${judge ? 'on' : 'off'} (${Date.now() - real} ms)`);
    } finally { E.setAiWeights(null); }
  }
});
test('levels: a whole match of Hard against Normal plays out legally, every game dealt', () => {
  const rng = lcg(21), st = E.newMatch(rng, { games: E.TYPES.filter(t => !['golf', 'pool', 'bowling', 'pinball'].includes(t) && !E.SC_ONLY.includes(t)) });
  let n = 0;
  while (!st.winner && n++ < 500) {
    const m = E.cpuMove(st, rng, null, { level: st.turn === 'X' ? 'hard' : 'normal' });
    const r = E.playMove(st, m.square, m.move, rng);
    assert.equal(r.ok, true, `${st.squares[m.square].mini.type}: ${JSON.stringify(m.move)} refused (${r.reason})`);
    E.endFlash(st);
  }
  assert.ok(st.winner, `finishes (${n} moves)`);
});
test('catching up: a square the other side is well ahead in, with little chance of catching up, gives way to one still open; not when it would win them the match and can still be stopped', () => {
  assert.equal(E.catchUp(2, 2, 5), 1, 'level: as it was');
  assert.equal(E.catchUp(5, 1, 5), E.CATCH.factor, 'well behind: little chance');
  assert.equal(E.catchUp(3, 2, 5), 1, 'one move behind: still a race');
  assert.equal(E.catchUp(4.2, 1, E.AI.block + 1), 1, 'their match-winning square, still stoppable');
  assert.equal(E.catchUp(20, 1, E.AI.block + 1), E.CATCH.factor, 'theirs, but out of reach');
  const pig = (x, o) => Object.assign(E.newMini('pig', lcg(9)), { bank: { X: x, O: o } });
  for (const level of ['easy', 'normal', 'hard']) {
    const behind = board([pig(0, 0), null, null, null, pig(13, 42)], [], 'X');   // the centre: O needs one more turn, X four
    for (let i = 0; i < 9; i++) if (i !== 0 && i !== 4) behind.squares[i].owner = null;
    behind.squares.forEach((s, i) => { if (i !== 0 && i !== 4) s.mini = pig(0, 0); });
    const go = searching(() => E.cpuMove(behind, lcg(5), null, { level: level === 'easy' ? 'normal' : level }));   // (the plain score's rule and the search's: Hard with its judgment off)
    assert.notEqual(go.square, 4, `${level}: builds elsewhere, not in the centre O has nearly won`);
  }
  const threat = board([null, pig(0, 0), null, null, pig(13, 42), null, null, pig(0, 0)], [null, 'O', null, null, null, null, null, 'O'], 'X');
  threat.squares.forEach((s, i) => { if (![1, 4, 7].includes(i)) s.mini = pig(0, 0); });
  assert.equal(E.cpuMove(threat, lcg(5), null, { level: 'normal' }).square, 4, 'the centre would win O the match: it fights for it');
});
test('closing out: the search near the Risky Rolls target with the opponent behind plays Risky Rolls, not Craps', () => {
  const rng = lcg(11), pig = Object.assign(E.newMini('pig', rng), { bank: { X: 20, O: 45 } });   // O (the computer) needs 6 of 51, X 31
  const craps = Object.assign(E.newMini('craps', rng), { wins: { X: 1, O: 1 } });
  searching(() => {
    for (let seed = 1; seed <= 8; seed++) {
      const st = board(['coins', craps, 'hilo', pig, null, 'c4', 'coins', 'hilo', 'ttt'], [null, null, 'X', null, 'O'], 'O');
      const m = E.cpuMove(st, lcg(seed), null, { level: 'hard' });
      assert.equal(st.squares[m.square].mini.type, 'pig', `seed ${seed}: it closes out Risky Rolls (played ${st.squares[m.square].mini.type})`);
    }
  });
  const pm = E.publicMini(pig);
  assert.ok(E.needsOf(pm, 'O') < 1.2 && E.needsOf(pm, 'X') > 3.8, 'the estimate: about one turn left for O (6 points), four for X (31)');
  assert.ok(E.winChance(E.needsOf(pm, 'O'), E.needsOf(pm, 'X')) > 0.75);
});
test('closing out: the estimate of Risky Rolls is the points still needed against what a turn banks', () => {
  const pig = (x, o, turn) => Object.assign(E.newMini('pig', lcg(9)), { bank: { X: x, O: o }, turn: turn || null });
  const n = (x, p) => E.needsOf(E.publicMini(pig(x, 0)), p);
  assert.equal(n(51, 'X'), 0, 'banked the target: nothing left');
  assert.ok(n(48, 'X') < n(45, 'X') && n(45, 'X') < n(30, 'X') && n(30, 'X') < n(0, 'X'), 'fewer points needed, fewer turns');
  assert.ok(Math.abs(n(0, 'X') - 6.1) < 0.4, `51 from nothing: about six turns (${n(0, 'X').toFixed(2)})`);
  const A = require('../../src/games/pig/ai.js');
  const go = A.best(E.publicMini(pig(0, 45)), 'O', lcg(1), E.STYLE0, { level: 'normal' });
  assert.ok(go.q > 0.85 && go.stay, `6 to go: the turn goes for it (${go.q.toFixed(3)} to make it)`);
  assert.equal(A.best(E.publicMini(pig(0, 10)), 'O', lcg(1), E.STYLE0, { level: 'normal' }).q, 0, '41 to go: no square this turn');
  assert.ok(E.needsOf(E.publicMini(pig(0, 45, { by: 'O', rolls: [8], pot: 8 })), 'O') <= 0.5, 'enough in the pot: only Bank left');
});
test('lost causes: only a square the other side leads; never one the computer leads or is level in', () => {
  for (const [a, b] of [[1, 5], [1.1, 4], [0.5, 20], [3, 3], [Infinity, Infinity]]) assert.equal(E.catchUp(a, b, 5), 1, `needs ${a} against ${b}: not a lost cause`);
  assert.equal(E.catchUp(5, 1, 5), E.CATCH.factor);
  const pig = Object.assign(E.newMini('pig', lcg(4)), { bank: { X: 20, O: 45 } }), pm = E.publicMini(pig);
  assert.equal(E.catchUp(E.needsOf(pm, 'O'), E.needsOf(pm, 'X'), 5), 1, 'the computer ahead in Risky Rolls: full worth');
});
test('closing out gives way to a block of the other side\'s match', () => {
  const pig = Object.assign(E.newMini('pig', lcg(11)), { bank: { X: 20, O: 45 } });
  const st = board(['coins', 'craps', 'hilo', pig, null, 'c4', 'coins', 'hilo', 'ttt'], ['X', 'X', null, null, 'O'], 'O');   // X has 0 and 1: square 2 wins X the match
  st.squares[2].mini = E.newMini('coins', lcg(2));
  searching(() => assert.equal(E.cpuMove(st, lcg(3), null, { level: 'hard' }).square, 2, 'the search blocks first'));
});
test('tempo play: the search leaves a safely led square for now and invests elsewhere; it comes back to finish it as the gap narrows', () => {
  E.setAiWeights({ hardJudge: 0 });                                   // (the search's own rules: Hard with its trained judgment off; set again where the margin is)
  const rng = lcg(21), pigAt = (o, x) => Object.assign(E.newMini('pig', rng), { bank: { O: o, X: x } });   // O, the computer, near the target
  const craps = Object.assign(E.newMini('craps', rng), { wins: { X: 1, O: 1 } });
  const mk = x => board(['coins', craps, 'hilo', pigAt(45, x), null, 'c4', 'coins', 'hilo', 'ttt'], [null, null, 'X', null, 'O'], 'O');
  const typeOf = (st, m) => st.squares[m.square].mini.type;
  for (let seed = 1; seed <= 6; seed++) {
    const st = mk(10), m = E.cpuMove(st, lcg(seed), null, { level: 'hard' });
    assert.notEqual(typeOf(st, m), 'pig', `seed ${seed}: 45 to 10, a safe lead (O needs ~1.1 turns, X ~5.0): it invests elsewhere`);
  }
  for (const x of [20, 30, 35]) {                                         // the gap narrows: back to finish it
    for (let seed = 1; seed <= 4; seed++) {
      const st = mk(x), m = E.cpuMove(st, lcg(seed), null, { level: 'hard' });
      assert.equal(typeOf(st, m), 'pig', `seed ${seed}: 45 to ${x}: it comes back to Risky Rolls`);
    }
  }
  const pm = x => E.publicMini(pigAt(45, x)), sq = mk(10).squares;
  assert.equal(E.safeLead(sq, 3, pm(10), 'O', 5, 2), true, '45 to 10: safe');
  assert.equal(E.safeLead(sq, 3, pm(20), 'O', 5, 2), false, '45 to 20: a lead of ~2.9 turns, but one good turn of X\'s (about 1 in 9) catches up: not safe in a game of luck');
  assert.equal(E.safeLead(sq, 3, pm(30), 'O', 5, 2), false, '45 to 30: within the margin');
  assert.equal(E.safeLead(sq, 3, pm(10), 'O', 5, 4), false, 'the admin\'s margin of 4: not safe');
  assert.equal(E.safeLead(sq, 3, pm(10), 'O', E.AI.block + 1, 2), false, 'a block (or its own line) is never left');
  const threat = mk(10).squares; threat[0].owner = 'X'; threat[1].owner = 'X'; threat[2].owner = null;   // X one square (2) from the match
  assert.equal(E.safeLead(threat, 3, pm(10), 'O', 5, 2), false, 'X threatens the match elsewhere: no time for tempo');
  assert.equal(E.safeLead(sq, 3, pm(10), 'X', 5, 2), false, 'the side behind has no lead to rest on');
  E.setAiWeights({ margin: 4, hardJudge: 0 });
  try { const st = mk(10); assert.equal(typeOf(st, E.cpuMove(st, lcg(1), null, { level: 'hard' })), 'pig', 'with the admin\'s margin of 4 the same lead is not safe: it finishes'); }
  finally { E.setAiWeights(null); }
  assert.equal(E.aiWeights().margin, 2);
});
