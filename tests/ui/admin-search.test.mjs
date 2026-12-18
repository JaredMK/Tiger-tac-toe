// The admin page's search (src/admin/search.js): what an admin types finds the right thing first.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildIndex, find } from '../../src/admin/search.js';

const idx = buildIndex({
  nav: [['overview', 'Overview'], ['games', 'Games'], ['settings', 'Settings'], ['envs', 'Compare environments']],
  cards: [
    { where: 'settings', page: 'Settings', head: 'Pace', id: 'animCard' },
    { where: 'settings', page: 'Settings', head: 'Premium', id: 'premCard', text: 'Members Give premium by username' },
    { where: 'settings', page: 'Settings', head: 'Members', in: 'Premium', id: undefined },
    { where: 'settings', page: 'Settings', head: 'Leaderboard', id: 'lbCard' },
    { where: 'settings', page: 'Settings', head: 'Leaderboard', id: 'lbCard' },
    { where: 'health', page: 'Health', head: 'Problem reports' },
  ],
  games: [['bowling', 'Bowling'], ['pool', 'Pool']],
  fields: [{ t: 'bowling', k: 'target', label: 'Points to win', group: 'Rules', name: 'Bowling' }],
  people: [['u:abc', 'Sam']],
});

test('premium is found by "pro" and "premium", its card first', () => {
  for (const q of ['pro', 'premium', 'Premium', 'members']) {
    const r = find(idx, q);
    assert.ok(r.length, q);
    assert.equal(r[0].h, '#settings', q);
  }
  assert.deepEqual(find(idx, 'premium')[0].find, { sel: '#premCard' });
  assert.equal(find(idx, 'pro')[0].t, 'Premium');
});

test('a card listed twice is one entry; a heading inside a card says where it is', () => {
  assert.equal(find(idx, 'leaderboard').filter(e => e.t === 'Leaderboard').length, 1);
  const m = find(idx, 'members').find(e => e.t === 'Members');
  assert.equal(m.sub, 'Settings › Premium');
  assert.deepEqual(m.find, { head: 'Members' });
});

test('games, settings and players', () => {
  assert.equal(find(idx, 'bowl')[0].h, '#games/bowling');
  const f = find(idx, 'points to win')[0];
  assert.equal(f.h, '#games/bowling');
  assert.equal(f.find.sel, '[data-tune="bowling"][data-k="target"]');
  assert.equal(find(idx, 'bowling points')[0].t, 'Points to win');
  assert.equal(find(idx, 'sam')[0].h, '#players/u%3Aabc');
  assert.equal(find(idx, 'reports')[0].h, '#health');
});

test('every word must match; an empty query finds nothing; the cap holds', () => {
  assert.deepEqual(find(idx, ''), []);
  assert.deepEqual(find(idx, 'zzqx'), []);
  assert.equal(find(idx, 'bowling zzqx').length, 0);
  assert.ok(find(idx, 'e', 3).length <= 3);
});
