// Page Turner: the screen, the miniature, the move's words and sounds, and this phone's attempt.
// The screen: the two tallies, the target page on a card, the big book (a canvas, seen from the front and a little
// above: each half of the open book a block of pages whose thickness is its share of the book), the reserved result
// line, the button and the scoring key. This phone's attempt: Open swings the cover over and the book lies open at its
// spread; a press on the right half of the book (or the right arrow key) flips leaves forwards, on the left half back,
// one on the press and faster the longer it is held (rules.js ptFlips: the very count the server makes from the holds),
// real time whatever the Animation setting. The page numbers stay hidden: the pages are blank but for their lines, so
// the player judges by the blocks. Stop here ends it: after a beat (PT.beat) the page numbers show on the spread, a
// green bookmark comes out of the page block at the target page, the words in the line ("Page 452 · 15 off · +1") and
// the points land; the attempt goes in once the result has been on show (PT.show). Someone else's attempt replays from
// its holds (rules.js ptReplayAt: pauses cut short), then the same reveal.
import { underWay } from '../../ui/underway.js';
import { PT, ptBand, ptCfg, ptFlips, ptOff, ptPages, ptPos, ptPts, ptReplay, ptReplayAt, ptRunMs, ptSpeed, ptStart, ptTarget, ptWaits } from './rules.js';
import { SND, ownPress } from '../../audio/sound.js';
import { attemptMove } from '../../net/moves.js';
import { haptic } from '../../net/platform.js';
import { blocked } from '../../net/room.js';
import { NT, app, mv, state } from '../../ui/app.js';
import { clockLeft } from '../../ui/clock.js';
import { fxAt } from '../../ui/fx.js';
import { ownMove } from '../../ui/haptics.js';
import { lateAt } from '../../ui/progress.js';
import { render } from '../../ui/render.js';
import { mixCol, runColors, runInputAt } from '../../ui/runner.js';
import { stage } from '../../ui/stage.js';
import { thumbArt } from '../../ui/thumbs.js';
import { barRows, ptsTally } from '../../ui/tok.js';
import { flashAnimating, skipFlash } from '../../ui/turns.js';

export const ownLine = true;
export const replay = { synth: () => [] };                         // the move is the holds as made: played from the flash, never pressed in
// The picture's proportions (shares of the canvas's height unless said): the room over the book for a leaf in the air,
// the top faces' depth, the whole book's thickness, the cover's edge, the margin under it; a leaf's flight (ms, slowest
// and fastest); the flick sounds' least gap.
export const PTV = { lift: 0.27, depth: 0.17, thick: 0.42, cover: 0.03, foot: 0.05, leafSlow: 260, leafFast: 110, flickGap: 55 };
const BAND = ['best', 'good', 'ok', 'miss'];
let live = null;                                                   // this phone's attempt: { sq, p, n, mini, c, target, start, t0 (the open tap), holds, cur: { t0, d } | null, stop (ms from t0) | undefined, shown }
underWay(() => (live ? live.sq : null), () => finish());   // (the page hidden: it goes in as it stands)
let src = null, skipped = null, hooked = false;
const anim = { key: null, s: null, leaves: [], flick: 0 };          // the leaves in the air (the picture's alone): { at, d, dur }
const clamp = u => (u <= 0 ? 0 : u >= 1 ? 1 : u), ease = u => { const k = clamp(u); return k * k * (3 - 2 * k); };

// ---- words ----
const ANS = { passed: ' · takes it!', held: ' · not enough', tie: ' · dead level!' };
export function ptWords(l) {
  if (!l) return '';
  const a = l.ans ? ANS[l.ans] : '', pg = l.target === ptPages(l.s)[0] || l.target === ptPages(l.s)[1] ? l.target : ptPages(l.s)[l.target < 2 * l.s ? 0 : 1];
  if (l.perfect) return `Page ${l.target}! · Square won!`;
  if (!l.off) return `Page ${l.target}! · +${l.pts}${a}`;
  return `Page ${pg} · ${l.off} off${l.pts ? ' · +' + l.pts : ''}${a}`;
}
// The scoring key under the button: the exact page (when it wins), then each band in pages and its points; the one an
// attempt earned lights in the player's color as the result shows (lit: 'x' the exact page, 0-2 a band, else none).
function key(c, lit, at) {
  const chip = (k, html) => `<span ${k === lit ? (at != null ? lateAt('ptk', at, 'hit late') : 'class="ptk hit"') : 'class="ptk"'}>${html}</span>`;
  return `<div class="ptkey" aria-label="Scoring, by pages off the target">${c.perfect ? chip('x', '<b>Exact</b> = win') : ''}${c.b.map((b, i) => (c.p[i] > 0 ? chip(i, `<b>±${Math.round(b * c.pages / 100)}</b> pg = ${c.p[i]}`) : '')).join('')}</div>`;
}
const litOf = (c, l) => (!l ? null : c.perfect && l.off === 0 ? 'x' : l.band < 3 ? l.band : null);

// ---- this phone's attempt ----
const sqNow = () => state.squares && state.squares[state.zoom];
function canGo() { const sq = sqNow(); return !!sq && sq.mini.type === 'pageturn' && !sq.owner && !state.flash && !state.done && !state.winner && !blocked() && !!src && src.mine; }
const relNow = (at = performance.now()) => Math.round(at - live.t0);
const opened = (at = performance.now()) => !!live && at - live.t0 >= PT.open;
function open() {
  if (live || !canGo()) return false;
  const sq = sqNow(), mini = sq.mini, p = state.turn;
  if (ptWaits(mini, p)) return false;
  live = { sq: state.zoom, p, n: mini.n[p], mini, c: ptCfg(mini), target: ptTarget(mini, p), start: ptStart(mini, p), t0: performance.now(), holds: [], cur: null, stop: undefined, shown: false };
  SND.play('ptOpen'); haptic('tap');
  render(); go();
  return true;
}
function press(d, at = performance.now()) {
  const L = live; if (!L || L.stop !== undefined || L.cur || !opened(at) || state.screen !== 'mini' || state.zoom !== L.sq) return false;
  const prev = L.holds.length ? L.holds[L.holds.length - 1][1] : 0;
  L.cur = { t0: Math.max(prev, relNow(at)), d }; haptic('tap'); go();
  return true;
}
function release(at = performance.now()) {
  const L = live; if (!L || !L.cur) return false;
  L.holds.push([L.cur.t0, Math.max(L.cur.t0, relNow(at)), L.cur.d]); L.cur = null;
  return true;
}
function stop(at = performance.now()) {
  const L = live; if (!L || L.stop !== undefined || !opened(at)) return false;
  release(at); L.stop = relNow(at);
  SND.play('ptStop'); haptic('tap');
  render(); go();
  return true;
}
function tick(now) {
  const L = live; if (!L) return;
  if (state.screen !== 'mini' || state.zoom !== L.sq || state.winner) { finish(); return; }
  const left = clockLeft(); if (left != null && left <= (state.online ? 900 : 0) && L.stop === undefined) { release(now); finish(); return; }
  if (L.stop === undefined) return;
  const t = now - L.t0;
  if (!L.shown && t >= L.stop + PT.beat) {
    L.shown = true; const s = ptPos(L.c, L.start, L.holds), off = ptOff(L.target, s), band = ptBand(L.c, off);
    revealSound(band, (n, at2, r) => (at2 ? setTimeout(() => SND.play(n, r ? { rate: r } : undefined), at2) : SND.play(n, r ? { rate: r } : undefined)), 0, L.c.perfect && off === 0);
    haptic(band === 0 ? 'success' : band < 3 ? 'medium' : 'error');
    render();
  }
  if (L.shown && t >= L.stop + PT.beat + PT.show) finish();
}
function finish() {
  const L = live; if (!L) return;
  release(); live = null;
  attemptMove({ h: L.holds });
  render();
}
function revealSound(band, add, at, perfect) { if (perfect) add('sparkle', (at || 0) + 200); if (band === 0) add('stwBest', at); else if (band < 3) add('stwGood', at, band === 2 ? 0.85 : 1); else add('stwMiss', at); }
function hook() {
  if (hooked || !app || typeof app.addEventListener !== 'function') return;
  hooked = true;
  app.addEventListener('pointerdown', e => {
    if (!live || state.screen !== 'mini' || !runInputAt(e.target)) return;
    const f = e.target.closest && e.target.closest('.ptfield.live'); if (!f) return;
    const r = f.getBoundingClientRect(), d = e.clientX < r.left + r.width / 2 ? -1 : 1;
    if (press(d, e.timeStamp && performance.now() - e.timeStamp < 2000 && e.timeStamp <= performance.now() ? e.timeStamp : performance.now())) { e.preventDefault(); ownPress(); }
  }, { passive: false });
  const up = () => release();
  if (typeof window !== 'undefined' && window.addEventListener) ['pointerup', 'pointercancel', 'blur'].forEach(ev => window.addEventListener(ev, up));
  app.addEventListener('keydown', e => { if (live && !e.repeat && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); press(e.key === 'ArrowLeft' ? -1 : 1); } });
  app.addEventListener('keyup', e => { if (live && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); release(); } });
}
export const actions = { 'pt-open': () => { ownPress(); open(); }, 'pt-stop': () => { ownPress(); stop(); } };

// ---- what the book shows now ----
// { open: 0..1 the cover's swing, s: the spread, d/h: a hold under way, nums: the page numbers on show, mark: the target's bookmark }
function sceneNow(now) {
  if (live && src && src.mine && live.sq === state.zoom) {
    tick(now); if (!live) return null;
    const L = live, t = now - L.t0, h = L.cur ? [...L.holds, [L.cur.t0, null, L.cur.d]] : L.holds, rel = L.stop === undefined ? Math.round(t) : L.stop;
    return { key: 'L' + L.t0, open: clamp(t / PT.open), s: ptPos(L.c, L.start, h, rel), d: L.cur ? L.cur.d : 0, h: L.cur ? rel - L.cur.t0 : 0, c: L.c, target: L.target, nums: L.shown, mark: L.shown, live: L.stop === undefined && t >= PT.open, by: L.p, more: true };
  }
  if (!src) return null;
  if (src.a) {
    const at = fxAt('move', src.a), l = src.a.pt; if (at == null || !l) return null;
    const t = now - at, rp = ptReplay(l.h), run = PT.open + rp.ms, r = t < PT.open ? { s: l.start, d: 0, h: 0 } : ptReplayAt(src.c, l.start, rp, t - PT.open);
    const shown = t >= run + PT.beat;
    return { key: 'A' + at, open: clamp(t / PT.open), s: t >= run ? l.s : r.s, d: t >= run ? 0 : r.d, h: r.h, k: rp.k, c: src.c, target: l.target, nums: shown, mark: shown, by: l.by, more: t < run + PT.beat + 600 };
  }
  if (src.rest) { const l = src.rest; return { key: 'R' + l.by + l.n, open: 1, s: l.s, d: 0, h: 0, c: src.c, target: l.target, nums: true, mark: true, by: l.by, more: false }; }
  return { key: 'C', open: 0, s: 1, d: 0, h: 0, c: src.c, target: src.target, nums: false, mark: false, by: src.by, more: !!live };
}

// ---- the drawing ----
function geo(W, H, c) {
  const pw = Math.min(W * 0.47, H * 0.78), xs = W / 2, yb = H * (1 - PTV.foot - PTV.cover);
  return { pw, xs, yb, D: H * PTV.depth, T: H * PTV.thick, lift: H * PTV.lift, cov: H * PTV.cover, gut: Math.max(3, H * 0.012), L: c.leaves };
}
// The top edge of one half's page block (side -1 left, 1 right) at thickness h: straight from the outer edge, then
// curving down into the gutter at the binding.
function edge(g, side, h, back) {
  const yt = g.yb - h - (back ? g.D : 0), sx = x => (back ? g.xs + (x - g.xs) * 0.92 : x), yg = g.yb - g.gut - (back ? g.D : 0);
  return { o: [sx(g.xs + side * g.pw), yt], m: [sx(g.xs + side * g.pw * 0.32), yt], q: [sx(g.xs + side * g.pw * 0.04), yt + Math.min(h, g.T) * 0.12], b: [g.xs, yg] };
}
const trace = (c, e, rev) => { if (!rev) { c.lineTo(...e.o); c.lineTo(...e.m); c.quadraticCurveTo(...e.q, ...e.b); } else { c.quadraticCurveTo(...e.q, ...e.m); c.lineTo(...e.o); } };
function block(c, g, side, h, P) {
  h = Math.max(2, h);
  const f = edge(g, side, h, false), k = edge(g, side, h, true);
  // the top face (the page you see): between the front top edge and the back one
  c.beginPath(); c.moveTo(...f.o); c.lineTo(...f.m); c.quadraticCurveTo(...f.q, ...f.b); c.lineTo(...k.b); c.quadraticCurveTo(...k.q, ...k.m); c.lineTo(...k.o); c.closePath();
  c.fillStyle = P.paper; c.fill(); c.lineWidth = 2; c.strokeStyle = P.ink; c.stroke();
  // its lines of print (faint)
  c.save(); c.clip(); c.strokeStyle = 'rgba(22,18,16,.13)'; c.lineWidth = 1.2;
  for (let i = 1; i < 6; i++) {
    const u = i / 6, y = f.o[1] - g.D * u, x0 = g.xs + side * g.pw * (0.85 - u * 0.04), x1 = g.xs + side * g.pw * 0.18;
    c.beginPath(); c.moveTo(x0, y); c.lineTo(x1, y); c.stroke();
  }
  c.restore();
  // the front face: the block's page edges, from the top edge down to the cover
  c.beginPath(); c.moveTo(f.o[0], g.yb); c.lineTo(...f.o); c.lineTo(...f.m); c.quadraticCurveTo(...f.q, ...f.b); c.lineTo(g.xs, g.yb); c.closePath();
  c.fillStyle = P.edge; c.fill();
  c.save(); c.clip(); c.strokeStyle = P.stripe; c.lineWidth = 1;
  for (let y = g.yb - 2.5; y > f.o[1]; y -= 3) { c.beginPath(); c.moveTo(Math.min(f.o[0], g.xs), y); c.lineTo(Math.max(f.o[0], g.xs), y); c.stroke(); }
  c.restore();
  c.beginPath(); c.moveTo(f.o[0], g.yb); c.lineTo(...f.o); c.lineTo(...f.m); c.quadraticCurveTo(...f.q, ...f.b); c.lineWidth = 2; c.strokeStyle = P.ink; c.stroke();
  return f;
}
// A leaf in the air at angle th (0 lying on the right, PI on the left), its flat height going from hr to hl.
function leaf(c, g, th, hr, hl, P, fill) {
  const y0 = g.yb - (hr + (hl - hr) * th / Math.PI), cs = Math.cos(th), sn = Math.sin(th);
  const fx = g.xs + cs * g.pw, fy = y0 - sn * g.lift, bx = g.xs + cs * g.pw * 0.92, by = fy - g.D, hy = g.yb - g.gut;
  const qx = g.xs + cs * g.pw * 0.28, qy = y0 - sn * g.lift * 0.75;   // the leaf rises out of the gutter to its own height, then lies or lifts
  c.beginPath(); c.moveTo(g.xs, hy); c.quadraticCurveTo(qx, qy, fx, fy); c.lineTo(bx, by); c.quadraticCurveTo(g.xs + cs * g.pw * 0.26, qy - g.D, g.xs, hy - g.D); c.closePath();
  c.fillStyle = fill || (cs > 0 ? P.paper : P.shade); c.fill(); c.lineWidth = 2; c.strokeStyle = P.ink; c.stroke();
}
function pageNum(c, g, side, h, n, P, hot) {
  const f = edge(g, side, h, false), x = g.xs + side * g.pw * 0.8, y = f.o[1] - g.D * 0.2, fs = Math.max(13, Math.min(26, g.D * 0.42));
  c.font = `${fs}px Bangers, "Comic Neue", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
  if (hot) { c.fillStyle = P.hot; const w = c.measureText(String(n)).width + 12; c.beginPath(); c.roundRect ? c.roundRect(x - w / 2, y - fs * 0.62, w, fs * 1.24, 6) : c.rect(x - w / 2, y - fs * 0.62, w, fs * 1.24); c.fill(); }
  c.fillStyle = P.ink; c.fillText(String(n), x, y + 1);
}
// The target's bookmark: a green ribbon out of the front of the page block at the target's leaf, and its page number.
function bookmark(c, g, sc, P) {
  const L = g.L, j = Math.max(1, Math.min(L - 1, Math.floor(sc.target / 2)));
  if (ptPages(sc.s).includes(sc.target)) return;
  const left = j <= sc.s, y = left ? g.yb - g.T * j / L : g.yb - g.T * (L - j) / L, side = left ? -1 : 1;
  const x = g.xs + side * g.pw * 0.62, w = Math.max(10, g.pw * 0.07), drop = Math.max(16, g.cov * 3 + 8);
  c.fillStyle = P.green; c.strokeStyle = P.ink; c.lineWidth = 2;
  c.beginPath(); c.moveTo(x - w / 2, y); c.lineTo(x + w / 2, y); c.lineTo(x + w / 2, y + drop); c.lineTo(x, y + drop - w * 0.5); c.lineTo(x - w / 2, y + drop); c.closePath(); c.fill(); c.stroke();
  const fs = Math.max(13, Math.min(18, g.D * 0.34)); c.font = `${fs}px Bangers, "Comic Neue", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'bottom';
  // its label beside the ribbon, towards the book's middle, on the page edges (clear of the page numbers on top)
  const lab = `p.${sc.target}`, tw = c.measureText(lab).width + 10, inward = -side, tx = x + inward * (w / 2 + 4 + tw / 2), ty = y + drop * 0.55;
  c.fillStyle = '#fff'; c.fillRect(tx - tw / 2, ty - fs / 2 - 2, tw, fs + 4); c.strokeRect(tx - tw / 2, ty - fs / 2 - 2, tw, fs + 4);
  c.textBaseline = 'middle'; c.fillStyle = P.ink; c.fillText(lab, tx, ty + 1);
}
// The closed book, in the middle: its page block (the front edges) under the cover, the title on the cover; as it opens
// (u 0..1) the cover lifts about its spine on the left and stands up, then the open book takes over.
function closedBook(c, g, P, u, pages) {
  const w = g.pw, x0 = g.xs - w / 2, x1 = x0 + w, yb = g.yb, yt = yb - g.T, D = g.D, k = 0.92, bk = x => x0 + (x - x0) * k;
  // the back cover under it all, and its edge
  c.fillStyle = P.cover; c.strokeStyle = P.ink; c.lineWidth = 2;
  c.beginPath(); c.moveTo(x0 - 4, yb); c.lineTo(x1 + 6, yb); c.lineTo(bk(x1 + 6), yb - D - 4); c.lineTo(x0 - 4, yb - D - 4); c.closePath(); c.fill(); c.stroke();
  c.fillRect(x0 - 4, yb, w + 10, g.cov); c.strokeRect(x0 - 4, yb, w + 10, g.cov);
  // the page block: its top (seen once the cover lifts) and its front edges
  c.beginPath(); c.moveTo(x0, yt); c.lineTo(x1, yt); c.lineTo(bk(x1), yt - D); c.lineTo(x0, yt - D); c.closePath(); c.fillStyle = P.paper; c.fill(); c.stroke();
  c.beginPath(); c.rect(x0, yt, w, g.T); c.fillStyle = P.edge; c.fill();
  c.save(); c.clip(); c.strokeStyle = P.stripe; c.lineWidth = 1; for (let y = yb - 2.5; y > yt; y -= 3) { c.beginPath(); c.moveTo(x0, y); c.lineTo(x1, y); c.stroke(); } c.restore();
  c.strokeStyle = P.ink; c.lineWidth = 2; c.strokeRect(x0, yt, w, g.T);
  // the spine down the left
  c.fillStyle = P.cover; c.fillRect(x0 - 10, yt - 4, 10, g.T + 4 + g.cov); c.strokeRect(x0 - 10, yt - 4, 10, g.T + 4 + g.cov);
  // the front cover: flat on top, lifting about the spine (its far edge coming up and over)
  const th = ease(u) * Math.PI / 2, cs = Math.cos(th), sn = Math.sin(th), lift = g.lift + g.T;
  const fx = x0 + (w + 6) * cs, fy = yt - 4 - sn * lift, bx = x0 + (bk(x1 + 6) - x0) * cs;
  c.beginPath(); c.moveTo(x0 - 4, yt - 4); c.lineTo(fx, fy); c.lineTo(bx, fy - D); c.lineTo(x0 - 4, yt - 4 - D); c.closePath();
  c.fillStyle = P.cover; c.fill(); c.stroke();
  if (u < 0.05) {
    const fs = Math.max(16, Math.min(34, D * 0.62)); c.font = `${fs}px Bangers, "Comic Neue", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = '#fff'; c.fillText(`${pages} PAGES`, x0 + w * 0.48, yt - 4 - D * 0.5);
  }
}
function arrows(c, g, sc, P, W) {
  const y = g.yb - g.T * 0.5, a = (side, on) => {
    const x = side < 0 ? 14 : W - 14; c.globalAlpha = on ? 1 : 0.45; c.fillStyle = on ? P.col : P.ink;
    for (let k = 0; k < 2; k++) { const dx = side * (k * 9); c.beginPath(); c.moveTo(x + dx, y); c.lineTo(x + dx - side * 9, y - 10); c.lineTo(x + dx - side * 9, y + 10); c.closePath(); c.fill(); }
    c.globalAlpha = 1;
  };
  a(-1, sc.d < 0); a(1, sc.d > 0);
}
function palette(by) {
  const R = runColors();
  return { ...R, edge: '#f3ead6', stripe: 'rgba(120,96,64,.35)', shade: '#efe4cc', hot: 'rgba(78,157,58,.35)', cover: R.cabinet, col: by === 'O' ? R.O : R.X };
}
const go = stage('canvas.ptcv', (c, W, H, now) => {
  const sc = sceneNow(now); if (!sc) return false;
  const P = palette(sc.by), g = geo(W, H, sc.c), L = g.L;
  c.clearRect(0, 0, W, H);
  // the room (the design pass, December 2026: the book hung on a bare page): a pale teal wall over a wooden desk, one ink-framed panel
  { const dy = Math.round(H * 0.6); c.save(); c.beginPath(); if (c.roundRect) c.roundRect(2, 2, W - 4, H - 6, 12); else c.rect(2, 2, W - 4, H - 6); c.fillStyle = P.ink; c.translate(0, 3); c.fill(); c.translate(0, -3);
    c.fillStyle = mixCol(P.wall, P.paper, 0.6); c.fill(); c.lineWidth = 3; c.strokeStyle = P.ink; c.stroke(); c.clip();
    c.fillStyle = P.wood; c.fillRect(0, dy, W, H - dy); c.fillStyle = P.ink; c.fillRect(0, dy - 1.5, W, 3); c.restore(); }
  // the leaves in the air: each change of the spread sends that many leaves over (at most four a frame), each its own flight
  if (anim.key !== sc.key) { anim.key = sc.key; anim.s = sc.s; anim.leaves = []; }
  if (sc.s !== anim.s) {
    const dlt = sc.s - anim.s, n = Math.min(4, Math.abs(dlt)), v = ptSpeed(sc.c, sc.h) * (sc.k || 1), dur = Math.max(PTV.leafFast, PTV.leafSlow - v * 5);
    for (let i = 0; i < n; i++) anim.leaves.push({ at: now - i * dur / (n + 1), d: Math.sign(dlt), dur });
    if (anim.leaves.length > 8) anim.leaves.splice(0, anim.leaves.length - 8);
    if (sc.live && now - anim.flick >= PTV.flickGap) { anim.flick = now; SND.play('ptFlip', { rate: Math.min(1.8, 0.9 + v / 60) }); }
    anim.s = sc.s;
  }
  anim.leaves = anim.leaves.filter(f => now - f.at < f.dur);
  const hl = g.T * sc.s / L, hr = g.T * (L - sc.s) / L, open = ease(sc.open);
  // the cover board under the book (its top face behind the pages, its edge in front)
  const half = open < 0.5, x0 = g.xs - g.pw - 6, x1 = g.xs + g.pw + 6;
  if (half) { closedBook(c, g, P, open * 2, sc.c.pages); return !!sc.more; }
  c.beginPath(); c.moveTo(x0, g.yb); c.lineTo(x1, g.yb); c.lineTo(g.xs + (x1 - g.xs) * 0.92, g.yb - g.D - 6); c.lineTo(g.xs + (x0 - g.xs) * 0.92, g.yb - g.D - 6); c.closePath();
  c.fillStyle = P.cover; c.fill(); c.lineWidth = 2; c.strokeStyle = P.ink; c.stroke();
  c.fillStyle = P.cover; c.fillRect(x0, g.yb, x1 - x0, g.cov); c.strokeRect(x0, g.yb, x1 - x0, g.cov);
  block(c, g, -1, hl, P); block(c, g, 1, hr, P);
  if (open < 1) leaf(c, g, open * Math.PI, g.T * 0.02 + 2, 2, P, P.cover);   // the cover finishing its swing over to the left
  // a spine line down the gutter
  c.strokeStyle = P.ink; c.lineWidth = 2; c.beginPath(); c.moveTo(g.xs, g.yb - g.gut); c.lineTo(g.xs, g.yb - g.gut - g.D); c.stroke();
  for (const f of anim.leaves) { const u = ease((now - f.at) / f.dur), th = f.d > 0 ? u * Math.PI : (1 - u) * Math.PI; leaf(c, g, th, hr, hl, P); }
  if (sc.nums) { const [a, b] = ptPages(sc.s); pageNum(c, g, -1, hl, a, P, a === sc.target); pageNum(c, g, 1, hr, b, P, b === sc.target); }
  if (sc.mark) bookmark(c, g, sc, P);
  if (sc.live) arrows(c, g, sc, P, W);
  return sc.more || anim.leaves.length > 0;
});

// ---- the view's hooks ----
export function screen(sq, f, d, mini, view, locked, a, anim2, won, wk, fresh, turn, g) {
  hook();
  const c = ptCfg(mini), s = a && a.pt ? a.pt : null, own = !!s && ownMove(a);
  if (live && (live.mini !== mini && (live.sq !== state.zoom || live.n !== mini.n[live.p]))) live = null;
  const on = !!live && live.sq === state.zoom;
  if (s && own && skipped !== a && flashAnimating()) { skipped = a; setTimeout(() => { if (state.flash === a) skipFlash(); }, 0); }
  const mine = !view && !s && !locked && !d, other = s && !own ? s : null, waits = !view && !d && !on && !other && ptWaits(mini, turn);
  const by = on ? live.p : other ? other.by : (view || d) && mini.last ? mini.last.by : turn;
  const rest = !on && !other ? ((view || d || (s && own)) && mini.last ? mini.last : null) : null;
  const target = on ? live.target : other ? other.target : rest ? rest.target : ptTarget(mini, by);
  const reveal = other ? ptRunMs(other) + PT.beat : null;
  const tal = p => {
    if (on && live.p === p) { const add = live.shown ? ptPts(live.c, ptBand(live.c, ptOff(live.target, ptPos(live.c, live.start, live.holds)))) : 0; return ptsTally(p, { view, turn }, c.goal, Math.min(c.goal, mini.pts[p] + add), add ? Math.min(c.goal, mini.pts[p]) : null, 0); }
    if (other && other.by === p) return ptsTally(p, { view, turn }, c.goal, Math.min(c.goal, other.to), Math.min(c.goal, other.from), reveal);
    return ptsTally(p, { view, turn }, c.goal, Math.min(c.goal, mini.pts[p]));
  };
  let lineL = rest;
  if (on && live.shown) { const sp = ptPos(live.c, live.start, live.holds), off = ptOff(live.target, sp), band = ptBand(live.c, off); lineL = { by: live.p, target: live.target, s: sp, off, band, pts: ptPts(live.c, band), perfect: live.c.perfect && off === 0 }; }
  const note = !lineL && !view && !d && mini.final ? (waits ? 'No answer came: the square is yours' : `${NT(mini.final.by)} is there: one go to answer`) : '';
  const line = other ? `<p ${lateAt('ptline b-' + BAND[other.band], reveal)} role="status">${ptWords(other)}</p>` : `<p class="ptline${lineL ? ' b-' + BAND[lineL.band] : note ? ' note' : ''}" role="status">${lineL ? ptWords(lineL) : note}</p>`;
  src = { mini, c, a: other ? a : null, mine, rest: rest && (view || d || (s && own)) ? rest : null, target, by };
  const stopped = on && live.stop !== undefined;
  const btn = view ? '' : waits ? `<button class="big ${by} ptbtn" data-act="move" ${mv('claim')}${mine ? '' : ' disabled'}>Take it</button>`
    : on ? `<button class="big ${by} ptbtn${stopped ? ' ptdown' : ''}" data-act="pt-stop"${stopped ? ' disabled' : ''}>Stop here</button>`
    : `<button class="big ${by} ptbtn" data-act="pt-open"${mine ? '' : ' disabled'}>Open the book</button>`;
  const kl = other ? litOf(c, other) : lineL ? litOf(c, lineL) : null;
  go();
  return `<div class="g-pt pc-${by}"><div class="ctals two">${tal('X')}${tal('O')}</div>` +
    `<div class="pttgt"><span>Open to page</span><b>${target}</b></div>` +
    `<div class="ptbox"><div class="ptfield${on && !stopped ? ' live' : ''}"><canvas class="ptcv" aria-label="The book: hold the right side to flip forward, the left side to flip back"></canvas></div></div>` +
    `${line}${btn}${key(c, kl, other ? reveal : null)}</div>`;
}
// The miniature: a little open book beside each player's points as bars.
export function miniature(mini, final) {
  const c = ptCfg(mini);
  const art = '<svg class="tpt" viewBox="0 0 64 44"><path class="tptc" d="M2 34h60v6H2z"/><path class="tptp" d="M4 34V12c9-2 19-1 28 3 9-4 19-5 28-3v22c-9-2-19-1-28 3-9-4-19-5-28-3z"/><path class="tptl" d="M32 15v22M9 18c6-1 12-.5 18 1M9 23c6-1 12-.5 18 1M37 19c6-1.500 12-2 18-1M37 24c6-1.500 12-2 18-1"/></svg>';
  return thumbArt(art, barRows(mini.pts, c.goal), 'tptw col', `Page Turner: X ${mini.pts.X}, O ${mini.pts.O} of ${c.goal} points`);
}
export function moveText(f, who) { const l = f.pt; return !l ? '' : `${who} opened to page ${2 * l.s} for ${l.target}: +${l.pts}`; }
// Someone else's attempt: the book opening, a flick for each leaf as their holds turned it (thinned), the pages
// settling at the stop, the reveal. An attempt made here had its sounds live.
export function sounds(f, add, won, mini, last) {
  const l = f.pt; if (!l || ownMove(f)) return;
  const c = ptCfg(mini), rp = ptReplay(l.h);
  add('ptOpen', 0);
  let n = 0, prevAt = -1e9;
  for (const g of rp.segs) {
    const leaves = ptFlips(c, g.len);
    for (let j = 0; j < leaves && n < 90; j++) {
      let lo = 0, hi = g.len;                                    // the moment in the hold the j-th leaf turns
      if (j > 0) { while (hi - lo > 2) { const m = (lo + hi) / 2; if (ptFlips(c, m) > j) hi = m; else lo = m; } } else hi = 0;
      const at = PT.open + (g.at + hi) / rp.k;
      if (at - prevAt >= PTV.flickGap) { add('ptFlip', Math.round(at), Math.min(1.8, 0.9 + ptSpeed(c, hi) * rp.k / 60)); prevAt = at; n++; }
    }
  }
  const run = ptRunMs(l);
  add('ptStop', run);
  revealSound(l.band, add, run + PT.beat, !!l.perfect);
}
