import test from 'node:test';
import assert from 'node:assert/strict';
import { filterLineupHistory, lineupHistoryPage } from '../../src/admin/lineup-history.js';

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
