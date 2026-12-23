// Road Hop's controls (December 2026), rendered in Node with the browser's names stubbed: the arrow buttons under the
// road by default (Go in their room until the attempt is on, then up over left, down, right, each a hop on the press
// itself), none with Swipe chosen (the admin's Controls setting, its TUNE `controls`); the swipe itself,
// pure: how far and how clear a movement must be, a hop while the finger is still down, a second only once it is armed
// again, a long swipe's wander forgiven, a tap; and the attempt's log the same whichever asked for the hop.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const stub = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === 'length' ? 0 : stub()), apply: () => stub(), construct: () => stub(), set: () => true });
for (const k of ['document', 'window', 'sessionStorage', 'navigator', 'location', 'history', 'matchMedia', 'requestAnimationFrame', 'cancelAnimationFrame', 'Element', 'HTMLElement', 'CSS', 'AudioContext', 'Image', 'getComputedStyle']) {
  try { Object.defineProperty(globalThis, k, { value: stub(), configurable: true, writable: true }); } catch (e) { /* (kept) */ }
}
const store = new Map();
globalThis.localStorage = { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => { store.set(k, String(v)); }, removeItem: k => { store.delete(k); } };
const require = createRequire(import.meta.url);
const E = require('../engine.js');
const { readFileSync } = require('node:fs');
const { KEY } = await import('../../src/ui/config.js');
const H = await import('../../src/ui/hopctl.js');
const { state } = await import('../../src/ui/app.js');
const V = await import('../../src/games/roadhop/view.js');
const { SWIPE, swipeDir, swipeMove, swipeStart, swipeTap } = H;

const fresh = seed => { const st = E.newMatch(E.makeRng(seed), { games: ['roadhop'] }); Object.assign(state, st, { screen: 'mini', zoom: 4, online: null, cpu: null, flash: null }); st.turn = state.turn = 'X'; return st; };
const ctl = v => { const m = state.squares[4].mini; m.tune = Object.assign({}, m.tune, { controls: v }); };
const draw = (st, o = {}) => V.screen(state.squares[4], null, null, state.squares[4].mini, !!o.view, !!o.locked, null, null, null, null, false, o.turn || 'X', null);

test('roadhop controls: the old device setting stays in hopctl.js, unused; no Settings row', () => {
  assert.equal(H.hopCtl, 'pad', 'nothing stored: the arrow buttons');
  assert.equal(H.setHopCtl('swipe'), 'swipe'); assert.equal(H.hopCtl, 'swipe'); assert.equal(store.get(KEY + '.hopctl'), 'swipe');
  assert.equal(H.setHopCtl('nonsense'), 'pad'); assert.equal(store.get(KEY + '.hopctl'), 'pad');
  assert.deepEqual(H.HOP_CTLS, ['pad', 'swipe']);
  const set = readFileSync(new URL('../../src/ui/settings.js', import.meta.url), 'utf8');
  assert.doesNotMatch(set, /Road Hop|set-hop|hopCtl/, 'no player setting: the controls are the admin\'s (its TUNE `controls`)');
});

test('roadhop: a crossing says it is timed before Go, in a room that is always there', () => {
  const st = fresh('clock1'); ctl('pad'); const rest = draw(st), secs = state.squares[4].mini.tune.maxSecs ?? 12;
  assert.match(rest, new RegExp(`<div class="rhclk" data-low="0" style="--k:1"[^>]*aria-label="${secs} seconds to get across">`), 'full, not running');
  assert.match(rest, new RegExp(`<b class="rhcs">${secs}</b>.*seconds to get across</span>`));
  assert.match(draw(st, { locked: true }), /class="rhclk"/, 'its room is there on the other side\'s turn too');
  assert.doesNotMatch(draw(st, { view: true }), /rhclk/, 'none in a review');
  const css = readFileSync(new URL('../../src/ui/styles.css', import.meta.url), 'utf8');
  assert.match(css, /\.rhclk\.on \.rhct \{ visibility: hidden; \}/); assert.match(css, /\.rhclk\[data-low="2"\]/);
});

test('roadhop controls: the arrow buttons by default, in a room that is there before Go; none with Swipe', () => {
  const st = fresh('pad1'); ctl('pad'); const rest = draw(st);
  assert.match(rest, /<div class="rhctl"><button class="big X rhbtn" data-act="rh-go">Go<\/button><\/div>/, 'Go in the arrows\' room');
  assert.doesNotMatch(rest, /data-hop/);
  assert.match(draw(st, { locked: true }), /<div class="rhctl"><button class="big X rhbtn" data-act="rh-go" disabled>/, 'the room stays on the other side\'s turn');
  assert.doesNotMatch(draw(st, { view: true }), /rhctl|rhbtn/, 'a review has no controls');
  draw(st); V.actions['rh-go']();
  assert.ok(V.rhLive(), 'the attempt is on');
  const run = draw(st), hops = [...run.matchAll(/<button class="big X rhpad rh([urdl])" data-hop="(\d)" aria-label="Hop (\w+)">/g)].map(m => m.slice(1).join(' '));
  assert.deepEqual(hops, ['u 0 forward', 'l 3 left', 'd 2 back', 'r 1 right'], 'up, then left, down, right: the same directions a swipe asks for (0 up, 1 right, 2 down, 3 left)');
  assert.match(run, /<div class="rhctl on">/); assert.doesNotMatch(run, /rhbtn|data-act=/, 'the arrows take Go\'s place and are taken on the press itself, never a click');
  assert.match(run, /<div class="rhclk on" data-low="0"[^>]*>.*<b class="rhcs">12<\/b>.*<div class="rhbox">/, 'the clock runs, over the road');
  // Swipe chosen: the same attempt, drawn with no arrows (the Hop! button as before)
  ctl('swipe');
  const sw = draw(st);
  assert.doesNotMatch(sw, /rhctl|rhpad|data-hop/); assert.match(sw, /<button class="big X rhbtn" data-act="rh-go" disabled>Hop!<\/button>/);
  ctl('pad');
  const css = readFileSync(new URL('../../src/ui/styles.css', import.meta.url), 'utf8');
  assert.match(css, /\.rhctl \{ --ph: 54px; [^}]*grid-template-rows: var\(--ph\) var\(--ph\)/, 'two rows whether Go or the arrows are in it');
  assert.match(css, /\.rhctl \.rhpad \{[^}]*min-height: 52px;[^}]*touch-action: none/); assert.match(css, /@media \(max-height: 700px\) \{[^\n]*\.rhctl \{ --ph: 52px/);
});

test('roadhop controls: which way a movement points: far enough, and clear enough while it is short', () => {
  assert.equal(SWIPE.min, 13); assert.ok(SWIPE.min >= 12 && SWIPE.min <= 16 && SWIPE.again > SWIPE.min);
  assert.equal(swipeDir(0, -12), null, 'too short');
  assert.deepEqual([swipeDir(0, -13), swipeDir(13, 0), swipeDir(0, 13), swipeDir(-13, 0)], [0, 1, 2, 3]);
  assert.equal(swipeDir(5, -14), 0, 'a slanted swipe goes the way of its longer axis'); assert.equal(swipeDir(-15, 9), 3);
  assert.equal(swipeDir(13, -14), null, 'a short diagonal waits');
  assert.equal(swipeDir(24, -27), 0, 'a long one goes by its longer axis all the same'); assert.equal(swipeDir(27, -24), 1);
  assert.equal(swipeDir(NaN, 3), null);
});

test('roadhop controls: a swipe hops while the finger is still down, once; again only when armed', () => {
  const drag = pts => { const s = swipeStart(100, 300), out = []; for (const [x, y] of pts) { const d = swipeMove(s, x, y); if (d != null) out.push(d); } return [out, s]; };
  assert.deepEqual(drag([[100, 294], [101, 288], [101, 286]])[0], [0], 'a quick 14 px flick: its hop comes on the movement, not the lift');
  assert.deepEqual(drag([[100, 280], [100, 270], [100, 262]])[0], [0], 'a longer swipe is still one hop (16 px a hop before: two by accident)');
  assert.deepEqual(drag([[100, 280], [100, 250]])[0], [0, 0], 'the same way again, finger down: 30 px more');
  assert.deepEqual(drag([[100, 280], [100, 220], [100, 190], [100, 189]])[0], [0, 0, 0], 'a long drag: a hop every 30 px after the first');
  assert.deepEqual(drag([[100, 284], [104, 270], [110, 262], [112, 262]])[0], [0], 'a swipe that wanders sideways as it goes is no turn');
  assert.deepEqual(drag([[100, 284], [102, 270], [116, 270]])[0], [0, 1], 'a turn without lifting: 13 px the new way');
  assert.deepEqual(drag([[100, 284], [100, 264], [100, 277]])[0], [0, 2], 'back the way it came: from the furthest it got');
  assert.deepEqual(drag([[100, 284], [100, 264], [100, 272]])[0], [0], 'a finger settling back a little is nothing');
  assert.deepEqual(drag([[110, 292], [113, 289], [124, 290]])[0], [1], 'a diagonal start waits for the finger to choose');
  const [, s] = drag([[100, 284]]); assert.equal(s.hops, 1);
});

test('roadhop controls: a tap is a press that never moved or hopped, and was short', () => {
  const s = swipeStart(50, 60, 1000);
  assert.equal(swipeTap(s, 53, 62, 120), true); assert.equal(swipeTap(s, 50, 60, 401), false, 'held: no tap'); assert.equal(swipeTap(s, 60, 60, 100), false, 'moved');
  swipeMove(s, 50, 40); assert.equal(swipeTap(s, 50, 40, 100), false, 'it hopped: a swipe'); assert.equal(swipeTap(null, 0, 0, 0), false);
  const view = readFileSync(new URL('../../src/games/roadhop/view.js', import.meta.url), 'utf8');
  assert.match(view, /if \(pad\) \{ ask\(Number\(pad\.dataset\.hop\) & 3\); return; \}/, 'an arrow asks for a hop on pointerdown, through the same ask() as a swipe and the arrow keys');
  assert.match(view, /hopMode\(src\.mini\) === 'swipe' && swipeTap\(p0, e\.clientX, e\.clientY, e\.timeStamp - p0\.t0\)\) ask\(0\)/, 'with Swipe chosen a tap hops forward; with the buttons a stray tap on the road does nothing');
  assert.match(view, /const on = e => !!round\.live && state\.screen === 'mini' && runInputAt\(e\.target\);/, 'a swipe may start anywhere on the game\'s screen, off the road too');
});
