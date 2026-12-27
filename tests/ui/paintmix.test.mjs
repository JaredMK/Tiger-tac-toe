// Paint Mix's screen after a mix (games/paintmix/view.js), rendered in Node with the browser's names stubbed: the result is the
// percent and the scoring chip it earns, never a sentence; with several mixes per turn a mix that isn't perfect offers exactly
// Try again and Finalize; Try again is this phone's draft alone (the bowl back, Keep N% to finalize the mix made); a perfect
// match offers no choice; nothing is live on the other side's turn.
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
const V = await import('../../src/games/paintmix/view.js');
const R = await import('../../src/games/paintmix/rules.js');
GAMES.paintmix.view = V;
const T = 'paintmix';

function match(seed, moves) {
  Object.assign(state, E.newMatch(E.makeRng(T + seed), { games: [T], vs: 'cpu' }), { screen: 'mini', zoom: 4, cpu: 'O', sc: null, flash: null, done: null, spot: null, winner: null, online: null, turn: 'X', lock: null, practice: null });
  state.setup.vs = 'cpu'; state.setup.names = { X: 'Xena', O: 'Computer' };
  const m = state.squares[4].mini; m.tune = Object.assign({}, m.tune, { moves }); return m;
}
const rng = E.makeRng('pm-ui');
// a recipe by what it scores against the mover's target: a band (points), none (0) or the perfect match
function recipe(m, p, want) {
  const c = R.paintCfg(m), t = R.paintTarget(m, p).c;
  for (const x of R.paintAll(c.squirts)) { const s = R.paintScore(c, R.paintMix(x), t); if (want === 'perfect' ? s.pct === 100 : want === 'none' ? s.pts === 0 && s.pct > 30 : s.pts > 0 && s.pct < 100) return x; }
  assert.fail('no recipe: ' + want);
}
function play(mv) { const r = E.playMove(state, 4, mv, rng); assert.ok(r.ok, JSON.stringify([mv, r])); r.again = state.flash.kind === 'again'; state.flash.at = Date.now() - 60000; const h = renderMini(state.squares[4]); return { r, h, l: state.flash.pm }; }
const settle = (again, p) => { state.flash = null; state.done = null; if (!again) state.turn = p === 'X' ? 'O' : 'X'; return renderMini(state.squares[4]); };
const btns = h => (h.match(/<div class="cbtns[^"]*">.*?<\/div>/s) || [''])[0];
const live = (h, sel) => (h.match(new RegExp('<button[^>]*' + sel + '[^>]*>', 'g')) || []).filter(b => !/ disabled/.test(b)).length;
const pctOf = (h, n) => new RegExp(`<span class="pmpct">(<b[^>]*>)?${n}(</b>)?%</span>`).test(h);
const WORDS = /worth nothing|no points|Change it|or finish/i;

test('paint mix view: a mix out of every band shows the percent and 0 pts, no chip lit, then Try again and Finalize', () => {
  const m = match('a', 2), { r, l } = play(recipe(m, 'X', 'none')); assert.ok(l.open && r.again, 'the mix stays open');
  const h = settle(true, 'X');
  assert.ok(pctOf(h, l.pct), 'the percent'); assert.ok(/class="pmpts no">0 pts</.test(h), '0 pts');
  assert.ok(!/class="pmk hit/.test(h), 'no chip lit'); assert.ok(!WORDS.test(h), 'no sentences');
  const b = btns(h); assert.equal((b.match(/<button/g) || []).length, 2, 'two buttons'); assert.ok(/Try again/.test(b) && /Finalize/.test(b));
  assert.equal(live(b, 'data-act="pm-edit"'), 1); assert.equal(live(b, 'data-act="move"'), 1); assert.ok(b.includes(`data-m='"done"'`), 'Finalize sends done');
  assert.equal(live(h, 'data-act="pm-add"'), 0, 'the pots wait for Try again');
});
test('paint mix view: a mix in a band lights its chip and says its points; Finalize scores them the same way', () => {
  const m = match('b', 2), { l } = play(recipe(m, 'X', 'band')), h = settle(true, 'X');
  assert.ok(new RegExp(`class="pmpts pend">${l.pts} pts?<`).test(h), 'the points it would get'); assert.equal((h.match(/class="pmk hit/g) || []).length, 1, 'one chip lit');
  const d = play('done'); assert.ok(d.l.done && !d.r.again);
  assert.ok(pctOf(d.h, l.pct) && new RegExp(`class="pmpts ok">\\+${l.pts}<`).test(d.h), 'the same line, scored');
  assert.equal(live(btns(d.h), 'data-act'), 0, 'no choice once it is final'); assert.ok(!/Try again|Finalize/.test(btns(d.h)));
  assert.equal(m.score.X, l.pts);
});
test('paint mix view: Try again is a draft: the bowl comes back with its paints, Keep N% finalizes the mix made, Mix! needs a change', () => {
  const m = match('c', 2), x = recipe(m, 'X', 'band'), { l } = play(x); settle(true, 'X');
  const before = JSON.stringify(m); V.actions['pm-edit']();
  assert.equal(JSON.stringify(m), before, 'nothing sent, nothing changed');
  const h = renderMini(state.squares[4]), b = btns(h);
  assert.ok(!/class="pmpct"/.test(h), 'the result is put away'); assert.ok(!/class="pmk (hit|off)/.test(h), 'the key is whole again');
  assert.ok(b.includes(`Keep ${l.pct}%`) && b.includes(`data-m='"done"'`), 'Keep N%'); assert.equal((b.match(/<button/g) || []).length, 3);
  assert.equal((b.match(/<button[^>]*class="big pmgo"[^>]*>/) || [''])[0].includes(' disabled'), true, 'the same mix again is no new mix');
  assert.equal(live(h, 'data-act="pm-add"') > 0, true, 'the pots are live'); assert.equal((h.match(/data-act="pm-out"/g) || []).length, R.paintSum(x), 'its paints still in the bowl');
});
test('paint mix view: a perfect match offers no choice: the points land', () => {
  for (const moves of [1, 3]) {
    const m = match('d' + moves, moves), { r, h, l } = play(recipe(m, 'X', 'perfect'));
    assert.ok(!l.open && !r.again, 'never open'); assert.ok(pctOf(h, 100) && new RegExp(`class="pmpts ok">\\+${l.pts}<`).test(h));
    assert.ok(!/Try again|Finalize|Keep /.test(h), 'no choice'); assert.equal(live(btns(h), 'data-act'), 0);
  }
});
test('paint mix view: one mix per turn scores at once; the other side\'s open mix shows no live button', () => {
  const m = match('e', 1), a = play(recipe(m, 'X', 'band')); assert.ok(!a.l.open && !/Try again|Finalize/.test(a.h) && !WORDS.test(a.h));
  const n = match('f', 2); state.turn = 'O'; const o = play(recipe(n, 'O', 'band')); assert.ok(o.l.open);
  const h = settle(true, 'O'); assert.ok(/Try again/.test(h) && /Finalize/.test(h), 'their choice is on show'); assert.equal(live(h, 'data-act'), live(h, 'data-act="(explain|board|menu)[^"]*"'), 'and nothing of the game is live');
});
