// The iOS app taking the site's newer game by itself (src/net/liveupdate.js), on a stand-in for the updater plugin: what it
// takes, when it changes over, how a bad one is let go of, and the admin's switch.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Worker, isMainThread, workerData, parentPort } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';

const KEYED = { v: 'bbbbbbb', seq: 200, cv: '1.56.0', native: 10, url: 'app/live.zip?v=bbbbbbb', checksum: 'a'.repeat(512), sessionKey: 'QUJD:REVG', size: 1000 };

if (isMainThread) {
  // Each case is a fresh start of the app: its own thread, the phone's storage handed on.
  const run = o => new Promise((ok, no) => { const w = new Worker(fileURLToPath(import.meta.url), { workerData: { note: KEYED, seq: 100, build: 10, store: {}, version: 'aaaaaaa', ...o } }); w.on('message', ok); w.on('error', no); });
  const waiting = { p: { id: 'b1', v: 'bbbbbbb', seq: 200, build: 10 } };

  test('a newer game is downloaded and waits; the next start changes over before anything is drawn; started, it is settled', async () => {
    const a = await run({ steps: ['check'] });
    assert.deepEqual(a.calls.filter(c => c[0] === 'download'), [['download', { url: a.site + 'app/live.zip?v=bbbbbbb', version: 'bbbbbbb', checksum: KEYED.checksum, sessionKey: KEYED.sessionKey }]]);
    assert.ok(!a.calls.some(c => c[0] === 'set'), 'never under someone\'s hands');
    assert.deepEqual(a.live.p, { id: 'got', v: 'bbbbbbb', seq: 200, build: 10 });
    const b = await run({ store: a.live, steps: ['boot'] });
    assert.deepEqual(b.got, [true]); assert.deepEqual(b.calls.at(-1), ['set', { id: 'got' }]); assert.equal(b.live.t.bbbbbbb, 1);
    const c = await run({ store: b.live, seq: 200, version: 'bbbbbbb', steps: ['boot', 'ready'] });
    assert.deepEqual(c.got, [false, undefined]); assert.ok(c.calls.some(x => x[0] === 'notifyAppReady'));
    assert.equal(c.live.p, undefined); assert.deepEqual(c.live.t, {});
  });
  test('one that never starts is tried twice, then left alone and not downloaded again', async () => {
    const once = await run({ store: { ...waiting, t: { bbbbbbb: 1 } }, steps: ['boot'] });
    assert.deepEqual(once.got, [true]); assert.equal(once.live.t.bbbbbbb, 2);
    const twice = await run({ store: once.live, steps: ['boot', 'ready', 'check'] });
    assert.deepEqual(twice.got, [false, undefined, false]);
    assert.ok(!twice.calls.some(c => ['set', 'download'].includes(c[0]))); assert.equal(twice.live.p, undefined);
  });
  test('not taken: an older or the same game, one needing newer native parts, a note out of shape, a build without the key', async () => {
    for (const o of [{ seq: 200 }, { seq: 300 }, { build: 9 }, { note: { ...KEYED, url: 'https://elsewhere.example/x.zip' } }, { note: { ...KEYED, checksum: 'abc' } }, { note: { ...KEYED, size: 9e9 } }, { note: null }, { seq: 0 }, { web: true }]) {
      const r = await run({ ...o, steps: ['check', 'boot'] });
      assert.deepEqual(r.got, [false, false], JSON.stringify(o)); assert.ok(!r.calls.some(c => ['set', 'download'].includes(c[0])));
    }
  });
  test('the App Store brought a newer app: the update waiting for the old one is dropped', async () => {
    const r = await run({ store: waiting, build: 11, steps: ['boot'] });
    assert.deepEqual(r.got, [false]); assert.equal(r.live.p, undefined);
  });
  test('the switch off: nothing looked for, nothing changed over to; no value is on', async () => {
    const r = await run({ store: waiting, steps: ['off', 'check', 'boot'] });
    assert.deepEqual(r.got.slice(1), [false, false]); assert.deepEqual(r.calls, []);
    assert.deepEqual((await run({ store: { ...waiting, off: true }, steps: ['on', 'boot'] })).got.at(-1), true);
  });
  test('put away: from the main menu it changes over; in a match, a square or with something over the menu, never', async () => {
    const set = async o => (await run({ store: waiting, steps: ['hide'], ...o })).calls.some(c => c[0] === 'set');
    assert.equal(await set({ screen: 'menu' }), true);
    for (const o of [{ screen: 'board' }, { screen: 'mini' }, { screen: 'setup' }, { screen: 'menu', online: true }, { screen: 'menu', dialog: true }]) assert.equal(await set(o), false, JSON.stringify(o));
  });
  test('Update now: a live update when there is one, else the App Store', async () => {
    const r = await run({ steps: ['now'] });
    assert.deepEqual(r.got, [true]); assert.deepEqual(r.opened, []); assert.equal(r.calls.at(-1)[0], 'set');
    const s = await run({ note: null, steps: ['now'] });
    assert.deepEqual(s.got, [false]); assert.equal(s.opened.length, 1, 'the App Store');
    const f = await run({ failDownload: true, steps: ['now'] });
    assert.deepEqual(f.got, [false]); assert.equal(f.opened.length, 1, 'a download that failed');
  });
  test('a download that fails is tried again by itself while the app is open, a few times, never while it is away', async () => {
    const n = r => r.calls.filter(c => c[0] === 'download').length;
    const r = await run({ failFirst: 2, steps: ['quick', 'check', 'wait'] });
    assert.equal(n(r), 3); assert.equal(r.live.p.v, 'bbbbbbb', 'the third one came');
    assert.equal(n(await run({ failDownload: true, steps: ['quick', 'check', 'wait'] })), 4, 'then left alone');
    assert.equal(n(await run({ failDownload: true, away: true, steps: ['quick', 'check', 'wait'] })), 1);
  });
  test('a change over that fails is let go of and the game starts as it was', async () => {
    const r = await run({ store: waiting, failSet: true, steps: ['boot'] });
    assert.deepEqual(r.got, [false]); assert.equal(r.live.p, undefined);
  });
} else {
  const o = workerData, calls = [], opened = [], kept = new Map();
  const el = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === 'classList' ? { add() {}, remove() {}, toggle() {}, contains: () => false } : k === 'style' || k === 'dataset' ? {} : k === 'length' ? 0 : typeof k === 'symbol' ? undefined : k === 'then' ? undefined : el()), apply: () => null, set: () => true });
  const rec = (name, ret) => async a => { calls.push(a === undefined ? [name] : [name, a]); return ret; };
  const CapacitorUpdater = {
    notifyAppReady: rec('notifyAppReady', {}), list: rec('list', { bundles: [] }), current: rec('current', { bundle: { id: 'builtin' } }), delete: rec('delete'),
    download: async a => { calls.push(['download', a]); if (o.failDownload || (o.failFirst || 0) >= calls.filter(c => c[0] === 'download').length) throw new Error('checksum'); return { id: 'got' }; },
    set: async a => { calls.push(['set', a]); if (o.failSet) throw new Error('gone'); },
  };
  const g = globalThis, def = (k, v) => Object.defineProperty(g, k, { value: v, configurable: true, writable: true });
  def('window', g); def('addEventListener', () => {}); def('matchMedia', () => ({ matches: false, addEventListener() {} }));
  def('localStorage', { getItem: k => (kept.has(k) ? kept.get(k) : null), setItem: (k, v) => kept.set(k, String(v)), removeItem: k => kept.delete(k) });
  def('sessionStorage', { getItem: () => null, setItem() {}, removeItem() {} });
  def('location', { href: 'capacitor://localhost/', origin: 'capacitor://localhost', hostname: 'localhost', protocol: 'capacitor:', search: '', hash: '', pathname: '/' });
  def('navigator', { userAgent: 'node', onLine: true });
  def('document', new Proxy({ hidden: false, visibilityState: o.away ? 'hidden' : 'visible', activeElement: null, documentElement: el(), body: el(), head: el(), addEventListener() {}, createElement: el, getElementById: () => el(),
    querySelector: q => (/ttc-seq/.test(q) ? (o.seq ? { content: String(o.seq) } : null) : /dialog/.test(q) ? (o.dialog ? {} : null) : /^meta/.test(q) ? null : el()), querySelectorAll: () => [] }, {}));
  if (!o.web) def('Capacitor', { isNativePlatform: () => true, getPlatform: () => 'ios', Plugins: { CapacitorUpdater, App: { getInfo: async () => ({ build: String(o.build) }), addListener() {} } } });
  def('open', (...a) => { opened.push(a[0]); return {}; });
  def('fetch', async () => ({ ok: !!o.note, json: async () => o.note }));
  def('TTC_ENV', { name: 'staging' });
  const { KEY } = await import('../../src/ui/config.js');
  kept.set(KEY + '.live', JSON.stringify(o.store));
  const { state } = await import('../../src/ui/app.js'), L = await import('../../src/net/liveupdate.js'), P = await import('../../src/net/platform.js');
  state.screen = o.screen || 'menu'; state.online = o.online ? {} : null;
  if (o.version !== 'aaaaaaa') { kept.set(KEY + '.live', kept.get(KEY + '.live').replaceAll('"bbbbbbb":', '"dev":')); }   // (this checkout calls itself 'dev')
  const STEP = { quick: () => { L.LIVE_UP.again = [5, 5, 5]; }, wait: () => new Promise(r => setTimeout(r, 250)), boot: () => L.liveBoot(), ready: () => L.liveReady(), check: () => L.liveCheck(true), off: () => L.setLive({ ios: false }), on: () => L.setLive(null), hide: async () => { L.liveSeen(false); await new Promise(r => setTimeout(r, 30)); }, now: () => L.updateNow(() => {}) };
  const got = [];
  for (const s of o.steps) got.push(await STEP[s]());
  parentPort.postMessage({ got, calls, opened, site: P.inviteSite(), live: JSON.parse(kept.get(KEY + '.live')) });
  setTimeout(() => process.exit(0), 20);
}
