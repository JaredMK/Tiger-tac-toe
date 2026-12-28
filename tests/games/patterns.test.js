'use strict';
// Patterns: its rules and AI, test by test (npm test). The engine is the one the page and the server run.
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const only = t => Object.fromEntries(E.TYPES.map(g => [g, g === t]));

/* ===================================== Patterns ===================================== */
test('patterns: 1,000 puzzles, every one with exactly one option that fits its rule and no two options alike', () => {
  const rng = E.makeRng('pat-1000'), kinds = {}, fams = {};
  let last = null, middle = 0;
  for (let k = 0; k < 1000; k++) {
    const g = E.patPuzzle(rng, last);
    assert.ok(g, 'a puzzle every time');
    last = g.puz.fam;
    const { puz, answer } = g;
    assert.equal(puz.opts.length, 4, 'four options');
    assert.equal(puz.seq.filter(x => x == null).length, 1, 'one gap');
    assert.equal(new Set(puz.opts.map(E.patKey)).size, 4, `no duplicate options: ${g.rule}`);
    assert.deepEqual(E.patFitting(puz, puz.opts), [answer], `exactly one fits: ${g.rule} ${JSON.stringify(puz)}`);
    if (puz.seq.indexOf(null) !== puz.seq.length - 1) middle++;
    kinds[g.rule.replace(' (gap)', '')] = 1; fams[puz.fam] = (fams[puz.fam] || 0) + 1;
  }
  for (const k of ['add', 'subtract', 'multiply', 'alternate', 'squares', 'fibonacci', 'two sequences', 'turn', 'sides', 'size', 'color', 'fill', 'dots add', 'dots double', 'dots triangle', 'dots alternate', 'dots less', 'growing steps', 'sides+color', 'size+fill', 'size+color', 'turn+fill', 'turn+size']) assert.ok(kinds[k], `the ${k} kind comes up`);
  assert.ok(fams.num > 300 && fams.shape > 300 && fams.dots > 120, `every family often: ${JSON.stringify(fams)}`);
  assert.ok(middle > 150 && middle < 350, `missing-middle puzzles about a quarter of the time (${middle})`);
});
test('patterns: no puzzle a player had lately comes again, in any color; the simplest ones are no longer a big share', () => {
  const { patSeenKey } = require('../../src/core/recentwords.js'), skip = E.readWords(null), rng = E.makeRng('pat-seen'), seen = [];
  for (let k = 0; k < 60; k++) {                                          // sixty squares, one after another
    const m = E.newMini('patterns', rng, { skip }), put = () => { const key = patSeenKey(m.puz.seq); if (seen.at(-1) !== key) { assert.ok(!seen.includes(key), `${m.rule} again after ${seen.length}`); seen.push(key); } };
    put();
    for (let j = 0; j < 2; j++) { assert.equal(E.applyMove(m, 'X', m.answer, rng, skip).note, 'right'); put(); E.noteDealt(skip, m); }
  }
  assert.equal(seen.length, 180);
  assert.equal(patSeenKey([{ d: 1, c: 2 }, { d: 2, c: 2 }, null]), patSeenKey([{ d: 1, c: 5 }, { d: 2, c: 5 }, null]), 'another color, the same puzzle');
  assert.notEqual(patSeenKey([{ d: 1, c: 2 }, { d: 2, c: 2 }, null]), patSeenKey([{ d: 1, c: 2 }, { d: 3, c: 2 }, null]));
  const count = {}; for (let k = 0; k < 4000; k++) { const key = patSeenKey(E.patPuzzle(rng).puz.seq); count[key] = (count[key] || 0) + 1; }
  assert.ok(Math.max(...Object.values(count)) < 80, 'none more than 2% of all puzzles');
});
test('patterns: a wrong pick is crossed out for both and the puzzle stays; the right one scores and a new puzzle comes; 3 right wins', () => {
  const rng = E.makeRng('pat-rules'), m = E.newMini('patterns', rng), first = JSON.stringify(m.puz);
  const wrong = [0, 1, 2, 3].filter(k => k !== m.answer);
  let r = E.applyMove(m, 'X', wrong[0], rng);
  assert.equal(r.ok, true); assert.equal(r.outcome, 'continue'); assert.equal(r.note, 'wrong');
  assert.deepEqual(m.crossed, [wrong[0]]); assert.equal(JSON.stringify(m.puz), first, 'the same puzzle');
  assert.equal('right' in m.last, false, 'a wrong pick never carries the answer');
  assert.equal(E.applyMove(m, 'O', wrong[0], rng).reason, 'crossed', 'a crossed-out option cannot be picked again');
  r = E.applyMove(m, 'O', wrong[1], rng);
  assert.deepEqual(m.crossed, [wrong[0], wrong[1]], 'crossed out for both');
  r = E.applyMove(m, 'X', m.answer, rng);
  assert.equal(r.note, 'right'); assert.equal(m.right.X, 1); assert.deepEqual(m.crossed, []);
  assert.notEqual(JSON.stringify(m.puz), first, 'a new puzzle for the next turn');
  for (const bad of [-1, 4, 1.5, 'a', null]) assert.equal(E.applyMove(m, 'O', bad, rng).ok, false, `refused: ${bad}`);
  E.applyMove(m, 'X', m.answer, rng);
  r = E.applyMove(m, 'X', m.answer, rng);
  assert.equal(r.outcome, 'win', 'the third right answer wins');
});
test('patterns: online the answer stays on the server; a timeout is one wrong pick, never the answer', () => {
  const rng = E.makeRng('pat-secret');
  for (let k = 0; k < 200; k++) {
    const m = E.newMini('patterns', rng), hidden = JSON.parse(JSON.stringify(m));
    E.hideMini(hidden);
    assert.equal('answer' in hidden, false); assert.equal('rule' in hidden, false);
    assert.equal(E.applyMove(hidden, 'X', 0, rng).reason, 'secret', 'a phone without the answer cannot judge');
    assert.deepEqual(E.secretOf(m), { answer: m.answer, rule: m.rule });
    assert.equal(E.randomLegalMove(m, 'X', rng), 'auto');
    const r = E.applyMove(m, 'X', 'auto', rng);
    assert.equal(r.note, 'wrong'); assert.equal(m.crossed.length, 1); assert.notEqual(m.crossed[0], m.answer);
  }
  // the flash for a wrong pick: no answer in it
  const st = E.newMatch(rng, { games: only('patterns') }), i = 4, mini = st.squares[i].mini;
  E.playMove(st, i, [0, 1, 2, 3].find(k => k !== mini.answer), rng);
  assert.equal('right' in st.flash.pat, false); assert.equal(st.flash.pat.correct, false);
});
test('patterns: the computer is right about 60% of the time and never picks a crossed-out option', () => {
  const rng = E.makeRng('pat-ai');
  let right = 0, n = 0;
  for (let k = 0; k < 3000; k++) {
    const m = E.newMini('patterns', rng);
    if (k % 3) E.applyMove(m, 'O', [0, 1, 2, 3].find(j => j !== m.answer), rng);
    const b = E.localBest(E.publicMini(m, 'X'), 'X', rng);
    assert.ok(!(m.crossed || []).includes(b.move), 'never a crossed-out option');
    n++; if (b.move === m.answer) right++;
  }
  assert.ok(Math.abs(right / n - 0.6) < 0.035, `right ${(100 * right / n).toFixed(1)}%`);
});

/* ---------- the admin's Mini-game Settings ---------- */
test('patterns: the admin\'s settings: two to win, dot puzzles only with the gap in the middle, and the computer always right', () => {
  E.setTune('patterns', { goal: 2, num: 0, shape: 0, dots: 100, mid: 100, right: 100 });
  try {
    const rng = E.makeRng('pat-tune'), m = E.newMini('patterns', rng);
    assert.equal(m.puz.fam, 'dots'); assert.notEqual(m.puz.seq.indexOf(null), m.puz.seq.length - 1, 'the gap in the middle');
    assert.equal(E.applyMove(m, 'X', m.answer, rng).outcome, 'continue');
    assert.equal(m.puz.fam, 'dots');
    const b = E.localBest(E.publicMini(m), 'X', rng);
    assert.equal(b.move, m.answer, 'right every time');
    assert.equal(E.applyMove(m, 'X', m.answer, rng).outcome, 'win', 'two right wins');
  } finally { E.setTune('patterns', null); }
  assert.equal(E.newMini('patterns', E.makeRng('pat-tune')).tune, undefined);
});

/* ===================================== Race mode (core/race.js, rv: 2) ===================================== */
// Each player their own puzzles (side[p]: puz, crossed, last), the i-th of each made by the same rule; the right places
// (tg), their rules (tr) and the partner puzzles to come (pq) are the secrets; a right pick scores and deals that player
// their next; the first to the goal takes the square. No try caps.
const lcg = seed => () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
const raceOn = on => E.setTune('patterns', on ? { mode: 'race' } : null);
const raceMini = seed => { raceOn(true); try { return E.newMini('patterns', lcg(seed)); } finally { raceOn(false); } };
const pick = (m, p, right) => (right ? m.tg[p] : [0, 1, 2, 3].find(k => k !== m.tg[p] && !m.side[p].crossed.includes(k)));

test('patterns race: each player their own puzzle, the i-th of each by the same rule, never the same; a move is the mover\'s alone; first to the goal wins', () => {
  for (let seed = 401; seed < 431; seed++) {
    const m = raceMini(seed);
    assert.equal(m.race, true); assert.equal(m.rv, 2); assert.ok(m.puz, 'the square has puzzles (canMove)'); assert.equal(E.canMove(m, 'X'), true);
    assert.notEqual(JSON.stringify(m.side.X.puz), JSON.stringify(m.side.O.puz), 'two different puzzles');
    assert.equal(m.tr.X, m.tr.O, 'made by the same rule');
    for (const p of ['X', 'O']) assert.deepEqual(E.patFitting(m.side[p].puz, m.side[p].puz.opts), [m.tg[p]], 'each with one right option');
  }
  const m = raceMini(440), rng = lcg(7);
  let turn = 0;
  while (m.right.X < 3 && m.right.O < 3 && turn < 40) {
    const p = turn % 2 ? 'O' : 'X', o = p === 'X' ? 'O' : 'X', before = JSON.stringify(m.side[o]);
    if (m.right.X === m.right.O) assert.equal(m.tr.X, m.tr.O, `the ${m.right.X + 1}th puzzles: the same rule`);
    const res = E.applyMove(m, p, pick(m, p, turn % 3 !== 1), rng);
    assert.equal(res.ok, true);
    assert.equal(JSON.stringify(m.side[o]), before, 'the other part untouched');
    turn++;
  }
  assert.ok(m.right.X === 3 || m.right.O === 3, 'someone reached the goal');
  assert.equal(E.newMini('patterns', lcg(3), { shared: true }).race, undefined, 'two people on one phone: Shared');
  assert.equal(E.newMini('patterns', lcg(3)).race, undefined, 'off: as ever');
});

test('patterns race: no try cap; a wrong pick crosses out on the picker\'s card alone; the right one deals their next', () => {
  const m = raceMini(450), rng = lcg(8), first = JSON.stringify(m.side.X.puz);
  for (let i = 0; i < 3; i++) { const r = E.applyMove(m, 'X', pick(m, 'X', false), rng); assert.equal(r.note, 'wrong'); }
  assert.equal(m.side.X.crossed.length, 3); assert.deepEqual(m.side.O.crossed, []);
  assert.equal(E.applyMove(m, 'X', m.tg.X, rng).note, 'right'); assert.equal(m.right.X, 1);
  assert.notEqual(JSON.stringify(m.side.X.puz), first, 'their next puzzle'); assert.deepEqual(m.side.X.crossed, []);
  assert.equal(m.pq.O.length, 1, 'the partner of X\'s second kept for O'); assert.equal(m.pq.O[0].rule, m.tr.X);
  E.applyMove(m, 'O', m.tg.O, rng);
  assert.equal(m.tr.O, m.tr.X, 'O\'s second: the partner, the same rule'); assert.equal(m.pq.O.length, 0);
  assert.notEqual(JSON.stringify(m.side.O.puz), JSON.stringify(m.side.X.puz));
});

test('patterns race: online, the right places stay on the server; the record and the computer\'s view carry no target; a claimed square shows them', () => {
  raceOn(true);
  try {
    let rec = E.newOnlineMatch({ names: { X: 'A', O: 'B' }, games: only('patterns'), timer: 60 }, lcg(461), 'ptr1');
    const pub = rec.state.squares[0].mini, sec = rec.secrets[0];
    assert.equal(pub.race, true); assert.ok(pub.side.X.puz && pub.side.O.puz, 'both puzzles in the open');
    for (const k of ['tg', 'tr', 'pq', 'answer', 'rule']) assert.equal(pub[k], undefined, `no ${k} in the public state`);
    assert.ok(Number.isInteger(sec.tg.X) && Number.isInteger(sec.tg.O) && sec.tr.X);
    const full = E.fullState(rec), pm = E.publicMini(full.squares[0].mini, 'O');
    assert.ok(!/"tg"|"tr"|"pq"|"rule"|"answer"/.test(JSON.stringify(pm)), 'nothing hidden in the computer\'s view');
    let r = E.applyOnlineMove(rec, 'X', 0, (sec.tg.X + 1) % 4, lcg(462));
    assert.equal(r.ok, true); assert.equal(r.entries[0].pat.correct, false); assert.equal(r.entries[0].pat.right, undefined);
    assert.ok(!/"tg"|"tr"|"pq"|"answer":\d/.test(JSON.stringify(r.entries[0]) + JSON.stringify(r.rec.state)), 'no right place anywhere the phones get');
    assert.deepEqual(r.rec.state.squares[0].mini.side.X.crossed, [(sec.tg.X + 1) % 4], 'on the picker\'s card, for both to see');
    rec = r.rec;
    for (let i = 0; i < 6 && !rec.state.squares[0].owner; i++) {
      const p = rec.state.turn, m = E.fullState(rec).squares[0].mini;
      r = E.applyOnlineMove(rec, p, 0, p === 'O' ? m.tg.O : pick(m, 'X', false) ?? m.tg.X, lcg(470 + i)); assert.equal(r.ok, true, JSON.stringify(r)); rec = r.rec;
    }
    assert.equal(rec.state.squares[0].owner, 'O');
    assert.ok(Number.isInteger(rec.state.squares[0].mini.tg.X), 'a claimed square: its secrets in the open');
  } finally { raceOn(false); }
});

test('patterns race: the computer works its own puzzles out at every level and takes the square; needs counts its own ladder', () => {
  for (const level of ['easy', 'normal', 'hard']) {
    raceOn(true);
    const st = (() => { try { return E.newMatch(lcg(480 + level.length), { games: ['patterns'], vs: 'cpu' }); } finally { raceOn(false); } })();
    const m = st.squares[0].mini, rng = lcg(9 + level.length);
    let n = 0;
    while (!st.squares[0].owner && n < 60) {
      st.turn = 'O'; st.lock = 0; st.flash = null; st.done = null;
      const plan = E.cpuMove(st, rng, null, { level });
      assert.ok(plan.move === 'auto' || !m.side.O.crossed.includes(plan.move), 'never one it crossed out');
      assert.equal(E.playMove(st, 0, plan.move, rng).ok, true); E.endFlash(st); n++;
    }
    assert.equal(st.squares[0].owner, 'O', `${level}: the computer reached the goal`);
  }
  const m = raceMini(490), pm = E.publicMini(m, 'O');
  assert.equal(E.localBest(pm, 'O', () => 0).move, m.tg.O, 'worked out from what is shown');
  const a = E.needsOf(pm, 'X'); m.right.X = 2;
  assert.ok(E.needsOf(E.publicMini(m, 'O'), 'X') < a, 'closer to the goal: needs less');
  const sh = E.newMini('patterns', lcg(423)), first = JSON.stringify(sh.puz);
  assert.equal(E.applyMove(sh, 'X', sh.answer, lcg(8)).note, 'right'); assert.equal(sh.right.X, 1); assert.notEqual(JSON.stringify(sh.puz), first, 'Shared: a new puzzle, as ever'); assert.deepEqual(sh.crossed, []);
});
