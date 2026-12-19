// Reactions in daily games (December 2026): the dock shows in a daily game as in a live one, and the other player's
// reaction sent while this phone was away shows once as the game opens (not twice, not when old; in live games too); a reaction shows about 5 s, straight out of the sender's character.
import test from 'node:test';
import assert from 'node:assert/strict';

const stub = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === 'length' ? 0 : stub()), apply: () => stub(), construct: () => stub(), set: () => true });
for (const k of ['document', 'window', 'sessionStorage', 'navigator', 'location', 'history', 'matchMedia', 'requestAnimationFrame', 'cancelAnimationFrame', 'Element', 'HTMLElement', 'CSS', 'AudioContext', 'Image', 'getComputedStyle']) {
  try { Object.defineProperty(globalThis, k, { value: stub(), configurable: true, writable: true }); } catch (e) { /* (kept) */ }
}
const store = new Map();
Object.defineProperty(globalThis, 'localStorage', { value: { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) }, configurable: true, writable: true });
(await import('../../src/ui/onboard.js')).obState.done = true;
const C = await import('../../src/net/connect.js');
const R = await import('../../src/net/reactions.js');
const { CHAT_EMOJIS, customChatEmoji, chatEmoji, enabledChatEmojiIds } = await import('../../src/core/chat-emojis.js');
const { renderReactDock } = await import('../../src/ui/turnbar.js');
const { state } = await import('../../src/ui/app.js');

let feed = null, config = null;
const sent = [];
C.setFb({ db: {}, m: {
  ref: (db, p) => p,
  onValue(p, fn) {
    const read = v => fn({ val: () => v });
    if (p === 'config/chatEmojis') { config = read; return () => { config = null; }; }
    feed = read; return () => { feed = null; };
  },
  set: async (path, value) => { sent.push({ path, value }); },
  serverTimestamp: () => 1,
} });
const enter = (game, mode) => { Object.assign(state, { screen: 'board', online: { kind: 'mm', game, me: 'X', joined: true } }); R.listenReacts(game); return () => { state.online.mode = mode; state.online.modeRead = true; R.reactsKnown(); }; };

test('the dock shows in a daily game', () => {
  Object.assign(state, { screen: 'board', online: { kind: 'mm', mode: 'daily', game: 'g0', me: 'X', joined: true } });
  assert.equal(R.reactOn(), true);
  assert.match(renderReactDock(), /data-act="react-open"/);
});

test('daily: a reaction from while away shows once as the game opens, after the mode is known', () => {
  const t = Date.now() - 3600000, known = enter('g1', 'daily');
  feed({ O: { e: 2, t } });
  assert.equal(R.rx.card, null, 'held until the match says it is daily');
  known();
  assert.equal(R.rx.card && R.rx.card.side, 'O'); assert.equal(R.rx.card.e, CHAT_EMOJIS[2][0]);
  R.stopReacts();
  enter('g1', 'daily')();
  feed({ O: { e: 2, t } });
  assert.equal(R.rx.card, null, 'never twice on this device');
  R.stopReacts();
});

test('an old one is not shown; a live game shows an unseen one on opening, once', () => {
  enter('g2', 'daily')();
  feed({ O: { e: 1, t: Date.now() - 5 * 86400000 } });
  assert.equal(R.rx.card, null);
  R.stopReacts();
  const t = Date.now() - 1000;
  enter('g3', 'friend')();
  feed({ O: { e: 1, t } });
  assert.equal(R.rx.card && R.rx.card.e, CHAT_EMOJIS[1][0], 'shown as the game opens');
  feed({ O: { e: 4, t: Date.now() } });
  assert.equal(R.rx.card && R.rx.card.e, CHAT_EMOJIS[4][0], 'a new one replaces it');
  R.stopReacts();
  enter('g3b', 'friend')();
  feed({ O: { e: 1, t } }); R.stopReacts();
  enter('g3b', 'friend')();
  feed({ O: { e: 1, t } });
  assert.equal(R.rx.card, null, 'never twice on this device');
  R.stopReacts();
});

test('the bubble comes out of the sender\'s character, is never greyed with its side, and fades as its 5 s end', async () => {
  const fs = await import('node:fs');
  const css = fs.readFileSync(new URL('../../src/ui/styles.css', import.meta.url), 'utf8');
  const kf = css.slice(css.indexOf('@keyframes rxBubble')); const end = kf.slice(0, kf.indexOf('\n}'));
  assert.match(end, /100% \{ opacity: 0/);
  assert.match(css, /\.rbub\.on \{[^}]*rxBubble 5s/, 'its animation is RX_SHOW_MS long');
  assert.equal(R.RX_SHOW_MS, 5000);
  const tb = fs.readFileSync(new URL('../../src/ui/turnbar.js', import.meta.url), 'utf8');
  const side = tb.slice(tb.indexOf('const side = p =>'), tb.indexOf('\n', tb.indexOf('const side = p =>')));
  assert.doesNotMatch(side, /rbub/, 'outside the sides: never greyed with its side');
  assert.match(tb, /\$\{side\('O'\)\}\$\{rbub\}<\/div>/, 'a child of the top bar, beside the characters');
  assert.match(css, /\.rbub \{[^}]*top: 50%[^}]*left: 40px/, 'beside X\'s character, tail pointing back at it');
});

test('a reaction shows for about 5 s, then goes', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  enter('g4', 'friend')();
  feed(null);
  feed({ O: { e: 3, t: Date.now() } });
  assert.ok(R.rx.card, 'shown as it arrives');
  t.mock.timers.tick(R.RX_SHOW_MS - 10); assert.ok(R.rx.card);
  t.mock.timers.tick(20); assert.equal(R.rx.card, null, 'gone after about 5 s');
  feed({ O: { e: 1, t: Date.now() + 5 } });
  t.mock.timers.tick(3000);
  feed({ O: { e: 2, t: Date.now() + 9 } });              // a new one replaces it and gets its own 5 s
  t.mock.timers.tick(3000); assert.equal(R.rx.card && R.rx.card.e, CHAT_EMOJIS[2][0]);
  t.mock.timers.tick(2100); assert.equal(R.rx.card, null);
  R.stopReacts();
});

test('live settings change the tray and sends while old reactions keep their meaning', async () => {
  enter('g5', 'daily')();
  config(null);
  R.rx.tray = true;
  assert.match(renderReactDock(), /aria-label="Fire"/);
  assert.doesNotMatch(renderReactDock(), /aria-label="Eyes"/);
  config({ e0: true, e15: true });
  assert.match(renderReactDock(), /aria-label="Eyes"/);
  assert.doesNotMatch(renderReactDock(), /aria-label="Fire"/);
  feed({ O: { e: 5, t: Date.now() } });
  assert.equal(R.rx.card.e, CHAT_EMOJIS[5][0]);
  R.sendReact(5);
  assert.deepEqual(sent, []);
  R.sendReact(15);
  assert.deepEqual(sent, [{ path: 'reacts/g5/X', value: { e: 15, t: 1 } }]);
  await new Promise(resolve => setImmediate(resolve));
  config(null);
  assert.equal(R.chatEmojiIds.length, 6);
  R.stopReacts();
  assert.equal(config, null);
});

test('custom emojis accept single keyboard sequences with stable IDs', () => {
  for (const emoji of ['🧩', '🫶🏽', '🇮🇪', '2️⃣', '👩🏽‍🚀', '🏳️‍🌈']) {
    const custom = customChatEmoji(emoji);
    assert.equal(custom.emoji, emoji);
    assert.equal(chatEmoji(custom.id)[0], emoji);
    assert.deepEqual(enabledChatEmojiIds({ [custom.id]: true }, { [custom.id]: emoji }), [custom.id]);
  }
  for (const invalid of ['hello', '<b>', '12', '😂😮', '😂x', '👩‍', '']) assert.equal(customChatEmoji(invalid), null);
  assert.equal(chatEmoji('c110000'), undefined);
});

test('a custom emoji is sent when selected and still shown after removal', async () => {
  sent.length = 0;
  enter('g6', 'daily')();
  const { id, emoji } = customChatEmoji('👩🏽‍🚀');
  config({ e1: true, [id]: true });
  R.rx.tray = true;
  assert.match(renderReactDock(), /Reaction 👩🏽‍🚀/);
  R.sendReact(id);
  assert.deepEqual(sent, [{ path: 'reacts/g6/X', value: { e: id, t: 1 } }]);
  await new Promise(resolve => setImmediate(resolve));
  config({ e1: true });
  feed({ O: { e: id, t: Date.now() } });
  assert.equal(R.rx.card.e, emoji);
  assert.equal(R.chatEmojiIds.includes(id), false);
  R.stopReacts();
});
