// Palette Duel's screen (games/palette/view.js), rendered in Node with the browser's names stubbed: the screen on the mover's
// turn and on the other side's, whole squares drawn move by move (each move from its flash, its sounds real and inside
// the rules' time), the miniature a picture of public state alone, the words for a move.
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
const V = await import('../../src/games/palette/view.js');
const R = await import('../../src/games/palette/rules.js');
GAMES.palette.view = V;
const T = 'palette';

function match(seed = 'ui') {
  Object.assign(state, E.newMatch(E.makeRng(T + seed), { games: [T], vs: 'cpu' }), { screen: 'mini', zoom: 4, cpu: 'O', sc: null, flash: null, done: null, spot: null, winner: null, online: null, turn: 'X', lock: null, practice: null });
  state.setup.vs = 'cpu'; state.setup.names = { X: 'Xena', O: 'Computer' };
  return state.squares[4].mini;
}
const heard = f => { const a = []; V.sounds(f, (n, at, rate) => a.push([n, at, rate])); return a; };
const clean = h => { assert.equal(typeof h, 'string'); assert.ok(h.length > 40); assert.ok(!/NaN|undefined|\[object/.test(h), (h.match(/.{0,60}(NaN|undefined|\[object).{0,40}/) || [''])[0]); };

test('palette view: the screen draws on the mover\'s turn and on the other side\'s, with no control live for the computer', () => {
  match(); const mine = renderMini(state.squares[4]); clean(mine);
  state.turn = 'O'; const theirs = renderMini(state.squares[4]); clean(theirs);
  assert.equal((theirs.match(/<button[^>]*data-act="pal-add"[^>]*>/g) || []).filter(b => !/ disabled/.test(b)).length, 0, 'nothing to press on the computer\'s turn');
  assert.ok(!/<p class="help|Tap a |Drag to /.test(mine), 'no help text in the game');
});
test('palette view: whole squares drawn move by move: each move plays from its flash with real sounds inside its time', () => {
  for (const seed of ['a', 'b']) {
    let m = match(seed); const rng = E.makeRng('whole' + seed), from = a => a[Math.floor(rng() * a.length)]; let n = 0, ended = false;
    while (n++ < 460) {
      const p = state.turn, mv = n < 14 ? R.randomMove(m, p, rng, from) : E.localBest(E.publicMini(m), p, rng, {}, { level: 'hard', until: null }).move, r = E.playMove(state, 4, mv, rng); assert.ok(r.ok, JSON.stringify([mv, r]));
      const f = state.flash; assert.ok(f, 'a flash'); f.at = Date.now();
      clean(renderMini(state.squares[4])); const ms = R.flashMs(f, 0, !!state.squares[4].owner);
      for (const [name, at] of heard(f)) { assert.ok(SFX[name], 'sound ' + name); assert.ok(at >= 0 && at <= ms + 1, name + ' at ' + at + ' of ' + ms); }
      const txt = V.moveText(f, 'Xena'); assert.ok(typeof txt === 'string' && txt.length > 3 && !/undefined|NaN/.test(txt), String(txt));
      f.at = Date.now() - ms - 5000; clean(renderMini(state.squares[4]));          // (and once it has played)
      const mi = V.miniature(E.publicMini(state.squares[4].mini)); clean(mi); assert.ok(/<svg|class="t/.test(mi), 'a picture');
      if (state.squares[4].owner || state.squares[4].mini !== m) { ended = true; break; }
      const next = state.done && state.done.next ? state.done.next : r.again ? p : p === 'X' ? 'O' : 'X'; state.flash = null; state.done = null; state.turn = next;
    }
    assert.ok(ended, 'square ' + seed + ' ended');
  }
});
test('palette view: the miniature of a fresh square is a picture with both players in it', () => {
  const mi = V.miniature(E.publicMini(match())); clean(mi); assert.ok(mi.length < 12000, 'small: ' + mi.length);
});
test('palette view: both players\' guesses on show, each with its match and a dot a squirt, under the right name; live on my turn alone', () => {
  const m = match('rows'), rng = E.makeRng('rows');
  R.apply(m, 'X', { r: 2, w: 1 }, rng); R.apply(m, 'O', { b: 1, y: 3 }, rng);
  const mine = renderMini(state.squares[4]), rows = mine.match(/<button data-act="pal-from".*?<\/button>/g); assert.equal(rows.length, 2);
  rows.forEach((r, i) => { assert.ok(r.includes(`${m.g[i].pct}%</b>`)); assert.ok(!/ disabled/.test(r)); assert.equal((r.match(/<i style=/g) || []).length, [3, 4][i]); });
  assert.ok(mine.indexOf('pall X') < mine.indexOf(rows[0]) && mine.indexOf(rows[0]) < mine.indexOf('pall O') && mine.indexOf('pall O') < mine.indexOf(rows[1]));
  state.turn = 'O'; assert.ok((renderMini(state.squares[4]).match(/data-act="pal-from"[^>]*>/g) || []).every(b => / disabled/.test(b)));
});
