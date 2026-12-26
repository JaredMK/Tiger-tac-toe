// ABC Tac Toe's screen (games/abctac/view.js), rendered in Node with the browser's names stubbed: Draw, then only the
// drawn column's empty cells are buttons; a draw and a mark play from their flash with their sounds inside the rules'
// time; the tiles left; the miniature.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const stub = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === 'length' ? 0 : k === 'matchMedia' ? () => ({ matches: false }) : k === 'getItem' ? () => null : stub()), apply: () => stub(), construct: () => stub() });
for (const k of ['document', 'window', 'localStorage', 'sessionStorage', 'navigator', 'location', 'history', 'requestAnimationFrame', 'cancelAnimationFrame', 'Element', 'HTMLElement', 'CSS', 'AudioContext', 'Image', 'getComputedStyle', 'matchMedia', 'addEventListener', 'removeEventListener', 'ResizeObserver', 'IntersectionObserver', 'MutationObserver', 'performance']) {
  if (k === 'performance' && globalThis.performance) continue;
  try { Object.defineProperty(globalThis, k, { value: stub(), configurable: true, writable: true }); } catch (e) { /* (kept) */ }
}
const E = createRequire(import.meta.url)('../engine.js');
const { state } = await import('../../src/ui/app.js');
const { renderMini } = await import('../../src/ui/mini.js');
const { GAMES } = await import('../../src/games/index.js');
const { SFX } = await import('../../src/audio/sound.js');
const V = await import('../../src/games/abctac/view.js');
const R = await import('../../src/games/abctac/rules.js');
GAMES.abctac.view = V;

function match(o = {}) {
  Object.assign(state, E.newMatch(E.makeRng('abc-ui'), { games: ['abctac'], vs: 'cpu' }), { screen: 'mini', zoom: 4, cpu: 'O', sc: null, flash: null, done: null, spot: null, winner: null, online: null, turn: 'X', lock: null, practice: null });
  state.setup.vs = 'cpu'; state.setup.names = { X: 'Xena', O: 'Computer' };
  return Object.assign(state.squares[4].mini, o);
}
const go = m => { const r = E.playMove(state, 4, m, E.makeRng('p')); assert.ok(r.ok, JSON.stringify(r)); state.flash.at = Date.now(); return state.flash; };
const heard = f => { const a = []; V.sounds(f, (n, at) => a.push([n, at])); return a; };
const cells = h => [...h.matchAll(/<button class="cell[^>]*>/g)].map(x => !/ disabled/.test(x[0]));
const drawOn = h => !/ disabled/.test(h.match(/<button class="abcdraw[^>]*>/)[0]);
const shown = () => { const h = renderMini(state.squares[4]); assert.ok(!/NaN|undefined|\[object/.test(h)); return h; };

test('abctac view: Draw first; then only the drawn column\'s empty cells; neither on the computer\'s turn', () => {
  const m = match(); let h = shown(); assert.ok(drawOn(h)); assert.deepEqual(cells(h).filter(Boolean).length, 0); assert.equal((h.match(/3 tiles left/g) || []).length, 3); assert.match(h, /9 tiles in the bag/);
  const f = go('draw'); h = shown(); assert.ok(!drawOn(h) && !cells(h).some(Boolean), 'nothing while the draw plays'); assert.match(h, /abcfly/);
  assert.deepEqual(heard(f).map(x => x[0]), ['abcShake', 'abcOut', 'abcTurn']); assert.ok(heard(f).every(([n, at]) => SFX[n] && at < R.flashMs(f))); assert.equal(V.hold(f), 0);
  state.flash = null; state.lock = 4; m.cells[m.offer] = 'O'; h = shown();
  assert.deepEqual(cells(h).map((on, i) => (on ? i : -1)).filter(i => i >= 0), [m.offer + 3, m.offer + 6]); assert.ok(!drawOn(h)); assert.match(h, new RegExp(`drew ${'ABC'[m.offer]}`));
  state.turn = 'O'; h = shown(); assert.ok(!drawOn(h) && !cells(h).some(Boolean));
});
test('abctac view: a mark is drawn in its cell alone and its tile goes; a win draws the line', () => {
  match({ cells: ['X', 'X', null, 'O', 'O', null, null, null, null], offer: 2, last: 4 }); const f = go(2), h = shown();
  assert.equal((h.match(/tttmk/g) || []).length, 1); assert.match(h, /abct abk2 gone/); assert.match(h, /tttline draw/); assert.ok(heard(f).every(([n, at]) => SFX[n] && at < R.flashMs(f, 3, true)));
  assert.equal(V.moveText(f, 'Xena'), 'Xena played in C');
  state.flash = null; state.done = null; assert.match(shown(), /tttline/);
});
test('abctac view: during a draw the last mark is not drawn again; the miniature shows the marks and the lit column', () => {
  match({ cells: [null, null, null, null, 'O', null, null, null, null], last: 4 }); go('draw'); assert.ok(!/tttmk/.test(shown()));
  const h = V.miniature({ cells: ['X', null, null, null, 'O', null, null, null, null], offer: 1 }); assert.equal((h.match(/tabm X/g) || []).length, 1); assert.equal((h.match(/tabc abk1/g) || []).length, 2); assert.ok(!/NaN|undefined/.test(h));
  assert.ok(!/tabc abk/.test(V.miniature({ cells: Array(9).fill(null), offer: 1 }, true)));
});
test('abctac miniature: every mark has a color in the stylesheet (markSvgG draws it with none, so without one the square looks blank)', async () => {
  const { readFileSync } = await import('node:fs'); const css = readFileSync(new URL('../../src/ui/styles.css', import.meta.url), 'utf8');
  for (const re of [/\.tabm \.tmk \{ stroke: #fff/, /\.tabm\.O \.tmk \{ stroke: var\(--ink\)/, /\.tabc\.X \{ fill: var\(--x\)/, /\.tabc\.O \{ fill: var\(--o\)/]) assert.match(css, re);
  const h = V.miniature({ cells: ['X', null, null, null, 'O', null, null, null, null], offer: null }); assert.match(h, /tabc X"/); assert.match(h, /tabc O"/);
});
