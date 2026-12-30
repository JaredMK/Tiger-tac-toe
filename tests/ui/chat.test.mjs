// Typed chat on the page (net/chat.js, ui/turnbar.js): off, the reactions as ever; on, the panel's button with its unread
// count, a message's bubble, our own shown at once and given back when refused.
import test from 'node:test';
import assert from 'node:assert/strict';

const stub = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === 'length' ? 0 : stub()), apply: () => stub(), construct: () => stub(), set: () => true });
for (const k of ['document', 'window', 'sessionStorage', 'navigator', 'location', 'history', 'matchMedia', 'requestAnimationFrame', 'cancelAnimationFrame', 'Element', 'HTMLElement', 'CSS', 'AudioContext', 'Image', 'getComputedStyle', 'ResizeObserver', 'MutationObserver']) {
  try { Object.defineProperty(globalThis, k, { value: stub(), configurable: true, writable: true }); } catch (e) { /* (kept) */ }
}
const store = new Map();
Object.defineProperty(globalThis, 'localStorage', { value: { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) }, configurable: true, writable: true });
(await import('../../src/ui/onboard.js')).obState.done = true;
const C = await import('../../src/net/connect.js');
const R = await import('../../src/net/reactions.js');
const Ch = await import('../../src/net/chat.js');
const Rel = await import('../../src/net/releases.js');
const Room = await import('../../src/net/room.js');
const { renderReactDock } = await import('../../src/ui/turnbar.js');
const { state } = await import('../../src/ui/app.js');

let paths = [];
C.setFb({ db: {}, m: { ref: (db, p) => p, onValue: (p, fn) => { paths.push(p); return () => { paths = paths.filter(x => x !== p); }; }, set: async () => {}, serverTimestamp: () => 1 } });
const enter = (game, bot) => { Object.assign(state, { screen: 'board', winner: null, online: { kind: 'mm', mode: 'friend', modeRead: true, game, me: 'X', joined: true } }); Room.setRoom({ pub: { players: { X: { uid: 'me' }, O: { uid: 'them', name: 'Sam', bot: !!bot } } } }); Ch.chatFollow(); };

test('the panel opens at the top of the board and an iPhone keyboard comes up under it without moving it', async () => {
  const { chatBox } = await import('../../src/ui/chat.js');
  for (const [page, kb, top] of [[667, 290, 92], [844, 380, 140], [932, 400, 150], [640, 270, 92]]) {
    const b = chatBox(page, page, top);
    assert.equal(b.top, top);
    assert.ok(b.height >= 236, `${page}: ${b.height}`);
    if (page * .47 >= kb) assert.deepEqual(chatBox(page, page - kb, top), b);
    assert.ok(((x) => x.top + x.height)(chatBox(page, page - kb, top)) <= page - kb);
  }
  const s = chatBox(340, 340, 92); assert.ok(s.top >= 8 && s.top + s.height <= 332);
});
test('off: emojis only, no chat read', () => {
  Rel.setTextChat(false); enter('g1');
  assert.equal(Ch.chatOn(), false);
  assert.ok(!paths.some(p => String(p).startsWith('chat/')));
  assert.match(renderReactDock(), /aria-label="Send a reaction"/);
});
test('on: a new message is a bubble and an unread count; opening the panel reads it, for good', () => {
  Rel.setTextChat(true); enter('g1');
  assert.ok(paths.includes('chat/g1'));
  Ch.onChat({ a: { s: 'X', m: 'hi', t: 5 }, b: { s: 'O', m: 'yo <b>', t: 6 } });
  assert.deepEqual([R.rx.card.side, R.rx.card.e, R.rx.card.text], ['O', 'yo <b>', true]);
  assert.equal(Ch.chat.unread, 1);
  assert.match(renderReactDock(), /aria-label="Chat, 1 new"[\s\S]*class="rxn"[^>]*>1</);
  Ch.chatOpen(true);
  assert.equal(Ch.chat.unread, 0);
  Ch.chatOpen(false); R.rx.card = null;
  enter('g2'); enter('g1');
  Ch.onChat({ a: { s: 'X', m: 'hi', t: 5 }, b: { s: 'O', m: 'yo <b>', t: 6 } });
  assert.equal(R.rx.card, null, 'read before: not shown again');
  assert.equal(Ch.chat.unread, 0);
});
test('muted: no bubble, no count', () => {
  R.rx.mute = true; R.rx.card = null;
  Ch.onChat({ c: { s: 'O', m: 'again', t: 9 } });
  assert.equal(R.rx.card, null); assert.equal(Ch.chat.unread, 0);
  R.rx.mute = false;
});
test('a long message is cut at a word in the bubble alone', () => {
  const s = Ch.short('the quick brown fox jumps over the lazy dog and then it does it all over again');
  assert.ok(s.endsWith('…') && s.length <= 60 && !/\s…$/.test(s));
  assert.equal(Ch.short('short'), 'short');
});
// The server's stand-in: each request answered by `server` (net/connect.js call goes through the SDK's httpsCallable).
const Out = await import('../../src/net/sendchat.js');
const asked = [];
let server = async () => ({ data: { ok: false, reason: 'word' } });
const online = uid => C.setFb({ uid, db: {}, fns: {}, m: C.fb.m, fnM: { httpsCallable: (f, name) => d => { asked.push({ name, id: d.id, text: d.text, game: d.game }); return server(d); } } });
const kept = () => JSON.parse([...store].find(([k]) => k.endsWith('.chout'))?.[1] || '[]').map(o => o.m);
const texts = () => Ch.chat.out.map(o => o.m);
Out.CHAT_SEND.again.fill(1);

test('one the server refuses stays in the list as not sent, with why, over another match and back, until edited or deleted', async () => {
  online('me'); enter('g1');
  const p = Ch.chatSend('  rude   word ');
  assert.deepEqual([texts(), kept()], [['rude word'], ['rude word']], 'shown and kept at once');
  await p;
  assert.match(Ch.whyNot(Ch.chat.out[0]), /^Not sent\. .*isn't allowed/);
  assert.match(renderReactDock(), /a message was not sent[\s\S]*class="rxn"[^>]*>!</);
  enter('g2'); assert.equal(Ch.chat.out.length, 0);
  enter('g1'); Ch.chatOpen(true); Ch.chatOpen(false);
  assert.deepEqual(texts(), ['rude word']);
  const id = Ch.chat.out[0].id;
  Ch.chat.draft = 'typing'; Ch.chatDrop(id, true);
  assert.equal(Ch.chat.draft, 'typing', 'what is being typed is never written over'); assert.equal(Ch.chat.out.length, 1);
  Ch.chat.draft = ''; Ch.chatDrop(id, true);
  assert.deepEqual([Ch.chat.draft, Ch.chat.out.length, kept().length], ['rude word', 0, 0]);
  Ch.chat.draft = '';
});
test('a lost request or answer is sent again under the same id, in the order typed, from another match too', async () => {
  online('me'); enter('g1'); asked.length = 0;
  let n = 0;
  server = async d => { if (++n < 4) throw Object.assign(new Error('lost'), { code: 'functions/internal' }); return { data: { ok: true, id: d.id, m: d.text } }; };
  const p = Ch.chatSend('one'); Ch.chatSend('two');
  enter('g2');
  await p;
  assert.deepEqual(asked.map(a => a.text), ['one', 'one', 'one', 'one', 'two']);
  assert.equal(new Set(asked.map(a => a.id)).size, 2);
  assert.ok(asked.every(a => a.game === 'g1'));
  assert.deepEqual(kept(), []);
  enter('g1');
  assert.deepEqual(texts(), ['one', 'two'], 'on screen until the list has them');
  Ch.onChat(Object.fromEntries(asked.map((a, i) => [a.id, { s: 'X', m: a.text, t: 20 + i }])));
  assert.equal(Ch.chat.out.length, 0);
  assert.deepEqual(Ch.chat.list.map(x => x.m), ['one', 'two']);
});
test('one the app was closed on is sent at the next opening, by its own account alone', async () => {
  const key = [...store.keys()].find(k => k.endsWith('.chseen')).replace('.chseen', '.chout');
  store.set(key, JSON.stringify([{ id: 'mkept000001', g: 'g9', u: 'me', s: 'X', m: 'still here', at: Date.now() - 1000 }]));
  const fresh = await import('../../src/net/sendchat.js?again');
  asked.length = 0; server = async d => ({ data: { ok: true, id: d.id, m: d.text } });
  online('someone'); fresh.chatKept(); await new Promise(r => setTimeout(r, 5));
  assert.equal(asked.length, 0);
  online('me'); fresh.chatKept(); await new Promise(r => setTimeout(r, 5));
  assert.deepEqual(asked.map(a => [a.id, a.game, a.text]), [['mkept000001', 'g9', 'still here']]);
  assert.equal(store.has(key), false);
});
test('against a bot there is no chat', () => { enter('g3', true); assert.equal(Ch.chatOn(), false); Rel.setTextChat(false); });
