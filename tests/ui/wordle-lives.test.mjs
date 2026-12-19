// Five Letters' guesses left (December 2026, as Higher/Lower's): a "Guesses left" caption over each player's count.
// This phone's player on their last guess is warned in that line, and once out of guesses is told so with the
// keyboard shut (the other plays on alone). Rendered in Node, the browser stubbed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const stub = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === 'length' ? 0 : stub()), apply: () => stub(), construct: () => stub(), set: () => true });
for (const k of ['document', 'window', 'localStorage', 'sessionStorage', 'navigator', 'location', 'history', 'matchMedia', 'requestAnimationFrame', 'cancelAnimationFrame', 'Element', 'HTMLElement', 'CSS', 'AudioContext', 'Image', 'getComputedStyle']) {
  try { Object.defineProperty(globalThis, k, { value: stub(), configurable: true, writable: true }); } catch (e) { /* (kept) */ }
}
const require = createRequire(import.meta.url);
const E = require('../engine.js');
const view = await import('../../src/games/wordle/view.js');
const { state } = await import('../../src/ui/app.js');
const { renderMini } = await import('../../src/ui/mini.js');
const { explainOf } = await import('../../src/ui/explainer.js');
const { GAMES } = await import('../../src/games/index.js');
GAMES.wordle.view = view;

const g = E.makeRng('wl');
function match() {
  Object.assign(state, E.newMatch(E.makeRng('wordle-lives'), { games: ['wordle'], vs: 'cpu' }), { screen: 'mini', zoom: 0, cpu: 'O', sc: null, flash: null, done: null, spot: null, winner: null, online: null, turn: 'X', draft: '', notice: null });
  state.setup.vs = 'cpu'; state.setup.names = { X: 'Xena', O: 'Olaf' };
  const m = state.squares[0].mini; m.word = 'CRANE';
  return m;
}

test('Five Letters: plain counts and a "Guesses left" caption, the last-guess warning, then out of guesses with the keys shut', () => {
  const m = match();
  let html = renderMini(state.squares[0]);
  const OPEN = /class="key[^"]*"[^>]*data-k="[A-Z]"(?![^>]*disabled)/;
  assert.match(html, OPEN, 'the keys open');
  assert.match(html, /class="hlcap">Guesses left</); assert.equal((html.match(/class="gleft" aria-label="[XO]: 5 guesses left">5</g) || []).length, 2);
  assert.doesNotMatch(html, /hlives|class="hlh"/);
  for (const w of ['SLATE', 'MOUNT', 'BRICK', 'FUDGY']) E.applyMove(m, 'X', w, g);
  html = renderMini(state.squares[0]);
  assert.match(html, /hlcap wwarn">Last guess — miss and you're out here\./);
  E.applyMove(m, 'X', 'PLUMB', g);
  html = renderMini(state.squares[0]);
  assert.match(html, /hlcap wwarn">Out of guesses here\./);
  assert.doesNotMatch(html, OPEN, 'no letter key open');
  state.turn = 'O';
  html = renderMini(state.squares[0]);
  assert.match(html, /class="hlcap">Guesses left</, 'the other player is not warned');
  assert.match(explainOf('wordle').win, /can't guess here again/);
  for (const display of [html, view.miniature(m)]) {
    assert.match(display, /aria-label="X: 0 guesses left">0</);
    assert.match(display, /aria-label="O: 5 guesses left">5</);
    assert.doesNotMatch(display, /hlives|class="hlh"/);
  }
});
