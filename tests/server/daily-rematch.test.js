'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { fixture, a, b, c } = require('./online-fixture');

function setup() { const f = fixture(); f.time = 1800000000000; return f; }
const rematch = (f, from = a, to = b) => f.call(from, 'dailyRematch', { uid: to });
const send = (f, from = a, to = b) => f.call(from, 'challengeSend', { uid: to, kind: 'daily' });
const games = f => Object.entries(f.get('games') || {});
function active(f, id, from = a, to = b, status = 'playing') {
  f.put('games/' + id + '/pub', { mode: 'daily', status, players: { X: { uid: from }, O: { uid: to } } });
  f.put('daily/' + from + '/' + id, { opp: to, upd: f.time });
}
test('Rematch asks for a new game while one is under way, and their Rematch confirms it', async () => {
  const f = setup();
  active(f, 'existingGame'); f.put('daily/' + b + '/existingGame', { opp: a, upd: f.time });
  const asked = await rematch(f);
  assert.equal(asked.ok, true); assert.equal(asked.game, undefined); assert.ok(asked.id);
  const yes = await rematch(f, b, a);
  assert.ok(yes.game); assert.notEqual(yes.game, 'existingGame');
  assert.equal(f.get('challengesOut/' + a + '/' + asked.id + '/status'), 'accepted');
  assert.equal(Object.keys(f.get('challengesOut/' + b) || {}).length, 0, 'no second request back');
  assert.equal(games(f).length, 2);
});
test('Once the new game is a minute old, Rematch asks for another', async () => {
  const f = setup(); await send(f, b, a);
  const first = await rematch(f);
  f.time += 60000;
  const r = await rematch(f);
  assert.equal(r.game, undefined); assert.ok(r.id); assert.ok(first.game);
});
test('Rematch accepts an incoming Daily challenge and a repeated tap opens that game', async () => {
  const f = setup(), incoming = await send(f, b, a);
  const accepted = await rematch(f);
  assert.equal(accepted.ok, true);
  assert.ok(accepted.game);
  assert.equal(f.get('challengesOut/' + b + '/' + incoming.id + '/status'), 'accepted');
  assert.equal((await rematch(f)).game, accepted.game);
  assert.equal((await rematch(f, b, a)).game, accepted.game);
  assert.equal(games(f).length, 1);
});
test('Repeated rematches create one outgoing challenge and no game until accepted', async () => {
  const f = setup();
  const r = await Promise.all([rematch(f), rematch(f), rematch(f)]);
  assert.equal(new Set(r.map(x => x.id)).size, 1);
  assert.ok(r.every(x => x.ok));
  assert.equal(games(f).length, 0);
  assert.equal(Object.keys(f.get('challenges/' + b)).length, 1);
});
test('Simultaneous opposing rematches produce one game with explicit consent from both taps', async () => {
  const f = setup();
  const results = await Promise.all([rematch(f), rematch(f, b, a)]);
  assert.ok(results.every(r => r.ok));
  assert.equal(games(f).length, 1);
  assert.equal((await rematch(f)).game, games(f)[0][0]);
});
test('Rematch racing ordinary challenge acceptance reuses the accepted game', async () => {
  const f = setup(), pending = await send(f, b, a);
  const results = await Promise.all([rematch(f), f.call(a, 'challengeRespond', { id: pending.id, accept: true })]);
  assert.ok(results.some(r => r.game));
  assert.equal(games(f).length, 1);
  assert.equal((await rematch(f)).game, games(f)[0][0]);
});
test('Ended and unrelated games do not prevent a new rematch invitation', async () => {
  const f = setup();
  active(f, 'endedGame', a, b, 'done');
  active(f, 'otherFriend', a, c);
  const r = await rematch(f);
  assert.equal(r.ok, true);
  assert.ok(r.id);
  assert.equal(r.game, undefined);
});
test('Ordinary challenge creation still waits for acceptance even when both players send', async () => {
  const f = setup();
  const results = await Promise.all([send(f), send(f, b, a)]);
  assert.ok(results.every(r => r.ok));
  assert.equal(games(f).length, 0);
});
test('Blocked players cannot use rematch to open or accept another game', async () => {
  const f = setup(); active(f, 'existingGame');
  f.put('blocks/' + b + '/' + a, { at: f.time });
  assert.equal((await rematch(f)).ok, false);
});
