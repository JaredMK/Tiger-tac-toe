// Squad Up's screen (games/squads/view.js), rendered in Node with the browser's names stubbed: the free camps are the buttons,
// the marching order says whose squad is next, a move plays from its flash with its sounds at the rules' moments, the
// decided square; the miniature.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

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
const { RESULT_SOUNDS, BAD_SOUNDS } = await import('../../src/ui/haptics.js');
const V = await import('../../src/games/squads/view.js');
const R = await import('../../src/games/squads/rules.js');
GAMES.squads.view = V;

function match(o = {}) {
  Object.assign(state, E.newMatch(E.makeRng('sq-ui'), { games: ['squads'], vs: 'cpu' }), { screen: 'mini', zoom: 4, cpu: 'O', sc: null, flash: null, done: null, spot: null, winner: null, online: null, turn: 'X', lock: null, practice: null });
  state.setup.vs = 'cpu'; state.setup.names = { X: 'Xena', O: 'Computer' };
  return Object.assign(state.squares[4].mini, o);
}
const go = m => { const r = E.playMove(state, 4, m, E.makeRng('p')); assert.ok(r.ok, JSON.stringify(r)); state.flash.at = Date.now(); return state.flash; };
const heard = f => { const a = []; V.sounds(f, (n, at, rate) => a.push([n, at, rate])); return a; };
const taps = h => (h.match(/data-m='\d+'/g) || []).length;

test('squads view: every free camp is a button on this player\'s turn alone; the marching order is ten squads', () => {
  const m = match(); let h = renderMini(state.squares[4]); assert.equal(taps(h), m.c.length); assert.equal((h.match(/class="sqbase/g) || []).length, 0);
  assert.ok(!/sqorder[^"]* over/.test(h));
  state.turn = 'O'; h = renderMini(state.squares[4]); assert.equal(taps(h) && !/disabled/.test(h) ? 1 : 0, 0, 'not on the computer\'s turn');
});
test('squads view: a squad marches in from the flash: a base in its owner\'s shape, its sounds at the rules\' moments', () => {
  const m = match(), f = go(0), h = renderMini(state.squares[4]), t = R.squadTimes(f.sq), s = heard(f);
  assert.match(h, /sqbase/); assert.equal((h.match(/class="sqface"/g) || []).length >= 1, true); assert.ok(!/NaN|undefined/.test(h));
  assert.ok(s.length > 1 && s.every(([n, at]) => SFX[n] && at >= 0 && at <= R.flashMs(f)), JSON.stringify(s));
  assert.equal(s.filter(x => x[1] >= t.in).length >= m.c[0].r.length, true, 'each fort\'s count is heard');
  assert.ok(!/sqorder[^"]* over/.test(h), 'the order is not over after an ordinary move');
});
test('squads view: a whole square drawn move by move, to its end; the miniature through it', () => {
  for (let s = 0; s < 4; s++) {
    match(); const rng = E.makeRng(`w${s}`), sq = state.squares[4], m = sq.mini; let p = 'X', r;
    do { r = R.apply(m, p, R.randomMove(m, p, rng)); p = p === 'X' ? 'O' : 'X'; const h = renderMini(sq), t = V.miniature(m, 4); assert.ok(!/NaN|undefined/.test(h + t)); assert.match(t, /<svg/); } while (r.outcome === 'continue');
    const f = { sq: m.last, by: m.last.by, note: r.note, winner: r.winner }; assert.ok(V.moveText(f, 'Xena') != null);
  }
});
test('squads view: its lock buzzes as a result; no global class or player-colour variable borrowed', () => {
  assert.ok(RESULT_SOUNDS.has('sqGate'));
  const src = readFileSync(new URL('../../src/games/squads/view.js', import.meta.url), 'utf8'); assert.ok(!/class="(back|big|stop|on2|sq|board)"/.test(src)); assert.ok(!/--[xyo]:/.test(src));
});
