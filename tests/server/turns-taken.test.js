'use strict';
// The admin's Turns taken: which of a match's log events are a person's turn (functions/statsRules.js turnsTaken), the days
// filled in from the logs (scripts/backfill-turns.js tdOf), and the days a match's row gives (src/admin/metrics.js).
const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../../functions/statsRules.js');
const ML = require('../../functions/matchLogRules.js');
const { tdOf } = require('../../scripts/backfill-turns.js');

const at = s => Date.parse(s);
const mv = (by, kind, t, o) => ML.entryEvent(Object.assign({ by, kind, square: 0, type: 'ttt', seq: 1 }, o || {}), t || 1);

test('a turn is the move that ends it: a bonus go, a turn that ran out, the computer and a resignation are not counted', () => {
  const bot = Object.assign(mv('O', 'move'), { bot: true });
  assert.deepEqual(S.turnsTaken([mv('X', 'move'), mv('O', 'again'), mv('O', 'claim'), mv('X', 'draw'), mv('O', 'match'), mv('X', 'move', 1, { timeout: true }), bot, { t: 1, k: 'resign', s: 'X' }, { t: 1, k: 'pick', s: 'X', g: 'ttt' }]), { X: 2, O: 2 });
  assert.deepEqual(S.turnsTaken(null), { X: 0, O: 0 });
});

test('the logs: each turn on its New York day, a bot\'s side and a phone\'s own notes left out', () => {
  const log = [mv('X', 'move', at('2026-12-11T04:30:00Z')), mv('O', 'move', at('2026-12-11T05:30:00Z')), mv('X', 'claim', at('2026-12-12T15:00:00Z')), Object.assign(mv('X', 'move', at('2026-12-12T15:00:00Z')), { src: 'cli' })];
  assert.deepEqual(tdOf(log, { who: [{ s: 'X' }, { s: 'O' }] }), { '2026-12-10': { X: 1 }, '2026-12-11': { O: 1 }, '2026-12-12': { X: 1 } });
  assert.deepEqual(tdOf(log, { who: [{ s: 'X' }, { s: 'O', bot: true }] }), { '2026-12-10': { X: 1 }, '2026-12-12': { X: 1 } });
  assert.equal(tdOf([], {}), null);
});

test('the metric: turns on the day they were taken, in the range whenever the match started, and only people\'s', async () => {
  const X = await import('../../src/admin/metrics.js');
  const now = at('2026-12-15T17:00:00Z'), sq = JSON.stringify([{ t: 'ttt', end: 'won', w: 'X', X: 4, O: 3, toX: 1, s: 0 }, { t: 'c4', end: 'open', X: 2, O: 2, s: 2 * 3600000 }]);
  const row = (m, t, who, o) => Object.assign({ m, t0: at(t), who }, o || {});
  const two = [{ s: 'X', u: 'a' }, { s: 'O', u: 'b' }], done = { t1: now, end: 'line', w: 'X', n: 11, sq };
  const build = r => X.build({ matches: { d: r } }, now);
  const S1 = (r, f) => X.scope(build(r), Object.assign({ range: 'custom', from: '2026-12-13', to: '2026-12-15', mine: true }, f));
  const v = (r, f) => X.metric(S1(r, f), 'turnsTaken').v;
  const daily = { g: row('daily', '2026-12-01T15:00:00Z', two, { td: { '2026-12-01': { X: 1, O: 1 }, '2026-12-14': { X: 1 }, '2026-12-15': { X: 1, O: 2 } } }) };
  assert.equal(v(daily), 4, 'a daily game under way since before the range: its turns in the range');
  assert.equal(X.metric(S1(daily), 'started').v, 0);
  assert.deepEqual(X.turnsPerDay(S1(daily)).find(g => g.group === 'friend').values, [0, 1, 3]);
  assert.equal(v(daily, { mode: 'cpu' }), 0);
  assert.equal(v({ g: row('cpu', '2026-12-14T15:00:00Z', [{ s: 'O', h: 'a' }], done) }), 5, 'the player\'s side alone');
  assert.equal(v({ g: row('cpu', '2026-12-14T15:00:00Z', [{ h: 'a' }], done) }), 5 + 0, 'no side on an older row: half of 6 and of 4');
  assert.equal(v({ g: row('local', '2026-12-14T15:00:00Z', [{ h: 'a' }], done) }), 10, 'one phone, two people: both sides, less the turn that ran out');
  assert.equal(v({ g: row('bot', '2026-12-14T15:00:00Z', [{ s: 'X', u: 'a' }, { s: 'O', bot: true }], done) }), 5);
  assert.deepEqual(X.turnsPerDay(S1({ g: row('local', '2026-12-14T04:00:00Z', [{ h: 'a' }], done) })).find(g => g.group === 'friend').values, [6, 4, 0], 'played past midnight');
  assert.equal(v({ g: row('cpu', '2026-12-14T15:00:00Z', [{ s: 'X', h: 'a' }], { q: { r: 'bg', s: 'X', d: 0, n: 7 } }) }), 4, 'put away and never ended: its moves so far, half the computer\'s');
  assert.equal(v({ g: row('cvc', '2026-12-14T15:00:00Z', [{ h: 'a' }], done) }), 0);
});
