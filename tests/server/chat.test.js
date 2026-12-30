// The match chat's rules (functions/chatRules.js): what a message may be, how many are kept, what goes with a report.
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../../functions/chatRules.js');
const S = require('../../functions/socialRules.js');

test('a message is one tidy line of at most 140 characters', () => {
  assert.equal(C.cleanText('  nice\n\nmove \u202e!  '), 'nice move !');
  assert.equal(C.cleanText('   '), null);
  assert.equal(C.cleanText(7), null);
  assert.equal([...C.cleanText('é'.repeat(300))].length, C.TEXT_MAX);
  assert.equal(C.cleanText('👩🏽‍🚀 gg'), '👩🏽‍🚀 gg', 'an emoji keeps its joiners');
});
test('ordinary talk passes; swearing, links and phone numbers are refused', () => {
  for (const s of ['Good game!', 'I got 3.5 of them', 'pass it', 'ha ha ha', "you're up 2-1", 'a b c', 'see you at 5:30', 'Hello there', 'ok. so what now', 'I scored 1200000']) assert.equal(C.problem(s), null, s);
  for (const s of ['fuck you', 'f u c k', 'you sh1t']) assert.equal(C.problem(s), 'word', s);
  for (const s of ['http://x.y', 'go to evil.com', 'me@mail.com', 'call 555-123-4567', '+44 7700 900123']) assert.equal(C.problem(s), 'link', s);
  assert.equal(C.problem(null), 'empty');
});
test('the newest 50 are kept', () => {
  let all = null;
  for (let i = 0; i < 60; i++) all = C.withMessage(all, 'k' + i, { s: 'X', m: 'm' + i, t: i });
  assert.equal(Object.keys(all).length, C.KEEP);
  assert.ok(!all.k9 && all.k10 && all.k59);
});
test('a message sent again under its own id is written once', () => {
  const all = C.withMessage(null, 'k1', { s: 'X', m: 'hi', t: 1 });
  assert.deepEqual(C.withMessage(all, 'k1', { s: 'X', m: 'hi', t: 9 }), { k1: { s: 'X', m: 'hi', t: 1 } });
});
test('a report made in the match carries its last ten, each by whom', () => {
  let all = null;
  for (let i = 0; i < 12; i++) all = C.withMessage(all, 'k' + i, { s: i % 2 ? 'O' : 'X', m: 'm' + i, t: i });
  const r = C.forReport(all, 'X');
  assert.equal(r.length, 10);
  assert.deepEqual(r[9], { by: 'them', m: 'm11', t: 11 });
  assert.equal(r[8].by, 'me');
  const rep = S.checkPlayerReport({ uid: 'b'.repeat(20), why: 'harassment', where: 'chat', game: 'g'.repeat(12) }, 'a'.repeat(20));
  assert.equal(rep.where, 'chat');
  assert.equal(rep.game, 'g'.repeat(12));
});
