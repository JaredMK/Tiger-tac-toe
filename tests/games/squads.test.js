'use strict';
// Squad Up: its rules and AI, test by test (npm test). The engine is the one the page and the server run.
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const R = require('../../src/games/squads/rules.js');
const A = require('../../src/games/squads/ai.js');
const T = require('../../src/games/shared/troops.js');
const deal = (seed, tune) => { E.setTune('squads', tune || null); try { return E.newMini('squads', E.makeRng(seed)); } finally { E.setTune('squads', null); } };
// A small field by hand: `c` the forts each camp counts at.
const field = (forts, c, own, num) => ({ type: 'squads', f: Array.from({ length: forts }, () => [0, 0]), c: c.map(r => ({ x: 0, y: 0, r })), own, num, total: c.length, last: null });

test('squads: the squads grow 1, then 2 2, then 3 3 3, then 4 4 4 4, whoever sends them', () => {
  assert.deepEqual(Array.from({ length: 16 }, (_, k) => R.squadSize(k)), [1, 2, 2, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 5, 6]);
  const m = deal('grow'), seen = []; let p = 'X';
  for (let k = 0; k < 5; k++) { const i = R.squadMoves(m)[0]; assert.ok(R.apply(m, p, i).ok); seen.push(m.num[i]); p = p === 'X' ? 'O' : 'X'; }
  assert.deepEqual(seen, [1, 2, 2, 3, 3]);
});
test('squads: every field: as many camps as asked for, each beside one to three forts, apart and inside the field', () => {
  for (const total of [10, 12, 14, 16]) for (let s = 0; s < 40; s++) {
    const m = deal(`f${s}`, { total }), at = `${total}/${s}`;
    assert.equal(m.c.length, total, at); assert.equal(m.total, total, at); assert.equal(m.f.length % 2, 1, 'an odd number of forts');
    m.c.forEach((c, i) => {
      assert.ok(c.r.length >= 1 && c.r.length <= 3 && new Set(c.r).size === c.r.length && c.r.every(g => m.f[g]), at);
      assert.ok(c.x > 3 && c.x < R.SQF.W - 3 && c.y > 3 && c.y < R.SQF.H - 3, at);
      for (let j = 0; j < i; j++) assert.ok(Math.hypot(c.x - m.c[j].x, c.y - m.c[j].y) >= 9, `${at}: camps ${i} and ${j}`);
    });
    assert.ok(m.f.every((_, g) => m.c.filter(c => c.r.includes(g)).length >= 2), at);
  }
});
test('squads: a camp counts at every fort it touches; a taken camp and nonsense are refused', () => {
  const m = field(3, [[0, 1, 2], [0], [1], [2], [0, 1]], '.....', [0, 0, 0, 0, 0]);
  R.apply(m, 'X', 0); assert.deepEqual(m.last.now.map(a => a[0]), [1, 1, 1]);
  R.apply(m, 'O', 4); assert.deepEqual(m.last.now.map(a => a[1]), [2, 2, 0]);
  assert.equal(R.apply(m, 'X', 4).reason, 'taken');
  for (const bad of [-1, 5, 1.5, null, '1', {}]) assert.equal(R.apply(m, 'X', bad).reason, 'bad');
});
test('squads: a fort locks only once nobody could win it back, and stays its holder\'s to the end', () => {
  for (let s = 0; s < 60; s++) {
    const rng = E.makeRng(`lock${s}`), m = deal(`lock${s}`, { total: [10, 12, 14, 16][s % 4] }), held = {}; let p = 'X', r;
    do {
      r = R.apply(m, p, R.randomMove(m, p, rng));
      m.last.now.forEach((a, g) => { const lead = a[0] > a[1] ? 'X' : 'O'; if (held[g]) { assert.ok(a[2]); assert.equal(lead, held[g]); } else if (a[2]) held[g] = lead; });
      p = rng() < 0.5 ? 'X' : 'O';   // (players need not take turns in one square)
    } while (r.outcome === 'continue');
    if (r.note === 'locked') assert.ok(Object.values(held).filter(v => v === (r.winner || m.last.by)).length >= T.troopNeed(m.f.length));
  }
});
test('squads: the end: more forts, then more soldiers, then a draw; the winner can be the other side', () => {
  const end = (c, own, num, p, i) => { const m = field(3, c, own, num); return R.apply(m, p, i); };
  const r = end([[0], [1], [2]], 'XX.', [1, 2, 0], 'O', 2); assert.equal(r.outcome, 'win'); assert.equal(r.winner, 'X');
  const t = T.troopResult([{ X: 2, O: 1, lead: 'X' }, { X: 1, O: 2, lead: 'O' }, { X: 0, O: 0, lead: null }], 0); assert.equal(t.note, 'tie');
  const w = T.troopResult([{ X: 4, O: 1, lead: 'X' }, { X: 1, O: 2, lead: 'O' }, { X: 0, O: 0, lead: null }], 0); assert.deepEqual([w.note, w.win], ['more', 'X']);
});
test('squads: nothing by chance at a move, every level plays a legal game to its end, a timeout plays nothing', () => {
  for (const level of ['easy', 'normal', 'hard']) for (let s = 0; s < 6; s++) {
    const rng = E.makeRng(`${level}${s}`), m = deal(`p${s}`, { total: s % 2 ? 16 : 10 }); let p = 'X', r, k = 0;
    do {
      const b = E.localBest(E.publicMini(m, p), p, rng, {}, { level, until: null }), a = JSON.parse(JSON.stringify(m)), c = JSON.parse(JSON.stringify(m));
      E.applyMove(a, p, b.move, () => 0.1); E.applyMove(c, p, b.move, () => 0.9); assert.deepEqual(a, c);
      r = E.applyMove(m, p, b.move, rng); assert.ok(r.ok); p = p === 'X' ? 'O' : 'X'; k++;
    } while (r.outcome === 'continue');
    assert.ok(k <= m.total);
  }
  assert.equal(R.timeoutClose(deal('t'), 'X'), null);
});
test('squads: the computer takes a fort that wins the square, and its flash covers the march, the counts and a lock', () => {
  const m = field(3, [[0], [1], [2], [2], [0]], 'XO..X', [2, 1, 0, 0, 1]); m.num = [2, 1, 0, 0, 1];
  assert.ok([2, 3].includes(A.best(m, 'X', E.makeRng('w'), {}, { level: 'normal' }).move));
  const g = deal('fl'); R.apply(g, 'X', 0); const f = {}; R.moveFlash(0, 'X', null, null, g, f); const t = R.squadTimes(f.sq);
  assert.ok(R.flashMs(f) > t.end && t.hit.length === g.c[0].r.length && t.hit.every(h => h.t >= t.in && h.t < t.end));
});
