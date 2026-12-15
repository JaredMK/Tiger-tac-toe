// Play Computer's checklist and games released later (core/games.js freshGames).
import test from 'node:test';
import assert from 'node:assert/strict';
import { freshGames, restrictGames } from '../../src/core/games.js';

test('a game the checklist never offered before is turned on', () => {
  const s = { games: { a: true, b: false, c: false }, gseen: ['a', 'b'] };
  freshGames(s, ['a', 'b', 'c']);
  assert.deepEqual(s.games, { a: true, b: false, c: true });   // b was the player's own choice, c is new
  assert.deepEqual(s.gseen.sort(), ['a', 'b', 'c']);
});

test('a game hidden for a while keeps its tick and comes back as it was', () => {
  const s = { games: { a: true, b: false, c: true }, gseen: ['a', 'b', 'c'] };
  freshGames(s, ['a']);                         // a guest sees fewer
  assert.deepEqual(s.games, { a: true, b: false, c: true });
  freshGames(s, ['a', 'b', 'c']);
  assert.deepEqual(s.games, { a: true, b: false, c: true });
});

test('the deal restricts a copy, never the saved checklist', () => {
  const keep = { a: true, b: true };
  const copy = restrictGames(Object.assign({}, keep), ['a']);
  assert.deepEqual(copy, { a: true, b: false });
  assert.deepEqual(keep, { a: true, b: true });
});

test('a setup from before: a few released games left off by the old deal are turned on once', () => {
  const vis = 'abcdefgh'.split('');
  const s = { games: Object.fromEntries(vis.map(t => [t, t !== 'h' && t !== 'g'])) };
  freshGames(s, vis);
  assert.ok(vis.every(t => s.games[t]));
  const mine = { games: Object.fromEntries(vis.map(t => [t, 'abc'.includes(t)])) };   // most off: the player's own choice
  freshGames(mine, vis);
  assert.deepEqual(vis.filter(t => mine.games[t]), ['a', 'b', 'c']);
  assert.ok(Array.isArray(mine.gseen));
});

test('a game released turns on even when the checklist already offered it (an admin saw it in Testing)', () => {
  const now = 1e12, s = { games: { a: true, b: false }, gseen: ['a', 'b'], grel: { a: 5 } };
  freshGames(s, ['a', 'b'], { a: 5 }, now);
  assert.equal(s.games.b, false);                               // not released: the admin's own untick stands
  freshGames(s, ['a', 'b'], { a: 5, b: now - 1000 }, now);
  assert.equal(s.games.b, true);                                // released now: on
  s.games.b = false;
  freshGames(s, ['a', 'b'], { a: 5, b: now - 1000 }, now);
  assert.equal(s.games.b, false);                               // unticked after the release: the player's choice
});

test('a setup from before grel: games released in the last week turn on once, older ones stay as they are', () => {
  const now = 1e12, s = { games: { a: false, b: false }, gseen: ['a', 'b'] };
  freshGames(s, ['a', 'b'], { a: now - 30 * 86400000, b: now - 86400000 }, now);
  assert.deepEqual(s.games, { a: false, b: true });
});
