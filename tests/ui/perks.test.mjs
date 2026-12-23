// The founding members' thank-you and the Premium perks page (ui/perks.js): the card once per account over the main menu,
// only for a founding member who can see Premium; the page over the screen it was opened from.
// Rendered in Node with the browser's names stubbed.
import test from 'node:test';
import assert from 'node:assert/strict';

const stub = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === 'length' ? 0 : stub()), apply: () => stub(), construct: () => stub(), set: () => true });
for (const k of ['document', 'window', 'sessionStorage', 'navigator', 'location', 'history', 'matchMedia', 'requestAnimationFrame', 'cancelAnimationFrame', 'Element', 'HTMLElement', 'CSS', 'AudioContext', 'Image', 'getComputedStyle']) {
  try { Object.defineProperty(globalThis, k, { value: stub(), configurable: true, writable: true }); } catch (e) { /* (kept) */ }
}
const store = new Map();
globalThis.localStorage = { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
await import('../../src/ui/screens/menu.js');
const P = await import('../../src/ui/perks.js');
const OB = await import('../../src/ui/onboard.js');
const { acct } = await import('../../src/net/accounts.js');
const { premiumVisible, setPremiumSale } = await import('../../src/net/releases.js');
const { state } = await import('../../src/ui/app.js');

function member(via, uid = 'u1') {
  P._perksReset(); OB.obState.quiet = false; OB.firstOver(); state.screen = 'menu';
  acct.user = { uid, isAnonymous: false }; acct.profile = { username: 'Sam' };
  acct.admin = true;                                  // (Premium is hidden by default: an admin sees it)
  acct.premium = via ? { on: true, via, at: 1 } : null;
  assert.equal(premiumVisible(), true);
}

test('a founding member is thanked once, over the main menu alone', () => {
  member('early');
  const html = P.renderFounder('menu', false);
  assert.match(html, /role="dialog"/);
  assert.match(html, /Sam, you’re a founding member/);
  assert.match(html, /Premium free/);
  assert.match(html, /data-act="founder-perks"/);
  assert.equal(P.renderFounder('board', false), '');
  assert.equal(P.renderFounder('menu', true), '', 'never over another card');
  P.founderDone(false);
  assert.equal(P.renderFounder('menu', false), '');
  assert.equal(P.perksOpen, false);
  acct.user = { uid: 'u2', isAnonymous: false };
  assert.match(P.renderFounder('menu', false), /founding member/, 'another account on the same device is thanked too');
});

test('nobody else sees it: bought or given Premium, none, suspended, hidden Premium, a first visit, the browser checks', () => {
  for (const via of ['apple', 'admin', null]) { member(via); assert.equal(P.renderFounder('menu', false), '', String(via)); }
  member('early'); acct.premium = { on: false, suspended: true };
  assert.equal(P.renderFounder('menu', false), '');
  member('early'); acct.admin = false;
  assert.equal(P.renderFounder('menu', false), '', 'Premium still hidden');
  member('early'); OB.obState.quiet = true;
  assert.equal(P.renderFounder('menu', false), '');
  member('early'); OB.obState.began = false; OB.obState.done = false;
  assert.equal(P.renderFounder('menu', false), '');
  OB.firstOver();
});

test('its button opens every perk; the page shuts when its screen is left', () => {
  member('early'); P.founderDone(true);
  const html = P.renderPerks('menu');
  assert.equal(html.match(/class="pk-perk"/g).length, P.PERKS.length);
  assert.match(html, /Customize your X and O[\s\S]*Vote for games[\s\S]*unreleased games[\s\S]*Keep the games that left/);
  assert.match(html, /class="pkline">Founding member</);
  assert.doesNotMatch(html, /for life|PRO tag/i);
  assert.doesNotMatch(html, /perks-go/, 'a member is sold nothing');
  assert.equal(P.renderFounder('menu', false), '');
  assert.match(html, /class="luhead"><button class="back" data-act="perks-close">[\s\S]*?<\/svg>Menu<\/button><h1/, 'its Back at the top left, as the profile pages');
  assert.doesNotMatch(html, />Done</);
  assert.equal(P.renderPerks('settings'), '');
  assert.equal(P.perksOpen, false);
});

test('a free player gets the same page with Go premium', () => {
  member(null); P.setPerksOpen(true);
  setPremiumSale(null);
  assert.doesNotMatch(P.renderPerks('menu'), /Go premium/, 'nothing for sale');
  setPremiumSale(1);
  assert.match(P.renderPerks('menu'), /data-act="perks-go"/);
  acct.admin = false;
  assert.equal(P.renderPerks('menu'), '', 'gone with Premium hidden');
});
