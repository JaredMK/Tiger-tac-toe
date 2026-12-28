// "Match point!" on the main board (Jared, December 2026): a burst that pops over the square for a moment every few
// seconds, never a caption that stays over the scores; one beat for the whole board, kept through redraws.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';

const stub = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === 'length' ? 0 : stub()), apply: () => stub(), construct: () => stub(), set: () => true });
for (const k of ['document', 'window', 'localStorage', 'sessionStorage', 'navigator', 'location', 'history', 'matchMedia', 'requestAnimationFrame', 'cancelAnimationFrame', 'Element', 'HTMLElement', 'CSS', 'AudioContext', 'Image', 'getComputedStyle']) {
  try { Object.defineProperty(globalThis, k, { value: stub(), configurable: true, writable: true }); } catch (e) { /* (kept) */ }
}
const E = createRequire(import.meta.url)('../engine.js');
const { state } = await import('../../src/ui/app.js');
const { mpPopAt, renderBoard } = await import('../../src/ui/board.js');
const CSS = fs.readFileSync(new URL('../../src/ui/comic.css', import.meta.url), 'utf8');
const owners = s => [...s].map(c => ({ owner: c === '-' ? null : c }));

test('the beat starts when a square newly becomes match point, after the claim\'s stamp, and holds through redraws', () => {
  mpPopAt(owners('---------'), 0);
  assert.equal(mpPopAt(owners('XX-------'), 1000, 700), 1700);
  assert.equal(mpPopAt(owners('XX-------'), 5000), 1700, 'a redraw keeps it');
  assert.equal(mpPopAt(owners('XX-OO----'), 9000), 9000, 'another match point: both pop together');
  assert.equal(mpPopAt(owners('XX-OOX---'), 9500), 9000, 'one blocked: the other keeps its beat');
});

test('the board: a burst on each match point square alone, in the color of whoever could win there', () => {
  Object.assign(state, E.newMatch(E.makeRng('mp'), { games: ['ttt', 'c4', 'hilo'] }), { screen: 'board', zoom: null, cpu: null, sc: null, flash: null, done: null, spot: null, winner: null, online: null });
  assert.doesNotMatch(renderBoard(), /mppop/);
  for (const i of [0, 1]) state.squares[i].owner = 'X';
  assert.equal((renderBoard().match(/class="mppop X"[^>]*data-fx="/g) || []).length, 1);
  for (const i of [5, 8]) state.squares[i].owner = 'O';
  const html = renderBoard();
  assert.equal((html.match(/class="mppop XO"/g) || []).length, 1);
  assert.match(html, /url\(#mpg2\)/, 'both colors');
});

test('it goes away between pops, and still shows with reduced motion', () => {
  assert.match(CSS, /\.mppop \{[^}]*opacity: 0; animation: mppop 4\.5s linear infinite/);
  assert.match(CSS, /28%, 100% \{ opacity: 0/);
  assert.match(CSS, /prefers-reduced-motion: reduce\) \{ \.mppop \{ animation: mpshow [^}]*!important/);
});
