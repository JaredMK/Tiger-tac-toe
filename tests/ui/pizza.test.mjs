// Pizza Chef's screen (games/pizza/view.js), rendered in Node with the browser's names stubbed: the order and its dots, the
// result's words, someone else's attempt timed from the move's flash, its scene at any moment, its sounds, the miniature.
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
const V = await import('../../src/games/pizza/view.js');
const R = await import('../../src/games/pizza/rules.js');
GAMES.pizza.view = V;

function match(o = {}) {
  Object.assign(state, E.newMatch(E.makeRng('pz-ui'), { games: ['pizza'], vs: 'cpu' }), { screen: 'mini', zoom: 4, cpu: 'O', sc: null, flash: null, done: null, spot: null, winner: null, online: null, turn: 'X', lock: null, practice: null });
  state.setup.vs = 'cpu'; state.setup.names = { X: 'Xena', O: 'Computer' };
  return Object.assign(state.squares[4].mini, o);
}
test('pizza view: the order with a dot a cut, Start, the scoring key from the square\'s settings', () => {
  const m = match(), h = renderMini(state.squares[4]);
  assert.match(h, /<b>8<\/b><span>even slices/); assert.equal((h.match(/<em class="pzdots"[^>]*>(.*?)<\/em>/)[1].match(/<i>/g) || []).length, 4);
  assert.match(h, /data-act="pizza-go">Start/); assert.match(h, /94%\+<\/b> = 5/); assert.match(h, /80%\+<\/b> = 1/);
  assert.match(V.miniature(m), /tpzl/);
});
test('pizza view: the computer\'s pizza plays from its flash: a dot a cut, the words as the slices part, its sounds in order', () => {
  match(); state.turn = 'O';
  const t = R.pzHand(state.squares[4].mini, 'O', E.makeRng('h'), 0, () => 0), r = E.playMove(state, 4, { t }, E.makeRng('p')); assert.ok(r.ok); state.flash.at = Date.now();
  const h = renderMini(state.squares[4]), at = R.pzRunMs(state.flash.pz) + R.PZ.beat; assert.match(h, /9\d% even · \+5|100% even · \+5/); assert.equal((h.match(/pzd on late|pzd[^>]*on late/g) || []).length, 4);
  const a = []; V.sounds(state.flash, (n, w) => a.push([n, w])); assert.deepEqual(a.map(x => x[0]), ['go', 'pzCut', 'pzCut', 'pzCut', 'pzCut', 'pzPart', 'stwBest']); assert.equal(a[5][1], at);
  for (const [n] of a) assert.ok(SFX[n], n);
});
test('pizza view: the chef never jumps: round, across, and round the other way', () => {
  const m = match(), c = R.pzCfg(m), st = R.pzStart(m, 'X'), t = [900, 700, 800, 600]; let was = null;
  const spot = s => { const k = s.u < 1 ? 1 - 2 * s.u : 1, a = s.at / 10 * Math.PI / 180; return [Math.sin(a) * k, -Math.cos(a) * k]; };
  for (let T = 0; T < 7000; T += 5) { const p = spot(V.pzScene(c, st, t, T)); if (was) assert.ok(Math.hypot(p[0] - was[0], p[1] - was[1]) < 0.05, `at ${T}`); was = p; }
  assert.equal(V.pzScene(c, st, t, 1e9).part, 1); assert.equal(V.pzEven(6.1), 93);
});
