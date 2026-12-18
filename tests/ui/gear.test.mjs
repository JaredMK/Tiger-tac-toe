// Accessories (December 2026, premium): the catalogue (eight pieces in four spots, two worn at most, never two for a
// spot, never the players' red or yellow), every character drawn with its side's look (ui/art.js toonG), who wears
// what in a match (net/gear.js gearFor), and the profile's Your look page. Rendered in Node.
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
const S = await import('../../src/ui/screens/setup.js');
const { readFileSync } = await import('node:fs');

test('catalogue: ten pieces in five spots, no red or yellow, a stored look held to its shape and to two pieces', () => {
  assert.deepEqual(G.GEAR_SPOTS, ['head', 'face', 'neck', 'hands', 'feet']);
  assert.equal(G.GEAR_MAX, 2);
  assert.deepEqual(Object.keys(G.GEAR_ITEMS), ['tophat', 'cowboy', 'beanie', 'glasses', 'shades', 'scarf', 'bowtie', 'mitts', 'boots', 'sneakers']);
  for (const [id, it] of Object.entries(G.GEAR_ITEMS)) {
    assert.ok(G.GEAR_SPOTS.includes(it.spot) && it.name, id);
    for (const p of ['X', 'O']) {
      const svg = it.draw(p);
      assert.ok(svg.length > 100, `${id} on ${p}`);
      for (const c of svg.match(/#[0-9a-f]{6}\b/g) || []) {
        const [r, g, b] = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
        assert.ok(!(r > 215 && b < 110 && r - b > 120), `${id}: ${c} reads as a player's red or yellow`);
      }
    }
  }
  assert.deepEqual(G.gearOf({ head: 'tophat', face: 'scarf', cape: 'tophat', hands: 'mitts' }), { head: 'tophat', hands: 'mitts' });
  assert.deepEqual(G.gearOf({ feet: 'boots', neck: 'sneakers' }), { feet: 'boots' });
  assert.deepEqual(G.gearTap({ feet: 'boots' }, 'sneakers'), { feet: 'sneakers' });
  assert.deepEqual(G.gearOf({ head: 'cowboy', face: 'shades', neck: 'bowtie' }), { head: 'cowboy', face: 'shades' });   // (two at most)
  assert.equal(G.gearOf({ hat: 'blue', mitts: 'purple' }), null);       // (a look from the first version: nothing)
  assert.equal(G.gearOf({}), null);
  assert.equal(G.gearOf('tophat'), null);
  // the rules take the same pieces, spot by spot, and never three
  const rules = readFileSync(new URL('../../database.rules.json', import.meta.url), 'utf8');
  for (const s of G.GEAR_SPOTS) assert.ok(rules.includes(`"${s}": { ".validate": "newData.isString() && newData.val().matches(/^(${G.gearIds(s).join('|')})$/)" }`), s);
  assert.match(rules, /newData.child\('neck'\).exists\(\) && newData.child\('hands'\).exists\(\) && newData.child\('feet'\).exists\(\)\)/);
  assert.match(rules, /"gear": \{\s+"\$uid": \{[^]*?!\(newData.child\('head'\).exists\(\) && newData.child\('face'\).exists\(\) && newData.child\('neck'\).exists\(\)\)/);
});

test('a tap: on, off, a swap within its spot, and no third piece', () => {
  assert.deepEqual(G.gearTap(null, 'tophat'), { head: 'tophat' });
  assert.deepEqual(G.gearTap({ head: 'tophat' }, 'tophat'), {});
  assert.deepEqual(G.gearTap({ head: 'tophat' }, 'cowboy'), { head: 'cowboy' });            // (never two hats)
  assert.deepEqual(G.gearTap({ head: 'tophat' }, 'scarf'), { head: 'tophat', neck: 'scarf' });
  assert.equal(G.gearTap({ head: 'tophat', neck: 'scarf' }, 'mitts'), null);                // (two on: the rest wait)
  assert.deepEqual(G.gearTap({ head: 'tophat', neck: 'scarf' }, 'bowtie'), { head: 'tophat', neck: 'bowtie' });
  assert.equal(G.gearTap(null, 'cape'), null);
});

test('every character wears its side\'s look; none, nothing extra', () => {
  G.setGear(null, null);
  assert.doesNotMatch(toonG('X'), /class="gear"/);
  G.setGear({ head: 'beanie', face: 'glasses' }, null);
  assert.match(toonG('X'), /class="gear"/);
  assert.match(toon('X'), /#3b7dd8/);
  assert.doesNotMatch(toonG('O'), /class="gear"/);
  assert.doesNotMatch(toon('X', null), /class="gear"/);          // (a look given: that one)
  G.setGear(null, null);
});

test('who wears what: online by account, vs Computer this player\'s side, never Same phone or the menus or while hidden', () => {
  A.acct.user = { uid: 'me1' }; A.acct.premium = { via: 'admin', at: 1, until: null };
  NG.setMyGear({ head: 'cowboy' });
  state.online = null; state.cpu = 'O'; state.screen = 'board';
  R.setPremiumLive(false); A.acct.admin = false;
  assert.deepEqual(NG.gearFor(), { X: null, O: null });
  R.setPremiumLive(true);
  assert.deepEqual(NG.gearFor(), { X: { head: 'cowboy' }, O: null });
  state.screen = 'menu';
  assert.deepEqual(NG.gearFor(), { X: null, O: null });
  state.screen = 'board'; state.cpu = null;
  assert.deepEqual(NG.gearFor(), { X: null, O: null });       // (two on one phone)
  state.cpu = 'X'; A.acct.premium = null;
  assert.deepEqual(NG.gearFor(), { X: null, O: null });       // (premium gone: the look stays stored but is not worn)
  state.cpu = null;
});

test('Your look: the hub panel only while premium shows; the picker locked without premium; two at most', () => {
  R.setPremiumLive(true);
  A.acct.user = { uid: 'me1' }; A.acct.premium = null;
  P.setProf({ uid: 'me1', user: { username: 'sam', joined: 1 }, hist: [], local: null });
  state.screen = 'profgear';
  let h = P.renderProfGear();
  assert.match(h, /Go premium/);
  assert.match(h, /data-act="gear-set"[^>]*disabled/);
  A.acct.premium = { via: 'admin', at: 1, until: null };
  NG.setMyGear({ neck: 'scarf' });
  h = P.renderProfGear();
  assert.doesNotMatch(h, /Go premium/);
  assert.doesNotMatch(h, /Worn in your matches|at a time|gearhint|<small>/);   // (Jared, December 2026: no subtitle, no hint under the cards)
  assert.match(h, /data-item="scarf" aria-pressed="true"/);
  assert.match(h, /data-item="bowtie"[^>]*swaps with Scarf[^>]*>.*?Swap/);
  assert.equal((h.match(/data-act="gear-set"/g) || []).length, 10);
  assert.doesNotMatch(h, /gcard wait/);
  NG.setMyGear({ neck: 'scarf', head: 'tophat' });
  h = P.renderProfGear();
  assert.equal((h.match(/class="gcard wait"/g) || []).length, 5);       // (glasses, shades, mittens, boots, sneakers wait; the other hats and the bow tie swap)
  assert.equal(NG.tapGear('mitts'), false);                    // (no third piece)
  // where a game starts, this player's own character wears the look; the computer's never
  if (S.renderSetup) {
    state.setup.vs = 'cpu'; state.setup.vsCpu = Object.assign({}, state.setup.vsCpu, { pick: 'X' }); state.screen = 'setup';
    const hs = S.renderSetup();
    assert.equal((hs.match(/class="gear"/g) || []).length, 1, 'Play Computer: you alone');
    A.acct.premium = null;
    assert.doesNotMatch(S.renderSetup(), /class="gear"/);
    A.acct.premium = { via: 'admin', at: 1, until: null };
  }
  R.setPremiumLive(false); A.acct.admin = false;
  assert.equal(NG.myGear(), null);
  state.screen = 'profile';
  assert.doesNotMatch(P.renderProfile(), /prof-gear/);
  R.setPremiumLive(true);
  assert.match(P.renderProfile(), /data-act="prof-gear"/);
  assert.match(P.renderProfile(), /data-act="prof-gear"[^>]*><b>Your look<i class="prembadge">★ Premium<\/i><\/b><i class="phgo"/, 'the Premium tag rides in the Your look bar, which ends in an arrow');
});
