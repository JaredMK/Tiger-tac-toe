// Accessories (December 2026, premium): the catalogue's shape and colours (never the players' red or yellow), every
// character drawn with its side's look (ui/art.js toonG), who wears what in a match (net/gear.js gearFor), and the
// profile's Your look page. Rendered in Node.
import test from 'node:test';
import assert from 'node:assert/strict';

const stub = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === 'length' ? 0 : stub()), apply: () => stub(), construct: () => stub(), set: () => true });
for (const k of ['document', 'window', 'navigator', 'location', 'history', 'matchMedia', 'requestAnimationFrame', 'cancelAnimationFrame', 'Element', 'HTMLElement', 'CSS', 'AudioContext', 'Image', 'getComputedStyle']) {
  try { Object.defineProperty(globalThis, k, { value: stub(), configurable: true, writable: true }); } catch (e) { /* (kept) */ }
}
const mkStore = () => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), clear: () => m.clear() }; };
globalThis.localStorage = mkStore();
globalThis.sessionStorage = mkStore();
const G = await import('../../src/ui/gear.js');
const { toon, toonG } = await import('../../src/ui/art.js');
const NG = await import('../../src/net/gear.js');
const A = await import('../../src/net/accounts.js');
const R = await import('../../src/net/releases.js');
const P = await import('../../src/ui/screens/profile.js');
const { state } = await import('../../src/ui/app.js');
const { readFileSync } = await import('node:fs');

test('catalogue: four slots, colours clear of red and yellow, a stored look held to its shape', () => {
  assert.deepEqual(G.GEAR_SLOTS, ['hat', 'glasses', 'scarf', 'mitts']);
  for (const c of Object.values(G.GEAR_COLS)) {
    const [r, g, b] = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
    assert.ok(!(r > 180 && b < 110), `${c} reads as red or yellow`);
  }
  assert.deepEqual(G.gearOf({ hat: 'blue', scarf: 'red', cape: 'green', mitts: 'purple' }), { hat: 'blue', mitts: 'purple' });
  assert.equal(G.gearOf({}), null);
  assert.equal(G.gearOf('blue'), null);
  // the rules take the same colours
  const rules = readFileSync(new URL('../../database.rules.json', import.meta.url), 'utf8');
  for (const s of G.GEAR_SLOTS) assert.match(rules, new RegExp(`"${s}": \\{ ".validate": "newData.isString\\(\\) && newData.val\\(\\).matches\\(/\\^\\(${Object.keys(G.GEAR_COLS).join('\\|')}\\)\\$/\\)" \\}`));
});

test('every character wears its side\'s look; none, nothing extra', () => {
  G.setGear(null, null);
  assert.doesNotMatch(toonG('X'), /class="gear"/);
  G.setGear({ hat: 'blue', glasses: 'green' }, null);
  assert.match(toonG('X'), /class="gear"/);
  assert.match(toon('X'), /#3b7dd8/);
  assert.doesNotMatch(toonG('O'), /class="gear"/);
  assert.doesNotMatch(toon('X', null), /class="gear"/);          // (a look given: that one)
  for (const p of ['X', 'O']) for (const s of G.GEAR_SLOTS) assert.match(G.gearSvg(p, { [s]: 'charcoal' }), /#3d3b44/);
  G.setGear(null, null);
});

test('who wears what: online by account, vs Computer this player\'s side, never Same phone or the menus or while hidden', () => {
  A.acct.user = { uid: 'me1' }; A.acct.premium = { via: 'admin', at: 1, until: null };
  NG.setMyGear({ hat: 'purple' });
  state.online = null; state.cpu = 'O'; state.screen = 'board';
  R.setPremiumLive(false); A.acct.admin = false;
  assert.deepEqual(NG.gearFor(), { X: null, O: null });
  R.setPremiumLive(true);
  assert.deepEqual(NG.gearFor(), { X: { hat: 'purple' }, O: null });
  state.screen = 'menu';
  assert.deepEqual(NG.gearFor(), { X: null, O: null });
  state.screen = 'board'; state.cpu = null;
  assert.deepEqual(NG.gearFor(), { X: null, O: null });       // (two on one phone)
  state.cpu = 'X'; A.acct.premium = null;
  assert.deepEqual(NG.gearFor(), { X: null, O: null });       // (premium gone: the look stays stored but is not worn)
  state.cpu = null;
});

test('Your look: the hub panel only while premium shows; the picker locked without premium', () => {
  R.setPremiumLive(true);
  A.acct.user = { uid: 'me1' }; A.acct.premium = null;
  P.setProf({ uid: 'me1', user: { username: 'sam', joined: 1 }, hist: [], local: null });
  state.screen = 'profgear';
  let h = P.renderProfGear();
  assert.match(h, /Go premium/);
  assert.match(h, /data-act="gear-set"[^>]*disabled/);
  A.acct.premium = { via: 'admin', at: 1, until: null };
  NG.setMyGear({ scarf: 'green' });
  h = P.renderProfGear();
  assert.doesNotMatch(h, /Go premium/);
  assert.match(h, /data-slot="scarf" data-col="green" aria-pressed="true"/);
  assert.equal((h.match(/data-act="gear-set"/g) || []).length, 4 * 5);
  R.setPremiumLive(false); A.acct.admin = false;
  state.screen = 'profile';
  assert.doesNotMatch(P.renderProfile(), /prof-gear/);
  R.setPremiumLive(true);
  assert.match(P.renderProfile(), /data-act="prof-gear"/);
});
