// Pizza Chef: the screen, the miniature, the move's words and sounds, and this phone's attempt.
// The screen: the two tallies, the kitchen table with the pizza seen from above and the chef running round it (a canvas,
// ui/stage.js), one line of its own (the order, how many even slices and a dot a cut, giving way to the result's words),
// the button and the scoring key.
// This phone's attempt: Start sets the chef off, real time whatever the Animation setting, a bold line in the player's
// color across the pizza exactly where he would cut; a tap anywhere on the game (or Cut!) stops him, on the press
// itself (ui/press.js): he dashes along that line with his cutter, straight through the middle to the far side, then
// sets off the other way round. After the last cut, a beat (PZ.beat), and the slices part, each with how much bigger or
// smaller than an equal share it came out, with the words in the line ("94% even · +3") and the points filling in; the
// attempt goes in once that has been on show (PZ.show). Someone else's attempt plays from the runs they made.
import { underWay } from '../../ui/underway.js';
import { PZ, pzAt, pzCfg, pzResult, pzRate, pzRuns, pzRunMs, pzSlices, pzStart, pzTopping, pzWaits } from './rules.js';
import { makeRng } from '../../core/random.js';
import { SND, ownPress } from '../../audio/sound.js';
import { attemptMove } from '../../net/moves.js';
import { haptic } from '../../net/platform.js';
import { blocked } from '../../net/room.js';
import { NT, app, mv, state } from '../../ui/app.js';
import { clockLeft } from '../../ui/clock.js';
import { fxAt } from '../../ui/fx.js';
import { ownMove } from '../../ui/haptics.js';
import { pressTaken, pressTime, pressTook } from '../../ui/press.js';
import { lateAt } from '../../ui/progress.js';
import { render } from '../../ui/render.js';
import { mixCol, outlined, runColors, runInputAt } from '../../ui/runner.js';
import { stage } from '../../ui/stage.js';
import { thumbArt } from '../../ui/thumbs.js';
import { barRows, ptsTally } from '../../ui/tok.js';
import { flashAnimating, skipFlash } from '../../ui/turns.js';

export const ownLine = true;
export const replay = { synth: () => [] };                         // the move is the moments of the taps: played from the flash, never pressed in
// The picture, in shares of the table's smaller side: the pizza's radius, the chef's way round, his height, how far the
// slices part (of the radius) and how long that takes (ms).
export const PZV = { r: 0.335, orbit: 0.39, chef: 0.21, part: 0.1, open: 320 };
const BAND = ['best', 'good', 'ok', 'miss'], TAU = Math.PI * 2, rad = t => (t / 10 - 90) * Math.PI / 180;   // (a tenth of a degree clockwise from the top, as a canvas angle)
let live = null;                                                   // this phone's attempt: { sq, p, mini, c, st, top, t: [ms], leg (when this run began), cutAt, end (when the last cut lands), res, shown }
underWay(() => (live ? live.sq : null), () => finish());   // (the page hidden: it goes in as it stands)
let src = null, skipped = null, hooked = false;

// ---- words ----
const ANS = { passed: ' · takes it!', held: ' · not enough', tie: ' · dead level!' };
export const pzEven = off => Math.max(0, Math.floor(100 - off));   // (rounded down, so a figure never reads as a band it missed)
export function pzWords(l) {
  if (!l) return '';
  return (l.off == null ? 'Not finished · +0' : `${pzEven(l.off)}% even · +${l.pts}`) + (l.ans ? ANS[l.ans] : '');
}
function key(c, lit, at) {
  const chip = (k, html) => `<span ${k === lit ? (at != null ? lateAt('pzk', at, 'hit late') : 'class="pzk hit"') : 'class="pzk"'}>${html}</span>`;
  return `<div class="pzkey" aria-label="Scoring, by how even the slices are">${c.b.map((b, i) => (c.p[i] > 0 ? chip(i, `<b>${100 - b}%+</b> = ${c.p[i]}`) : '')).join('')}</div>`;
}

// ---- this phone's attempt ----
function start() {
  const sq = state.squares && state.squares[state.zoom];
  if (live || !sq || sq.mini.type !== 'pizza' || pzWaits(sq.mini, state.turn) || sq.owner || state.flash || state.done || state.winner || blocked() || !src || !src.mine) return false;
  const mini = sq.mini, p = state.turn;
  live = { sq: state.zoom, p, mini, c: pzCfg(mini), st: pzStart(mini, p), top: pzTopping(mini, p), pizza: mini.n[p], t: [], leg: performance.now(), cutAt: null, end: null, res: null, shown: false };
  SND.play('go'); haptic('tap');
  render(); go();
  return true;
}
function cut(at = performance.now()) {
  const L = live; if (!L || L.end != null || at < L.leg) return false;   // (still cutting: he has not set off again)
  L.t.push(Math.min(PZ.leg, Math.max(0, Math.round(at - L.leg)))); L.cutAt = at; L.leg = at + PZ.cut;
  SND.play('pzCut', { rate: 1 + 0.06 * (L.t.length - 1) }); haptic('medium');
  if (L.t.length === L.c.cuts) L.end = L.leg;
  dots();
  return true;
}
function tick(now) {
  const L = live; if (!L) return;
  if (state.screen !== 'mini' || state.zoom !== L.sq || state.winner) { finish(); return; }
  const left = clockLeft(); if (left != null && left <= (state.online ? 900 : 0) && L.end == null) { finish(); return; }
  if (L.end == null) { if (now - L.leg >= PZ.leg) cut(L.leg + PZ.leg); return; }
  if (!L.shown && now >= L.end + PZ.beat) {
    L.shown = true; L.res = pzResult(L.mini, L.p, L.t);
    reveal(L.res.band, (n, at, r) => (at ? setTimeout(() => SND.play(n, r ? { rate: r } : undefined), at) : SND.play(n, r ? { rate: r } : undefined)), 0);
    haptic(L.res.band === 0 ? 'success' : L.res.band < 3 ? 'medium' : 'error');
    render();
  }
  if (L.shown && now >= L.end + PZ.beat + PZ.show) finish();
}
function finish() { const L = live; if (!L) return; live = null; attemptMove({ t: L.t }); render(); }
function reveal(band, add, at) { add('pzPart', at); const t = (at || 0) + 180; if (band === 0) add('stwBest', t); else if (band < 3) add('stwGood', t, band === 2 ? 0.85 : 1); else add('stwMiss', t); }
function dots() { const e = app && app.querySelectorAll ? app.querySelectorAll('.pzdots i') : []; const n = live ? live.t.length : 0; Array.from(e).forEach((x, i) => x.classList.toggle('on', i < n)); }
function hook() {                                                  // a tap anywhere on the game cuts (once, the first time it is drawn)
  if (hooked || !app || typeof app.addEventListener !== 'function') return;
  hooked = true;
  app.addEventListener('pointerdown', e => {
    if (!live || live.end != null || state.screen !== 'mini' || !runInputAt(e.target)) return;
    if (e.target.closest && e.target.closest('button:not(.pzbtn)')) return;
    if (e.target.closest && e.target.closest('.pzbtn')) pressTook('pizza-go');
    if (cut(pressTime(e))) { e.preventDefault(); ownPress(); }
  }, { passive: false });
  app.addEventListener('keydown', e => { if (live && live.end == null && (e.key === ' ' || e.key === 'Enter') && !e.repeat && e.target.closest && e.target.closest('.pzbtn')) { e.preventDefault(); pressTook('pizza-go'); if (cut(pressTime(e))) ownPress(); } });
}
export const actions = { 'pizza-go': (el, e) => { if (pressTaken('pizza-go')) return; ownPress(); if (live) cut(pressTime(e)); else start(); } };

// ---- what the table shows now ----
// { by, c, top, pizza, runs: the cuts begun, u: how far across the last one is (1 done), at: the chef's place (tenths of a degree), dir, step, aim: the line on show, part: 0..1 the slices parted, band }
export function pzScene(c, st, t, T, k = 1) {                      // someone else's attempt, T ms in, its runs k times as fast
  const runs = pzRuns(c, st, t); let o = 0;
  for (let i = 0; i < t.length; i++) {
    const w = t[i] / k, d = i % 2 ? -st.d : st.d;
    if (T < o + w) return { runs: runs.slice(0, i), u: 1, at: pzAt(c, i, runs[i].from, st.d, (T - o) * k), dir: d, step: true, aim: true, part: 0 };
    o += w;
    if (T < o + PZ.cut) return { runs: runs.slice(0, i + 1), u: (T - o) / PZ.cut, at: runs[i].to, dir: d, step: true, aim: false, part: 0 };
    o += PZ.cut;
  }
  return { runs, u: 1, at: runs.length ? runs[runs.length - 1].to + 1800 : st.a * 10, dir: st.d, step: false, aim: false, part: Math.min(1, Math.max(0, (T - o - PZ.beat) / PZV.open)) };
}
function sceneNow(now) {
  if (live && live.sq === state.zoom) {
    tick(now); if (!live) return null;
    const L = live, runs = pzRuns(L.c, L.st, L.t), i = L.t.length, base = { by: L.p, c: L.c, top: L.top, pizza: L.pizza, more: true, band: L.res ? L.res.band : null };
    if (L.cutAt != null && now < L.cutAt + PZ.cut) return { ...base, runs, u: Math.max(0, (now - L.cutAt) / PZ.cut), at: runs[i - 1].to, dir: 1, step: true, aim: false, part: 0 };
    if (L.end != null) return { ...base, runs, u: 1, at: runs[i - 1].to + 1800, dir: 1, step: false, aim: false, part: Math.min(1, Math.max(0, (now - L.end - PZ.beat) / PZV.open)) };
    const from = i ? runs[i - 1].to + 1800 : L.st.a * 10;
    return { ...base, runs, u: 1, at: pzAt(L.c, i, from, L.st.d, Math.max(0, now - L.leg)), dir: i % 2 ? -L.st.d : L.st.d, step: true, aim: true, part: 0 };
  }
  if (!src) return null;
  const l = src.a ? src.a.pz : src.rest, by = l ? l.by : src.by, base = { by, c: src.c, top: pzTopping(src.mini, by, l ? l.n : undefined), pizza: l ? l.n : src.mini.n[by], band: l ? l.band : null }, st = pzStart(src.mini, by, l ? l.n : undefined);
  if (src.a) {
    const at = fxAt('move', src.a); if (at == null) return null;
    const T = now - at, end = pzRunMs(l) + PZ.beat;
    return { ...base, ...pzScene(src.c, st, l.t, T, pzRate(l)), more: T < end + 1200 };
  }
  return { ...base, ...pzScene(src.c, st, l ? l.t : [], l ? 1e9 : 0), more: false };
}

// ---- the drawing (flat, ink-outlined, the art tokens; red and yellow only on what is a player's) ----
let P = null;
function colors() {
  if (P) return P;
  const R = runColors(), m = mixCol;
  return (P = { ...R, cloth: m(R.teal, R.paper, 0.62), cloth2: m(R.teal, R.paper, 0.4), pan: m(R.stone, R.paper, 0.25), crust: m(R.wood, R.paper, 0.2), crust2: m(R.wood, R.wood2, 0.45), sauce: m(R.wood2, R.red, 0.4), cheese: m(R.paper, R.wood, 0.17), cheese2: m(R.paper, R.wood, 0.36), meat: m(R.pink, R.wood2, 0.5), meat2: m(R.pink, R.wood2, 0.85), skin: m(R.paper, R.wood, 0.42), cap: m(R.stone, R.wood2, 0.12), hair: m(R.wood2, R.ink, 0.45), steel: m(R.glass, R.ink, 0.12) });
}
const disc = (c, x, y, r) => { c.beginPath(); c.arc(x, y, r, 0, TAU); };
const TOP = {
  pepperoni(c, s, r) { disc(c, 0, 0, s * 1.05); outlined(c, P.meat, P.ink, 1.8); c.fillStyle = P.meat2; for (const [x, y] of [[-0.35, -0.3], [0.4, -0.1], [-0.05, 0.45]]) { disc(c, x * s, y * s, s * 0.15); c.fill(); } },
  mushroom(c, s) { c.beginPath(); c.moveTo(-s * 0.3, 0); c.lineTo(-s * 0.36, s); c.lineTo(s * 0.36, s); c.lineTo(s * 0.3, 0); c.closePath(); outlined(c, P.paper, P.ink, 1.8); c.beginPath(); c.arc(0, 0.1 * s, s, Math.PI, 0); c.quadraticCurveTo(0, s * 0.5, -s, 0.1 * s); c.closePath(); outlined(c, P.cap, P.ink, 1.8); },
  veggie(c, s, r, k) {
    if (k % 2) { c.lineCap = 'round'; for (const [w, col] of [[s * 0.62, P.ink], [s * 0.62 - 3.4, P.purple]]) { c.beginPath(); c.arc(0, s * 0.3, s * 0.85, Math.PI * 1.12, Math.PI * 1.88); c.lineWidth = Math.max(1.5, w); c.strokeStyle = col; c.stroke(); } return; }
    for (const [w, col] of [[s * 0.6, P.ink], [s * 0.6 - 3.4, P.green]]) { c.beginPath(); for (let i = 0; i <= 30; i++) { const a = i / 30 * TAU, q = s * (0.82 + 0.14 * Math.cos(3 * a)); c[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); } c.closePath(); c.lineWidth = Math.max(1.5, w); c.strokeStyle = col; c.lineJoin = 'round'; c.stroke(); }
  },
  basil(c, s, r, k) {
    if (k % 3 === 2) { c.beginPath(); c.ellipse(0, 0, s * 1.15, s * 0.95, 0, 0, TAU); outlined(c, '#fff', P.ink, 1.8); return; }
    c.beginPath(); c.moveTo(0, -s * 1.2); c.quadraticCurveTo(s * 1.05, -s * 0.1, 0, s * 1.1); c.quadraticCurveTo(-s * 1.05, -s * 0.1, 0, -s * 1.2); c.closePath(); outlined(c, P.green, P.ink, 1.8); c.beginPath(); c.moveTo(0, -s * 0.7); c.lineTo(0, s * 0.8); c.lineWidth = 1.5; c.stroke();
  },
  olive(c, s) { disc(c, 0, 0, s * 0.72); outlined(c, mixCol(P.purple, P.ink, 0.62), P.ink, 1.8); disc(c, 0, 0, s * 0.28); outlined(c, P.cheese, P.ink, 1.6); },
};
// The whole pizza, painted once for its size and toppings (2x, its own canvas): R its radius in px.
const kept = { key: null, cv: null };
function pizzaLayer(R, top, seed) {
  const id = `${Math.round(R * 2)}:${top}:${seed}`; if (kept.key === id) return kept.cv;
  const cv = document.createElement('canvas'), d = Math.ceil(R * 2 + 8); cv.width = cv.height = d * 2;
  const c = cv.getContext('2d'), r = makeRng('pizza-art:' + seed); c.scale(2, 2); c.translate(d / 2, d / 2);
  c.beginPath(); for (let i = 0; i <= 72; i++) { const a = i / 72 * TAU, q = R * (0.985 + 0.012 * Math.sin(a * 7 + 1) + 0.008 * Math.sin(a * 11)); c[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); } c.closePath(); outlined(c, P.crust, P.ink, 3);
  for (let i = 0; i < 9; i++) { const a = r() * TAU, w = 0.05 + r() * 0.09; c.beginPath(); c.arc(0, 0, R * 0.925, a, a + w); c.lineWidth = R * 0.045; c.lineCap = 'round'; c.strokeStyle = P.crust2; c.stroke(); }
  disc(c, 0, 0, R * 0.86); outlined(c, P.sauce, P.ink, 2);
  c.beginPath(); for (let i = 0; i <= 90; i++) { const a = i / 90 * TAU, q = R * (0.8 + 0.022 * Math.sin(a * 9) + 0.012 * Math.sin(a * 14 + 2)); c[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); } c.closePath(); c.fillStyle = P.cheese; c.fill();
  c.fillStyle = P.cheese2; for (let i = 0; i < 15; i++) { const a = r() * TAU, q = Math.sqrt(r()) * R * 0.7; c.beginPath(); c.ellipse(Math.cos(a) * q, Math.sin(a) * q, R * (0.03 + r() * 0.045), R * (0.02 + r() * 0.03), r() * 3, 0, TAU); c.fill(); }
  if (TOP[top]) {
    const s = R * 0.095, off = r() * TAU; let k = 0;
    for (const [n, q] of [[1, 0.06], [6, 0.36], [11, 0.66]]) for (let i = 0; i < n; i++, k++) { const a = off + q * 4 + (i + (r() - 0.5) * 0.3) / n * TAU, z = R * (q + (r() - 0.5) * 0.05); c.save(); c.translate(Math.cos(a) * z, Math.sin(a) * z); c.rotate(r() * TAU); TOP[top](c, s, r, k); c.restore(); }
  }
  kept.key = id; kept.cv = cv; return cv;
}
// The chef: x, y his middle, h his height; look (-1..1, -1..1) towards the pizza; step his stride's phase (null: standing); mood 1 arms up, -1 a slump.
function chef(c, x, y, h, by, look, step, mood) {
  const u = h / 100, w = Math.max(1.8, 2.4 * u), sw = step == null ? 0 : Math.sin(step), bob = step == null ? 0 : -Math.abs(Math.cos(step)) * 3 * u;
  c.save(); c.translate(x, y + bob); c.lineJoin = 'round'; c.lineCap = 'round';
  const col = by === 'O' ? P.O : P.X, limb = (x0, y0, x1, y1, t, f) => { for (const [k, s] of [[t + 2 * w, P.ink], [t, f]]) { c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.lineWidth = k; c.strokeStyle = s; c.stroke(); } };
  for (const s of [-1, 1]) { const fy = 45 * u - Math.max(0, s * sw) * 9 * u; limb(s * 9 * u, 26 * u, s * 10 * u, fy - 3 * u, 8 * u, P.cabinet); c.beginPath(); c.ellipse(s * 12 * u, fy, 9 * u, 5 * u, 0, 0, TAU); outlined(c, P.ink, P.ink, 1); }   // legs and shoes
  const armY = mood > 0 ? -24 : mood < 0 ? 26 : 12; for (const s of [-1, 1]) { const ax = s * (mood > 0 ? 34 : 29) * u, ay = (armY + s * sw * 5) * u; limb(s * 17 * u, 4 * u, ax, ay, 9 * u, '#fff'); disc(c, ax, ay, 5.5 * u); outlined(c, P.skin, P.ink, w); }
  c.beginPath(); c.moveTo(-17 * u, -4 * u); c.quadraticCurveTo(-27 * u, 32 * u, -16 * u, 33 * u); c.lineTo(16 * u, 33 * u); c.quadraticCurveTo(27 * u, 32 * u, 17 * u, -4 * u); c.closePath(); outlined(c, '#fff', P.ink, w);   // the coat
  c.fillStyle = P.ink; for (const [bx, by2] of [[-6, 12], [6, 12], [-6, 22], [6, 22]]) { disc(c, bx * u, by2 * u, 1.9 * u); c.fill(); }
  c.beginPath(); c.moveTo(-15 * u, -5 * u); c.quadraticCurveTo(0, 5 * u, 15 * u, -5 * u); c.lineTo(5 * u, 5 * u); c.lineTo(0, 12 * u); c.lineTo(-5 * u, 5 * u); c.closePath(); outlined(c, col, P.ink, w);   // the neckerchief, the player's color
  disc(c, 0, -17 * u, 15 * u); outlined(c, P.skin, P.ink, w);                                        // the head
  const ex = look[0] * 3 * u, ey = look[1] * 2 * u; c.fillStyle = P.ink; for (const s of [-1, 1]) { disc(c, s * 5.5 * u + ex, -21 * u + ey, 2.1 * u); c.fill(); }
  c.beginPath(); c.moveTo(ex, -14 * u); c.quadraticCurveTo(7 * u + ex, -18 * u, 13 * u + ex, -11 * u); c.quadraticCurveTo(6 * u + ex, -7 * u, ex, -11 * u); c.quadraticCurveTo(-6 * u + ex, -7 * u, -13 * u + ex, -11 * u); c.quadraticCurveTo(-7 * u + ex, -18 * u, ex, -14 * u); c.closePath(); c.fillStyle = P.hair; c.fill();   // the moustache
  if (mood) { c.beginPath(); c.arc(ex, (mood > 0 ? -8 : -3) * u, 3.4 * u, mood > 0 ? 0 : Math.PI, mood > 0 ? Math.PI : TAU); c.lineWidth = w; c.strokeStyle = P.ink; c.stroke(); }
  c.beginPath(); c.moveTo(-12 * u, -29 * u); c.bezierCurveTo(-29 * u, -36 * u, -19 * u, -54 * u, -8 * u, -47 * u); c.bezierCurveTo(-5 * u, -57 * u, 7 * u, -57 * u, 9 * u, -47 * u); c.bezierCurveTo(20 * u, -53 * u, 28 * u, -36 * u, 12 * u, -29 * u); c.closePath(); outlined(c, '#fff', P.ink, w);   // the hat
  c.beginPath(); c.moveTo(-13 * u, -33 * u); c.lineTo(13 * u, -33 * u); c.lineTo(12.5 * u, -26 * u); c.lineTo(-12.5 * u, -26 * u); c.closePath(); outlined(c, '#fff', P.ink, w);
  c.restore();
}
// The cutter: its wheel on the line at (x, y), its handle back along a (away from the middle).
function cutter(c, x, y, a, s, spin) {
  c.save(); c.translate(x, y); c.rotate(a); c.lineCap = 'round';
  for (const [w, col] of [[s * 0.62, P.ink], [s * 0.62 - 3.6, P.wood]]) { c.beginPath(); c.moveTo(s * 0.7, 0); c.lineTo(s * 1.7, 0); c.lineWidth = Math.max(1.5, w); c.strokeStyle = col; c.stroke(); }
  disc(c, 0, 0, s * 0.82); outlined(c, P.steel, P.ink, 2); c.rotate(spin); c.beginPath(); c.moveTo(-s * 0.5, 0); c.lineTo(s * 0.5, 0); c.lineWidth = 1.6; c.stroke(); disc(c, 0, 0, s * 0.2); c.fillStyle = P.ink; c.fill();
  c.restore();
}
function cloth(c, W, H, S) { const q = S / 9, ox = (W / 2) % q - q, oy = (H / 2) % q - q; c.fillStyle = P.cloth; c.fillRect(0, 0, W, H); c.fillStyle = P.cloth2; for (let i = 0; ox + i * q < W; i++) for (let j = 0; oy + j * q < H; j++) if ((i + j) % 2) c.fillRect(ox + i * q, oy + j * q, q, q); }
const go = stage('canvas.pzcv', (c, W, H, now) => {
  const s = sceneNow(now); if (!s) return !!live;
  colors();
  const S = Math.min(W, H), R = S * PZV.r, X = W / 2, Y = H / 2 + S * 0.012, rim = S * PZV.orbit, ease = 1 - (1 - s.part) ** 3;
  cloth(c, W, H, S); disc(c, X, Y + 4, R * 1.07); c.fillStyle = P.ink; c.fill(); disc(c, X, Y, R * 1.07); outlined(c, P.pan, P.ink, 2.5);
  const img = pizzaLayer(R, s.top, `${src ? src.mini.seed : 0}:${s.by}:${s.pizza}`), d = img.width / 2, whole = s.runs.length && s.u >= 1 ? s.runs : s.runs.slice(0, -1), parts = s.part > 0 ? pzSlices(whole.map(r => ((r.to % 1800) + 1800) % 1800)) : [];
  if (s.part > 0 && whole.length) {
    const out = R * PZV.part * ease;
    for (const q of parts) {                                       // the slices part: each cut out of the whole and set a little way off
      if (q.w <= 0) continue;
      const a = rad(q.a), b = rad(q.a + q.w), m = rad(q.a + q.w / 2), dx = X + Math.cos(m) * out, dy = Y + Math.sin(m) * out;
      c.save(); c.beginPath(); c.moveTo(dx, dy); c.arc(dx, dy, R * 1.03, a, b); c.closePath(); c.clip(); c.drawImage(img, dx - d / 2, dy - d / 2, d, d); c.restore();
      c.beginPath(); c.moveTo(dx + Math.cos(a) * R * 0.985, dy + Math.sin(a) * R * 0.985); c.lineTo(dx, dy); c.lineTo(dx + Math.cos(b) * R * 0.985, dy + Math.sin(b) * R * 0.985); c.lineWidth = 2.5; c.strokeStyle = P.ink; c.lineJoin = 'round'; c.stroke();
    }
  } else {
    c.drawImage(img, X - d / 2, Y - d / 2, d, d);
    const line = (a, k0, k1, w, col) => { c.beginPath(); c.moveTo(X + Math.cos(a) * R * k0, Y + Math.sin(a) * R * k0); c.lineTo(X + Math.cos(a) * R * k1, Y + Math.sin(a) * R * k1); c.lineWidth = w; c.strokeStyle = col; c.stroke(); };
    c.lineCap = 'round'; s.runs.forEach((r, i) => { const a = rad(r.to), k = i === s.runs.length - 1 ? 1 - 2 * s.u : -1; line(a, 0.985, k * 0.985, 5.5, P.ink); line(a, 0.96, k * 0.96, 1.8, P.pan); });
    if (s.aim) { const a = rad(s.at), col = s.by === 'O' ? P.O : P.X; line(a, 1.05, -1.05, 7.5, P.ink); line(a, 1.05, -1.05, 4, col); }
  }
  // the chef and his cutter: round the outside, or dashing across along the line he was stopped on
  const a = rad(s.at), cutting = s.u < 1, k = cutting ? 1 - 2 * s.u : 1, cx = X + Math.cos(a) * rim * k, cy = Y + Math.sin(a) * rim * k, st = s.step ? (cutting ? s.u * 14 : s.at / 95) : null;
  const wk = cutting ? Math.max(-1, k - 0.32) : 0.96, tool = !(s.part > 0) && (s.step || !s.runs.length);
  if (tool) cutter(c, X + Math.cos(a) * R * wk, Y + Math.sin(a) * R * wk, a, S * 0.036, s.at / 60 + s.u * 12);
  chef(c, cx, cy, S * PZV.chef, s.by, [-Math.cos(a), -Math.sin(a)], st, s.part > 0 && s.band != null ? (s.band < 3 ? 1 : -1) : 0);
  if (ease > 0.8 && whole.length) {                              // each slice's figure, over everything
    const w0 = 3600 / s.c.n, out = R * PZV.part * ease;
    const fs = Math.max(14, Math.min(19, R * 0.15)), best = s.c.b[0]; c.font = `${fs}px Bangers, "Comic Neue", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
    for (const q of parts) {
      const v = Math.round(100 * (q.w - w0) / w0), txt = v ? `${v > 0 ? '+' : '−'}${Math.abs(v)}%` : 'even', tw = c.measureText(txt).width + 9, m = rad(q.a + q.w / 2), rr2 = R * 0.72 + out;
      if (q.w / 3600 * TAU * rr2 < Math.min(tw, fs + 6)) continue;   // (a sliver: no room for its figure)
      const x = X + Math.cos(m) * rr2, y = Y + Math.sin(m) * rr2; c.beginPath(); c.roundRect(x - tw / 2, y - fs * 0.62, tw, fs * 1.24, 6); outlined(c, Math.abs(v) <= best ? mixCol(P.green, P.paper, 0.45) : P.paper, P.ink, 1.8); c.fillStyle = P.ink; c.fillText(txt, x, y + 1);
    }
  }
  return s.more;
});

// ---- the view's hooks ----
export function screen(sq, f, d, mini, view, locked, a, anim, won, wk, fresh, turn, g) {
  hook();
  const c = pzCfg(mini), s = a && a.pz ? a.pz : null, own = !!s && ownMove(a), on = !!live && live.sq === state.zoom;
  if (s && own && skipped !== a && flashAnimating()) { skipped = a; setTimeout(() => { if (state.flash === a) skipFlash(); }, 0); }
  const mine = !view && !s && !locked && !d && !on, other = s && !own ? s : null, waits = !view && !d && !on && !other && pzWaits(mini, turn);
  const by = on ? live.p : other ? other.by : (view || d) && mini.last ? mini.last.by : turn;
  const rest = !on && !other ? ((view || d || (s && own)) && mini.last ? mini.last : null) : null;
  const at = other ? pzRunMs(other) + PZ.beat : null, cap = v => Math.min(c.goal, v);
  const tal = p => {
    if (on && live.p === p && live.res) return ptsTally(p, { view, turn }, c.goal, cap(mini.pts[p] + live.res.pts), live.res.pts ? cap(mini.pts[p]) : null, 0);
    if (other && other.by === p) return ptsTally(p, { view, turn }, c.goal, cap(other.to), cap(other.from), at);
    return ptsTally(p, { view, turn }, c.goal, cap(mini.pts[p]));
  };
  const l = on ? live.res : rest, note = !l && !on && !view && !d && mini.final ? (waits ? 'No answer came: the square is yours' : `${NT(mini.final.by)} is there: one pizza to answer`) : '';
  const words = other ? `<p ${lateAt('pzline b-' + BAND[other.band], at)} role="status">${pzWords(other)}</p>` : `<p class="pzline${l ? ' b-' + BAND[l.band] : note ? ' note' : ''}" role="status">${l ? pzWords(l) : note}</p>`;
  src = { mini, c, a: other ? a : null, rest, mine, by };
  const ended = on && live.end != null, done = on ? live.t.length : rest ? rest.t.length : 0;
  let o = 0; const k = other ? pzRate(other) : 1, dot = i => { if (!other) return `<i${i < done ? ' class="on"' : ''}></i>`; if (i >= other.t.length) return '<i></i>'; o += other.t[i] / k; const r = `<i ${lateAt('pzd', Math.round(o), 'on late')}></i>`; o += PZ.cut; return r; };
  const btn = view ? '' : waits ? `<button class="big ${by} pzbtn" data-act="move" ${mv('claim')}${mine ? '' : ' disabled'}>Take it</button>`
    : `<button class="big ${by} pzbtn" data-act="pizza-go"${mine || (on && !ended) ? '' : ' disabled'}>${on ? 'Cut!' : 'Start'}</button>`;
  go();
  return `<div class="g-pz pc-${by}"><div class="ctals two">${tal('X')}${tal('O')}</div>` +
    `<div class="pztable"><canvas class="pzcv" aria-label="The pizza, with the chef running round it"></canvas></div>` +
    `<div class="pzrow">${l || note ? '' : `<div ${other ? lateAt('pzord', at, 'pzgone') : 'class="pzord"'}><b>${c.n}</b><span>even slices</span><em class="pzdots" aria-hidden="true">${Array.from({ length: c.cuts }, (_, i) => dot(i)).join('')}</em></div>`}${words}</div>` +
    `${btn}${key(c, l && l.band < 3 ? l.band : other && other.band < 3 ? other.band : null, at)}</div>`;
}
// The miniature: a little pizza cut into its slices beside each player's points as bars.
export function miniature(mini, final) {
  const c = pzCfg(mini), cuts = Array.from({ length: c.cuts }, (_, i) => { const a = i / c.cuts * Math.PI, x = 27 * Math.sin(a), y = 27 * Math.cos(a); return `M${(32 + x).toFixed(1)} ${(32 - y).toFixed(1)}L${(32 - x).toFixed(1)} ${(32 + y).toFixed(1)}`; }).join('');
  const top = [[24, 15], [44, 20], [48, 40], [35, 50], [16, 43], [14, 25], [32, 29]].map(([x, y]) => `<circle class="tpzm" cx="${x}" cy="${y}" r="4"/>`).join('');
  return thumbArt(`<svg class="tpz" viewBox="0 0 64 64"><circle class="tpzc" cx="32" cy="32" r="29"/><circle class="tpzh" cx="32" cy="32" r="23.500"/>${top}<path class="tpzl" d="${cuts}"/></svg>`, barRows(mini.pts, c.goal), 'tpzw col', `Pizza Chef: X ${mini.pts.X}, O ${mini.pts.O} of ${c.goal} points`);
}
export function moveText(f, who) { const l = f.pz; return !l ? '' : l.off == null ? `${who} didn't finish the pizza` : `${who} cut a pizza ${pzEven(l.off)}% even: +${l.pts}`; }
// Someone else's attempt: the start, each cut, the slices parting and the result. An attempt made here had its sounds live.
export function sounds(f, add, won, mini, last) {
  const l = f.pz; if (!l || ownMove(f)) return;
  const k = pzRate(l); let o = 0; add('go', 0);
  l.t.forEach((ms, i) => { o += ms / k; add('pzCut', Math.round(o), 1 + 0.06 * i); o += PZ.cut; });
  reveal(l.band, add, pzRunMs(l) + PZ.beat);
}
