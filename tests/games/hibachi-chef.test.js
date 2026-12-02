'use strict';
// Hibachi Chef: its rules (one random standing diner opens each throw, a catch seats that diner for both players, first
// to the goal), its settings, the end when the diners run out, the computer's random throw and the public state (npm test).
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const R = require('../../src/games/hibachi-chef/rules.js');
const A = require('../../src/games/hibachi-chef/ai.js');
const M = require('../../src/games/hibachi-chef/meta.js');

const T = 'hibachi-chef';
const fixed = v => () => v;                                     // an rng that always draws v
const fresh = (tune, seed) => { E.setTune(T, tune || null); try { return E.newMini(T, E.makeRng(seed || 'hb')); } finally { E.setTune(T, null); } };

test('hibachi-chef: Admin only, luck, shared, 1.37.0, never in Super Chaos; its settings and its start', () => {
  assert.deepEqual([M.release, M.category, M.minVersion, M.placeholder, M.superChaos, M.format, M.luckSkill], ['admin', 'luck', '1.37.0', false, false, 'shared', 1]);
  assert.ok(E.cmpVersion(E.CLIENT_VERSION, '1.37.0') >= 0);
  assert.deepEqual(E.gameFields(T).map(f => [f.k, f.def]), [['diners', 5], ['goal', 3]]);
  assert.ok(E.TYPES.includes(T) && E.TEST_TYPES.includes(T));
  assert.deepEqual(fresh(), { type: T, v: 1, seat: [null, null, null, null, null], score: { X: 0, O: 0 }, throws: 0, last: null });
  assert.equal(fresh({ diners: 7 }).seat.length, 7);
  assert.match(M.lineupBlurb, /easier as diners sit down/);
});

test('hibachi-chef: a throw: one standing diner opens at random; the target catches, scores and sits for good; anyone else is a miss', () => {
  const m = fresh();
  let r = E.applyMove(m, 'X', 2, fixed(0.5));                    // of [0..4], 0.5 opens diner 2: the target
  assert.deepEqual([r.ok, r.outcome, r.note], [true, 'continue', 'catch']);
  assert.deepEqual(m.seat, [null, null, 'X', null, null]); assert.deepEqual(m.score, { X: 1, O: 0 });
  assert.deepEqual(m.last, { by: 'X', at: 2, open: 2, hit: true, from: { X: 0, O: 0 }, n: 1 });
  assert.equal(E.applyMove(m, 'O', 2, fixed(0)).ok, false, 'a seated diner: gone for both');
  assert.equal(E.applyMove(m, 'O', 9, fixed(0)).ok, false); assert.equal(E.applyMove(m, 'O', 'x', fixed(0)).ok, false);
  r = E.applyMove(m, 'O', 0, fixed(0.99));                       // of [0, 1, 3, 4], 0.99 opens diner 4: a miss, and who opened is shown
  assert.deepEqual([r.outcome, r.note], ['continue', 'miss']);
  assert.deepEqual([m.last.hit, m.last.at, m.last.open], [false, 0, 4]); assert.deepEqual(m.score, { X: 1, O: 0 }); assert.equal(m.seat[0], null);
  assert.ok(!('again' in r) || !r.again, 'a throw a turn');
});

test('hibachi-chef: the diner who opens is drawn afresh each throw, among the standing alone, each as likely', () => {
  const m = fresh(); m.seat[1] = 'X'; m.seat[3] = 'O';
  const rng = E.makeRng('spread'), n = { 0: 0, 2: 0, 4: 0 };
  for (let k = 0; k < 6000; k++) { const c = JSON.parse(JSON.stringify(m)); R.apply(c, 'X', 0, rng); n[c.last.open]++; }
  for (const i of [0, 2, 4]) assert.ok(Math.abs(n[i] / 6000 - 1 / 3) < 0.03, `diner ${i}: ${n[i]}`);
});

test('hibachi-chef: first to the goal takes the square; the diners run out short of it: more catches, level a draw', () => {
  const m = fresh(); m.seat[0] = 'X'; m.seat[1] = 'X'; m.score = { X: 2, O: 0 };
  const r = E.applyMove(m, 'X', 2, fixed(0));                    // of [2, 3, 4], 0 opens diner 2
  assert.deepEqual([r.outcome, r.note], ['win', 'won']);
  const t = fresh({ diners: 4, goal: 3 }); t.seat = ['X', 'X', 'O', null]; t.score = { X: 2, O: 1 };
  assert.deepEqual([E.applyMove(t, 'O', 3, fixed(0)).outcome, t.score.O], ['draw', 2], '2-2 with nobody standing: a draw (the square resets)');
  const u = fresh({ diners: 3, goal: 3 }); u.seat = ['X', 'X', null]; u.score = { X: 2, O: 0 };
  const ru = E.applyMove(u, 'O', 2, fixed(0));
  assert.deepEqual([ru.outcome, ru.winner], ['win', 'X'], 'out of diners: more catches takes it, the other player\'s here');
  assert.match(M.explainVars({ diners: 4, goal: 3 }).outText, /run out/); assert.equal(M.explainVars({ diners: 5, goal: 3 }).outText, '');
});

test('hibachi-chef: nothing is hidden; the flash carries the throw; the computer throws at a random standing diner at every level', () => {
  const m = fresh(); E.applyMove(m, 'X', 1, fixed(0.3));
  assert.deepEqual(E.publicMini(m), m); assert.equal(R.secret, undefined); assert.equal(R.hide, undefined);
  const f = {}; R.moveFlash(1, 'X', null, null, m, f); assert.deepEqual(f.hb, m.last);
  assert.ok(R.flashMs({ hb: { hit: true } }) > R.hbLand() && R.flashMs({ hb: { hit: false } }) > R.hbLand());
  m.seat = [null, 'X', 'O', null, null];
  const seen = new Set();
  for (const level of ['easy', 'normal', 'hard']) for (let k = 0; k < 60; k++) { const b = E.localBest(E.publicMini(m, 'O'), 'O', E.makeRng(level + k), {}, { level, until: null }); assert.ok([0, 3, 4].includes(b.move), String(b.move)); seen.add(b.move); }
  assert.deepEqual([...seen].sort(), [0, 3, 4], 'every standing diner is thrown at');
  assert.equal(A.needs({ type: T, seat: [null, null, null, null, null], score: { X: 3, O: 0 }, tune: null }, 'X'), 0);
  assert.equal(R.timeoutClose(m, 'X'), null);
});

test('hibachi-chef: a whole square through the board, online too: a throw passes the turn, a catch at the goal claims the square', () => {
  const games = Object.fromEntries(E.TYPES.map(g => [g, g === T]));
  let rec = E.newOnlineMatch({ names: { X: 'A', O: 'B' }, games, timer: 30 }, E.makeRng('on'), 'hb');
  const i = 4;
  for (let k = 0; k < 400 && !rec.state.squares[i].owner; k++) {
    const p = rec.state.turn, sq = rec.state.squares[i], up = R.hbStanding(sq.mini);
    const mv = E.applyOnlineMove(rec, p, i, up[0], E.makeRng('mv' + k));
    assert.ok(mv.ok, JSON.stringify(mv)); assert.ok(mv.entries[0].hb, 'the entry carries the throw');
    rec = mv.rec;
    if (!rec.state.squares[i].owner && rec.state.squares[i].mini.type === T) assert.notEqual(rec.state.turn, p, 'the turn passes');
    if (rec.state.squares[i].mini.type !== T) break;             // (a draw reset it to another game: none here, 5 diners and 3 to win)
  }
  assert.ok(['X', 'O'].includes(rec.state.squares[i].owner), 'claimed by whoever caught three');
});
