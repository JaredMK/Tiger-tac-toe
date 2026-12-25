// Drop a Pin's screen (games/geopin/view.js), rendered in Node with the browser's names stubbed: the photo, the map, Guess;
// what a guess says and when the place's name may be on the page; the miniature; the sounds; the map's own arithmetic.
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
const V = await import('../../src/games/geopin/view.js');
const R = await import('../../src/games/geopin/rules.js');
GAMES.geopin.view = V;

function match(o = {}) {
  Object.assign(state, E.newMatch(E.makeRng('gpn-ui'), { games: ['geopin'], vs: 'cpu' }), { screen: 'mini', zoom: 4, cpu: 'O', sc: null, flash: null, done: null, spot: null, winner: null, online: null, turn: 'X', lock: null, practice: null });
  state.setup.vs = 'cpu'; state.setup.names = { X: 'Xena', O: 'Computer' };
  return Object.assign(state.squares[4].mini, o);
}
const go = m => { const r = E.playMove(state, 4, m, E.makeRng('p')); assert.ok(r.ok, JSON.stringify(r)); state.flash.at = Date.now(); return state.flash; };
const heard = f => { const a = []; V.sounds(f, (n, at) => a.push([n, at])); return a; };
const near = (m, d) => { const q = R.gpPlace(m.ph); return { lat: q.lat + (q.lat > 0 ? -d : d), lon: q.lon }; };

test('geopin view: the photo with its credit, the map and a Guess that waits for a pin; nothing names the place', () => {
  const m = match(), h = renderMini(state.squares[4]), name = R.gpPlace(m.ph).name;
  assert.match(h, new RegExp(`<img src="${V.photoFile(m.ph)}"`)); assert.match(h, /canvas class="gpncv"/); assert.match(h, /gpngo" data-act="gpn-go" disabled/); assert.match(h, /class="gpnbig" hidden/); assert.match(h, /Photo: <a href="https:\/\/api\.panoramax\.xyz/);
  assert.ok(!h.includes(name)); assert.equal((h.match(/<b>0<\/b> guesses/g) || []).length, 2);
});
test('geopin view: a guess says how far off it was and shows its place on its own photo; the next photo comes up after it', () => {
  let m = match(), was = m.ph, f = go(near(m, 30)), h = renderMini(state.squares[4]);
  assert.match(h, /gpnline no[^>]*>2\.1k miles away</); assert.ok(h.includes(`<img src="${V.photoFile(was)}"`)); assert.ok(h.includes(`The place: ${R.gpPlace(was).name}`)); assert.match(h, /<b>1<\/b> guess</); assert.deepEqual(heard(f).map(x => x[0]), ['gpnDrop', 'gpnFar', 'gpnPin']);
  state.flash = state.done = null; state.turn = 'X'; h = renderMini(state.squares[4]); assert.notEqual(m.ph, was); assert.ok(h.includes(`<img src="${V.photoFile(m.ph)}"`)); assert.ok(!h.includes(R.gpPlace(m.ph).name) && !/miles away/.test(h));
  m = match(); f = go(near(m, 1)); h = renderMini(state.squares[4]); assert.match(h, /Found it!/); assert.ok(h.includes(`The place: ${R.gpPlace(f.gp.ph).name}`)); assert.deepEqual(heard(f).map(x => x[0]), ['gpnDrop', 'ding', 'sparkle']);
  assert.ok(R.flashMs(f) > R.GPT.flag + 1000); for (const [n] of heard(f)) assert.ok(SFX[n], n); assert.ok(RESULT_SOUNDS.has('gpnDrop'));
});
test('geopin view: the miniature shows every pin; the words of a distance; the projection there and back', () => {
  const m = match({ guesses: [{ by: 'X', lat: 40, lon: -74, mi: 6000 }, { by: 'O', lat: 10, lon: 10, mi: 1400 }] }), h = V.miniature(m);
  assert.equal((h.match(/class="tgpin X"/g) || []).length, 1); assert.equal((h.match(/class="tgpin O"/g) || []).length, 1); assert.doesNotMatch(h, /<text/);
  assert.deepEqual([6000, 1400, 1000, 350].map(V.milesText), ['6k', '1.4k', '1k', '350']);
  for (const la of [-50, -10, 0, 33.3, 70]) assert.ok(Math.abs(V.mapLat(V.mapY(la)) - la) < 1e-6); assert.ok(Math.abs(V.MAPH - 165) < 6);
});
