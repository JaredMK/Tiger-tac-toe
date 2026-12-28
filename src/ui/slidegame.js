// A table of sliding discs seen from above, on a canvas, with the slingshot flick (King of the Ring, Knockout): the
// part their views share. A game's view gives a spec and gets back what its screen() needs:
//   const S = slideGame({ sel, live, W, H, padX, padY, flip, cfg, rest, run, grab, toMove, okPull, pre, msOf, tail, r, bg, over })
//     sel      the canvas's selector; `live` the selector of the field while this phone may flick
//     W, H     the table in its own units (y up); padX, padY the room round it on the canvas
//     flip()   true when the table is drawn turned half way round (this phone's player at the bottom)
//     cfg(mini, s)        the settings the motion needs (s: the move playing, its flash; null at rest)
//     rest(mini, c)       the discs as they lie: { pos: [x0, y0, x1, y1…], own: ['X' | 'O'…] } (a disc gone: x -999)
//     run(mini, s, c)     the move's motion, worked out again from its flash: { frames, ev, own, idx (the disc flicked) }
//     grab(mini, c, by, q) the disc a press at q takes: { idx (in rest's list, or -1: a new disc), at: [x, y], … } or null
//     toMove(g, a, p)     the move for that disc flicked at angle a (tenths of a degree) and power p, or null
//     pre, msOf(s), tail(s)  the wind-up, the motion's end and what plays after it (ms from the move)
//     r(c)     a disc's radius;  bg(d) paints the table, over(d) what lies over the discs (d: the frame's facts)
//   S.sync(src) from screen(): { mini, a (the flash playing or null), by, mine, zoom, … }; S.go() starts the frame loop
//   S.pending(s) whether this phone's flick is still on its way (and lets it go once its flash plays)
// A flick: press on the table, drag away from where the disc should go, let go. While pulling the disc shows a band
// back along the pull and a dotted arrow the way it will leave, its length and the side meter the power. The pull is
// this phone's alone and never sent: the move is the game's own (toMove).
// Three taps in place of the pull (King of the Ring, 25 December 2026): a spec may give taps(c) → null (the pull) or
// { per: [ms there and back, a stop], val(k, u), at(x), show, move(v) }: three sweeps in real time, each stopped by a
// press anywhere on the table, taken on the press itself at its own moment (ui/press.js): the disc along its starting
// line, then the aim, then the power; the third sends move([place, angle, power]). slideWave is the sweep's own.
import { ownPress } from '../audio/sound.js';
import { attemptMove } from '../net/moves.js';
import { haptic } from '../net/platform.js';
import { blocked } from '../net/room.js';
import { app, state } from './app.js';
import { fxAt } from './fx.js';
import { pressTime } from './press.js';
import { runColors, runInputAt } from './runner.js';
import { stage } from './stage.js';
import { keepStop, stopKey, stopsIn } from './stops.js';

export const SLIDE = { reach: 40, min: 8, arrow: 44, stuck: 6000 };
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export function slideWave(ms, per) { const f = ((ms / Math.max(1, per)) % 1 + 1) % 1; return f < 0.5 ? 2 * f : 2 - 2 * f; }
// The pull as an angle and a power: (dx, dy) the finger's way from its press, table units in the table's own frame.
export function slidePull(dx, dy) {
  const len = Math.sqrt(dx * dx + dy * dy), p = Math.round(clamp(len / SLIDE.reach, 0, 1) * 100);
  if (p < SLIDE.min) return null;
  const a = Math.round(Math.atan2(-dy, -dx) * 1800 / Math.PI);
  return { a: ((a % 3600) + 3600) % 3600, p };
}
export function slideBurst(c, x, y, r, n, inner, rot) { c.beginPath(); for (let k = 0; k < n * 2; k++) { const rr = k % 2 ? r * inner : r, an = (rot || 0) + k * Math.PI / n; c.lineTo(x + Math.cos(an) * rr, y + Math.sin(an) * rr); } c.closePath(); }
// A player's disc: a chunky token in their color with their drawn mark (as the players' tokens carry it, ui/tok.js).
export function slideDisc(c, u, P, x, y, r, p, hi, alpha) {
  const lw = Math.max(1.6, u * 0.55), col = p === 'O' ? P.O : P.X;
  c.save(); if (alpha != null) c.globalAlpha = alpha;
  c.fillStyle = 'rgba(22,18,16,.28)'; c.beginPath(); c.arc(x + 0.5 * u, y + 0.9 * u, r, 0, 7); c.fill();
  if (hi) { c.strokeStyle = 'rgba(255,255,255,.95)'; c.lineWidth = lw * 1.2; c.beginPath(); c.arc(x, y, r + lw * 1.3, 0, 7); c.stroke(); }
  c.fillStyle = P.ink; c.strokeStyle = P.ink; c.lineWidth = lw; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.stroke();
  c.fillStyle = col; c.beginPath(); c.arc(x, y - 0.3 * u, r - lw * 0.8, 0, 7); c.fill();
  c.lineCap = 'round'; const m = r * 0.36, my = y - 0.3 * u, mw = Math.max(1.8, r * 0.26);
  for (const [mc, w] of p === 'X' ? [[P.ink, mw * 1.9], ['#fff', mw]] : [[P.ink, mw]]) {
    c.strokeStyle = mc; c.lineWidth = w; c.beginPath(); if (p === 'X') { c.moveTo(x - m, my - m); c.lineTo(x + m, my + m); c.moveTo(x + m, my - m); c.lineTo(x - m, my + m); } else c.arc(x, my, m * 1.08, 0, 7); c.stroke();
  }
  c.restore();
}
export function slideGame(spec) {
  const VW = spec.W + 2 * spec.padX, VH = spec.H + 2 * spec.padY, RUNS = new WeakMap();
  let src = null, hooked = false, drag = null, pend = null, tap = null;   // tap: the three stops under way { sq, k (the sweep running), t0 (its start), v (the stops made), done }
  const tapsOf = mini => (spec.taps ? spec.taps(spec.cfg(mini, null)) : null);
  const tapAt = (T, now) => T.val(tap.k, slideWave(now - tap.t0, T.per[tap.k]));
  const flip = () => !!(spec.flip && spec.flip());
  const runOf = (mini, s, c) => { if (!RUNS.has(s)) RUNS.set(s, spec.run(mini, s, c)); return RUNS.get(s); };
  const liveMini = () => {
    const sq = state.squares && state.squares[state.zoom], m = sq && sq.mini;
    return m && m.type === spec.type && src && src.mine && src.zoom === state.zoom && !pend && !state.flash && !state.done && !blocked() ? m : null;
  };
  function at(e) {
    const cv = app.querySelector(spec.sel); if (!cv) return null;
    const r = cv.getBoundingClientRect(); if (!(r.width > 2)) return null;
    const u = r.width / VW, f = flip(), vx = (e.clientX - r.left) / u - spec.padX, vy = spec.H + spec.padY - (e.clientY - r.top) / u;
    return [f ? spec.W - vx : vx, f ? spec.H - vy : vy];
  }
  const moveOf = d => { const pl = slidePull(d.dx, d.dy); return pl && (!spec.okPull || spec.okPull(d.g, pl.a, pl.p)) ? pl : null; };
  function hook() {
    if (hooked || !app || typeof app.addEventListener !== 'function') return;
    hooked = true;
    app.addEventListener('pointerdown', e => {
      if (state.screen !== 'mini' || !runInputAt(e.target) || !e.target.closest || !e.target.closest(spec.live) || e.target.closest('button')) return;
      const mini = liveMini(), q = mini && at(e); if (!q) return;
      const T = tapsOf(mini);
      if (T) {                                                     // a stop: the sweep running is taken where it stood as the finger came down
        e.preventDefault();
        if (!tap || tap.done || tap.sq !== state.zoom) return;
        const t = pressTime(e); tap.v.push(tapAt(T, t)); ownPress(); haptic('tap');
        if (tap.k < 2) { tap.k++; tap.t0 = t; keepStop({ a: tap.v[0], b: tap.v[1] }); }
        else { tap.done = true; const m = T.move(tap.v); if (m) { pend = { sq: tap.sq, t0: performance.now() }; attemptMove(m); } else tap = null; }
        go(); return;
      }
      const g = spec.grab(mini, spec.cfg(mini, null), src.by, q); if (!g) return;
      drag = { id: e.pointerId, g, x0: q[0], y0: q[1], dx: 0, dy: 0, sq: state.zoom };
      e.preventDefault(); ownPress(); haptic('tap'); go();
    }, { passive: false });
    app.addEventListener('pointermove', e => {
      if (!drag || e.pointerId !== drag.id) return;
      const q = at(e); if (!q) return;
      drag.dx = q[0] - drag.x0; drag.dy = q[1] - drag.y0; go();
    });
    const up = e => {
      const d = drag; if (!d || (e && e.pointerId != null && e.pointerId !== d.id)) return;
      drag = null;
      const mini = e && e.type === 'pointerup' ? liveMini() : null, pl = mini && d.sq === state.zoom ? moveOf(d) : null, m = pl ? spec.toMove(d.g, pl.a, pl.p) : null;
      if (m) { pend = { sq: d.sq, t0: performance.now() }; attemptMove(m); }
      go();
    };
    if (typeof window !== 'undefined' && window.addEventListener) ['pointerup', 'pointercancel', 'blur'].forEach(ev => window.addEventListener(ev, up));
  }
  const go = stage(spec.sel, (c, W, H, now) => {
    if (!src) return false;
    const { mini, a, by } = src, P = runColors(), u = W / VW, s = a ? a[spec.flash] : null, cfg = spec.cfg(mini, s), f = flip();
    const X = x => ((f ? spec.W - x : x) + spec.padX) * u, Y = y => (spec.H + spec.padY - (f ? spec.H - y : y)) * u;
    const t0 = s ? fxAt('move', a) : null, t = s ? (t0 == null ? Infinity : now - t0) : 0, run = s ? runOf(mini, s, cfg) : null, tEnd = s ? spec.msOf(s) : 0, r = spec.r(cfg);
    let more = false;
    c.clearRect(0, 0, W, H);
    const d = { c, u, P, X, Y, W, H, cfg, mini, s, t, tEnd, run, now, src, flip: f };
    spec.bg(d);
    let pos, own, pull = null;
    if (s && t < Infinity) {
      const fr = run.frames, ft = Math.max(0, t - spec.pre) / 1000 * 60, i0 = Math.min(fr.length - 1, Math.floor(ft)), i1 = Math.min(fr.length - 1, i0 + 1), e = ft - Math.floor(ft), A = fr[i0], B = fr[i1];
      pos = A.map((v, i) => (v <= -900 || B[i] <= -900 ? (e < 0.5 ? v : B[i]) : v + (B[i] - v) * (i1 > i0 ? e : 0))); own = run.own;
      if (t < spec.pre) pull = { idx: run.idx, a: s.a, p: s.p, k: t / spec.pre };
      more = t < tEnd + (spec.tail ? spec.tail(s) : 0) + 60;
    } else if (s) { pos = run.frames[run.frames.length - 1].slice(); own = run.own; }
    else { const q = spec.rest(mini, cfg); pos = q.pos.slice(); own = q.own.slice(); }
    const dr = drag && src.mine && drag.sq === src.zoom ? drag : null, pl = dr ? moveOf(dr) : null;
    if (dr && dr.g.idx < 0) { pos.push(dr.g.at[0], dr.g.at[1]); own.push(by); }   // a new disc waiting where it will leave from
    const T = !s && src.mine && spec.taps ? spec.taps(cfg) : null;
    if (tap && (!T || tap.sq !== src.zoom || tap.pr !== state.practice || (!tap.done && tap.key !== stopKey(src.zoom, mini, by)) || (tap.done && !pend))) tap = null;
    if (T && !tap && !pend && liveMini()) { const w = stopsIn(src.zoom), v = w ? [w.a, w.b].filter(Number.isFinite) : []; tap = { sq: src.zoom, key: stopKey(src.zoom, mini, by), pr: state.practice, k: v.length, t0: now, v, done: false }; }   // (stops made before this visit: where they were, ui/stops.js)
    const tp = T && tap ? { x: tap.v.length > 0 ? tap.v[0] : tapAt(T, now), a: tap.v.length > 1 ? tap.v[1] : tap.k === 1 ? tapAt(T, now) : null, p: tap.v.length > 2 ? tap.v[2] : tap.k === 2 ? tapAt(T, now) : null } : null;
    if (tp) { const q = T.at(tp.x); pos.push(q[0], q[1]); own.push(by); if (!tap.done) more = true; }
    const sel = tp ? own.length - 1 : dr ? (dr.g.idx < 0 ? own.length - 1 : dr.g.idx) : pull ? pull.idx : -1;
    d.pos = pos; d.own = own; d.sel = sel;
    const aim = (idx, a10, p, col, band) => {
      const rad = a10 * Math.PI / 1800, ux = Math.cos(rad), uy = Math.sin(rad), x0 = pos[2 * idx], y0 = pos[2 * idx + 1], L = r + 3 + SLIDE.arrow * p / 100;
      c.lineCap = 'round';
      if (band) {
        const gx = X(x0 + band[0]), gy = Y(y0 + band[1]);
        for (const [w2, st] of [[Math.max(4.4, 2 * u), P.ink], [Math.max(2.2, 1 * u), '#fff']]) { c.strokeStyle = st; c.lineWidth = w2; c.beginPath(); c.moveTo(X(x0), Y(y0)); c.lineTo(gx, gy); c.stroke(); }
        c.fillStyle = '#fff'; c.strokeStyle = P.ink; c.lineWidth = Math.max(1.4, 0.5 * u); c.beginPath(); c.arc(gx, gy, 2.1 * u, 0, 7); c.fill(); c.stroke();
      }
      const ex = X(x0 + ux * L), ey = Y(y0 + uy * L), sx = X(x0 + ux * (r + 1.5)), sy = Y(y0 + uy * (r + 1.5));
      for (const [w2, st] of [[Math.max(4, 1.9 * u), P.ink], [Math.max(2.2, 1.05 * u), col]]) {
        c.strokeStyle = st; c.lineWidth = w2; c.setLineDash([1.8 * u, 2.6 * u]); c.beginPath(); c.moveTo(sx, sy); c.lineTo(ex, ey); c.stroke(); c.setLineDash([]);
        const hx = ex - sx, hy = ey - sy, hl = Math.sqrt(hx * hx + hy * hy) || 1, nx = hx / hl, ny = hy / hl, hs = 3.4 * u;
        c.beginPath(); c.moveTo(ex - nx * hs - ny * hs * 0.7, ey - ny * hs + nx * hs * 0.7); c.lineTo(ex, ey); c.lineTo(ex - nx * hs + ny * hs * 0.7, ey - ny * hs - nx * hs * 0.7); c.stroke();
      }
      c.lineCap = 'butt';
    };
    const colOf = p => (p === 'O' ? P.O : P.X);
    if (pull && pos[2 * pull.idx] > -900) aim(pull.idx, pull.a, pull.p, colOf(own[pull.idx]));
    if (tp && tp.a != null) aim(sel, tp.a, tp.p != null ? tp.p : T.show, colOf(by));
    if (dr && pl) { const bl = Math.sqrt(dr.dx * dr.dx + dr.dy * dr.dy) || 1, bk = Math.min(bl, SLIDE.reach) / bl; aim(sel, pl.a, pl.p, colOf(by), [dr.dx * bk, dr.dy * bk]); }
    for (let i = 0; i < own.length; i++) {
      let x = pos[2 * i], y = pos[2 * i + 1]; if (x <= -900) continue;
      if (i === sel) { const m2 = pull || pl, back = m2 ? (pull ? Math.sin(Math.min(1, pull.k) * Math.PI / 2) : 1) * 3.2 * m2.p / 100 : 0, rad = m2 ? m2.a * Math.PI / 1800 : 0; x -= Math.cos(rad) * back; y -= Math.sin(rad) * back; }
      const can = src.mine && !dr && !pend && own[i] === by && (!spec.mineOnly || spec.mineOnly(d, i));
      slideDisc(c, u, P, X(x), Y(y), r * u, own[i], can || (i === sel && (!!dr || !!tp)), spec.alpha ? spec.alpha(d, i) : null);
    }
    if (dr || (tp && tp.p != null)) {                              // the power meter while pulling, or while the power sweeps: a bar up the table's side
      const p = tp ? tp.p : pl ? pl.p : 0, mw = 2.6 * u, mh = Math.min(46, spec.H * 0.4) * u, mx = W - mw - 1.2 * u, my = H / 2 + mh / 2;
      c.fillStyle = 'rgba(22,18,16,.55)'; c.fillRect(mx, my - mh, mw, mh); c.fillStyle = colOf(by); c.fillRect(mx, my - mh * p / 100, mw, mh * p / 100);
      c.strokeStyle = P.ink; c.lineWidth = Math.max(1.2, 0.4 * u); c.strokeRect(mx, my - mh, mw, mh);
      if (dr) more = true;
    }
    if (spec.over && spec.over(d)) more = true;
    if (pend && now - pend.t0 < SLIDE.stuck) more = more || !!s;
    return more;
  });
  return {
    hook, go, runOf, tap: () => tap,
    sync(next) {
      const s = next.a ? next.a[spec.flash] : null;
      if (pend && (s || pend.sq !== state.zoom || performance.now() - pend.t0 > SLIDE.stuck)) pend = null;
      if (drag && (!next.mine || drag.sq !== state.zoom)) drag = null;
      if (tap && ((!next.mine && !pend) || tap.sq !== state.zoom)) tap = null;
      src = next; go();
    },
  };
}
