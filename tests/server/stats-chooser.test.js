'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { fixture, a, b } = require('./online-fixture');

const rows = f => Object.values(f.get('mfacts') || {}).flatMap(Object.values);
function chooser(f, game, uid) {
  const row = rows(f).find(r => r.who?.some(w => w.u === uid));
  assert.ok(row, 'a match fact was recorded');
  const by = JSON.parse(row.su).by;
  assert.equal(f.get(`games/${game}/pub/players/${by}/uid`), uid, 'the recorded chooser is the host/challenger, regardless of their drawn side');
}
test('Daily setup exclusions belong to the challenger, not the accepting player', async () => {
  const f = fixture();
  const sent = await f.call(a, 'challengeSend', { uid: b, kind: 'daily' });
  const accepted = await f.call(b, 'challengeRespond', { id: sent.id, accept: true });
  assert.equal(accepted.ok, true);
  chooser(f, accepted.game, a);
});
test('Daily code exclusions belong to the host, not the joining player', async () => {
  const f = fixture();
  const opened = await f.call(b, 'openRoom', { kind: 'daily' });
  const joined = await f.call(a, 'joinRoom', { code: opened.code });
  assert.equal(joined.ok, true);
  chooser(f, joined.game, b);
});
test('Live room setup exclusions belong to the host after sides are drawn', async () => {
  const before = process.env.FUNCTIONS_EMULATOR;
  process.env.FUNCTIONS_EMULATOR = 'true';
  try {
    const f = fixture();
    const opened = await f.call(b, 'openRoom', { kind: 'live' });
    assert.equal(opened.kind, 'live');
    await f.call(a, 'joinRoom', { code: opened.code });
    assert.equal((await f.call(b, 'startRoom', { code: opened.code })).ok, true);
    chooser(f, f.get(`rooms/${opened.code}/game`), b);
  } finally {
    if (before === undefined) delete process.env.FUNCTIONS_EMULATOR;
    else process.env.FUNCTIONS_EMULATOR = before;
  }
});
test('Automatic Daily matching has no exclusion chooser', async () => {
  const f = fixture();
  await f.pair(a, b);
  assert.equal(JSON.parse(rows(f)[0].su).by, 'none');
});
test('Local reports from an older client identify the one choosing device', async () => {
  const f = fixture();
  const result = await f.call(a, 'track', { ev: 'start', mode: 'cpu', id: 'statstestlocal', dev: 'statstestdevice', side: 'X', setup: { av: ['ttt', 'c4'], ex: ['c4'] } });
  assert.equal(result.ok, true);
  assert.equal(JSON.parse(rows(f)[0].su).by, 'local');
});
