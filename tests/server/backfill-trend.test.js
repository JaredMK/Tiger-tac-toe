'use strict';
// The Rating history back-fill (scripts/backfill-trend.js): each player's closing rating a New York day, from the game history.
const test = require('node:test');
const assert = require('node:assert');
const { gamesOf, replay } = require('../../scripts/backfill-leaderboard.js');
const { trendOf } = require('../../scripts/backfill-trend.js');

const at = s => Date.parse(s);
const g = (opp, result, date) => ({ mode: 'daily', side: 'X', result, date: at(date), opponent: { uid: opp } });
const history = { a: { g1: g('b', 'win', '2026-12-10T15:00:00Z'), g2: g('b', 'win', '2026-12-11T03:00:00Z'), g3: g('b', 'loss', '2026-12-12T15:00:00Z'), g4: g('b', 'win', '2026-12-23T15:00:00Z') } };

test('earlier days are filled in, recorded days are left alone', async () => {
  const L = await import('../../src/core/leaderboard.js');
  const { steps, skill, mine } = replay(gamesOf(history, new Set(['a', 'b']), new Set()), L, at('2026-12-23T20:00:00Z'), 0);
  assert.equal(steps.length, 8);
  const elo = steps.filter(s => s.uid === 'a').map(s => s.elo);
  const out = trendOf(steps, skill, mine, { a: { '2026-12-23': skill.a } });
  assert.deepEqual(out.a, { '2026-12-10': elo[1], '2026-12-12': elo[2] }, 'the last rating of each New York day, before the first recorded one');
  assert.deepEqual(Object.keys(out.b), ['2026-12-10', '2026-12-12', '2026-12-23'], 'nothing recorded yet: every day played');
});

test('a line that misses the real rating is moved to join it, and a game after the read is left out', async () => {
  const L = await import('../../src/core/leaderboard.js');
  const { steps, skill } = replay(gamesOf(history, new Set(['a', 'b']), new Set()), L, at('2026-12-23T20:00:00Z'), 0);
  const elo = steps.filter(s => s.uid === 'a').map(s => s.elo);
  const out = trendOf(steps, { a: elo[2] + 7 }, { a: { at: at('2026-12-12T15:00:00Z') } }, {});
  assert.deepEqual(out, { a: { '2026-12-10': elo[1] + 7, '2026-12-12': elo[2] + 7 } }, 'no rating kept: no line');
  assert.ok(Number.isFinite(skill.a));
});
