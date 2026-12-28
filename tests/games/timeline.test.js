'use strict';
// History Line (id timeline): its rules, its bank of events and its AI, test by test (npm test).
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const R = require('../../src/games/timeline/rules.js');
const A = require('../../src/games/timeline/ai.js');
const M = require('../../src/games/timeline/meta.js');
const { EVENTS, yearText } = require('../../src/games/timeline/events.js');
const clone = v => JSON.parse(JSON.stringify(v));
const mini = (seed, tune) => { E.setTune('timeline', tune || null); try { return E.newMini('timeline', E.makeRng('tl-' + (seed || 1))); } finally { E.setTune('timeline', null); } };
const idOf = y => EVENTS.findIndex(e => e[0] === y);

test('timeline: the bank: 900 or so events, each a whole year and a short title, no two the same', () => {
  assert.ok(EVENTS.length >= 900, `${EVENTS.length} events`);
  const titles = new Set();
  for (const [y, t] of EVENTS) {
    assert.ok(Number.isInteger(y) && y >= -3000 && y <= 2026 && y !== 0, `${t}: ${y}`); assert.ok(typeof t === 'string' && t.length >= 8 && t.length <= 34, `"${t}" fits a line (${t.length})`);
    assert.ok(!titles.has(t), t); titles.add(t);
    assert.ok(!/\b(about|circa|c\.)\s|around \d/i.test(t), `${t}: no approximate dates`);
  }
  assert.equal(yearText(-44), '44 BC'); assert.equal(yearText(1969), '1969');
  assert.equal(EVENTS[idOf(1969)][1], 'First people walk on the Moon'); assert.equal(EVENTS[idOf(1066)][1], 'Battle of Hastings');
});
test('timeline: Admin only, brain, shared, 1.73.0; a line of one event, a hand of 5 each (a setting), no event twice', () => {
  assert.deepEqual([M.release, M.category, M.minVersion, M.placeholder, M.superChaos, M.format], ['admin', 'brain', '1.73.0', false, false, 'shared']);
  assert.equal(M.info.name, 'History Line'); assert.ok(E.TYPES.includes('timeline') && E.TEST_TYPES.includes('timeline'));
  const m = mini();
  assert.equal(m.line.length, 1); assert.equal(m.hand.X.length, 5); assert.equal(m.hand.O.length, 5); assert.equal(new Set(m.line.concat(m.hand.X, m.hand.O)).size, 11);
  assert.equal(mini(1, { hand: 3 }).hand.X.length, 3); assert.equal(R.tlCfg(mini(1, { hand: 3 })).hand, 3);
  assert.deepEqual(E.publicMini(m), m, 'nothing hidden in the square');
});
test('timeline: never two events of one year in a square; nothing a player had lately comes again for 25 squares or more; every era about as often as ever', () => {
  const skip = E.readWords(null), seen = new Set(), rng = E.makeRng('tl-seen'), late = []; let squares = 0, again = false;
  while (!again && squares < 60) {
    const m = E.newMini('timeline', rng, { skip });
    for (const id of m.line.concat(m.hand.X, m.hand.O)) { if (seen.has(id)) again = true; seen.add(id); late.push(R.tlYear(id) >= 1960 ? 1 : 0); }
    for (let k = 0; k < 6; k++) {                                         // some wrong placements: new events drawn
      const c = m.hand.X[0], at = [0, m.line.length].find(g => !R.tlFits(m.line, R.tlYear(c), g));
      if (at == null || !m.hand.X.length) break;
      const r = E.applyMove(m, 'X', { c, at }, rng, skip); assert.equal(r.note, 'wrong'); if (seen.has(m.last.drew)) again = true; seen.add(m.last.drew); E.noteDealt(skip, m);
    }
    const all = m.line.concat(m.hand.X, m.hand.O).map(R.tlYear); assert.equal(new Set(all).size, all.length, 'no year twice in a square');
    squares++;
  }
  assert.ok(squares >= 25, `${squares} squares before a repeat`); assert.equal(R.tlDraw(rng, EVENTS.map((e, i) => i)), null, 'none left: none drawn');
  const share = late.reduce((n, x) => n + x, 0) / late.length; assert.ok(share > 0.18 && share < 0.34, `since 1960: ${share.toFixed(2)}`);
});
test('timeline: right, it stays and the hand is one fewer; wrong, it goes to its own place and a new event is drawn; the line always stays in order', () => {
  const m = mini(); m.line = [idOf(1492), idOf(1789), idOf(1945)]; m.hand.X = [idOf(1066), idOf(1815), idOf(1969), idOf(1903), idOf(2001)];
  assert.equal(R.tlFits(m.line, 1815, 2), true); assert.equal(R.tlFits(m.line, 1815, 1), false); assert.equal(R.tlFits(m.line, 1066, 0), true); assert.equal(R.tlFits(m.line, 1969, 3), true); assert.equal(R.tlPlace(m.line, 1903), 2);
  const ok = clone(m), r1 = E.applyMove(ok, 'X', { c: idOf(1815), at: 2 }, E.makeRng('a'));
  assert.deepEqual([r1.ok, r1.outcome, r1.note], [true, 'continue', 'right']); assert.deepEqual(ok.line.map(R.tlYear), [1492, 1789, 1815, 1945]); assert.equal(ok.hand.X.length, 4);
  assert.deepEqual([ok.last.ok, ok.last.at, ok.last.pos, ok.last.drew, ok.last.from, ok.last.to], [true, 2, 2, null, 5, 4]);
  const no = clone(m), r2 = E.applyMove(no, 'X', { c: idOf(1815), at: 0 }, E.makeRng('b'));
  assert.deepEqual([r2.ok, r2.outcome, r2.note], [true, 'continue', 'wrong']); assert.deepEqual(no.line.map(R.tlYear), [1492, 1789, 1815, 1945], 'it moves to its own place');
  assert.equal(no.hand.X.length, 5, 'and a new event is drawn'); assert.ok(no.last.drew != null && no.hand.X.includes(no.last.drew) && !m.hand.X.includes(no.last.drew) && !no.line.includes(no.last.drew) && !no.hand.O.includes(no.last.drew));
  assert.deepEqual([no.last.ok, no.last.at, no.last.pos], [false, 0, 2]);
  for (const bad of [null, 3, {}, { c: idOf(1815) }, { c: idOf(1815), at: 4 }, { c: idOf(1815), at: -1 }, { c: m.hand.O[0], at: 0 }, { c: 9999, at: 0 }, { c: idOf(1815), at: 1.5 }]) assert.deepEqual(E.applyMove(clone(m), 'X', bad, E.makeRng('x')), { ok: false, reason: 'bad' }, JSON.stringify(bad));
  for (let s = 0; s < 150; s++) {                                         // whole squares at random: the line is always in order, no event is ever out twice, someone empties their hand
    const g = mini(100 + s), rng = E.makeRng('g' + s); let t = 'X', out = null;
    for (let k = 0; k < 400 && !out; k++) {
      const res = E.applyMove(g, t, E.randomLegalMove(g, t, rng), rng); assert.equal(res.ok, true);
      const ys = g.line.map(R.tlYear); assert.ok(ys.every((y, i) => !i || y >= ys[i - 1]), 'in order'); assert.equal(new Set(g.line.concat(g.hand.X, g.hand.O)).size, g.line.length + g.hand.X.length + g.hand.O.length);
      if (res.outcome === 'win') { out = t; assert.equal(g.hand[t].length, 0); assert.equal(res.note, 'out'); } else t = t === 'X' ? 'O' : 'X';
    }
    assert.ok(out, 'the square ended');
  }
});
test('timeline: the last event placed right empties the hand and takes the square; the flash carries the placement', () => {
  const m = mini(); m.line = [idOf(1492), idOf(1945)]; m.hand.O = [idOf(1789)];
  const r = E.applyMove(m, 'O', { c: idOf(1789), at: 1 }, E.makeRng('a'));
  assert.deepEqual([r.outcome, r.note], ['win', 'out']);
  const flash = { kind: 'claim', by: 'O', square: 0, type: 'timeline' }; R.moveFlash(null, 'O', null, 0, m, flash);
  assert.deepEqual(flash.hy, m.last); assert.equal(R.flashMs(flash, 4, true), R.TLT.place + R.TLT.judge + R.TLT.hold + R.TLT.win);
  assert.equal(R.tlMs({ ok: false, drew: 5 }), R.TLT.place + R.TLT.judge + R.TLT.move + R.TLT.deal);
});
test('timeline: the computer: its moves are legal; Hard is right more often than Normal, Normal than Easy; its guess of an event never changes; needs follows the hand', () => {
  const right = { easy: 0, normal: 0, hard: 0 }, N = 400;
  for (let s = 0; s < N; s++) for (const level of ['easy', 'normal', 'hard']) {
    const m = mini(300 + s); m.line = [idOf(1215), idOf(1492), idOf(1687), idOf(1789), idOf(1865), idOf(1914), idOf(1945), idOf(1969), idOf(1989)].filter(id => !m.hand.X.includes(id) && !m.hand.O.includes(id));
    const b = A.best(E.publicMini(m, 'X'), 'X', E.makeRng('b' + s), {}, { level }), again = A.best(E.publicMini(m, 'X'), 'X', E.makeRng('other' + s), {}, { level });
    if (level !== 'easy') assert.deepEqual(again.move, b.move, 'the same square, the same answer: its memory does not reroll');
    const r = E.applyMove(m, 'X', b.move, E.makeRng('c')); assert.equal(r.ok, true); right[level] += m.last.ok ? 1 : 0;
  }
  assert.ok(right.hard > right.normal && right.normal > right.easy, JSON.stringify(right));
  const m = mini(5); assert.ok(A.needs(m, 'X') >= 5); const one = clone(m); one.hand.X = one.hand.X.slice(0, 1); assert.ok(A.needs(one, 'X') < A.needs(m, 'X'));
});
