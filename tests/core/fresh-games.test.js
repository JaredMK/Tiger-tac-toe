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
