// The Game lineup's thumbs (ui/rate.js, net/ratings.js), rendered in Node with the browser's names stubbed; and the
// admin's Player ratings card.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const stub = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === 'length' ? 0 : k === Symbol.iterator ? function* () {} : stub()), apply: () => stub(), construct: () => stub(), set: () => true });
const kept = new Map(), store = { getItem: k => (kept.has(k) ? kept.get(k) : null), setItem: (k, v) => kept.set(k, String(v)), removeItem: k => kept.delete(k) };
for (const k of ['document', 'window', 'sessionStorage', 'navigator', 'location', 'history', 'matchMedia', 'requestAnimationFrame', 'cancelAnimationFrame', 'Element', 'HTMLElement', 'CSS', 'AudioContext', 'ResizeObserver', 'addEventListener', 'getComputedStyle', 'Image', 'Audio']) {
  try { Object.defineProperty(globalThis, k, { value: stub(), configurable: true, writable: true }); } catch (e) { /* (kept) */ }
}
Object.defineProperty(globalThis, 'localStorage', { value: store, configurable: true });
createRequire(import.meta.url)('../engine.js');
const R = await import('../../src/net/ratings.js');
const LU = await import('../../src/ui/lineup.js');
const V = await import('../../src/admin/votes.js');

test('each game in rotation has its two thumbs; a rating shows and is kept on the phone', () => {
  LU.setLineupOpen(true);
  const L = LU.lineupNow(), page = () => LU.renderLineup('menu');
  assert.equal(page().split('class="lurate"').length - 1, L.now.length, 'only the games in rotation');
  const t = L.now[0], press = v => new RegExp(`data-t="${t}" data-v="${v}" aria-pressed="true"`);
  assert.doesNotMatch(page(), press('-?1'));
  R.rate(t, -1);
  assert.match(page(), press(-1)); assert.doesNotMatch(page(), press(1));
  assert.match([...kept.values()].join(), new RegExp(`"${t}":\\{"v":-1`));
  R.rate(t, 0);
  assert.doesNotMatch(page(), press('-?1'), 'taken back');
  LU.setLineupOpen(false);
});

test('the admin\'s Player ratings: least liked first, comments escaped, unread said so', () => {
  const o = { names: { c4: 'Four in a Row', war: 'War' }, released: () => true };
  const data = { raters: { a: 'Ann' }, rates: { a: { c4: { v: -1, at: 2, why: 'long', note: '<b>no' }, war: { v: 1, at: 1 } }, b: { c4: { v: 1, at: 1 } }, me: { war: { v: -1, at: 1, own: true } } } };
  const html = V.ratingsCard(data, o);
  assert.ok(html.indexOf('Four in a Row') < html.indexOf('War'));
  assert.match(html, /50% like it/); assert.match(html, /100% like it/);
  assert.match(html, /👎 <b>Ann<\/b> &lt;b&gt;no <span class="note">/); assert.match(html, /👍 <b>Player<\/b> <span class="note">/, 'a plain thumb says who too');
  const linked = V.ratingsCard({ raters: {}, rates: { g: { war: { v: 1, at: 1, g: true, h: 'ab12' } } } }, { ...o, person: n => ({ id: 'd:' + n.h, name: 'Guest <ab12' }) });
  assert.match(linked, /<a href="#players\/d%3Aab12">Guest &lt;ab12<\/a>/, 'a guest by their device, linked and escaped'); assert.match(html, /Takes too long \(1\)/);
  assert.match(V.ratingsCard({ rates: undefined }, o), /unavailable/);
  assert.match(V.ratingsCard({ rates: {} }, o), /No ratings from players yet/);
  assert.doesNotMatch(html, /id="rateMine"[^>]*checked/); assert.match(html, /id="rateMine"/);
  const mine = V.ratingsCard(data, { ...o, mine: true });
  assert.match(mine, /id="rateMine"[^>]*checked/); assert.match(mine, /War<[\s\S]*?👎 <b>1<\/b>/, 'my devices counted when ticked');
  assert.doesNotMatch(html, /👎 <b>1<\/b>[\s\S]*👎 <b>1<\/b>/);
});
