// Wall Race's wall placing (games/walls/view.js, December 2026): a tap on a gap drafts a wall (a ghost in the mover's
// colour over that gap and the next), the same gap again or Slide moves it to the other wall over that gap, Cancel drops
// it, Place wall sends it; the controls' room is always kept. Rendered in Node with the browser's names stubbed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const stub = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === 'length' ? 0 : k === 'matchMedia' ? () => ({ matches: false }) : k === 'getItem' ? () => null : stub()), apply: () => stub(), construct: () => stub(), set: () => true });
for (const k of ['document', 'window', 'localStorage', 'sessionStorage', 'navigator', 'location', 'history', 'requestAnimationFrame', 'cancelAnimationFrame', 'Element', 'HTMLElement', 'CSS', 'AudioContext', 'Image', 'getComputedStyle']) {
  try { Object.defineProperty(globalThis, k, { value: stub(), configurable: true, writable: true }); } catch (e) { /* (kept) */ }
}
const require = createRequire(import.meta.url);
const E = require('../engine.js');
const { state } = await import('../../src/ui/app.js');
const { renderMini } = await import('../../src/ui/mini.js');
const { GAMES } = await import('../../src/games/index.js');
const V = await import('../../src/games/walls/view.js');
const { wallSteps } = await import('../../src/games/walls/rules.js');
GAMES.walls.view = V;

function match() {
  Object.assign(state, E.newMatch(E.makeRng('walls-ui'), { games: ['walls'], vs: 'cpu' }), { screen: 'mini', zoom: 0, cpu: 'O', sc: null, flash: null, done: null, spot: null, winner: null, online: null, turn: 'X', lock: null });
  state.setup.vs = 'cpu'; state.setup.names = { X: 'Xena', O: 'Computer' };
  return state.squares[0].mini;
}
const el = d => ({ dataset: d });
const ghost = html => { const m = html.match(/class="wlw ghost (h|v) X" style="([^"]+)"/); return m && [m[1], m[2]]; };

test('a gap is a draft, never a move; the controls are kept and greyed until a wall is drafted', () => {
  const mini = match(); let html = renderMini(state.squares[0]);
  assert.ok(html.includes('data-act="wl-gap"'), 'the gaps are buttons');
  assert.ok(!/class="wlg[^"]*"[^>]*data-act="move"/.test(html), 'no gap sends a move');
  assert.ok(/data-act="wl-place" disabled/.test(html) && /data-act="wl-cancel" disabled/.test(html), 'Place wall and Cancel greyed');
  assert.equal(ghost(html), null);
  V.actions['wl-gap'](el({ o: 'h', r: '1', c: '2' }));
  html = renderMini(state.squares[0]);
  assert.deepEqual(ghost(html), ['h', 'grid-row:4;grid-column:5 / span 3'], 'the wall runs on to the right of the gap tapped');
  assert.ok(!/data-act="wl-place" disabled/.test(html), 'Place wall live');
  V.actions['wl-gap'](el({ o: 'h', r: '1', c: '2' }));
  assert.deepEqual(ghost(renderMini(state.squares[0])), ['h', 'grid-row:4;grid-column:3 / span 3'], 'the same gap again: the wall to its left');
  V.actions['wl-slide']();
  assert.deepEqual(ghost(renderMini(state.squares[0])), ['h', 'grid-row:4;grid-column:5 / span 3'], 'Slide: back again');
  V.actions['wl-cancel']();
  html = renderMini(state.squares[0]);
  assert.equal(ghost(html), null, 'Cancel drops it'); assert.equal(mini.walls.length, 0, 'nothing placed');
});

test('the edge gap goes back the other way; a vertical gap runs down; Place wall plays exactly the ghost', () => {
  const mini = match();
  V.actions['wl-gap'](el({ o: 'h', r: '0', c: String(mini.n - 1) }));
  assert.deepEqual(ghost(renderMini(state.squares[0])), ['h', `grid-row:2;grid-column:${2 * (mini.n - 2) + 1} / span 3`]);
  assert.match(renderMini(state.squares[0]), /data-act="wl-slide" disabled/, 'one wall covers an edge gap: no Slide');
  V.actions['wl-gap'](el({ o: 'v', r: '2', c: '1' }));
  assert.deepEqual(ghost(renderMini(state.squares[0])), ['v', 'grid-column:4;grid-row:5 / span 3']);
  assert.deepEqual(V.gapWalls(mini, 'v', 2, 1), [['v', 2, 1], ['v', 1, 1]]);
  V.actions['wl-place']();
  assert.deepEqual(mini.walls, [['v', 2, 1]], 'the ghost is the wall placed');
  assert.equal(mini.left.X, E.tune(mini).walls - 1);
});

test('a step is a draft too: the ghost pawn, taken back on a second tap, sent by Move (December 2026, as in Hex)', () => {
  const mini = match(); const from = mini.at.X.slice();
  let html = renderMini(state.squares[0]);
  assert.ok(html.includes('data-act="wl-step"') && !/class="wlc[^"]*way[^"]*"[^>]*data-act="move"/.test(html), 'a step square drafts, never sends');
  const [r, c] = wallSteps(mini, 'X')[0];
  V.actions['wl-step'](el({ r: String(r), c: String(c) }));
  html = renderMini(state.squares[0]);
  assert.ok(html.includes('wlghost') && html.includes(' pend"'), 'the ghost pawn on its square');
  assert.match(html, /data-act="wl-place">Move</, 'Move live');
  V.actions['wl-step'](el({ r: String(r), c: String(c) }));
  assert.ok(!renderMini(state.squares[0]).includes('wlghost'), 'the same square again takes it back');
  assert.deepEqual(mini.at.X, from, 'nothing moved');
  V.actions['wl-step'](el({ r: String(r), c: String(c) }));
  V.actions['wl-gap'](el({ o: 'h', r: '1', c: '2' }));
  html = renderMini(state.squares[0]);
  assert.ok(!html.includes('wlghost') && ghost(html), 'a gap replaces the step with a wall');
  V.actions['wl-step'](el({ r: String(r), c: String(c) }));
  V.actions['wl-place']();
  assert.deepEqual([mini.at.X, mini.walls.length], [[r, c], 0], 'Move plays the step drafted');
});
