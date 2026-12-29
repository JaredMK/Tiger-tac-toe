'use strict';
// Thumbs on the mini-games: the real callable on the in-memory database (functions/index.js rateGame), and the count.
const test = require('node:test');
const assert = require('node:assert/strict');
const { fixture, a, b } = require('./online-fixture.js');
const E = require('../engine.js');

test('a rating is one a player a game: details kept, changed, taken back', async () => {
  const f = fixture(), go = (uid, d) => f.call(uid, 'rateGame', d);
  assert.equal((await go(a, { type: 'c4', v: -1 })).ok, true);
  assert.equal(f.get(`gameRates/${a}/c4`).v, -1);
  await go(a, { type: 'c4', v: -1, why: ['long', 'luck', 'nonsense'], note: '  too   slow ' + 'x'.repeat(300) });
  let r = f.get(`gameRates/${a}/c4`);
  assert.equal(r.why, 'luck,long'); assert.equal(r.note.length, 140); assert.match(r.note, /^too slow x/);
  await go(a, { type: 'c4', v: -1 });
  assert.equal(f.get(`gameRates/${a}/c4`).why, 'luck,long', 'the same thumb again keeps its details');
  await go(a, { type: 'c4', v: 1 });
  r = f.get(`gameRates/${a}/c4`);
  assert.deepEqual([r.v, r.why, r.note], [1, undefined, undefined], 'a thumbs up has none');
  await go(b, { type: 'c4', v: 1 });
  await go(a, { type: 'c4', v: 0 });
  assert.equal(f.get(`gameRates/${a}/c4`), null);
  assert.equal(f.get(`gameRates/${b}/c4`).v, 1);
  await assert.rejects(() => go(a, { type: 'nope', v: 1 }));
  await assert.rejects(() => go(a, { type: 'c4', v: 5 }));
});

test('the count: the owner left out, a guest who made an account counted once', () => {
  const t = E.rateTally({
    u1: { c4: { v: -1, at: 5, h: 'd1', why: 'luck', note: 'meh' } }, g1: { c4: { v: 1, at: 1, h: 'd1', g: true }, war: { v: 1, at: 1, h: 'd1', g: true } },
    g2: { c4: { v: -1, at: 9, h: 'd2', g: true, why: 'luck,long' } }, me: { c4: { v: 1, at: 2, own: true } }, bad: { c4: { v: 'x' } },
  });
  assert.deepEqual([t.c4.up, t.c4.down, t.c4.why], [0, 2, { luck: 2, long: 1 }]);
  assert.deepEqual(t.c4.by.map(n => n.uid), ['g2', 'u1'], 'who, newest first');
  assert.deepEqual(t.war.by.map(n => [n.uid, n.v, n.g, n.h]), [['g1', 1, true, 'd1']], 'a plain thumb has its player too');
  assert.equal(t.war.up, 1);
});
