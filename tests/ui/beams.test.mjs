// Beam Down's screen (games/beams/view.js), rendered in Node with the browser's names stubbed: the free pads are the
// buttons, the wheel has the numbers this spin can land on, the spin ends on its number under the pointer, a move plays from
// its flash with its sounds at the rules' moments; the miniature.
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
const V = await import('../../src/games/beams/view.js');
const R = await import('../../src/games/beams/rules.js');
GAMES.beams.view = V;

function match(o = {}) {
  Object.assign(state, E.newMatch(E.makeRng('bm-ui'), { games: ['beams'], vs: 'cpu' }), { screen: 'mini', zoom: 4, cpu: 'O', sc: null, flash: null, done: null, spot: null, winner: null, online: null, turn: 'X', lock: null, practice: null });
  state.setup.vs = 'cpu'; state.setup.names = { X: 'Xena', O: 'Computer' };
  return Object.assign(state.squares[4].mini, o);
}
const go = m => { const r = E.playMove(state, 4, m, E.makeRng('p')); assert.ok(r.ok, JSON.stringify(r)); state.flash.at = Date.now(); return state.flash; };
const heard = f => { const a = []; V.sounds(f, (n, at, rate) => a.push([n, at, rate])); return a; };
const segs = h => (h.match(/class="bmseg/g) || []).length;

test('beams view: every free pad is a button; the wheel starts with one number and gains one each round', () => {
  const m = match(), rng = E.makeRng('g'); let h = renderMini(state.squares[4]);
  assert.equal((h.match(/data-m='\d+'/g) || []).length, m.c.length); assert.equal(segs(h), 1); assert.match(h, /only a 1\. 10 spins left/);
  for (const want of [1, 2, 2, 3, 3]) { R.apply(m, 'X', R.beamMoves(m)[0], rng); h = renderMini(state.squares[4]); assert.equal(segs(h), want); if (m.last.now.filter(a => a[2]).length > 2) break; }
});
test('beams view: the spin ends with its own number under the pointer, wherever on it', () => {
  for (let w = 1; w <= 8; w++) for (let n = 1; n <= w; n++) for (const stop of [0.18, 0.5, 0.82]) {
    const s = V.beamSpin({ w, n, stop, k: 3 }), step = 360 / w, under = ((-s.end % 360) + 360) % 360;
    assert.ok(w === 1 || Math.floor(under / step) === n - 1, `${n} of ${w}: ${under}`); assert.ok(s.end - s.from > 0);
  }
});
test('beams view: a move plays from its flash: the wheel, then the beam, then the aliens; its sounds at the rules\' moments', () => {
  match(); const f = go(0), h = renderMini(state.squares[4]), t = R.beamTimes(f.bm), s = heard(f);
  assert.match(h, /bmbeam X/); assert.match(h, /bmship X/); assert.match(h, new RegExp(`--ms:${t.stop}ms`)); assert.ok(!/NaN|undefined/.test(h)); assert.ok(!/bmwheel over/.test(h), 'the wheel is not over after an ordinary move');
  assert.ok(s.length > 2 && s.every(([n, at]) => SFX[n] && at >= 0 && at <= R.flashMs(f)), JSON.stringify(s)); assert.ok(s.some(x => x[0] === 'bmStop' && x[1] === t.stop));
});
test('beams view: whole squares drawn move by move, five and seven rings; the miniature; its results buzz', () => {
  for (const planets of [5, 7]) {
    E.setTune('beams', { planets, total: 16 }); try { match(); } finally { E.setTune('beams', null); }
    const rng = E.makeRng(`w${planets}`), sq = state.squares[4], m = sq.mini; let p = 'X', r; assert.equal(m.o.length, planets);
    do { r = R.apply(m, p, R.randomMove(m, p, rng), rng); p = p === 'X' ? 'O' : 'X'; const h = renderMini(sq), t = V.miniature(m, 4); assert.ok(!/NaN|undefined/.test(h + t)); assert.match(t, /<svg/); } while (r.outcome === 'continue');
  }
  assert.ok(RESULT_SOUNDS.has('bmStop') && RESULT_SOUNDS.has('bmShield'));
  const src = readFileSync(new URL('../../src/games/beams/view.js', import.meta.url), 'utf8'); assert.ok(!/class="(back|big|stop|on2|sq|board)"/.test(src)); assert.ok(!/--[xyo]:/.test(src));
});
