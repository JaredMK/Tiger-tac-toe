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
const { renderSettings, settingsBody } = await import('../../src/ui/settings.js');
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

test('the visible popup redraws for a same-ID edit, and an edit never brings a dismissed popup back', () => {
  N._newsReset(); OB.firstOver(); state.screen = 'menu';
  const id = Date.now();
  let redraws = 0;
  N.newsRedraw(() => { redraws++; });
  try {
    N.setNews(msg(id));
    N.setNews(msg(id, { body: 'Edited' }));
    assert.equal(redraws, 2);
    assert.match(N.renderNews('menu', false), /Edited/);
    N.newsDone();
    N.setNews(msg(id, { body: 'Edited again' }));
    assert.equal(redraws, 3);
    assert.equal(N.renderNews('menu', false), '');
  } finally {
    state.screen = 'other';
    N.newsRedraw(() => {});
  }
});

test('Settings offers history to a guest and the in-game Settings stays compact', () => {
  assert.match(renderSettings(), /data-act="news-history">What's new/);
  assert.doesNotMatch(settingsBody({ report: true }), /data-act="news-history"/);
});

test('the popup shortcut marks the message seen and history lists recent posts newest first', async t => {
  N._newsReset(); OB.firstOver(); state.screen = 'menu';
  const id = Date.now(), old = id - N.NEWS_MAX_AGE_MS - 1000;
  N.setNews(msg(id));
  assert.match(N.renderNews('menu', false), /data-act="news-recent">See recent updates/);
  t.mock.method(globalThis, 'fetch', async url => {
    const u = new URL(url);
    assert.equal(u.pathname, '/newsArchive.json');
    assert.equal(u.searchParams.get('orderBy'), '"at"');
    assert.ok(Number(u.searchParams.get('startAt')) >= id - N.NEWS_MAX_AGE_MS);
    return { ok: true, json: async () => ({
      [id - 1]: msg(id - 1, { title: 'Earlier update' }),
      [old]: msg(old, { title: 'Expired update' }),
      [id]: msg(id, { title: 'Newest <update>' }),
    }) };
  });
  await withNewsConfig(async () => {
    await N.openNewsHistory('menu');
    assert.equal(state.screen, 'news-history');
    assert.equal(N.renderNews('menu', false), '', 'the shortcut marks the popup seen');
    const html = N.renderNewsHistory(id);
    assert.match(html, /data-act="menu"/);
    assert.match(html, /<time datetime=/);
    assert.match(html, /Newest &lt;update&gt;[\s\S]*Earlier update/);
    assert.doesNotMatch(html, /Expired update/);
  });
});

test('legacy fallback uses fresh data, and a failed refresh clears prior history without falling back', async t => {
  N._newsReset(); OB.firstOver();
  const id = Date.now();
  let offline = false;
  const reads = [];
  t.mock.method(globalThis, 'fetch', async url => {
    const path = new URL(url).pathname;
    reads.push(path);
    if (offline) return { ok: false, status: 503 };
    return { ok: true, json: async () => path === '/newsArchive.json' ? null : msg(id, { title: 'Legacy popup' }) };
  });
  await withNewsConfig(async () => {
    await N.openNewsHistory('settings');
    assert.match(N.renderNewsHistory(id), /data-act="settings"/);
    assert.match(N.renderNewsHistory(id), /Legacy popup/);
    offline = true;
    await N.refreshNewsHistory();
    assert.match(N.renderNewsHistory(id), /Couldn’t load recent updates/);
    assert.doesNotMatch(N.renderNewsHistory(id), /Legacy popup/);
  });
  assert.deepEqual(reads, ['/newsArchive.json', '/config/news.json', '/newsArchive.json']);
});

async function withNewsConfig(run) {
  const win = globalThis.window;
  globalThis.window = { TTT_FIREBASE: { config: { apiKey: 'test', databaseURL: 'https://news.example' } } };
  try { await run(); } finally { globalThis.window = win; state.screen = 'other'; }
}

test('wired: read with the settings, on the menu, its button, the push switch, the push tap, the rules', () => {
  const src = f => readFileSync(new URL('../../' + f, import.meta.url), 'utf8');
  assert.match(src('src/main.js'), /fetchAttConfig\('news', setNews, true\)/);
  assert.match(src('src/ui/render.js'), /newsMenuShown\(\)/);
  assert.match(src('src/ui/render.js'), /renderNews\(state\.screen/);
  assert.match(src('src/ui/input.js'), /act === 'news-ok'/);
  assert.match(src('src/net/social.js'), /\['news', "What's new"\]/);
  assert.match(src('src/net/accounts.js'), /kind === 'news'/);
  const rules = JSON.parse(src('database.rules.json'));
  assert.match(rules.rules.config.news['.write'], /auth\.token\.ttcNewsWriter === true/, 'the server alone writes config/news');
  assert.ok(src('database.rules.json').includes('"news": { ".validate": "newData.isBoolean()" }'));
  assert.match(src('functions/index.js'), /exports\.newsPublish = onCall/);
});

test("the admin's What's new log stays private and the dashboard displays it", () => {
  const src = f => readFileSync(new URL('../../' + f, import.meta.url), 'utf8');
  const adm = src('admin.js'), rules = JSON.parse(src('database.rules.json'));
  assert.equal(rules.rules.admin.newsLog['.read'], 'auth != null && auth.token.admin === true');
  assert.match(adm, /function newsHistory\(\)/);
  assert.match(adm, /g\('admin\/newsLog'\)/);
  assert.match(adm, /data-newspush/);
});
