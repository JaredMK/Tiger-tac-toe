import test from 'node:test';
import assert from 'node:assert/strict';
import { lineupTimeline } from '../../src/core/lineup-timeline.js';
import { voteTimes } from '../../src/core/votes.js';

const dec = day => Date.UTC(2026, 11, day, 17);
const weekAt = week => voteTimes(week).open;

test('shows the current release stamp and keeps missing historic dates open', () => {
  const rows = lineupTimeline({
    types: ['pong', 'ttt', 'moles', 'gems', 'clash'], now: dec(19),
    releases: { pong: true, gems: false, clash: true, soon: { moles: '2026-12-10' }, retire: { all: { pong: '2026-12-11' } } },
    releaseAt: { pong: dec(3), gems: dec(1) },
    scheduleLog: {
      retriedRelease: { t: 'pong', what: 'released', at: dec(11) },
      ios: { t: 'pong', what: 'retired on ios', at: dec(13) },
      web: { t: 'pong', what: 'retired on web', at: dec(14) },
      platform: { t: 'pong', p: 'ios', what: 'retired', at: dec(15) },
      retired: { t: 'gems', p: 'all', what: 'retired', date: '2026-12-02', at: dec(4) },
    },
  });
  assert.deepEqual(rows.map(row => row.type), ['pong', 'ttt', 'moles', 'gems']);
  const [active, original, testing, removed] = rows;
  assert.equal(active.live, true);
  assert.equal(active.enteredAt, dec(3));
  assert.deepEqual(active.periods, [{ start: dec(3), end: null, current: true }]);
  assert.equal(original.live, true);
  assert.deepEqual(original.periods, [{ start: null, end: null, current: true }]);
  assert.equal(testing.live, false);
  assert.deepEqual(testing.periods, []);
  assert.equal(removed.enteredAt, null);
  assert.equal(removed.removedAt, dec(4));
  assert.deepEqual(removed.periods, [{ start: null, end: dec(4), current: false }]);
});

test('reconstructs repeated stints and reconciles the latest records with the published switch', () => {
  const [active, removed, undated] = lineupTimeline({
    types: ['pong', 'gems', 'moles'], now: dec(19),
    releases: { pong: true, gems: false, moles: false },
    releaseAt: { pong: dec(16) + 500 },
    releaseLog: {
      pong: { latest: { at: dec(16), on: true }, earlier: { at: dec(6), on: false } },
      gems: { manual: { at: dec(18), on: false }, reentry: { at: dec(11), on: true } },
      moles: { reentry: { at: dec(17), on: true }, future: { at: dec(25), on: false } },
    },
    scheduleLog: {
      publish: { t: 'pong', what: 'released', at: dec(2) },
      scheduleBeforeExact: { type: 'pong', what: 'left', at: dec(6) - 500 },
      vote: { type: 'gems', what: 'left', at: dec(5) },
      missingExit: { type: 'moles', what: 'left', at: dec(5) },
    },
  });
  assert.equal(active.enteredAt, dec(16));
  assert.deepEqual(active.periods, [
    { start: dec(2), end: dec(6), current: false },
    { start: dec(16), end: null, current: true },
  ]);
  assert.equal(removed.removedAt, dec(18));
  assert.deepEqual(removed.periods, [
    { start: null, end: dec(5), current: false },
    { start: dec(11), end: dec(18), current: false },
  ]);
  assert.equal(undated.removedAt, null);
  assert.deepEqual(undated.periods.at(-1), { start: dec(17), end: null, current: false });
});

test('does not show a live period when the same sweep releases and retires a game', () => {
  const [row] = lineupTimeline({
    types: ['pong'], now: dec(19), releases: { pong: false },
    scheduleLog: {
      retire: { t: 'pong', what: 'retired', at: dec(4) },
      release: { t: 'pong', what: 'released', at: dec(4) },
    },
  });
  assert.deepEqual(row.periods, [{ start: null, end: dec(4), current: false }]);
});

test('tracks winners and losing candidates in both ballots, including edited ballots and exact final pairs', () => {
  const rows = lineupTimeline({
    types: ['gems', 'pong', 'moles', 'toss', 'ttt', 'c4', 'walls'], now: dec(19),
    plans: {
      '2026-W50': { add: { a: 'gems', b: 'walls' }, leave: { a: 'toss', b: 'ttt' } },
      '2026-W51': { leave: { a: 'gems', b: 'pong' } },
      '2026-W52': { add: { a: 'c4', b: 'gems' } },
      '2026-W90': { add: { a: 'ttt', b: 'pong' } },
    },
    done: {
      '2026-W50': { add: { a: 'gems', b: 'moles', win: 'gems' }, leave: { a: 2, b: 1, win: 'toss' } },
      '2026-W49': { add: { a: 1, b: 0, win: 'toss' } },
    },
    ballotHistory: {
      '2026-W51': { add: { ttt: true, c4: true, walls: false }, leave: { gems: true } },
    },
  });
  const [gems, pong, moles, toss, ttt, c4, walls] = rows;
  assert.deepEqual(gems.ballots, [
    { week: '2026-W50', kind: 'add', at: weekAt('2026-W50'), eligibleAt: weekAt('2026-W53') },
    { week: '2026-W51', kind: 'leave', at: weekAt('2026-W51'), eligibleAt: weekAt('2027-W01') },
  ]);
  assert.equal(gems.nextBallotAt, weekAt('2027-W01'));
  assert.deepEqual(pong.ballots.map(b => b.kind), ['leave']);
  assert.deepEqual(moles.ballots.map(b => b.kind), ['add']);
  assert.deepEqual(toss.ballots.map(b => b.week), ['2026-W49', '2026-W50']);
  assert.deepEqual(ttt.ballots.map(b => b.kind), ['leave', 'add']);
  assert.deepEqual(c4.plannedBallots, [{ week: '2026-W52', kind: 'add', at: weekAt('2026-W52') }]);
  assert.equal(c4.nextBallotAt, weekAt('2027-W01'));
  assert.deepEqual(walls.ballots, []);
  assert.equal(walls.nextBallotAt, null);
});

test('the three-week ballot interval follows New York Mondays through daylight saving time', () => {
  const plans = { '2026-W09': { add: { a: 'pong', b: 'gems' } } };
  const now = weekAt('2026-W09');
  const [before] = lineupTimeline({ types: ['pong'], plans, now: now - 1 });
  const [after] = lineupTimeline({ types: ['pong'], plans, now });
  assert.equal(before.ballots.length, 0);
  assert.equal(before.nextBallotAt, null);
  assert.equal(after.plannedBallots.length, 0);
  assert.equal(new Date(after.nextBallotAt).toISOString(), '2026-03-16T04:00:00.000Z');
  assert.equal((after.nextBallotAt - now) / 3600000, 21 * 24 - 1);
});
