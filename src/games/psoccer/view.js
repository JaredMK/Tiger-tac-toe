// Pool Soccer: the screen, the miniature, the move's words and sounds, and this phone's flick in the making.
// The pitch is a canvas seen from above: mown stripes, chalk lines, a goal with its net at each end, chunky discs in
// the players' colours carrying their drawn marks, a classic ball. This phone's player attacks up the screen (the
// pitch is turned round for O: `flipped`), on one phone X does.
// A flick is a pull-back, as a slingshot: press anywhere on the pitch (the nearest of the mover's discs is taken),
// drag away from where the disc should go and let go. While pulling, the disc shows a band back to the finger's pull
// and a dotted arrow the way it will leave, its length and the meter's fill the power. A pull too short is dropped.
// The pull is this phone's alone and never sent: the move is { k, a, p } (rules.js).
// The move plays from its event, for everyone: the disc draws back a moment (PST.pre) with its arrow, then the
// motion, the rules' own (psRun from the places before the move, its frames 60 a second), each strike's sound at its
// step. While a player's first flick is to come or plays, boards stand across both goals (`boards`: shut, rules.js
// psShut). A goal: the net bulges, a comic burst with GOAL!, the whistle.
// The miniature: the whole pitch, plus goal pips for a multi-goal game.
import { PS, PST, psCfg, psIndex, psMs, psRun, psShotsLeft, psShut } from './rules.js';
import { ownPress } from '../../audio/sound.js';
import { attemptMove } from '../../net/moves.js';
import { haptic } from '../../net/platform.js';
import { blocked, mySide } from '../../net/room.js';
import { N, app, state } from '../../ui/app.js';
import { fxAt } from '../../ui/fx.js';
import { lateAt } from '../../ui/progress.js';
import { runColours, runInputAt } from '../../ui/runner.js';
import { stage } from '../../ui/stage.js';
import { pipRows, thumbArt } from '../../ui/thumbs.js';
import { ptsTally } from '../../ui/tok.js';

export const ownLine = true;
export const replay = { synth: () => [] };                         // the pull is never sent: the flick plays from the move
// (reach: the pull's length, pitch units, that is full power; min: a pull under this power is dropped; arrow: the
// aim arrow's length at full power; pad: the pitch's surroundings on the canvas, the nets' room at the ends.)
export const PSV = { reach: 40, min: 8, arrow: 46, padX: 5, padY: PS.net + 4, stuck: 6000 };
const VW = PS.w + 2 * PSV.padX, VH = PS.h + 2 * PSV.padY;
let src = null, hooked = false, drag = null, pend = null;
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const flipped = () => mySide() === 'O';
// A move's motion, worked out once from its flash (the view's frames and the sounds' events share it).
const RUNS = new WeakMap();
export function psPlay(mini, s) {
  if (RUNS.has(s)) return RUNS.get(s);
  const c = s.cfg || psCfg(mini), r = psRun(c, s.was.pcs, s.was.ball, psIndex(c, s.by, s.k), s.a, s.p, true);
  RUNS.set(s, r);
  return r;
}
const live = () => {
  const sq = state.squares && state.squares[state.zoom], m = sq && sq.mini;
  return m && m.type === 'psoccer' && src && src.mine && src.zoom === state.zoom && !pend && !state.flash && !state.done && !blocked() ? m : null;
};
// The pull as a move: (dx, dy) the finger's way from its press, pitch units in the pitch's own frame.
export function psPull(dx, dy) {
  const len = Math.sqrt(dx * dx + dy * dy), p = Math.round(clamp(len / PSV.reach, 0, 1) * 100);
  if (p < PSV.min) return null;
  const a = Math.round(Math.atan2(-dy, -dx) * 1800 / Math.PI);
  return { a: ((a % 3600) + 3600) % 3600, p };
}
function at(e) {                                                   // a pointer's place on the pitch (its own frame)
  const cv = app.querySelector('canvas.psccv'); if (!cv) return null;
  const r = cv.getBoundingClientRect(); if (!(r.width > 2)) return null;
  const u = r.width / VW, f = flipped(), vx = (e.clientX - r.left) / u - PSV.padX, vy = PS.h + PSV.padY - (e.clientY - r.top) / u;
  return [f ? PS.w - vx : vx, f ? PS.h - vy : vy];
}
function hook() {
  if (hooked || !app || typeof app.addEventListener !== 'function') return;
  hooked = true;
  app.addEventListener('pointerdown', e => {
    if (state.screen !== 'mini' || !runInputAt(e.target) || !e.target.closest || !e.target.closest('.pscfield.live') || e.target.closest('button')) return;
    const mini = live(), q = mini && at(e); if (!q) return;
    const c = psCfg(mini), p = src.by;
    let k = 0, bd = Infinity;
    for (let i = 0; i < c.pieces; i++) { const o = mini.pcs[psIndex(c, p, i)], d = (o[0] - q[0]) ** 2 + (o[1] - q[1]) ** 2; if (d < bd) { bd = d; k = i; } }
    drag = { id: e.pointerId, k, x0: q[0], y0: q[1], dx: 0, dy: 0, sq: state.zoom };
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
    const mini = e && e.type === 'pointerup' ? live() : null, m = mini && d.sq === state.zoom ? psPull(d.dx, d.dy) : null;
    if (m) { const mv = { k: d.k, a: m.a, p: m.p }; pend = { sq: d.sq, t0: performance.now() }; attemptMove(mv); }
    go();
  };
  if (typeof window !== 'undefined' && window.addEventListener) ['pointerup', 'pointercancel', 'blur'].forEach(ev => window.addEventListener(ev, up));
}

// ---- the drawing ----
function burst(c, x, y, r, n, inner, rot) { c.beginPath(); for (let k = 0; k < n * 2; k++) { const rr = k % 2 ? r * inner : r, an = (rot || 0) + k * Math.PI / n; c.lineTo(x + Math.cos(an) * rr, y + Math.sin(an) * rr); } c.closePath(); }
function disc(c, u, P, x, y, r, p, hi) {
  const lw = Math.max(1.6, u * 0.55), col = p === 'O' ? P.O : P.X, dark = p === 'O' ? '#c99400' : '#b02f1b';
  c.fillStyle = 'rgba(22,18,16,.28)'; c.beginPath(); c.arc(x + 0.5 * u, y + 0.9 * u, r, 0, 7); c.fill();
  if (hi) { c.strokeStyle = 'rgba(255,255,255,.9)'; c.lineWidth = lw * 1.2; c.beginPath(); c.arc(x, y, r + lw * 1.3, 0, 7); c.stroke(); }
  c.fillStyle = dark; c.strokeStyle = P.ink; c.lineWidth = lw; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.stroke();
  c.fillStyle = col; c.beginPath(); c.arc(x, y - 0.35 * u, r - lw * 0.9, 0, 7); c.fill();
  c.strokeStyle = 'rgba(255,255,255,.45)'; c.lineWidth = lw * 0.6; c.beginPath(); c.arc(x, y - 0.35 * u, r - lw * 1.9, Math.PI * 1.1, Math.PI * 1.6); c.stroke();
  c.lineCap = 'round'; const m = r * 0.36, my = y - 0.35 * u, mw = Math.max(1.8, r * 0.26);   // the mark as the players' tokens carry it (ui/tok.js): X's cross white on its red, O's ring ink on its yellow
  for (const [mc, w] of p === 'X' ? [[P.ink, mw * 1.9], ['#fff', mw]] : [[P.ink, mw]]) {
    c.strokeStyle = mc; c.lineWidth = w; c.beginPath(); if (p === 'X') { c.moveTo(x - m, my - m); c.lineTo(x + m, my + m); c.moveTo(x + m, my - m); c.lineTo(x - m, my + m); } else c.arc(x, my, m * 1.08, 0, 7); c.stroke();
  }
  c.lineCap = 'butt';
}
function drawBall(c, u, P, x, y, r, roll) {
  const lw = Math.max(1.3, u * 0.42);
  c.fillStyle = 'rgba(22,18,16,.28)'; c.beginPath(); c.arc(x + 0.4 * u, y + 0.7 * u, r, 0, 7); c.fill();
  c.fillStyle = '#fff'; c.strokeStyle = P.ink; c.lineWidth = lw; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.stroke();
  c.save(); c.beginPath(); c.arc(x, y, r - lw * 0.4, 0, 7); c.clip(); c.fillStyle = P.ink;
  burst(c, x, y, r * 0.42, 5, 0.81, roll); c.fill();                // the middle patch (a pentagon), turning as it rolls
  for (let k = 0; k < 5; k++) { const an = roll + Math.PI / 5 + k * Math.PI * 2 / 5; c.beginPath(); c.arc(x + Math.cos(an) * r * 1.02, y + Math.sin(an) * r * 1.02, r * 0.3, 0, 7); c.fill(); }
  c.restore();
}
function net(c, u, P, X, Y, c2, top, bulge) {                       // a goal: its net behind the line, the posts
  const half = c2.gw / 2, x0 = X(PS.w / 2 - half), x1 = X(PS.w / 2 + half), xa = Math.min(x0, x1), xb = Math.max(x0, x1), yl = Y(top ? PS.h : 0), dir = Y(top ? PS.h + 1 : -1) > yl ? 1 : -1, d = PS.net * u * dir, b = bulge * 3.2 * u * dir;
  c.save(); c.beginPath(); c.moveTo(xa, yl); c.lineTo(xa, yl + d * 0.82); c.quadraticCurveTo((xa + xb) / 2, yl + d + b * 2, xb, yl + d * 0.82); c.lineTo(xb, yl); c.closePath();
  c.fillStyle = 'rgba(255,255,255,.3)'; c.fill(); c.clip();
  c.strokeStyle = 'rgba(255,255,255,.75)'; c.lineWidth = Math.max(0.8, 0.22 * u);
  const st = 2.4 * u; c.beginPath();
  for (let v = xa - Math.abs(d) * 2; v < xb + Math.abs(d) * 2; v += st) { c.moveTo(v, yl); c.lineTo(v + d * 1.4, yl + d * 1.4); c.moveTo(v, yl); c.lineTo(v - d * 1.4, yl + d * 1.4); }
  c.stroke(); c.restore();
  c.strokeStyle = P.ink; c.lineWidth = Math.max(1.6, u * 0.6); c.lineJoin = 'round'; c.beginPath(); c.moveTo(xa, yl); c.lineTo(xa, yl + d * 0.82); c.quadraticCurveTo((xa + xb) / 2, yl + d + b * 2, xb, yl + d * 0.82); c.lineTo(xb, yl); c.stroke();
  for (const px of [xa, xb]) { c.fillStyle = '#fff'; c.beginPath(); c.arc(px, yl, PS.post * u, 0, 7); c.fill(); c.stroke(); }
}
function boards(c, u, P, X, Y, c2, top) {                           // a shut goal: hoarding across its mouth, flat and in no player's colour
  const half = c2.gw / 2, xa = Math.min(X(PS.w / 2 - half), X(PS.w / 2 + half)), w = c2.gw * u, yl = Y(top ? PS.h : 0), dir = Y(top ? PS.h + 1 : -1) > yl ? 1 : -1, h = 5 * u, y0 = dir > 0 ? yl : yl - h, st = w / 9;
  c.fillStyle = '#fff'; c.fillRect(xa, y0, w, h);
  c.save(); c.beginPath(); c.rect(xa, y0, w, h); c.clip(); c.fillStyle = P.ink;
  for (let k = -1; k < 10; k++) { const x = xa + k * st; c.beginPath(); c.moveTo(x, y0 + h); c.lineTo(x + st / 2, y0 + h); c.lineTo(x + st, y0); c.lineTo(x + st / 2, y0); c.closePath(); c.fill(); }
  c.restore();
  c.strokeStyle = P.ink; c.lineWidth = Math.max(1.8, 0.7 * u); c.lineJoin = 'round'; c.strokeRect(xa, y0, w, h);
}
const go = stage('canvas.psccv', (c, W, H, now) => {
  if (!src) return false;
  const { mini, a, by } = src, P = runColours(), u = W / VW, cfg = a && a.ps && a.ps.cfg ? Object.assign({}, psCfg(mini), a.ps.cfg) : psCfg(mini), f = flipped();
  const X = x => ((f ? PS.w - x : x) + PSV.padX) * u, Y = y => (PS.h + PSV.padY - (f ? PS.h - y : y)) * u;
  const s = a ? a.ps : null, t0 = s ? fxAt('move', a) : null, t = s ? (t0 == null ? Infinity : now - t0) : 0, run = s ? psPlay(mini, s) : null;
  const tEnd = s ? psMs(s) : 0, tg = s && s.goal ? t - tEnd : -1;
  let more = false;
  c.clearRect(0, 0, W, H);
  // the surround and the pitch: mown stripes, the chalk
  c.fillStyle = '#2f7d3a'; c.fillRect(0, 0, W, H);
  const px0 = X(f ? PS.w : 0), py0 = Y(f ? 0 : PS.h), pw = PS.w * u, ph = PS.h * u;
  for (let k = 0; k < 10; k++) { c.fillStyle = k % 2 ? '#56b35a' : '#4aa650'; c.fillRect(px0, py0 + k * ph / 10, pw, ph / 10 + 0.5); }
  c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = Math.max(1.2, 0.5 * u); c.lineJoin = 'round';
  c.strokeRect(px0, py0, pw, ph);
  c.beginPath(); c.moveTo(px0, py0 + ph / 2); c.lineTo(px0 + pw, py0 + ph / 2); c.stroke();
  c.beginPath(); c.arc(px0 + pw / 2, py0 + ph / 2, 13 * u, 0, 7); c.stroke();
  c.fillStyle = 'rgba(255,255,255,.85)'; c.beginPath(); c.arc(px0 + pw / 2, py0 + ph / 2, 0.9 * u, 0, 7); c.fill();
  const bw = (cfg.gw + 22) * u, bh = 20 * u;
  c.strokeRect(px0 + pw / 2 - bw / 2, py0, bw, bh); c.strokeRect(px0 + pw / 2 - bw / 2, py0 + ph - bh, bw, bh);
  // the goal lines in the colour of the side defending them
  for (const top of [false, true]) {
    const yl = Y(top ? PS.h : 0), half = cfg.gw / 2;
    c.strokeStyle = top ? P.O : P.X; c.lineWidth = Math.max(2, 0.9 * u); c.beginPath(); c.moveTo(X(PS.w / 2 - half), yl); c.lineTo(X(PS.w / 2 + half), yl); c.stroke();
  }
  const scoredTop = s && s.goal === 'X', bulge = tg >= 0 ? Math.max(0, 1 - tg / 520) * Math.abs(Math.cos(tg / 70)) + (tg < 520 ? 0.25 : 0) : 0;
  net(c, u, P, X, Y, cfg, false, s && s.goal && !scoredTop ? bulge : 0); net(c, u, P, X, Y, cfg, true, scoredTop ? bulge : 0);
  if (src.shut) { boards(c, u, P, X, Y, cfg, false); boards(c, u, P, X, Y, cfg, true); }
  // the places now: a move playing (the wind-up, then the frame at its moment), else the square's own
  const n = cfg.pieces * 2;
  let pos = null, pull = null, rollD = 0;
  if (s && t < Infinity) {
    const fr = run.frames, ft = Math.max(0, t - PST.pre) / 1000 * 60, i0 = Math.min(fr.length - 1, Math.floor(ft)), i1 = Math.min(fr.length - 1, i0 + 1), e = ft - Math.floor(ft), A = fr[i0], B = fr[i1];
    pos = A.map((v, i) => v + (B[i] - v) * (i1 > i0 ? e : 0));
    rollD = pos[2 * n] + pos[2 * n + 1];
    if (t < PST.pre) pull = { idx: psIndex(cfg, s.by, s.k), a: s.a, p: s.p, k: t / PST.pre };
    more = t < tEnd + (s.goal ? PST.goal : 0) + 60;
  } else if (s) { const A = run.frames[run.frames.length - 1]; pos = A.slice(); rollD = pos[2 * n] + pos[2 * n + 1]; }
  else { pos = []; for (const q of mini.pcs) pos.push(q[0], q[1]); pos.push(mini.ball[0], mini.ball[1]); rollD = mini.ball[0] + mini.ball[1]; }
  const dr = drag && src.mine && drag.sq === src.zoom ? drag : null, mv = dr ? psPull(dr.dx, dr.dy) : null, sel = dr ? psIndex(cfg, by, dr.k) : pull ? pull.idx : -1;
  // the aim: a band back along the pull and a dotted arrow the way the disc will leave
  const aim = (idx, a10, p, k, col, band) => {
    const rad = a10 * Math.PI / 1800, ux = Math.cos(rad), uy = Math.sin(rad), x0 = pos[2 * idx], y0 = pos[2 * idx + 1], L = (cfg.rp + 3 + PSV.arrow * p / 100) * k;
    c.lineCap = 'round';
    if (band) {                                                  // the band back to the pull, a grip at its end
      const gx = X(x0 + band[0]), gy = Y(y0 + band[1]);
      for (const [w2, st] of [[Math.max(4.4, 2 * u), P.ink], [Math.max(2.2, 1 * u), '#fff']]) { c.strokeStyle = st; c.lineWidth = w2; c.beginPath(); c.moveTo(X(x0), Y(y0)); c.lineTo(gx, gy); c.stroke(); }
      c.fillStyle = '#fff'; c.strokeStyle = P.ink; c.lineWidth = Math.max(1.4, 0.5 * u); c.beginPath(); c.arc(gx, gy, 2.1 * u, 0, 7); c.fill(); c.stroke();
    }
    const ex = X(x0 + ux * L), ey = Y(y0 + uy * L), sx = X(x0 + ux * (cfg.rp + 1.5)), sy = Y(y0 + uy * (cfg.rp + 1.5));
    for (const [w2, st] of [[Math.max(4, 1.9 * u), P.ink], [Math.max(2.2, 1.05 * u), col]]) {
      c.strokeStyle = st; c.lineWidth = w2; c.setLineDash([1.8 * u, 2.6 * u]); c.beginPath(); c.moveTo(sx, sy); c.lineTo(ex, ey); c.stroke(); c.setLineDash([]);
      const hx = ex - sx, hy = ey - sy, hl = Math.sqrt(hx * hx + hy * hy) || 1, nx = hx / hl, ny = hy / hl, hs = 3.4 * u;
      c.beginPath(); c.moveTo(ex - nx * hs - ny * hs * 0.7, ey - ny * hs + nx * hs * 0.7); c.lineTo(ex, ey); c.lineTo(ex - nx * hs + ny * hs * 0.7, ey - ny * hs - nx * hs * 0.7); c.stroke();
    }
    c.lineCap = 'butt';
  };
  if (pull) aim(pull.idx, pull.a, pull.p, 1, pull.idx < cfg.pieces ? P.X : P.O);
  if (dr && mv) { const bl = Math.sqrt(dr.dx * dr.dx + dr.dy * dr.dy) || 1, bk = Math.min(bl, PSV.reach) / bl; aim(sel, mv.a, mv.p, 1, by === 'O' ? P.O : P.X, [dr.dx * bk, dr.dy * bk]); }
  // the discs (the picked one drawn back along its pull), then the ball
  const inNet = s && s.goal && t >= tEnd;
  for (let i = 0; i < n; i++) {
    let x = pos[2 * i], y = pos[2 * i + 1];
    if (i === sel) { const m2 = pull ? pull : mv, back = m2 ? (pull ? Math.sin(Math.min(1, pull.k) * Math.PI / 2) : 1) * 3.2 * m2.p / 100 : 0, rad = m2 ? m2.a * Math.PI / 1800 : 0; x -= Math.cos(rad) * back; y -= Math.sin(rad) * back; }
    disc(c, u, P, X(x), Y(y), cfg.rp * u, i < cfg.pieces ? 'X' : 'O', src.mine && !dr && !pend ? (i < cfg.pieces ? 'X' : 'O') === by : i === sel && !!dr);
  }
  let bx = pos[2 * n], byy = pos[2 * n + 1];
  if (inNet) byy = byy < PS.h / 2 ? Math.max(byy, -PS.net + cfg.rb + 1) - Math.min(1, tg / 200) * 1.5 : Math.min(byy, PS.h + PS.net - cfg.rb - 1) + Math.min(1, tg / 200) * 1.5;
  drawBall(c, u, P, X(bx), Y(byy), cfg.rb * u, rollD / cfg.rb * 0.5);
  // the power meter while pulling: a bar up the pitch's side
  if (dr) {
    const p = mv ? mv.p : 0, mx = px0 + pw + 1.2 * u, mh = 46 * u, my = py0 + ph / 2 + mh / 2, mw = 2.6 * u;
    c.fillStyle = 'rgba(22,18,16,.55)'; c.fillRect(mx, my - mh, mw, mh); c.fillStyle = by === 'O' ? P.O : P.X; c.fillRect(mx, my - mh * p / 100, mw, mh * p / 100);
    c.strokeStyle = P.ink; c.lineWidth = Math.max(1.2, 0.4 * u); c.strokeRect(mx, my - mh, mw, mh);
    more = true;
  }
  // a goal: a comic burst with GOAL!
  if (tg >= 0 && tg < PST.goal + 400) {
    const k = Math.min(1, tg / 180), sc = 0.4 + 0.6 * k + 0.06 * Math.sin(tg / 90), cx = W / 2, cy = Y(scoredTop ? PS.h - 34 : 34), R = 30 * u * sc, col = s.goal === 'O' ? P.O : P.X;
    c.globalAlpha = tg > PST.goal ? Math.max(0, 1 - (tg - PST.goal) / 400) : 1;
    c.fillStyle = P.ink; burst(c, cx + 0.8 * u, cy + 1.2 * u, R, 12, 0.72, 0.2 + tg / 2600); c.fill();
    c.fillStyle = col; c.strokeStyle = P.ink; c.lineWidth = Math.max(2, 0.8 * u); burst(c, cx, cy, R, 12, 0.72, 0.2 + tg / 2600); c.fill(); c.stroke();
    c.font = `400 ${Math.round(13 * u * sc)}px Bangers, "Arial Black", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.lineWidth = Math.max(3, 1.2 * u); c.strokeStyle = P.ink; c.strokeText('GOAL!', cx, cy + 0.5 * u); c.fillStyle = '#fff'; c.fillText('GOAL!', cx, cy + 0.5 * u);
    c.globalAlpha = 1; more = true;
  }
  if (pend && now - pend.t0 < PSV.stuck) more = more || !!s;
  return more;
});
const words = (l, mini) => (l.goal ? (l.goal === l.by ? 'Goal!' : 'Own goal!') : l.out ? 'Time: no goal' : '');
export function screen(sq, f, d, mini, view, locked, a, anim, won, wk, fresh, turn, g) {
  hook();
  const c = psCfg(mini), s = a && a.ps ? a.ps : null, o = { view, locked, turn }, rest = !s && (view || d) && mini.last ? mini.last : null, l = s || rest;
  const by = s ? a.by : rest ? rest.by : turn, mine = !view && !locked && !s && !d, end = s ? psMs(s) : 0;
  if (pend && (s || pend.sq !== state.zoom || performance.now() - pend.t0 > PSV.stuck)) pend = null;
  if (drag && (!mine || drag.sq !== state.zoom)) drag = null;
  const tal = p => ptsTally(p, o, c.goals, mini.goals[p], s ? s.from[p] : null, end);
  const w = l ? words(l, mini) : '', cls = l && l.goal ? (l.goal === l.by ? ' ok' : ' no') : '';
  const line = s ? `<p ${lateAt('pscline' + cls, end)} role="status">${w}</p>` : `<p class="pscline${cls}">${w}</p>`;
  // the shot clock: a move playing shows the count before it until the move has played (a goal: back to full)
  const left = psShotsLeft(mini, c), full = 2 * c.maxTurns;
  const was = s && !s.goal && mini.ko && mini.ko[s.by] <= c.maxTurns ? left + 1 : s && s.goal ? null : left;
  const low = k => (k <= 4 ? ' low' : ''), dig = k => `<b class="pscnum${low(k)}">${k}</b>`;
  const num = s && was !== left ? `<span class="bswap"><span class="tu" style="--u:${Math.round(end)}ms">${was == null ? '' : dig(was)}</span><span class="tf" style="--f:${Math.round(end)}ms">${dig(left)}</span></span>` : dig(left);
  const clock = `<div class="pscclock" role="timer" aria-label="Shot clock: ${left} shot${left === 1 ? '' : 's'} of ${full} left before the square ends"><span class="psclab">Shot clock</span>${num}</div>`;
  const shut = l ? !!l.shut : !view && !d && psShut(mini, by);
  src = { mini, a: s ? a : null, by, mine, zoom: state.zoom, shut };
  go();
  const label = `The pitch${shut ? ', both goals shut' : ''}: ${N('X')} has ${mini.goals.X} goal${mini.goals.X === 1 ? '' : 's'}, ${N('O')} ${mini.goals.O}`;
  return `<div class="g-psc pc-${by}"><div class="ctals two">${tal('X')}${tal('O')}</div><div class="pscbox"><div class="pscfield${mine ? ' live' : ''}"><canvas class="psccv" role="img" aria-label="${label.replace(/<[^>]*>/g, '').replace(/"/g, '&quot;')}"></canvas></div></div><div class="pscfoot">${clock}${line}</div></div>`;
}
// A single goal takes the square, so give the pitch the whole tile in that game.
export function miniature(mini, final) {
  const c = psCfg(mini), k = 0.4, X = x => (2 + x * k).toFixed(1), Y = y => (5 + (PS.h - y) * k).toFixed(1), gx = 2 + (PS.w / 2 - c.gw / 2) * k, gw = c.gw * k;
  const dots = mini.pcs.map((q, i) => `<circle class="tpsd ${i < c.pieces ? 'X' : 'O'}" cx="${X(q[0])}" cy="${Y(q[1])}" r="${(c.rp * k).toFixed(1)}"/>`).join('');
  const by = clamp(mini.ball[1], -PS.net / 2, PS.h + PS.net / 2);
  const label = `Pool Soccer: X ${mini.goals.X}, O ${mini.goals.O} of ${c.goals} goal${c.goals === 1 ? '' : 's'}`;
  const art = `<svg class="tpss" viewBox="0 0 44 66" role="img" aria-label="${label}"><rect class="tpsn" x="${gx.toFixed(1)}" y="1.500" width="${gw.toFixed(1)}" height="3.500"/><rect class="tpsn" x="${gx.toFixed(1)}" y="61" width="${gw.toFixed(1)}" height="3.500"/><rect class="tpsp" x="2" y="5" width="40" height="56" rx="1.500"/><path class="tpsl" d="M2 33h40"/><circle class="tpsl" cx="22" cy="33" r="5"/>${dots}<circle class="tpsb" cx="${X(mini.ball[0])}" cy="${Y(by)}" r="${Math.max(1.8, c.rb * k).toFixed(1)}"/></svg>`;
  return c.goals === 1 ? art : thumbArt(art, pipRows(mini.goals, c.goals), 'tpsw', label);
}
export function moveText(f, who) { const s = f.ps; return !s ? `${who} flicked a disc` : s.goal ? (s.goal === f.by ? `${who} scored` : `${who} scored an own goal`) : `${who} flicked a disc`; }
// The flick as the disc leaves (higher for more power), then each strike at its step: a kick where a disc meets the
// ball, a clack between discs, a knock off a wall, a ping off a post (thinned: one of a kind every 70 ms, the soft ones
// left out); a goal: the net and the whistle.
export function sounds(f, add, won, mini, last) {
  const s = f.ps; if (!s) return;
  let run; try { run = psPlay(mini, s); } catch (e) { return; }
  add('psFlick', PST.pre, 0.8 + s.p / 250);
  const NAME = { k: 'psKick', c: 'psClack', w: 'psWall', p: 'psPost' }, lastAt = {};
  let n = 0;
  for (const e of run.ev) {
    const at2 = PST.pre + e[0] / PS.hz * 1000;
    if (e[1] === 'g') { add('psNet', at2); add('psWhistle', at2 + 180); continue; }
    if (n >= 24 || e[2] < 12 || (lastAt[e[1]] != null && at2 - lastAt[e[1]] < 70)) continue;
    lastAt[e[1]] = at2; n++;
    add(NAME[e[1]], at2, clamp(0.75 + e[2] / 260, 0.75, 1.5));
  }
}
