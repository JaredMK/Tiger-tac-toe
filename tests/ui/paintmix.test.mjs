// Paint Mix's screen after a mix (games/paintmix/view.js), rendered in Node with the browser's names stubbed: the result is the
// percent and the scoring chip it earns, never a sentence; with several mixes per turn the attempts are said, and after a mix
// that isn't perfect the bowl is back with its paints under Undo, Clear and Mix & finalize (as it is: that mix finalized; changed:
// the last mix); a perfect match offers nothing more; nothing is live on the other side's turn.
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

const go = h => (h.match(/<button[^>]*class="big pmgo[^>]*>.*?<\/button>/s) || [''])[0];
const names = h => [...btns(h).matchAll(/<button[^>]*>(.*?)<\/button>/gs)].map(x => x[1].replace(/<[^>]*>/g, ''));

test('paint mix view: two attempts are said before the first mix; one attempt: nothing said', () => {
  match('g', 2); assert.ok(/You get 2 attempts/.test(renderMini(state.squares[4])));
  match('g', 1); assert.ok(!/attempt/.test(renderMini(state.squares[4])));
});
test('paint mix view: after a mix its result stays, the bowl is back, and the row is Undo, Clear, Mix & finalize', () => {
  const m = match('a', 2), x = recipe(m, 'X', 'none'), { r, l } = play(x); assert.ok(l.open && r.again, 'the mix stays open');
  const h = settle(true, 'X');
  assert.ok(pctOf(h, l.pct), 'the percent'); assert.ok(/class="pmpts no">0 pts</.test(h), '0 pts');
  assert.ok(!/class="pmk hit/.test(h), 'no chip lit'); assert.ok(!WORDS.test(h) && !/Try again|Keep /.test(h), 'no sentences, no extra step');
  assert.deepEqual(names(h), ['Undo', 'Clear', 'Mix &amp; finalize']); assert.ok(/last attempt/.test(h), 'the attempts left');
  assert.ok(go(h).includes(`data-m='"done"'`) && !/ disabled/.test(go(h)), 'the bowl as it is: that mix is finalized');
  assert.ok(live(h, 'data-act="pm-add"') > 0, 'the pots are live'); assert.equal((h.match(/data-act="pm-out"/g) || []).length, R.paintSum(x), 'its paints still in the bowl');
  V.actions['pm-undo'](); const c = renderMini(state.squares[4]);
  assert.ok(!go(c).includes('done') && !/ disabled/.test(go(c)) && /Mix &amp; finalize/.test(go(c)), 'changed: the new mix'); assert.ok(pctOf(c, l.pct), 'the first result still on show');
  V.actions['pm-clr'](); assert.ok(/ disabled/.test(go(renderMini(state.squares[4]))), 'an empty bowl is no mix');
});
test('paint mix view: a mix in a band lights its chip and says its points; finalized, they score the same way', () => {
  const m = match('b', 2), { l } = play(recipe(m, 'X', 'band')), h = settle(true, 'X');
  assert.ok(new RegExp(`class="pmpts pend">${l.pts} pts?<`).test(h), 'the points it would get'); assert.equal((h.match(/class="pmk hit/g) || []).length, 1, 'one chip lit');
  const d = play('done'); assert.ok(d.l.done && !d.r.again); assert.ok(/class="pmswl"/.test(d.h), 'the mix plays again'); { const at = []; V.sounds({ pm: d.l }, k => at.push(k)); assert.ok(at.includes('pmSwirl') && at.includes('ding'), 'with its sounds'); }
  assert.ok(pctOf(d.h, l.pct) && new RegExp(`class="pmpts ok">\\+${l.pts}<`).test(d.h), 'the same line, scored');
  assert.equal(live(btns(d.h), 'data-act'), 0, 'nothing to tap once it is final'); assert.equal(m.score.X, l.pts);
});
test('paint mix view: with three attempts the one in the middle is Finalize as it is, Mix! once changed', () => {
  const m = match('c', 3); play(recipe(m, 'X', 'band')); const h = settle(true, 'X');
  assert.ok(/2 attempts left/.test(h)); assert.equal(names(h)[2], 'Finalize'); assert.ok(go(h).includes('done'));
  V.actions['pm-undo'](); assert.match(names(renderMini(state.squares[4]))[2], /^Mix!$/);
});
test('paint mix view: a perfect match offers nothing more: the points land', () => {
  for (const moves of [1, 3]) {
    const m = match('d' + moves, moves), { r, h, l } = play(recipe(m, 'X', 'perfect'));
    assert.ok(!l.open && !r.again, 'never open'); assert.ok(pctOf(h, 100) && new RegExp(`class="pmpts ok">\\+${l.pts}<`).test(h));
    assert.ok(!/inalize/.test(h), 'no choice'); assert.equal(live(btns(h), 'data-act'), 0);
  }
});
test('paint mix view: one mix per turn scores at once; the other side\'s open mix shows no live button', () => {
  const m = match('e', 1), a = play(recipe(m, 'X', 'band')); assert.ok(!a.l.open && !/inalize/.test(a.h) && !WORDS.test(a.h));
  const n = match('f', 2); state.turn = 'O'; const o = play(recipe(n, 'O', 'band')); assert.ok(o.l.open);
  const h = settle(true, 'O'); assert.ok(pctOf(h, o.l.pct)); assert.equal(live(h, 'data-act'), live(h, 'data-act="(explain|board|menu)[^"]*"'), 'nothing of the game is live');
});
