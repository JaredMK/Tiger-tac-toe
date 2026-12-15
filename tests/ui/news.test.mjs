// What's new (ui/news.js): the admin's message (config/news) as a card over the main menu, once a device; never on a first
// visit (marked seen there), in the browser checks (quiet), elsewhere than the menu, under another question, or past 30 days.
// Rendered in Node with the browser's names stubbed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const stub = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === 'length' ? 0 : stub()), apply: () => stub(), construct: () => stub(), set: () => true });
for (const k of ['document', 'window', 'sessionStorage', 'navigator', 'location', 'history', 'matchMedia', 'requestAnimationFrame', 'cancelAnimationFrame', 'Element', 'HTMLElement', 'CSS', 'AudioContext', 'Image', 'getComputedStyle']) {
  try { Object.defineProperty(globalThis, k, { value: stub(), configurable: true, writable: true }); } catch (e) { /* (kept) */ }
}
const store = new Map();
globalThis.localStorage = { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
await import('../../src/ui/screens/menu.js');            // (the page's own order: the interface first; news.js alone as the first import loads its chain out of order)
const N = await import('../../src/ui/news.js');
const OB = await import('../../src/ui/onboard.js');
const { state } = await import('../../src/ui/app.js');
const msg = (id, extra) => Object.assign({ id, at: id, title: 'New: <Mole> Bonk!', body: 'Line one.\n\nLine two.' }, extra);

test('a first visit: the message is never shown and is marked seen, so a new player gets no old news', () => {
  N._newsReset(); state.screen = 'other';
  OB.obState.began = false; OB.obState.done = false; OB.obState.quiet = false;
  N.setNews(msg(Date.now()));
  assert.equal(N.renderNews('menu', false), '');
  OB.firstOver();
  assert.equal(N.renderNews('menu', false), '', 'seen already');
});

test('over the main menu once a device, escaped, until Got it; a new message shows again', () => {
  N._newsReset(); state.screen = 'other'; OB.firstOver();
  const id = Date.now();
  N.setNews(msg(id));
  const html = N.renderNews('menu', false);
  assert.match(html, /role="dialog"/);
  assert.match(html, /What's new/); assert.doesNotMatch(html, /newscap/);
  assert.match(html, /New: &lt;Mole&gt; Bonk!/, 'plain text, escaped');
  assert.match(html, /data-act="news-ok"/);
  assert.equal(N.renderNews('board', false), '', 'the menu alone');
  assert.equal(N.renderNews('menu', true), '', 'never over the lineup, a question or the busy overlay');
  N.newsDone();
  assert.equal(N.renderNews('menu', false), '', 'once a device');
  N.setNews(msg(id));
  assert.equal(N.renderNews('menu', false), '', 'the same message read again: still seen');
  N.setNews(msg(id + 1));
  assert.notEqual(N.renderNews('menu', false), '', 'a new message: shown again');
});

test('not when cleared, malformed, 30 days old, or in the browser checks', () => {
  N._newsReset(); OB.firstOver();
  N.setNews(null); assert.equal(N.renderNews('menu', false), '');
  N.setNews({ id: 5, title: '', body: 'x' }); assert.equal(N.renderNews('menu', false), '');
  N.setNews({ id: 'x', title: 't', body: 'b' }); assert.equal(N.renderNews('menu', false), '');
  const old = Date.now() - N.NEWS_MAX_AGE_MS - 1000;
  N.setNews(msg(old)); assert.equal(N.renderNews('menu', false), '');
  N.setNews(msg(Date.now())); OB.obState.quiet = true;
  assert.equal(N.renderNews('menu', false), '');
  OB.obState.quiet = false;
});

test('wired: read with the settings, on the menu, its button, the push switch, the push tap, the rules', () => {
  const src = f => readFileSync(new URL('../../' + f, import.meta.url), 'utf8');
  assert.match(src('src/main.js'), /fetchAttConfig\('news', setNews, true\)/);
  assert.match(src('src/ui/render.js'), /newsMenuShown\(\)/);
  assert.match(src('src/ui/render.js'), /renderNews\(state\.screen/);
  assert.match(src('src/ui/input.js'), /act === 'news-ok'/);
  assert.match(src('src/net/social.js'), /\['news', "What's new"\]/);
  assert.match(src('src/net/accounts.js'), /kind === 'news'/);
  const rules = JSON.parse(src('database.rules.json'));
  assert.equal(rules.rules.config.news, undefined, 'no phone writes config/news: the server alone');
  assert.ok(src('database.rules.json').includes('"news": { ".validate": "newData.isBoolean()" }'));
  assert.match(src('functions/index.js'), /exports\.newsPublish = onCall/);
});

test("the admin's What's new history: every publish and push logged and listed", () => {
  const src = f => readFileSync(new URL('../../' + f, import.meta.url), 'utf8');
  const fn = src('functions/index.js'), adm = src('admin.js'), rules = JSON.parse(src('database.rules.json'));
  assert.match(fn, /admin\/newsLog\/\$\{t\}`\]: \{ at: t, uid, email, title, body, push/);
  assert.match(fn, /newsLog\/\$\{t\}`\)\.update\(\{ sent, tried, pushAt/);
  assert.equal(rules.rules.admin.newsLog['.read'], 'auth != null && auth.token.admin === true');
  assert.match(adm, /function newsHistory\(\)/);
  assert.match(adm, /g\('admin\/newsLog'\)/);
  assert.match(adm, /data-newspush/);
});
