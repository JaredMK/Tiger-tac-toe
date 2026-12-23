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
test('our own shows at once; one that cannot be sent comes back to the box with the reason', async () => {
  const p = Ch.chatSend('  good   move ');
  assert.deepEqual(Ch.chat.out.map(o => o.m), ['good move']);
  await p;
  assert.equal(Ch.chat.out.length, 0);
  assert.equal(Ch.chat.draft, 'good move');
  assert.ok(Ch.chat.note);
});
test('against a bot there is no chat', () => { enter('g3', true); assert.equal(Ch.chatOn(), false); Rel.setTextChat(false); });
