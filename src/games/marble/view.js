// Marble Toss: the screen, the miniature, the move's words and sounds, and this phone's flick.
// The table is a canvas seen from above: a wooden board with its holes (each with its points) and the marble in the
// mover's colour at the near end, the turn's marbles still to come beside it. A flick up the table rolls it (ui/flick.js):
// it leaves at once along its aim and, as the move comes back, runs on to where it landed (MARB.roll): into a hole
// (it drops, a "+N" rises) or to a stop (it fades), or off the table. Anyone else's flick plays the same from the move.
import { tune } from '../../core/tune.js';
import { MARB, marbleAim, marbleCfg, marbleRollMs } from './rules.js';
import { flickMove } from '../shared/flick.js';
import { SND, ownPress } from '../../audio/sound.js';
import { attemptMove } from '../../net/moves.js';
import { haptic } from '../../net/platform.js';
import { blocked } from '../../net/room.js';
import { N, state } from '../../ui/app.js';
import { flickPad } from '../../ui/flick.js';
import { fxAt } from '../../ui/fx.js';
import { ownMove } from '../../ui/haptics.js';
import { lateAt } from '../../ui/progress.js';
import { runColours } from '../../ui/runner.js';
import { stage } from '../../ui/stage.js';
import { thumbArt } from '../../ui/thumbs.js';
import { barRows, ptsTally } from '../../ui/tok.js';

export const ownLine = true;
export const replay = { synth: () => [] };                         // the move is the flick: played from the flash
let src = null, pend = null;                                       // what the canvas shows; this phone's flick on its way: { sq, m, t0 }
const hook = flickPad('.mbfield.live', fl => {
  const sq = state.squares && state.squares[state.zoom], mini = sq && sq.mini;
  if (!mini || mini.type !== 'marble' || !src || !src.mine || state.flash || state.done || blocked()) return;
  const m = flickMove(fl.ang, fl.v, tune(mini));
  pend = { sq: state.zoom, m, t0: performance.now() };
  ownPress(); SND.play('mbFlick', { rate: 0.9 + m.p * 0.3 }); haptic('tap');
  attemptMove(m); go();
});
// Where a v 2 marble is t ms into its roll (rules.js marbleRoll: a straight line slowing at a constant rate towards its
// aim's landing tx, ty; it ends at x, y, dropped in a hole or at rest, at s.t): [x, y, hop], hop a little lift over a
// hole it ran over too fast (its skip's moment).
export function marbleAt(s, t) {
  const [fx, fy] = MARB.from, dx = s.tx - fx, dy = s.ty - fy, L = Math.hypot(dx, dy) || 1e-6, T = MARB.roll * Math.sqrt(L / MARB.far);
  const tt = Math.max(0, Math.min(s.t, t)), q = L * (1 - (1 - Math.min(1, tt / Math.max(1, T))) ** 2), endQ = Math.hypot(s.x - fx, s.y - fy);
  const d = Math.min(q, endQ), hop = (s.skips || []).reduce((m, k) => Math.max(m, 1 - Math.abs(t - k.t) / 90), 0);
  return [fx + dx / L * d, fy + dy / L * d, Math.max(0, hop)];
}
const ease = u => (u <= 0 ? 0 : u >= 1 ? 1 : 1 - Math.pow(1 - u, 2.4));
const mixHex = (a, b, t) => { const h = v => { let x = String(v).trim().replace('#', ''); if (x.length === 3) x = x.replace(/./g, '$&$&'); const n = parseInt(x, 16) || 0; return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }; const A = h(a), B = h(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
function ball(c, u, x, y, r, col, P, alpha) {                   // a flat marble, inked, on a hard offset shadow (no gloss)
  c.save(); c.globalAlpha = alpha == null ? 1 : alpha;
  c.fillStyle = 'rgba(22,18,16,.25)'; c.beginPath(); c.ellipse((x + 0.6) * u, (y + 0.9) * u, r * u, r * 0.8 * u, 0, 0, 7); c.fill();
  c.fillStyle = col; c.strokeStyle = P.ink; c.lineWidth = 0.7 * u; c.beginPath(); c.arc(x * u, y * u, r * u, 0, 7); c.fill(); c.stroke();
  c.restore();
}
const go = stage('canvas.mbcv', (c, W, H, now) => {
  if (!src) return false;
  const { mini, a, by } = src, P = runColours(), u = W / MARB.w, col = by === 'O' ? P.O : P.X;
  c.clearRect(0, 0, W, H);
  const hole = mixHex(P.wood2, P.ink, 0.55), deep = mixHex(P.wood2, P.ink, 0.8);
  c.fillStyle = mixHex(P.wood, P.paper, 0.28); c.fillRect(0, 0, W, H);   // the table: one flat wood colour from the tokens (no grain)
  c.strokeStyle = 'rgba(22,18,16,.35)'; c.setLineDash([2 * u, 2 * u]); c.lineWidth = 0.6 * u; c.beginPath(); c.moveTo(6 * u, 101 * u); c.lineTo(94 * u, 101 * u); c.stroke(); c.setLineDash([]);
  const s = a ? a.mb : null, at = s ? (src.own && pend && pend.sq === src.zoom ? pend.t0 : fxAt('move', a)) : null, t = s ? (at == null ? Infinity : now - at) : 0;
  const R = s ? marbleRollMs(s) : MARB.roll, landed = s && t >= R, k2 = s ? Math.max(0, Math.min(1, (t - R) / MARB.drop)) : 0;
  mini.holes.forEach((h, i) => {
    const hit = s && s.hole === i && landed;
    c.fillStyle = hole; c.strokeStyle = P.ink; c.lineWidth = 0.8 * u; c.beginPath(); c.arc(h.x * u, h.y * u, h.r * u, 0, 7); c.fill(); c.stroke();
    c.fillStyle = deep; c.beginPath(); c.arc(h.x * u, (h.y + h.r * 0.14) * u, h.r * 0.84 * u, 0, 7); c.fill();
    c.font = `400 ${Math.round(Math.max(11, h.r * 1.05 * u))}px 'Luckiest Guy', 'Bangers', sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = hit ? mixHex(P.green, P.paper, 0.5) : P.paper; c.fillText(String(h.v), h.x * u, (h.y + 0.6) * u);
  });
  let more = false;
  const [fx, fy] = MARB.from;
  if (s) {
    if (!landed && s.v === 2) { const [x, y, hop] = marbleAt(s, t); ball(c, u, x, y - hop * 1.6, MARB.r * (1 + hop * 0.18), col, P); }
    else if (!landed) { const e = ease(t / MARB.roll), x = fx + (s.x - fx) * e, y = fy + (s.y - fy) * e; ball(c, u, x, y, MARB.r, col, P); }
    else if (s.hole >= 0) { const h = mini.holes[s.hole]; if (k2 < 1) ball(c, u, s.x + (h.x - s.x) * k2, s.y + (h.y - s.y) * k2, MARB.r * (1 - 0.65 * k2), col, P, 1 - k2 * 0.6); const r2 = Math.min(1, (t - R) / 420); c.save(); c.globalAlpha = Math.max(0, 1 - Math.max(0, (t - R - 500) / 300)); c.font = `400 ${Math.round(10.5 * u)}px 'Luckiest Guy', 'Bangers', sans-serif`; c.textAlign = 'center'; c.lineJoin = 'round'; c.lineWidth = 2 * u; c.strokeStyle = P.ink; c.fillStyle = P.paper; c.strokeText('+' + s.pts, h.x * u, (h.y - h.r - 2 - r2 * 6) * u); c.fillText('+' + s.pts, h.x * u, (h.y - h.r - 2 - r2 * 6) * u); c.restore(); }
    else if (!s.off) ball(c, u, s.x, s.y, MARB.r, col, P, Math.max(0.25, 1 - k2 * 0.75));
    more = t < R + 900;
  } else if (pend && pend.sq === src.zoom) {                      // flicked here, the move still on its way: off along its aim
    const [ax, ay] = marbleAim(pend.m), e = ease((now - pend.t0) / MARB.roll) * 0.85;
    ball(c, u, fx + (ax - fx) * e, fy + (ay - fy) * e, MARB.r, col, P); more = now - pend.t0 < 6000;
  } else if (src.mine) ball(c, u, fx, fy, MARB.r, col, P);
  const left = src.left - (s || (pend && pend.sq === src.zoom) || !src.mine ? 0 : 1);
  for (let k = 0; k < left; k++) ball(c, u, 8 + k * 8, 113, MARB.r * 0.8, col, P);
  return more;
});
const words = l => (l.hole >= 0 ? `In the ${l.pts}!` : l.off ? 'Off the table' : 'Missed');
export function screen(sq, f, d, mini, view, locked, a, anim, won, wk, fresh, turn, g) {
  hook();
  const c = marbleCfg(mini), s = a && a.mb ? a.mb : null, own = !!s && ownMove(a), o = { view, locked, turn }, rest = !s && (view || d) && mini.last ? mini.last : null, l = s || rest;
  const by = s ? a.by : rest ? rest.by : turn, mine = !view && !locked && !s && !d;
  if (pend && (s || pend.sq !== state.zoom) && !(s && own)) pend = null;
  const land = (s ? marbleRollMs(s) : MARB.roll) + (s && s.hole >= 0 ? MARB.drop : 0);
  const tal = p => ptsTally(p, o, c.target, mini.score[p], s && a.by === p ? s.from : null, land);
  const line = s ? `<p ${lateAt('mbline ' + (s.hole >= 0 ? 'ok' : 'no'), land)} role="status">${words(s)}</p>` : `<p class="mbline${l ? (l.hole >= 0 ? ' ok' : ' no') : ''}">${l ? words(l) : ''}</p>`;
  const left = s ? s.left : mini.run && mini.run.by === turn ? mini.run.left : mine ? c.marbles : 0;
  src = { mini, a: s ? a : null, by, own, mine, zoom: state.zoom, left };
  if (s && own) setTimeout(() => { if (pend && state.flash !== a) pend = null; }, 0);
  go();
  return `<div class="g-mb pc-${by}"><div class="ctals two">${tal('X')}${tal('O')}</div><div class="mbbox"><div class="mbfield${mine ? ' live' : ''}"><canvas class="mbcv" aria-label="The table: holes worth ${mini.holes.map(h => h.v).join(', ')}"></canvas></div></div>${line}</div>`;
}
export function heldSub(mini, turn, f, a) { return f || !mini.run ? '' : `<b class="${turn}">${N(turn)}</b>: ${mini.run.left} marble${mini.run.left === 1 ? '' : 's'} left`; }
// The miniature: the table with its holes and a marble, over each player's points as a bar.
export function miniature(mini, final) {
  const c = marbleCfg(mini), l = mini.last;
  const art = `<svg class="tmb" viewBox="0 0 100 120"><rect class="tmbt" x="2" y="2" width="96" height="116" rx="9"/>${mini.holes.map(h => `<circle class="tmbh" cx="${h.x}" cy="${h.y}" r="${h.r}"/>`).join('')}<circle class="tmbm ${l ? l.by : 'X'}" cx="${l && !l.off && l.hole < 0 ? l.x : 50}" cy="${l && !l.off && l.hole < 0 ? l.y : 108}" r="6"/></svg>`;
  return thumbArt(art, barRows(mini.score, c.target), 'tmbw', `Marble Toss: X ${mini.score.X}, O ${mini.score.O} of ${c.target} points`);
}
export function moveText(f, who) { const s = f.mb; return !s ? `${who} flicked` : s.hole >= 0 ? `${who} scored ${s.pts}` : `${who} missed`; }
// The flick (someone else's: a flick made here was heard as it was made), the marble's roll, then where it ends: a
// drop and a chime in a hole, a soft knock at rest on the table, a thud off it.
export function sounds(f, add, won, mini, last) {
  const s = f.mb; if (!s) return;
  if (!ownMove(f)) add('mbFlick', 0, 0.9 + s.p * 0.3);
  const R = marbleRollMs(s);
  add('mbRoll', 40);
  for (const k of s.skips || []) add('clink', k.t);                // (a hole it ran over too fast: a tick as it skips)
  if (s.hole >= 0) { add('mbDrop', R + MARB.drop * 0.6); add('ding', R + MARB.drop); } else add(s.off ? 'thud' : 'mbStop', R);
}
