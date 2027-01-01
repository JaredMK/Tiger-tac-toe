'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const R = require('../../functions/serverRules.js');
const { fixture, a, b, c } = require('./online-fixture.js');
const client = { v: E.CLIENT_VERSION, p: 'web' };

test('Daily Random: simultaneous arrivals make one game. A legacy queue entry can be taken only once', async () => {
  for (const legacy of [false, true]) {
    const f = fixture();
    if (legacy) f.put('dailyQueue/' + c, { at: Date.now() - 1, client });
    const calls = await Promise.all([f.seek(a), f.seek(b)]);
    const paired = calls.filter(r => r.paired);
    assert.equal(paired.length, 1);
    assert.ok(f.conflicts, 'both initially saw the same pair or waiting player');
    const game = paired[0].game;
    assert.deepEqual(Object.keys(f.data.games), [game]);
    assert.equal(Object.keys(f.data.dailyQueue).length, legacy ? 1 : 0);
    if (legacy) assert.ok(f.data.daily[c][game]);
    for (const { uid } of Object.values(f.data.games[game].pub.players)) assert.ok(f.data.daily[uid][game]);
    assert.ok(f.data.dailyDue[game].at);
  }
});

test('Daily Random: cancellation and re-entry during a deal invalidate the original ticket', async () => {
  const f = fixture();
  await f.seek(a);
  f.beforeWrite = () => f.put('dailyQueue/' + a + '/ticket', 'replacement');
  assert.ok((await f.seek(b)).waiting);
  assert.equal(f.data.games, undefined);
  assert.equal(f.data.dailyQueue[a].ticket, 'replacement');
  assert.ok(f.data.dailyQueue[b]);
});

test('Daily Random: two searches a failed deal left waiting are paired by the sweep, both in one game', async () => {
  const f = fixture();
  await f.seek(a);
  f.beforeWrite = () => { throw new Error('database unavailable'); };
  assert.ok((await f.seek(b)).waiting, 'the failure is not the player\'s: still searching');
  assert.deepEqual(Object.keys(f.data.dailyQueue).sort(), [a, b]);
  assert.equal(await f.api.sweepDailyPairs(Date.now()), 1);
  const [game] = Object.keys(f.data.games);
  assert.ok(f.data.daily[a][game] && f.data.daily[b][game]);
  assert.equal(Object.keys(f.data.dailyQueue || {}).length, 0);
  assert.equal(await f.api.sweepDailyPairs(Date.now()), 0);
});

test('Daily Random: a waiting player who cannot be paired never holds up the next', async () => {
  const f = fixture();
  await f.seek(a);
  f.beforeWrite = () => { throw new Error('database unavailable'); };
  await f.seek(b);
  f.beforeWrite = () => { throw new Error('database unavailable'); };   // the first in line fails
  const r = await f.seek(c);
  assert.ok(r.paired, 'on to the second');
  assert.ok(f.data.daily[b][r.game] && f.data.daily[c][r.game]);
});

test('Daily Random: the sweep leaves a blocked pair waiting, and pairs them once it is lifted', async () => {
  const f = fixture();
  f.put('blocks/' + a + '/' + b, { at: 1 });
  await f.seek(a); assert.ok((await f.seek(b)).waiting);
  assert.equal(await f.api.sweepDailyPairs(Date.now()), 0);
  f.put('blocks/' + a + '/' + b, null);
  assert.equal(await f.api.sweepDailyPairs(Date.now()), 1);
});

test('concurrent results sharing a player chain Elo and count both games, including during a visibility change', async () => {
  const f = fixture(), one = await f.pair(a, b), two = await f.pair(a, c);
  f.time = Date.now();
  f.beforeWrite = () => f.hide(a);
  await Promise.all([f.lose(b, one), f.lose(c, two)]);
  const results = [one, two].map(id => {
    const g = f.data.games[id].pub;
    return g.result.rated[g.players.X.uid === a ? 'X' : 'O'];
  }).sort((x, y) => x.n - y.n);
  const first = R.skillUpdate(null, null, 1).X, last = R.skillUpdate(first, null, 1).X;
  assert.deepEqual(results.map(x => [x.before, x.after, x.n]), [[1000, first, 1], [first, last, 2]]);
  assert.equal(f.data.skill[a], last);
  assert.deepEqual(Object.values(f.data.lbTrend[a]), [last], 'same day saves the last serialized rating even when hidden');
  assert.equal(f.data.lbMine[a].w, 2);
  assert.equal(f.data.lbAll[a], undefined);
  assert.equal(f.data.lbWeek[E.lbWeek(f.time)][a], undefined);
  assert.equal(f.data.users[a].friend.wins, 2);
  assert.equal(await f.api.finishGame(one), false);
  assert.equal(f.data.users[a].friend.wins, 2);
});

test('My Stats records each New York day’s closing Elo using the successful attempt’s date', async () => {
  const f = fixture();
  f.time = Date.parse('2026-07-09T03:59:00Z');   // July 8 in New York
  const one = await f.pair(a, b);
  await f.lose(b, one);
  const first = f.data.skill[a];
  assert.deepEqual(f.data.lbTrend[a], { '2026-07-08': first });
  assert.deepEqual(f.data.lbTrend[b], { '2026-07-08': f.data.skill[b] });

  const two = await f.pair(a, c);
  f.beforeWrite = async () => {
    f.time = Date.parse('2026-07-09T04:01:00Z');   // midnight passed after the finish but before the retry
    await f.hide(a);
    assert.deepEqual(f.data.lbTrend[a], { '2026-07-08': first });
  };
  await f.lose(a, two);
  assert.ok(f.conflicts);
  assert.notEqual(f.data.skill[a], first);
  assert.deepEqual(f.data.lbTrend[a], { '2026-07-08': first, '2026-07-09': f.data.skill[a] });
  assert.deepEqual(f.data.lbTrend[c], { '2026-07-09': f.data.skill[c] });
  f.put('admin/config/lb/cap', 1);
  const overCap = await f.pair(a, b);
  await f.lose(b, overCap);
  assert.ok(f.data.games[overCap].pub.result.unrated);
  assert.deepEqual(f.data.lbTrend[b], { '2026-07-08': f.data.skill[b] }, 'a capped game creates no daily point');
});

test('a weekly cap counts one of two concurrent results and an interrupted write consumes no slot', async () => {
  const f = fixture(), one = await f.pair(a, b), two = await f.pair(a, b);
  f.put('admin/config/lb/cap', 1);
  await Promise.all([f.lose(b, one), f.lose(b, two)]);
  const results = [one, two].map(id => f.data.games[id].pub.result);
  assert.equal(results.filter(r => r.rated).length, 1);
  assert.equal(results.filter(r => r.unrated).length, 1);
  assert.equal(f.data.lbPair[E.lbWeek(Date.now())][E.lbPairKey(a, b)], 1);
  assert.equal(f.data.lbMine[a].n, 1);
  assert.equal(f.data.users[a].friend.wins, 2);

  const next = await f.pair(a, c);
  f.beforeWrite = () => f.put('games/' + next + '/pub/recorded', { claim: 'replacement', at: 1 });
  await f.lose(c, next);
  assert.equal(f.data.lbPair[E.lbWeek(Date.now())][E.lbPairKey(a, c)], undefined, 'stale finisher cannot commit');
  assert.equal(f.data.lbTrend[c], undefined, 'an interrupted write leaves no rating history');
  assert.equal(await f.api.finishGame(next), true);
  assert.equal(f.data.lbPair[E.lbWeek(Date.now())][E.lbPairKey(a, c)], 1);
  assert.equal(f.data.lbMine[a].n, 2);
});

test('disconnect sweep indexes legacy presence, excludes daily games and stale drops, and never fetches current pairs', async () => {
  const f = fixture(), id = await f.pair(a, b), t = Date.now(), old = { online: false, at: t - 130000 };
  f.put('gpresence/' + id, { X: old });
  assert.equal(await f.api.sweepDrops(t), 0);
  assert.equal(f.data.gpresence[id].dropAt, 0);
  f.data.games[id].pub.mode = 'friend';
  f.put('gpresence/' + id, { X: { online: true, at: t }, dropAt: t - 1000 });
  assert.equal(await f.api.sweepDrops(t), 0);
  assert.equal(f.data.gpresence[id].dropAt, 0);
  f.put('gpresence/' + id, { X: old });
  assert.equal(await f.api.sweepDrops(t), 1);
  assert.equal(f.data.gpresence[id].dropAt, 0);
  assert.equal(f.data.games[id].pub.result.winner, 'O');
  const up = {};
  await f.api.pruneRetained(t, up);
});
