import test from 'node:test';
import assert from 'node:assert/strict';
import { ballotHistoryPage, filterLineupHistory, lineupHistoryPage } from '../../src/admin/lineup-history.js';

const date = s => Date.parse(s + 'T17:00:00Z');
const names = { pool: 'Pool', slam: 'Slam <test>', bump: 'Bump', scales: 'Scales', bells: 'Bells' };
const sources = {
  releases: { pool: true, slam: false, bump: false, scales: false, bells: true },
  releaseLog: {
    pool: { first: { at: date('2026-11-05'), on: true }, out: { at: date('2026-11-18'), on: false }, again: { at: date('2026-12-04'), on: true } },
    slam: { out: { at: date('2026-11-20'), on: false } },
    scales: { entered: { at: date('2026-11-16'), on: true } },
  },
  plans: {
    '2026-W45': { add: { a: 'pool', b: 'slam' } },
    '2026-W50': { leave: { a: 'pool', b: 'bells' } },
    '2026-W52': { add: { a: 'slam', b: 'bump' } },
  },
};
const fixture = () => lineupHistoryPage(sources, names, date('2026-12-14'));
const row = (html, type) => html.split(`href="#games/${type}"`)[1].split('class="lhgame"')[0];

test('shows lineup dates, ballot types and weeks, and the three-week return date', () => {
  const html = fixture(), pool = row(html, 'pool');
  assert.match(html, /Currently live.*Previously live.*Outside the lineup/s);
  assert.match(pool, /Live since <time[^>]+>Dec 4, 2026/);
  assert.match(pool, /Latest ballot · Week of <time[^>]+>Dec 7, 2026<\/time> · Leaving/);
  assert.match(pool, /Earliest return · Week of <time[^>]+>Dec 28, 2026/);
  assert.match(pool, /Earlier ballots.*Week of <time[^>]+>Nov 2, 2026<\/time> · Coming in/s);
  assert.match(pool, /Recorded lineup periods.*Nov 5, 2026<\/time>–<time[^>]+>Nov 18, 2026/s);
  assert.equal(pool.match(/class="lhbar"/g).length, 2);
});

test('makes gaps in the records clear and keeps future plans separate from ballot history', () => {
  const html = fixture(), slam = row(html, 'slam'), scales = row(html, 'scales'), bells = row(html, 'bells'), bump = row(html, 'bump');
  assert.match(slam, /Slam &lt;test&gt;/);
  assert.match(slam, /Removed <time[^>]+>Nov 20, 2026/);
  assert.match(slam, /Start date unknown · removed/);
  assert.match(scales, /Nov 16, 2026<\/time> · removal date unknown/);
  assert.match(bells, /Live · start date unknown/);
  assert.match(bump, /No ballot recorded/);
  assert.match(bump, /Saved future ballots.*Dec 21, 2026<\/time> · Coming in/s);
  assert.doesNotMatch(bump, /Earliest return/);
  for (const game of [slam, scales, bells]) {
    assert.match(game, /class="lhend"/);
    assert.doesNotMatch(game, /class="lhbar"/);
  }
  assert.match(lineupHistoryPage({ ...sources, scheduleLog: undefined }, names, date('2026-12-14')), /Some history could not be loaded/);
});

test('name filtering hides unmatched rows and empty groups, and restores them on clear', () => {
  const game = name => ({ dataset: { lhName: name } });
  const group = (...games) => ({ querySelectorAll: () => games });
  const pool = game('Pool'), bells = game('Bells'), bump = game('Bump');
  const live = group(pool, bells), out = group(bump), empty = {};
  const app = { querySelectorAll: () => [live, out], querySelector: () => empty };
  filterLineupHistory(app, ' PooL ');
  assert.deepEqual([live.hidden, out.hidden, pool.hidden, bells.hidden, empty.hidden], [false, true, false, true, true]);
  filterLineupHistory(app, 'none');
  assert.deepEqual([live.hidden, out.hidden, empty.hidden], [true, true, false]);
  filterLineupHistory(app, '');
  assert.deepEqual([live.hidden, out.hidden, bells.hidden, bump.hidden, empty.hidden], [false, false, false, false, true]);
});

test('ballot history lists both final matchups, their outcomes and dates, with edits labeled separately', () => {
  const html = ballotHistoryPage({
    plans: {
      '2026-W48': { add: { a: 'scales', b: 'slam' } },
      '2026-W50': { add: { a: 'scales', b: 'slam' }, leave: { a: 'pool', b: 'bells' } },
    },
    done: {
      '2026-W50': {
        at: Date.parse('2026-12-14T02:00:00Z'), live: date('2026-12-14'),
        add: { a: 'bump', b: 'slam', win: 'bump', tie: true },
        leave: { a: 4, b: 1, win: 'pool', tie: false },
      },
    },
    ballotHistory: { '2026-W50': { add: { scales: true, bump: true, slam: true } } },
    voteSchedule: null,
  }, names, date('2026-12-14'));
  assert.ok(html.indexOf('Dec 7, 2026') < html.indexOf('Nov 23, 2026'));
  assert.match(html, /Result recorded <time[^>]+>Dec 13, 2026<\/time> · Went live <time[^>]+>Dec 14, 2026/);
  assert.match(html, /Coming in<\/h4>.*>Bump<\/a>.*vs.*>Slam &lt;test&gt;<\/a>.*Picked to enter · .*Bump<\/a><\/b> · tie settled by coin toss/s);
  assert.match(html, /Earlier recorded candidates · <a[^>]+>Scales<\/a>/);
  assert.match(html, /Leaving<\/h4>.*>Pool<\/a>.*vs.*>Bells<\/a>.*Picked to leave · .*Pool<\/a>/s);
  assert.match(html, /No result recorded/);
});

test('ballot history distinguishes open, planned, missing, and archived votes', () => {
  const html = ballotHistoryPage({
    plans: { '2026-W51': { add: { a: 'bump', b: 'scales' } }, '2026-W52': { leave: { a: 'pool', b: 'bells' } } },
    done: null,
    voteSchedule: { close: { d: 5, h: 12 } },
    ballotHistory: { '2026-W48': { leave: { pool: true, scales: true } } },
    voteLog: {
      closed: { wk: '2026-W49', what: 'closed', at: date('2026-12-06'), add: { win: 'bump', a: 2, b: 1 }, leave: { win: 'bells', a: 'pool', b: 'bells' } },
      live: { wk: '2026-W49', what: 'live', at: date('2026-12-07') },
    },
  }, names, date('2026-12-15'));
  assert.match(html, /Voting open · closes <time[^>]+>Dec 18, 2026/);
  assert.match(html, /Went live <time[^>]+>Dec 7, 2026/);
  assert.match(html, /other candidate unavailable/);
  assert.match(html, /Picked to enter · <a[^>]+>Bump<\/a>/);
  assert.match(html, /Picked to leave · <a[^>]+>Bells<\/a>/);
  assert.match(html, /Final matchup unavailable.*No result recorded.*Recorded appearances/s);
  assert.match(html, /Saved future ballots.*Dec 21, 2026.*Planned/s);
  assert.doesNotMatch(html.split('Saved future ballots')[1], /Picked to|Went live/);
  assert.match(ballotHistoryPage({ done: undefined }, names, date('2026-12-15')), /Some ballot records could not be loaded/);
});
