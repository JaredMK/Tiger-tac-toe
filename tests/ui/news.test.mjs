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
const { acct } = await import('../../src/net/accounts.js');
const { state } = await import('../../src/ui/app.js');
const { PREMIUM_GIFT_DRAFT, renderNewsVisual } = await import('../../src/ui/news-visual.js');
const { renderSettings, settingsBody } = await import('../../src/ui/settings.js');
const { GAMES } = await import('../../src/games/index.js');
const { initViews, loadViews } = await import('../../src/ui/views.js');
const X = await import('../../src/ui/explainer.js');
const R = await import('../../src/net/releases.js');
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
  assert.doesNotMatch(html, /news-rotation|news-visual/, 'plain posts have no visuals');
  assert.equal(N.renderNews('board', false), '', 'the menu alone');
  assert.equal(N.renderNews('menu', true), '', 'never over the lineup, a question or the busy overlay');
  N.newsDone();
  assert.equal(N.renderNews('menu', false), '', 'once a device');
  N.setNews(msg(id));
  assert.equal(N.renderNews('menu', false), '', 'the same message read again: still seen');
  N.setNews(msg(id + 1));
  assert.notEqual(N.renderNews('menu', false), '', 'a new message: shown again');
});

test('a rotation popup loads artwork only for its compatible cards', async t => {
  N._newsReset(); OB.firstOver(); state.screen = 'other';
  const id = Date.now();
  const loaded = [];
  let redraw;
  const ready = new Promise(resolve => { redraw = resolve; });
  t.mock.method(globalThis, 'requestAnimationFrame', callback => setImmediate(callback));
  t.after(() => { initViews(); GAMES.dominoes.view = GAMES.psoccer.view = null; });
  initViews(type => {
    loaded.push(type);
    return import(`../../src/games/${type}/view.js`);
  }, error => { throw error; }, redraw);
  N.setNews(msg(id, { rotation: { incoming: 'dominoes', outgoing: 'psoccer', other: 'moles' } }));
  assert.equal(N.renderNews('menu', true), '');
  assert.deepEqual(loaded, [], 'a covered popup loads no previews');
  const initial = N.renderNews('menu', false);
  assert.match(initial, /Joining the lineup[\s\S]*Dom\u00adinoes[\s\S]*Leaving the lineup[\s\S]*Pool Soccer/);
  assert.equal(initial.match(/class="lumys"/g)?.length, 2);
  assert.deepEqual(loaded, ['dominoes', 'psoccer']);
  await loadViews(['dominoes', 'psoccer']);
  await ready;
  const html = N.renderNews('menu', false);
  assert.equal(html.match(/class="sq luart"/g)?.length, 2);
  assert.doesNotMatch(html, /class="lumys"|data-act="lu-flip"/);
});

test('unknown and invalid rotation IDs leave the post and any compatible card readable', () => {
  N._newsReset(); OB.firstOver(); state.screen = 'other';
  const id = Date.now();
  N.setNews(msg(id, { rotation: { incoming: '<img src=x onerror=alert(1)>', outgoing: 'ttt' } }));
  const html = N.renderNews('menu', false);
  assert.match(html, /Leaving the lineup[\s\S]*Tic-Tac-Toe/);
  assert.doesNotMatch(html, /Joining the lineup|onerror/);
  N.setNews(msg(id, { rotation: { incoming: 'constructor', outgoing: ['ttt'] } }));
  assert.match(N.renderNews('menu', false), /New: &lt;Mole&gt; Bonk!/);
  assert.doesNotMatch(N.renderNews('menu', false), /news-rotation/);
});

test('game illustrations use known game IDs, escape display names, and leave plain text readable', () => {
  N._newsReset(); OB.firstOver(); state.screen = 'other';
  const id = Date.now();
  N.setNews(msg(id, { visual: { kind: 'game', game: 'ttt' } }));
  assert.match(N.renderNews('menu', false), /news-visual-game[\s\S]*news-game-art[\s\S]*Tic-Tac-Toe/);
  N.setNews(msg(id, { visual: { kind: 'game', game: 'constructor' } }));
  assert.match(N.renderNews('menu', false), /New: &lt;Mole&gt; Bonk!/);
  assert.doesNotMatch(N.renderNews('menu', false), /news-visual/);
  const adminPreview = renderNewsVisual({ kind: 'game', game: 'ttt' }, { gameName: () => '<A & B>' });
  assert.match(adminPreview, /news-visual-art[\s\S]*<svg[\s\S]*&lt;A &amp; B&gt;/);
});

test('news cards flip for details and only playtest released games, returning to the same card', async t => {
  N._newsReset(); OB.firstOver();
  const original = R.releases;
  t.after(() => { state.screen = 'other'; R.setReleases(original); });
  R.setReleases({ ttt: true, dominoes: false });
  Object.assign(state, { screen: 'menu', online: null, practice: null });
  const id = Date.now(), key = `${id}:game:ttt`;
  const card = { dataset: { lu: key }, closest: () => ({ querySelectorAll: () => [] }) };
  N.setNews(msg(id, { visual: { kind: 'game', game: 'ttt' }, rotation: { outgoing: 'dominoes' } }));
  const html = N.renderNews('menu', false);
  assert.match(html, /data-act="news-flip"[^>]*aria-pressed="false"/);
  assert.match(html, /class="lubl">Place your mark\. Three in a row wins\./);
  assert.match(html, /<\/button><button[^>]*data-act="news-try" data-t="ttt"/);
  assert.doesNotMatch(html, /data-act="news-try" data-t="dominoes"/);
  assert.equal(await X.practiceStart('ttt', 'news', card), false, 'the card is still face up');
  N.flipNewsCard(card);
  assert.match(N.renderNews('menu', false), /class="luflip on"[^>]*aria-pressed="true"/);
  R.setReleases({ ttt: true, platform: { web: { ttt: false }, ios: { ttt: false } } });
  assert.equal(await X.practiceStart('ttt', 'news', card), false, 'the platform switch is checked at the tap');
  R.setReleases({ ttt: true, dominoes: false });
  assert.equal(await X.practiceStart('ttt', 'news', card), true);
  assert.equal(state.practice.type, 'ttt');
  assert.match(X.practiceBack(), /Back to What’s New/);
  X.practiceEnd();
  assert.equal(state.screen, 'menu');
  assert.match(N.renderNews('menu', false), /class="luflip on"[^>]*aria-pressed="true"/);
});

test('the Premium gift artwork invites friends, and names the gift only for early grant accounts', t => {
  N._newsReset(); OB.firstOver(); state.screen = 'other';
  const original = { user: acct.user, premium: acct.premium };
  t.after(() => Object.assign(acct, original));
  const id = Date.now();
  N.setNews(msg(id, { ...PREMIUM_GIFT_DRAFT, visual: { kind: 'premium-gift', early: true } }));
  const guest = N.renderNews('menu', false);
  assert.match(guest, /news-gift-art/);
  assert.match(guest, /Vote for games to be added and removed each week/);
  assert.match(guest, /Customize your X and O marks/);
  assert.match(guest, /before January 1, 2027, at 12:00 a\.m\. New York time/);
  assert.match(guest, /Tell your friends/);
  assert.doesNotMatch(guest, /You’ve been gifted/);
  acct.user = { uid: 'player' };
  acct.premium = { via: 'apple' };
  assert.doesNotMatch(N.renderNews('menu', false), /You’ve been gifted/);
  acct.premium = { via: 'early' };
  assert.match(N.renderNews('menu', false), /You’ve been gifted lifetime Premium/);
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
      [id - 1]: msg(id - 1, { title: 'Earlier update', visual: { kind: 'game', game: 'psoccer' } }),
      [old]: msg(old, { title: 'Expired update' }),
      [id]: msg(id, { title: 'Newest <update>', rotation: { incoming: 'ttt' } }),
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
    assert.match(html, /Joining the lineup[\s\S]*Tic-Tac-Toe/);
    assert.match(html, /Earlier update[\s\S]*news-visual-game[\s\S]*Pool Soccer/);
    assert.doesNotMatch(html, /Expired update/);
    const card = { dataset: { lu: `${id}:incoming:ttt` }, closest: () => ({ querySelectorAll: () => [] }) };
    N.flipNewsCard(card);
    assert.equal(await X.practiceStart('ttt', 'news', card), true);
    X.practiceEnd();
    assert.equal(state.screen, 'news-history');
    assert.match(N.renderNewsHistory(id), /class="luflip on"[^>]*aria-pressed="true"/);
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
  assert.match(src('src/main.js'), /\['news', setNews, true\]/);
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
