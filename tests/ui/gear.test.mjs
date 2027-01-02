// Accessories (December 2026, premium): the catalogue (ten pieces in five spots, one worn from each spot, never the players' red or yellow), every character drawn with its side's look (ui/art.js toonG), who wears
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
R.setPremiumSale(1);   // (paid Premium is open)
const P = await import('../../src/ui/screens/profile.js');
const { state } = await import('../../src/ui/app.js');
const S = await import('../../src/ui/screens/setup.js');
const { readFileSync } = await import('node:fs');

test('catalogue: 49 pieces, ten in each spot but nine for neck, no red or yellow, a stored look held to its shape, one piece a spot', () => {
  assert.deepEqual(G.GEAR_SPOTS, ['head', 'face', 'neck', 'hands', 'feet']);
  assert.equal(G.GEAR_MAX, 5);
  assert.deepEqual(Object.keys(G.GEAR_ITEMS), ['tophat', 'cowboy', 'beanie', 'wizard', 'chef', 'glasses', 'shades', 'monocle', 'stars', 'goggles', 'scarf', 'bowtie', 'necktie', 'bandana', 'mitts', 'boxing', 'gloves', 'poms', 'foam', 'boots', 'sneakers', 'skates', 'flippers', 'slippers', 'fedora', 'flatcap', 'snapback', 'pompadour', 'bucket', 'aviators', 'rounds', 'browline', 'visor', 'slims', 'chain', 'collar', 'headphones', 'bolo', 'turtleneck', 'fingerless', 'driving', 'drumsticks', 'mic', 'horns', 'hightops', 'western', 'biker', 'twotone', 'platforms']);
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
  assert.deepEqual(G.gearOf({ head: 'cowboy', face: 'shades', neck: 'bowtie', hands: 'mitts', feet: 'boots' }), { head: 'cowboy', face: 'shades', neck: 'bowtie', hands: 'mitts', feet: 'boots' });   // (one from each)
  assert.equal(G.gearOf({ hat: 'blue', mitts: 'purple' }), null);       // (a look from the first version: nothing)
  assert.equal(G.gearOf({}), null);
  assert.equal(G.gearOf('tophat'), null);
  // the rules take the same pieces, spot by spot (one each, by the look's shape)
  const rules = readFileSync(new URL('../../database.rules.json', import.meta.url), 'utf8');
  for (const s of G.GEAR_SPOTS) assert.ok(rules.includes(`"${s}": { ".validate": "newData.isString() && newData.val().matches(/^(${G.gearIds(s).join('|')})$/)" }`), s);
  assert.doesNotMatch(rules, /newData.child\('head'\).exists\(\) && newData.child\('face'\).exists\(\) && newData.child\('neck'\)/);   // (no "two at most" any more)
});

test('a tap: on, off, a swap within its spot; None clears a spot; one from every spot at once', () => {
  assert.deepEqual(G.gearTap(null, 'tophat'), { head: 'tophat' });
  assert.deepEqual(G.gearTap({ head: 'tophat' }, 'tophat'), {});
  assert.deepEqual(G.gearTap({ head: 'tophat' }, 'cowboy'), { head: 'cowboy' });            // (never two hats)
  assert.deepEqual(G.gearTap({ head: 'tophat' }, 'scarf'), { head: 'tophat', neck: 'scarf' });
  assert.deepEqual(G.gearTap({ head: 'tophat', neck: 'scarf' }, 'mitts'), { head: 'tophat', neck: 'scarf', hands: 'mitts' });
  assert.deepEqual(G.gearClear({ head: 'tophat', neck: 'scarf' }, 'head'), { neck: 'scarf' });
  assert.deepEqual(G.gearClear(null, 'feet'), {});
  assert.equal(G.gearClear({ head: 'tophat' }, 'cape'), null);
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

test('Your look: the hub panel only while premium shows; the picker locked without premium; a row a class, None first', () => {
  R.setPremiumLive(true);
  A.acct.user = { uid: 'me1' }; A.acct.premium = null;
  P.setProf({ uid: 'me1', user: { username: 'sam', joined: 1 }, hist: [], local: null });
  state.screen = 'profgear';
  let h = P.renderProfGear();
  assert.match(h, /Go premium/);
  assert.match(h, /data-act="color-set"[^>]*disabled/);                         // (the colors first: tests/ui/colors.test.mjs)
  P.setGearTab('head'); assert.match(P.renderProfGear(), /data-act="gear-set"[^>]*disabled/);
  A.acct.premium = { via: 'admin', at: 1, until: null };
  NG.setMyGear({ neck: 'scarf' });
  h = P.renderProfGear();
  assert.doesNotMatch(h, /Go premium/);
  assert.doesNotMatch(h, /Worn in your matches|at a time|gearhint|<small>/);   // (Jared, December 2026: no subtitle, no hint under the cards)
  P.setGearTab('neck');
  h = P.renderProfGear();
  assert.match(h, /data-item="scarf"[^>]*aria-checked="true"/);
  assert.match(h, /data-item="bowtie"[^>]*aria-checked="false"/);
  // five pieces a class (December 2026, Jared), every one drawn for both characters; a tab a class, one class on show
  for (const sp of G.GEAR_SPOTS) assert.equal(G.gearIds(sp).length, sp === 'neck' ? 9 : 10, sp);                    // (ten a class: five cooler ones added, December 2026)
  for (const id of Object.keys(G.GEAR_ITEMS)) for (const pl of ['X', 'O']) { const d = G.GEAR_ITEMS[id].draw(pl); assert.ok(d.length > 40 && !/NaN|undefined/.test(d), id + ' ' + pl); assert.doesNotMatch(d, /#e5432a|#f6c21b|var\(--[xo]\)/i, id + ': never the players\' red or yellow'); }
  assert.equal((h.match(/data-act="gear-tab"/g) || []).length, 6);                // (color, hat, glasses, neck, hands, shoes)
  assert.match(h, /class="gtab on"[^>]*data-spot="neck"/);
  assert.equal((h.match(/class="gdot"/g) || []).length, 1);                       // (a dot on the class that is worn)
  assert.equal((h.match(/class="grow"/g) || []).length, 1);
  assert.equal((h.match(/data-act="gear-set"/g) || []).length, 10);               // (neck: nine pieces and a None)
  assert.match(h, /class="gcard gnone" data-act="gear-set" data-spot="neck"[^>]*aria-checked="false"/);
  assert.equal(P.setGearTab('cape'), false);
  assert.equal(P.setGearTab('head'), true);
  h = P.renderProfGear();
  assert.match(h, /class="gcard gnone on" data-act="gear-set" data-spot="head"[^>]*aria-checked="true"/);
  assert.match(h, /data-item="wizard"/);
  assert.doesNotMatch(h, /data-item="scarf"/);
  assert.doesNotMatch(h, /Pick up to|gcard wait|Swap/);
  let lk = NG.myGear();
  for (const id of ['tophat', 'shades', 'mitts', 'sneakers']) lk = G.gearTap(lk, id);
  assert.deepEqual(lk, { head: 'tophat', face: 'shades', neck: 'scarf', hands: 'mitts', feet: 'sneakers' });   // (one from each)
  lk = G.gearClear(lk, 'neck');                                // (None for the neck)
  assert.deepEqual(lk, { head: 'tophat', face: 'shades', hands: 'mitts', feet: 'sneakers' });
  assert.equal(G.gearClear(lk, 'cape'), null);
  assert.equal(NG.tapGear('', 'cape'), false);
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
  assert.doesNotMatch(P.renderProfile(), /prof-gear|data-act="perks"/);
  R.setPremiumLive(true);
  assert.match(P.renderProfile(), /data-act="prof-gear"/);
  // the player's X and O at the top right of their profile, wearing their look; a look not theirs to wear, bare
  const pals = () => P.renderProfile().match(/<span class="profpals"[\s\S]*?<\/span><\/div>/)[0];
  assert.equal((pals().match(/class="gear"/g) || []).length, 2);
  A.acct.premium = null;
  assert.equal((pals().match(/class="gear"/g) || []).length, 0);
  A.acct.premium = { via: 'admin', at: 1, until: null };
  assert.match(P.renderProfile(), /data-act="prof-gear"[\s\S]*data-act="perks"[^>]*><b>Premium features</, 'the way back to everything Premium gets you, last');
  assert.match(P.renderProfile(), /data-act="prof-gear"[^>]*><b>Your look<i class="pstar prembadge"[^>]*aria-label="Premium">[\s\S]*?<\/i><\/b><i class="phgo"/, 'the Premium star rides in the Your look bar, which ends in an arrow');
});

test('a claimed square holds the whole dressed character: the drawing grows only as far as the pieces reach', () => {
  const { X, O } = { X: { head: 'wizard', hands: 'poms', feet: 'flippers' }, O: { head: 'cowboy', face: 'shades', neck: 'bandana', hands: 'boxing', feet: 'skates' } };
  for (const id of Object.keys(G.GEAR_ITEMS)) for (const p of ['X', 'O']) assert.equal((G.GEAR_BOUNDS[id] || {})[p]?.length, 4, id + ' ' + p);
  assert.deepEqual(G.fitBox('X', null), [0, 0, 100, 100]);
  assert.deepEqual(G.fitBox('O', { face: 'glasses' }), [0, 0, 100, 100]);
  for (const [p, look] of [['X', X], ['O', O]]) {
    const [x, y, w, h] = G.fitBox(p, look);
    assert.equal(w, h);
    for (const id of Object.values(look)) { const [l, t, r, b] = G.GEAR_BOUNDS[id][p]; assert.ok(l >= x && t >= y && r <= x + w && b <= y + h, `${p} ${id}`); }
  }
});

test('someone else\'s profile: their X and O at the top in their own look, once it is read; changed since, the new one', async () => {
  const C = await import('../../src/net/connect.js');
  const db = { 'pro/pat1': true, 'gear/pat1': { head: 'cowboy' }, 'gear/bob1': { head: 'cowboy' } };
  const read = r => Promise.resolve({ val: () => db[r] ?? null, exists: () => db[r] != null });
  C.setFb({ db: {}, m: { ref: (d, p) => p, get: read } });
  R.setPremiumLive(true); A.acct.user = { uid: 'me1' };
  const settle = () => new Promise(r => setTimeout(r, 20));
  const show = async uid => {
    P.setProf({ uid, own: false, user: { username: uid }, hist: [], opps: [] });
    for (let i = 0; i < 3; i++) { P.renderProfile(); await settle(); }
    return P.renderProfile().match(/<span class="profpals"[\s\S]*?<\/span><\/div>/)[0];
  };
  const before = await show('pat1');
  assert.equal((before.match(/class="gear"/g) || []).length, 2);
  db['gear/pat1'] = { head: 'beanie' };
  NG.gearRefresh('pat1'); await settle();
  assert.notEqual(await show('pat1'), before);
  assert.doesNotMatch(await show('bob1'), /class="gear"/, 'no Premium: plain');
  P.setProf(null); C.setFb(null); NG.gearReset(); R.setPremiumLive(false);
});
