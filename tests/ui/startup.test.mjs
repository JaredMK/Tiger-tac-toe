// Cold startup: lazy game views, the public settings and sound buffers.
import test from 'node:test';
import assert from 'node:assert/strict';

const stub = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === 'length' ? 0 : stub()), apply: () => stub(), construct: () => stub(), set: () => true });
for (const k of ['document', 'window', 'sessionStorage', 'navigator', 'location', 'history', 'matchMedia', 'requestAnimationFrame', 'cancelAnimationFrame', 'Element', 'HTMLElement', 'CSS', 'AudioContext', 'Image', 'getComputedStyle']) {
  try { Object.defineProperty(globalThis, k, { value: stub(), configurable: true, writable: true }); } catch (e) { /* (kept) */ }
}
const store = new Map();
globalThis.localStorage = { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
await import('../../src/ui/screens/menu.js');
const { initViews, loadViews, squareTypes } = await import('../../src/ui/views.js');
const { loadSettings } = await import('../../src/net/settings.js');
const { KEY } = await import('../../src/ui/config.js');
const { SND } = await import('../../src/audio/sound.js');
const { GAMES } = await import('../../src/games/index.js');

test('a pending preview never blocks another board, and the same view imports once for multiple consumers', async () => {
  const calls = [], delayed = Promise.withResolvers();
  initViews(async t => {
    calls.push(t);
    return t === 'jigsaw' ? delayed.promise : { type: t };
  }, (t, e) => assert.fail(e));
  const preview = loadViews(['jigsaw'], true);
  const types = squareTypes(['ttt', 'coins', 'ttt'].map(type => ({ mini: { type } })));
  await Promise.all([loadViews(types), loadViews(types)]);
  assert.deepEqual(calls, ['jigsaw', 'ttt', 'coins']);
  assert.equal(GAMES.jigsaw.view, null);
  assert.equal(GAMES.coins.view.type, 'coins');
  assert.equal(loadViews(types), null);
  delayed.resolve({ type: 'jigsaw' });
  await preview;
  assert.equal(GAMES.jigsaw.view.type, 'jigsaw');
});

test('settings use cached values immediately, refresh only named public keys and preserve them offline', async t => {
  const hook = { config: { apiKey: 'test', databaseURL: 'https://unit.invalid', projectId: 'demo' }, emulator: { host: 'localhost', port: 9000 } };
  const requests = [], updates = [];
  const before = { window, fetch, navigator };
  t.after(() => Object.assign(globalThis, before));
  globalThis.window = { TTT_FIREBASE: hook };
  globalThis.navigator = { onLine: false };
  store.set(KEY + '.oddcfg', '{"cached":true}');
  const fields = [['oddone', v => updates.push(v), false, 'odd'], ['news', v => updates.push(v), true]];
  globalThis.fetch = async url => {
    requests.push(url);
    return { ok: true, json: async () => requests.length === 1 ? { oddone: true, versionLog: true, staging: true } : { saved: true } };
  };
  const fetched = loadSettings(fields);
  assert.deepEqual(updates, [{ cached: true }]);
  await fetched;
  assert.deepEqual(requests, ['http://localhost:9000/config.json?ns=demo-default-rtdb&shallow=true', 'http://localhost:9000/config/oddone.json?ns=demo-default-rtdb']);
  assert.deepEqual(updates, [{ cached: true }, null, { saved: true }]);
  updates.length = 0;
  globalThis.fetch = async () => ({ ok: false, status: 503 });
  await loadSettings(fields);
  assert.deepEqual(updates, [{ saved: true }]);
});

test('muted start creates no buffers; a pending first play is shared, scheduled and cut with its replay', async t => {
  const before = window, played = [], rendering = Promise.withResolvers();
  t.after(() => { globalThis.window = before; });
  let made = 0;
  globalThis.window = { OfflineAudioContext: class {
    constructor() { made++; }
    createBuffer(_, n) { const x = new Float32Array(n); return { duration: n / 44100, getChannelData: () => x }; }
    startRendering() { return rendering.promise; }
  } };
  SND.muted = true;
  await SND.load();
  assert.equal(made, 0);
  const make = () => {};
  SND.ensure = () => true;
  SND.ctx = { currentTime: 10, createGain: () => ({ gain: {}, connect() {} }), createBufferSource: () => ({ connect() {}, playbackRate: {}, start: when => played.push(when) }) };
  SND.muted = false;
  const { SFX } = await import('../../src/audio/sound.js');
  SFX.test = { make, dur: 0.1, level: 0.5 };
  SND.scope = 'skipped';
  SND.play('test');
  SND.cut('skipped');
  SND.scope = null;
  SND.play('test', { at: 0.5 });
  assert.equal(made, 1);
  SND.ctx.currentTime += 0.2;
  rendering.resolve({ duration: 0.1, getChannelData: () => new Float32Array(10) });
  await new Promise(r => setImmediate(r));
  assert.deepEqual(played, [10.5]);
  SND.play('test');
  assert.equal(made, 1);
  assert.deepEqual(played, [10.5, 10.2]);
});
