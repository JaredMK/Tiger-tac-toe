// Weekly votes' rules (src/core/votes.js) and the admin planner's checks (src/admin/votes.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { voteTimes, votePhase, weekAdd, weekMonday, weekOk, voteWinner, votePlan, voteSched, voteWeeks, dayHour, nyAt } from '../../src/core/votes.js';
import { planWeeks, planProblem } from '../../src/admin/votes.js';

const iso = t => new Date(t).toISOString();

test('a week runs Monday 00:00 to Sunday 12 PM, live Monday 12 PM (New York)', () => {
  const v = voteTimes('2026-W51');
  assert.equal(iso(v.open), '2026-12-14T05:00:00.000Z');
  assert.equal(iso(v.close), '2026-12-20T17:00:00.000Z');
  assert.equal(iso(v.live), '2026-12-21T17:00:00.000Z');
});

test('summer time is New York time too', () => {
  const v = voteTimes('2026-W27');
  assert.equal(weekMonday('2026-W27').d, 29);
  assert.equal(new Date(v.close).getUTCHours(), 16);
});

test('the admin schedule moves both moments; live is always after the close', () => {
  const v = voteTimes('2026-W51', { close: { d: 6, h: 20 }, live: { d: 6, h: 9 } });
  assert.equal(iso(v.close), '2026-12-20T01:00:00.000Z'); // Saturday 8 PM
  assert.ok(v.live > v.close);
  assert.equal(new Date(v.live).getUTCDay(), 6); // the next Saturday 9 AM
  assert.deepEqual(voteSched({ close: { d: 9, h: 1 } }).close, { d: 0, h: 12 });
});

test('phases', () => {
  const v = voteTimes('2026-W51');
  assert.equal(votePhase('2026-W51', null, v.open - 1), 'soon');
  assert.equal(votePhase('2026-W51', null, v.open), 'open');
  assert.equal(votePhase('2026-W51', null, v.close), 'closed');
  assert.equal(votePhase('2026-W51', null, v.live), 'live');
});

test('weeks count across a year', () => {
  assert.equal(weekAdd('2026-W52', 1), '2026-W53');
  assert.equal(weekAdd('2026-W53', 1), '2027-W01');
  assert.equal(weekAdd('2027-W01', -1), '2026-W53');
  assert.ok(weekOk('2026-W53') && !weekOk('2027-W53') && !weekOk('nope'));
  assert.deepEqual(voteWeeks(nyAt(2026, 12, 17, 9)), ['2026-W50', '2026-W51']);
});

test('the winner: more votes, else the coin', () => {
  const p = { a: 'ttt', b: 'c4' };
  assert.deepEqual(voteWinner(p, { ttt: 1, c4: 3 }), { win: 'c4', tie: false, a: 1, b: 3 });
  assert.equal(voteWinner(p, {}, () => 0.2).win, 'ttt');
  assert.equal(voteWinner(p, { ttt: 2, c4: 2 }, () => 0.7).win, 'c4');
  assert.equal(voteWinner(p, { ttt: 2, c4: 2 }, () => 0.7).tie, true);
});

test('plans hold to their shape', () => {
  assert.equal(votePlan({ add: { a: 'x', b: 'x' } }), null);
  assert.deepEqual(votePlan({ leave: { a: 'x', b: 'y' } }), { add: null, leave: { a: 'x', b: 'y' } });
  assert.equal(dayHour({ d: 0, h: 12 }), 'Sunday 12 PM');
  assert.equal(dayHour({ d: 1, h: 0 }), 'Monday 12 AM');
});

test('the planner: weeks and its checks', () => {
  const w = planWeeks(nyAt(2026, 12, 17, 9));
  assert.equal(w.length, 8);
  assert.equal(w[0], '2026-W50');
  assert.equal(w[1], '2026-W51');
  const rel = t => t === 'ttt' || t === 'c4';
  assert.equal(planProblem({ add: ['pig', 'war'] }, rel), null);
  assert.ok(planProblem({ add: ['pig', ''] }, rel));
  assert.ok(planProblem({ add: ['pig', 'pig'] }, rel));
  assert.ok(planProblem({ add: ['ttt', 'pig'] }, rel));
  assert.ok(planProblem({ leave: ['pig', 'ttt'] }, rel));
  assert.equal(planProblem({ leave: ['c4', 'ttt'] }, rel), null);
  assert.ok(planProblem({}, rel));
});
