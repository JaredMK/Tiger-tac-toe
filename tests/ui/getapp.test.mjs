// "Get the iPhone app" (src/ui/getapp.js): on the web the main menu's foot and the results carry the App Store link, each with
// its own campaign; index.html carries Safari's App Store banner, which the app's build takes out (scripts/build-app.js).
// (The app itself and the offline demo show neither: NATIVE and DEMO, held by tests/ui/demo.test.mjs for the demo.)
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const stub = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === 'length' ? 0 : stub()), apply: () => stub(), construct: () => stub(), set: () => true });
for (const k of ['window', 'document', 'localStorage', 'sessionStorage', 'navigator', 'location', 'history', 'matchMedia', 'requestAnimationFrame', 'cancelAnimationFrame', 'Element', 'HTMLElement', 'CSS', 'AudioContext', 'Image', 'getComputedStyle']) {
  try { Object.defineProperty(globalThis, k, { value: stub(), configurable: true, writable: true }); } catch (e) { /* (kept) */ }
}
const require = createRequire(import.meta.url);
const { getAppLink, getAppOn } = await import('../../src/ui/getapp.js');
const { renderMenu } = await import('../../src/ui/screens/menu.js');
(await import('../../src/ui/onboard.js')).obState.done = true;
const { renderWin } = await import('../../src/ui/screens/win.js');
const { state } = await import('../../src/ui/app.js');

const link = ct => new RegExp(`<a class="getapp [a-z]+" href="https://apps\\.apple\\.com/app/apple-store/id6841026107\\?pt=129342784&amp;ct=${ct}&amp;mt=8" target="_blank" rel="noopener noreferrer"[^>]*>.*Get the iPhone app</span></a>`);

test('the web shows the link, each place with its own campaign', () => {
  assert.equal(getAppOn(), true);
  assert.match(getAppLink('menu'), link('web-menu'));
  assert.match(getAppLink('results'), link('web-results'));
});

test('the main menu foot and the results carry it', () => {
  assert.match(renderMenu(), link('web-menu'));
  state.winner = 'X'; state.winReason = 'line'; state.screen = 'win';
  assert.match(renderWin(), link('web-results'));
});

test("Safari's App Store banner is on the site and out of the app's build", () => {
  const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
  assert.match(html, /<meta name="apple-itunes-app" content="app-id=6841026107">/);
  const { appHead } = require('../../scripts/build-app.js');
  const app = appHead(html, 'production', true);
  assert.doesNotMatch(app, /apple-itunes-app/);
  assert.match(app, /<meta name="ttc-env" content="production">/);
});
