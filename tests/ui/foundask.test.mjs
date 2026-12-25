// The founding member offer to a player with no account (ui/foundask.js): who sees it and when, its days, and the same
// words on the results' prompt, the login screen and the perks page while it is open.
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
const { renderMenu } = await import('../../src/ui/screens/menu.js');
const F = await import('../../src/ui/foundask.js');
const P = await import('../../src/ui/perks.js');
const OB = await import('../../src/ui/onboard.js');
const R = await import('../../src/net/releases.js');
const { acct } = await import('../../src/net/accounts.js');
const { state } = await import('../../src/ui/app.js');
const { KEY } = await import('../../src/ui/config.js');
const { renderLogin } = await import('../../src/ui/screens/account.js');

const DAY = 86400000, NOW = Date.parse('2026-12-23T17:00:00Z');
function guest() {
  store.clear(); F._foundReset(); P._perksReset();
  OB.obState.quiet = false; OB.firstOver(); state.screen = 'menu';
  acct.user = null; acct.profile = null; acct.admin = false; acct.premium = null;
  R.setPremiumLive(true); R.setFoundersOn(true); R.setPremiumSale(null);
}
const card = (now = NOW, screen = 'menu', covered = false) => F.renderFoundAsk(screen, covered, now);

test('a guest who has played is offered it on the main menu', () => {
  guest();
  const html = card();
  assert.match(html, /role="dialog"/);
  assert.match(html, /Become a founding member/);
  assert.match(html, /by <b>January 1<\/b> and get <b>Premium free/);
  for (const a of ['found-join', 'perks', 'found-not']) assert.match(html, new RegExp(`data-act="${a}"`));
  assert.equal(card(NOW, 'board'), '');
  assert.equal(card(NOW, 'menu', true), '', 'never over another card');
});

test('nobody else: an account, one had before, Premium hidden, the switch held, too late, a first visit, the checks', () => {
  guest(); acct.user = { uid: 'u1', isAnonymous: false }; assert.equal(card(), '');
  guest(); R.setFoundersOn(false); assert.equal(card(), '');
  guest(); R.setPremiumLive(false); assert.equal(card(), '');
  guest(); assert.equal(card(F.FOUND_END), ''); assert.notEqual(card(F.FOUND_END - 1), '');
  guest(); R.setPremiumSale(NOW); assert.equal(card(), '', 'paid Premium is open');
  guest(); OB.obState.quiet = true; assert.equal(card(), '');
  guest(); assert.notEqual(card(), ''); store.set(KEY + '.acct', '1'); assert.equal(card(), '', 'logged out, but has an account');
});

test("the main menu's callout: to anyone with no account, a first visit too, until the last day is over", t => {
  t.mock.timers.enable({ apis: ['Date'], now: NOW });
  guest();
  const menu = renderMenu();
  assert.match(menu, /class="fdcall" data-act="perks"/);
  assert.match(menu, /Free Premium!.*Create an account by <strong>January 1<\/strong>/);
  guest(); OB._firstReset?.(); OB.obState.began = false; OB.obState.done = false; OB.obState.n = 0;
  assert.equal(OB.firstVisit(null), true);
  assert.match(renderMenu(), /data-act="first-go"[^]*class="fdcall"[^]*class="firstlog"/, 'under Play');
  assert.equal(card(), '', 'the big card is never on a first visit');
  guest(); acct.user = { uid: 'u1', isAnonymous: false }; assert.doesNotMatch(renderMenu(), /fdcall/);
  guest(); R.setFoundersOn(false); assert.doesNotMatch(renderMenu(), /fdcall/);
  guest();
  assert.notEqual(F.foundCallout(1, Date.parse('2027-01-02T04:59:00Z')), '', 'all of January 1 in New York');
  assert.equal(F.foundCallout(1, Date.parse('2027-01-02T05:00:00Z')), '');
});

test('put away, it comes back after 3 days and on each of the last two days', () => {
  const at = NOW;
  assert.equal(F.foundDue(0, at), true);
  assert.equal(F.foundDue(at, at + 2 * DAY), false);
  assert.equal(F.foundDue(at, at + 3 * DAY), true);
  const dPrev = F.FOUND_END - 2 * DAY, dLast = F.FOUND_END - DAY;
  assert.equal(F.foundDue(dPrev - 3600000, dPrev - 1), false);
  assert.equal(F.foundDue(dPrev - 3600000, dPrev), true, 'the last day but one');
  assert.equal(F.foundDue(dPrev + 1, dLast - 1), false, 'once that day');
  assert.equal(F.foundDue(dPrev + 1, dLast), true, 'the last day');
  assert.equal(F.foundDue(dLast + 1, F.FOUND_END - 1), false);
  guest();
  assert.match(card(dLast), /Last day to be a founding member/);
  F.foundDone(false);
  assert.equal(card(Date.now()), '', 'Not now puts it away');
});

test('the login screen and the perks page say it, and send a guest to sign up', t => {
  t.mock.timers.enable({ apis: ['Date'], now: NOW });
  guest();
  assert.match(renderLogin(false), /by January 1 and get Premium free/);
  P.setPerksOpen(true);
  const page = P.renderPerks('menu');
  assert.match(page, /Free with an account by January 1/);
  assert.match(page, /class="pkfoot"><button[^>]*data-act="found-join"/, 'its sign-up, always in view');
  assert.equal(P.PERKS.every(p => page.includes(p.title)), true, 'what Premium gets you');
  assert.doesNotMatch(page, /perks-go/);
  t.mock.timers.setTime(F.FOUND_END + 1);
  assert.doesNotMatch(renderLogin(false), /January 1/);
  assert.doesNotMatch(P.renderPerks('menu'), /perks-go/, 'nothing for sale yet');
  R.setPremiumSale(NOW);
  assert.match(P.renderPerks('menu'), /data-act="perks-go"/, 'after the deadline: the usual Go premium');
});
