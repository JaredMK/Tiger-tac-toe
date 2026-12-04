// The offline demo's screens (src/ui/demo.js: DEMO, set by the demo page's window.TTC_DEMO): the menu has Play Computer, How to
// play, Settings and "Get the full game on iPhone" (a link, so it opens a new tab from inside an iframe), and no friend, Find
// Match, login, lineup or privacy; the results carry the same link; no account prompt after a match. Run here with DEMO on (a
// process of its own: the flag is read once at load); every other test file runs with it off, which is what holds the game's
// own screens as they were (tests/ui/account-privacy.test.mjs, sharecard.test.mjs and the rest).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const stub = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === 'length' ? 0 : stub()), apply: () => stub(), construct: () => stub(), set: () => true });
const windowStub = new Proxy({}, { get: (t, k) => (k === 'TTC_DEMO' ? true : stub()), set: () => true });
for (const k of ['document', 'localStorage', 'sessionStorage', 'navigator', 'location', 'history', 'matchMedia', 'requestAnimationFrame', 'cancelAnimationFrame', 'Element', 'HTMLElement', 'CSS', 'AudioContext', 'Image', 'getComputedStyle']) {
  try { Object.defineProperty(globalThis, k, { value: stub(), configurable: true, writable: true }); } catch (e) { /* (kept) */ }
}
Object.defineProperty(globalThis, 'window', { value: windowStub, configurable: true, writable: true });
const require = createRequire(import.meta.url);
const E = require('../engine.js');
const { DEMO, STORE_URL, storeLink } = await import('../../src/ui/demo.js');
const { renderMenu } = await import('../../src/ui/screens/menu.js');
const { renderWin } = await import('../../src/ui/screens/win.js');
const { askMatchDone, askShowing, endKey } = await import('../../src/ui/acctask.js');
(await import('../../src/ui/onboard.js')).obState.done = true;
const { acct: ACCT } = await import('../../src/net/accounts.js');
const MM = await import('../../src/net/matchmaking.js');
const { state } = await import('../../src/ui/app.js');

const STORE = 'https://apps.apple.com/app/apple-store/id6841026107?pt=129342784&ct=share&mt=8';
const LINK = /<a class="pn [a-z ]*demostore" href="https:\/\/apps\.apple\.com\/app\/apple-store\/id6841026107\?pt=129342784&amp;ct=share&amp;mt=8" target="_blank" rel="noopener noreferrer"[^>]*>.*?<b>Get the full game on iPhone<\/b><\/a>/;

test('the flag is on here, and the link is the App Store page, a new tab, no opener', () => {
  assert.equal(DEMO, true);
  assert.equal(STORE_URL, STORE);
  assert.match(storeLink('c', 3), LINK);
  assert.doesNotMatch(storeLink(), /data-act/, 'a plain link: no handler of the page takes it');
});

test('the menu: Play Computer, the App Store link, How to play, Settings; nothing of friends, Find Match, login, lineup or privacy', () => {
  Object.assign(state, E.newMatch(E.makeRng('menu'), { games: ['ttt'] }), { screen: 'menu', winner: null, online: null });
  MM.setFindOn(true); ACCT.admin = true;                      // (an admin's menu would offer Find Match: not here)
  const html = renderMenu();
  const acts = [...html.matchAll(/data-act="([^"]+)"/g)].map(m => m[1]);
  assert.deepEqual(acts.filter(a => ['cpu-go', 'friend-go', 'find-go', 'howto', 'settings', 'login', 'profile', 'leaderboard', 'lineup', 'first-go'].includes(a)), ['cpu-go', 'howto', 'settings']);
  assert.match(html, /<b>New match<\/b>/, 'the button starts a new match at once (src/ui/input.js: no setup screen in the demo)');
  assert.match(html, LINK);
  assert.ok(html.indexOf('data-act="cpu-go"') < html.search(LINK) && html.search(LINK) < html.indexOf('data-act="howto"'), 'under Play Computer, over How to play');
  assert.doesNotMatch(html, /lucard|class="privacy"|Privacy|Play a Friend|Find Match/);
  ACCT.admin = false;
});

test('the results carry the link (the match is over: Rematch stays), and no account is ever asked for', () => {
  const st = E.newMatch(E.makeRng('win'), { games: ['ttt'] });
  for (const k of [0, 1, 2]) st.squares[k].owner = 'X';
  Object.assign(st, { winner: 'X', winReason: 'line', winLine: [0, 1, 2], counts: { X: 3, O: 0 }, screen: 'win', online: null, cpu: 'O', lock: null, done: null, flash: null });
  Object.assign(state, st);
  const html = renderWin();
  assert.match(html, LINK);
  assert.match(html, /data-act="rematch"[^>]*>.*?<b>Play again!<\/b>/s, 'the big button is Play again!');
  assert.doesNotMatch(html, /Best of 3|Decider|Rematch!/, 'no best-of-3 in the demo');
  for (let n = 0; n < 6; n++) { askMatchDone('m' + n); assert.equal(askShowing('m' + n), false, `match ${n}`); }   // (a guest is asked to create an account after their 2nd match: never in the demo)
  assert.doesNotMatch(renderWin(), /acctask|Create account/);
  assert.equal(typeof endKey(state), 'string');
});

test('what the demo only hides is hidden by its stylesheet: Settings\' support and account, the report button, the Mini-games row, the share', () => {
  const css = readFileSync(new URL('../../src/demo/demo.css', import.meta.url), 'utf8');
  for (const sel of ['.demo .sethelp', '.demo .acctrow', '.demo .repbtn', '.demo .gsum', '.demo [data-act="share-result"]']) assert.ok(css.includes(sel), sel);
  assert.match(css, /\.demo \.cc \.pn\.demostore > b \{[^}]*overflow: visible; text-overflow: clip; white-space: normal;/, 'the link\'s words wrap, never an ellipsis');
});
