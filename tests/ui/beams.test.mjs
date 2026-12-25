// Beam Down's screen (games/beams/view.js), rendered in Node with the browser's names stubbed: the free pads are the
// buttons, the spin ends on its number under the pointer, a move plays from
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
const heard = f => { const a = []; V.sounds(f, (n, at, rate) => a.push([n, at, rate])); return a; };

const land = (at, n) => { for (let s = 0; s < 400; s++) { const m = JSON.parse(JSON.stringify(state.squares[4].mini)); R.apply(m, 'X', at, E.makeRng('p' + s)); if (m.last.n === n) { const r = E.playMove(state, 4, at, E.makeRng('p' + s)); assert.ok(r.ok); state.flash.at = Date.now(); return state.flash; } } throw new Error('never'); };

test('beams view: every free pad is a button, a shared one says x2; a planet has a row of dots a player; the wheel its numbers', () => {
  const m = match(), h = renderMini(state.squares[4]);
  assert.equal((h.match(/data-m='\d+'/g) || []).length, m.c.length); assert.equal((h.match(/×2/g) || []).length, m.c.filter(c => c.r.length === 2).length);
  assert.equal((h.match(/class="bmdot [XO]"/g) || []).length, 5 * 2 * 4); assert.equal((h.match(/class="bmseg/g) || []).length, 5); assert.match(h, /The wheel: 0 to 4/);
});
test('beams view: the spin ends with its own number under the pointer, wherever on it', () => {
  for (let w = 1; w <= 5; w++) for (const z of [0, 1, 2]) for (let n = z ? 0 : 1; n <= w; n++) for (const stop of [0.18, 0.5, 0.82]) {
    const s = V.beamSpin({ w, z, n, stop }), step = 360 / (w + z), k = Math.floor((((-s.end % 360) + 360) % 360) / step);
    assert.equal(Math.max(0, k - z + 1), n, `${n} of ${w}+${z}`); assert.ok(s.end - s.from > 1000);
  }
});
test('beams view: a move plays from its flash: the wheel, the beam, the aliens, the dots, the planets won; its sounds', () => {
  match(); let f = land(0, 4), h = renderMini(state.squares[4]), t = R.beamTimes(f.bm), s = heard(f);
  assert.match(h, /bmbeam X/); assert.match(h, /bmship X/); assert.match(h, new RegExp(`--ms:${t.stop}ms`)); assert.ok(!/NaN|undefined/.test(h)); assert.match(h, /Two planets won!/); assert.equal((h.match(/class="bmdot X on late"/g) || []).length, 8);
  assert.ok(s.every(([n, at]) => SFX[n] && at >= 0 && at <= R.flashMs(f)), JSON.stringify(s)); assert.ok(s.some(x => x[0] === 'bmStop' && x[1] === t.stop) && s.some(x => x[0] === 'bmShield'));
  match(); f = land(0, 2); assert.match(renderMini(state.squares[4]), /2 landed on both planets!/);
  match(); f = land(0, 0); h = renderMini(state.squares[4]); assert.match(h, /Nobody landed/); assert.ok(!/bmbeam|bmalien/.test(h)); assert.ok(heard(f).every(x => x[0] !== 'bmPlop'));
});
test('beams view: whole squares drawn move by move; the miniature; its results buzz', () => {
  for (const need of [4, 6]) {
    E.setTune('beams', { need }); try { match(); } finally { E.setTune('beams', null); }
    const rng = E.makeRng(`w${need}`), sq = state.squares[4], m = sq.mini; let p = 'X', r;
    do { r = R.apply(m, p, R.randomMove(m, p, rng), rng); p = p === 'X' ? 'O' : 'X'; const h = renderMini(sq), t = V.miniature(m, 4); assert.ok(!/NaN|undefined/.test(h + t)); assert.match(t, /<svg/); } while (r.outcome === 'continue');
  }
  assert.ok(RESULT_SOUNDS.has('bmStop') && RESULT_SOUNDS.has('bmShield'));
  const src = readFileSync(new URL('../../src/games/beams/view.js', import.meta.url), 'utf8'); assert.ok(!/class="(back|big|stop|on2|sq|board)"/.test(src)); assert.ok(!/--[xyo]:/.test(src));
});
