// Marble Toss: the screen, the miniature, the move's words and sounds, and this phone's toss.
// The table is a canvas seen from above: a walled wooden board with its holes (each with its points) and, along its
// walls, the strip a marble may be set down in. This phone's toss (December 2026): a press anywhere on the table sets
// the marble down at the nearest place in the strip, the drag shows which way it will go, and letting go flicks it
// along the swipe, the harder the faster the finger was going (its last 80 ms). The roll is the rules' own (rules.js
// marbleRun, run again here for its frames): it slows, bounces off the walls, curls over a hole's edge and drops in
// (a "+N" rises) or comes to rest. Anyone else's toss plays the same from the move.
import { tune } from '../../core/tune.js';
import { MARB, marbleCfg, marbleFlick, marbleRollMs, marbleRun, marbleSnap } from './rules.js';
import { SND, ownPress } from '../../audio/sound.js';
import { attemptMove } from '../../net/moves.js';
import { haptic } from '../../net/platform.js';
import { blocked } from '../../net/room.js';
import { N, app, state } from '../../ui/app.js';
import { fxAt } from '../../ui/fx.js';
import { ownMove } from '../../ui/haptics.js';
import { lateAt } from '../../ui/progress.js';
import { runColours, runInputAt } from '../../ui/runner.js';
import { stage } from '../../ui/stage.js';
import { thumbArt } from '../../ui/thumbs.js';
import { barRows, ptsTally } from '../../ui/tok.js';

export const ownLine = true;
export const replay = { synth: () => [] };                         // the move is the toss: played from the flash
export const MBV = { minLen: 14, arrow: 13, hz: 60 };              // (minLen: px a swipe must go to count; arrow: the aim arrow's length, table units; hz: the frames a second a roll's trace holds)
let src = null, pend = null, drag = null, hooked = false;          // what the canvas shows; this phone's toss on its way: { sq, m, t0, n }; the finger down: { id, sq, x, y, px, py, cx, cy, pts }
// A toss's roll, worked out once (the frames: x, y, x, y… at MBV.hz, and how far it has rolled at each).
const ROLLS = new WeakMap();
export function marbleTrace(mini, m) {
  if (ROLLS.has(m)) return ROLLS.get(m);
  const tr = [m.x, m.y], r = marbleRun(marbleCfg(mini), mini.holes, m.x, m.y, m.dx, m.dy, tr), far = [0];
  for (let i = 2; i < tr.length; i += 2) far.push(far[far.length - 1] + Math.hypot(tr[i] - tr[i - 2], tr[i + 1] - tr[i - 1]));
  const o = { tr, far, ms: marbleRollMs({ t: Math.round(r.steps * 1000 / MARB.hz) }), hole: r.hole, x: r.x, y: r.y };
  ROLLS.set(m, o);
  return o;
}
// Where the marble is t ms into a roll: [x, y, how far it has rolled].
export function marbleAt(o, t) {
  const n = o.far.length, f = Math.max(0, Math.min(n - 1, t * MBV.hz / 1000)), i = Math.min(n - 2, Math.floor(f)), k = n < 2 ? 0 : f - i;
  if (n < 2) return [o.tr[0], o.tr[1], 0];
  return [o.tr[i * 2] + (o.tr[i * 2 + 2] - o.tr[i * 2]) * k, o.tr[i * 2 + 1] + (o.tr[i * 2 + 3] - o.tr[i * 2 + 1]) * k, o.far[i] + (o.far[i + 1] - o.far[i]) * k];
}
const live = () => {
  const sq = state.squares && state.squares[state.zoom], m = sq && sq.mini;
  return m && m.type === 'marble' && src && src.mine && src.zoom === state.zoom && !pend && !state.flash && !state.done && !blocked() ? m : null;
};
function at(e) {                                                   // a pointer's place on the table
  const cv = app.querySelector('canvas.mbcv'); if (!cv) return null;
  const r = cv.getBoundingClientRect(); if (!(r.width > 2)) return null;
  const u = r.width / MARB.w;
  return [(e.clientX - r.left) / u, (e.clientY - r.top) / u];
}
// The finger's speed over the swipe's last 80 ms (CSS px a ms) as a power, 0 to 1 (the game's flickMin and flickMax).
export function marblePower(v, t) {
  const lo = t && t.flickMin != null ? t.flickMin : 0.3, hi = t && t.flickMax != null ? t.flickMax : 1.6;
  return Math.max(0, Math.min(1, (v - lo) / Math.max(0.05, hi - lo)));
}
function speedOf(d, now) {
  const last = d.pts[d.pts.length - 1]; let first = d.pts[0];
  for (const p of d.pts) if (now - p[0] <= 80) { first = p; break; }
  const dt = Math.max(16, last[0] - first[0]);
  return Math.hypot(last[1] - first[1], last[2] - first[2]) / dt;
}
function hook() {
  if (hooked || !app || typeof app.addEventListener !== 'function') return;
  hooked = true;
  app.addEventListener('pointerdown', e => {
    if (state.screen !== 'mini' || !runInputAt(e.target) || !e.target.closest || !e.target.closest('.mbfield.live') || e.target.closest('button')) return;
    const mini = live(), q = mini && at(e); if (!q) return;
    const [x, y] = marbleSnap(marbleCfg(mini), q[0], q[1]);
    drag = { id: e.pointerId, sq: state.zoom, x, y, px: e.clientX, py: e.clientY, cx: e.clientX, cy: e.clientY, pts: [[performance.now(), e.clientX, e.clientY]] };
    e.preventDefault(); ownPress(); haptic('tap'); go();
  }, { passive: false });
  app.addEventListener('pointermove', e => {
    const d = drag; if (!d || e.pointerId !== d.id) return;
    const now = performance.now(); d.cx = e.clientX; d.cy = e.clientY; d.pts.push([now, e.clientX, e.clientY]);
    while (d.pts.length > 2 && now - d.pts[1][0] > 160) d.pts.shift();
    go();
  });
  const up = e => {
    const d = drag; if (!d || (e && e.pointerId != null && e.pointerId !== d.id)) return;
    drag = null;
    const mini = e && e.type === 'pointerup' ? live() : null;
    if (mini && d.sq === state.zoom) {
      const now = performance.now(), dx = e.clientX - d.px, dy = e.clientY - d.py;
      d.pts.push([now, e.clientX, e.clientY]);
      if (Math.hypot(dx, dy) >= MBV.minLen) {
        const m = marbleFlick(marbleCfg(mini), d.x, d.y, dx, dy, marblePower(speedOf(d, now), tune(mini)));
        if (m) { pend = { sq: d.sq, m, t0: now, n: mini.n.X + mini.n.O }; SND.play('mbFlick', { rate: 0.9 + Math.min(1, Math.hypot(m.dx, m.dy) / 150) * 0.3 }); haptic('tap'); attemptMove(m); }
      }
    }
    go();
  };
  if (typeof window !== 'undefined' && window.addEventListener) ['pointerup', 'pointercancel', 'blur'].forEach(ev => window.addEventListener(ev, up));
}
const mixHex = (a, b, t) => { const h = v => { let x = String(v).trim().replace('#', ''); if (x.length === 3) x = x.replace(/./g, '$&$&'); const n = parseInt(x, 16) || 0; return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }; const A = h(a), B = h(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
function ball(c, u, x, y, r, col, P, alpha, roll) {             // a flat marble, inked, on a hard offset shadow (no gloss); a pale swirl turns as it rolls
  c.save(); c.globalAlpha = alpha == null ? 1 : alpha;
  c.fillStyle = 'rgba(22,18,16,.25)'; c.beginPath(); c.ellipse((x + 0.6) * u, (y + 0.9) * u, r * u, r * 0.8 * u, 0, 0, 7); c.fill();
  c.fillStyle = col; c.strokeStyle = P.ink; c.lineWidth = 0.7 * u; c.beginPath(); c.arc(x * u, y * u, r * u, 0, 7); c.fill(); c.stroke();
  if (roll != null) { const an = roll / r; c.strokeStyle = P.paper; c.globalAlpha *= 0.85; c.lineWidth = 0.75 * u; c.lineCap = 'round'; c.beginPath(); c.arc(x * u, y * u, r * 0.52 * u, an, an + 1.9); c.stroke(); }
  c.restore();
}
const go = stage('canvas.mbcv', (c, W, H, now) => {
  if (!src) return false;
  const { mini, a, by } = src, P = runColours(), u = W / MARB.w, col = by === 'O' ? P.O : P.X, cfg = marbleCfg(mini);
  c.clearRect(0, 0, W, H);
  const wood = mixHex(P.wood, P.paper, 0.28), hole = mixHex(P.wood2, P.ink, 0.55), deep = mixHex(P.wood2, P.ink, 0.8);
  c.fillStyle = wood; c.fillRect(0, 0, W, H);                      // the table: one flat wood colour from the tokens (no grain)
  const s = a ? a.mb : null, mineNow = src.mine && !s && !(pend && pend.sq === src.zoom);
  // the strip a marble may be set down in: a paler band along the walls, dashed on its inner edge (brighter on this phone's toss)
  c.save(); c.globalAlpha = mineNow ? 0.6 : 0.28; c.fillStyle = mixHex(P.wood, P.paper, 0.62);
  c.beginPath(); c.rect(0, 0, W, H); c.rect(cfg.rim * u, cfg.rim * u, W - 2 * cfg.rim * u, H - 2 * cfg.rim * u); c.fill('evenodd'); c.restore();
  c.strokeStyle = 'rgba(22,18,16,.35)'; c.setLineDash([2 * u, 2 * u]); c.lineWidth = 0.6 * u; c.strokeRect(cfg.rim * u, cfg.rim * u, W - 2 * cfg.rim * u, H - 2 * cfg.rim * u); c.setLineDash([]);
  c.strokeStyle = mixHex(P.wood2, P.ink, 0.35); c.lineWidth = 1.6 * u; c.strokeRect(0.8 * u, 0.8 * u, W - 1.6 * u, H - 1.6 * u);   // the walls' inner face
  const own = src.own && pend && pend.sq === src.zoom, t0 = s ? (own ? pend.t0 : fxAt('move', a)) : null, t = s ? (t0 == null ? Infinity : now - t0) : 0;
  const o = s ? marbleTrace(mini, s) : null, R = s ? marbleRollMs(s) : 0, landed = s && t >= R, k2 = s ? Math.max(0, Math.min(1, (t - R) / MARB.drop)) : 0;
  mini.holes.forEach((h, i) => {
    const hit = s && s.hole === i && landed;
    c.fillStyle = hole; c.strokeStyle = P.ink; c.lineWidth = 0.8 * u; c.beginPath(); c.arc(h.x * u, h.y * u, h.r * u, 0, 7); c.fill(); c.stroke();
    c.fillStyle = deep; c.beginPath(); c.arc(h.x * u, (h.y + h.r * 0.14) * u, h.r * 0.84 * u, 0, 7); c.fill();
    c.font = `400 ${Math.round(Math.max(11, h.r * 1.05 * u))}px 'Luckiest Guy', 'Bangers', sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = hit ? mixHex(P.green, P.paper, 0.5) : P.paper; c.fillText(String(h.v), h.x * u, (h.y + 0.6) * u);
  });
  let more = false;
  if (s) {
    if (!landed) { const [x, y, far] = marbleAt(o, t); ball(c, u, x, y, MARB.r, col, P, 1, far); }
    else if (s.hole >= 0) {
      const h = mini.holes[s.hole];
      if (k2 < 1) ball(c, u, s.ex + (h.x - s.ex) * k2, s.ey + (h.y - s.ey) * k2, MARB.r * (1 - 0.65 * k2), col, P, 1 - k2 * 0.6);
      const r2 = Math.min(1, (t - R) / 420), ty = h.y - h.r - 2 - r2 * 6 < 8 ? h.y + h.r + 8 + r2 * 4 : h.y - h.r - 2 - r2 * 6;
      c.save(); c.globalAlpha = Math.max(0, 1 - Math.max(0, (t - R - 500) / 300)); c.font = `400 ${Math.round(10.5 * u)}px 'Luckiest Guy', 'Bangers', sans-serif`; c.textAlign = 'center'; c.lineJoin = 'round'; c.lineWidth = 2 * u; c.strokeStyle = P.ink; c.fillStyle = P.paper; c.strokeText('+' + s.pts, h.x * u, ty * u); c.fillText('+' + s.pts, h.x * u, ty * u); c.restore();
    } else ball(c, u, s.ex, s.ey, MARB.r, col, P, Math.max(0.3, 1 - k2 * 0.7), o.far[o.far.length - 1]);
    more = t < R + 900;
  } else if (pend && pend.sq === src.zoom) {                      // tossed here, the move still on its way: the same roll, worked out here
    const po = marbleTrace(mini, pend.m), [x, y, far] = marbleAt(po, now - pend.t0);
    ball(c, u, x, y, MARB.r, col, P, 1, far); more = now - pend.t0 < 12000;
  } else if (drag && drag.sq === src.zoom && src.mine) {          // the finger is down: the marble where it will start, an arrow the way it will go
    const dx = drag.cx - drag.px, dy = drag.cy - drag.py, len = Math.hypot(dx, dy);
    if (len >= MBV.minLen) {
      const ux = dx / len, uy = dy / len, x1 = drag.x + ux * (MARB.r + 1.5), y1 = drag.y + uy * (MARB.r + 1.5), x2 = drag.x + ux * (MARB.r + MBV.arrow), y2 = drag.y + uy * (MARB.r + MBV.arrow);
      c.save(); c.strokeStyle = P.ink; c.fillStyle = P.ink; c.lineWidth = 1.3 * u; c.lineCap = 'round'; c.setLineDash([1.6 * u, 2.4 * u]);
      c.beginPath(); c.moveTo(x1 * u, y1 * u); c.lineTo(x2 * u, y2 * u); c.stroke(); c.setLineDash([]);
      c.beginPath(); c.moveTo((x2 + ux * 3) * u, (y2 + uy * 3) * u); c.lineTo((x2 - uy * 2.2) * u, (y2 + ux * 2.2) * u); c.lineTo((x2 + uy * 2.2) * u, (y2 - ux * 2.2) * u); c.closePath(); c.fill(); c.restore();
    }
    ball(c, u, drag.x, drag.y, MARB.r, col, P, 1, 0);
  }
  return more;
});
const rimmed = l => (l.ev || []).some(e => e[1] === 'r');
const words = l => (l.hole >= 0 ? `In the ${l.pts}!` : rimmed(l) ? 'Rolled over' : 'Missed');
export function screen(sq, f, d, mini, view, locked, a, anim, won, wk, fresh, turn, g) {
  hook();
  const c = marbleCfg(mini), s = a && a.mb && a.mb.dx != null ? a.mb : null, own = !!s && ownMove(a), o = { view, locked, turn }, rest = !s && (view || d) && mini.last && mini.last.dx != null ? mini.last : null, l = s || rest;
  const by = s ? a.by : rest ? rest.by : turn, mine = !view && !locked && !s && !d;
  if (pend && ((s || pend.sq !== state.zoom) && !(s && own) || (!s && (mini.n.X + mini.n.O !== pend.n || performance.now() - pend.t0 > 15000)))) pend = null;   // (the toss made here is on the record and has played, was another square's, or never came back)
  if (drag && (!mine || drag.sq !== state.zoom)) drag = null;
  const land = (s ? marbleRollMs(s) : 0) + (s && s.hole >= 0 ? MARB.drop : 0);
  const tal = p => ptsTally(p, o, c.target, mini.score[p], s && a.by === p ? s.from : null, land);
  const left = s ? s.left : mini.run && mini.run.by === turn ? mini.run.left : mine ? c.marbles : 0;
  const pips = left > 0 && !l ? `<span class="mbleft" aria-label="${left} marble${left === 1 ? '' : 's'} to toss">${'<i></i>'.repeat(Math.min(5, left))}</span>` : '';
  const line = s ? `<p ${lateAt('mbline ' + (s.hole >= 0 ? 'ok' : 'no'), land)} role="status">${words(s)}</p>` : `<p class="mbline${l ? (l.hole >= 0 ? ' ok' : ' no') : ''}">${l ? words(l) : pips}</p>`;
  src = { mini, a: s ? a : null, by, own, mine, zoom: state.zoom };
  if (s && own) setTimeout(() => { if (pend && state.flash !== a) pend = null; }, 0);
  go();
  return `<div class="g-mb pc-${by}"><div class="ctals two">${tal('X')}${tal('O')}</div><div class="mbbox"><div class="mbfield${mine ? ' live' : ''}"><canvas class="mbcv" aria-label="The table: holes worth ${mini.holes.map(h => h.v).join(', ')}"></canvas></div></div>${line}</div>`;
}
export function heldSub(mini, turn, f, a) { return f || !mini.run ? '' : `<b class="${turn}">${N(turn)}</b>: ${mini.run.left} marble${mini.run.left === 1 ? '' : 's'} left`; }
// The miniature: the table with its holes and the last marble where it came to rest, over each player's points as a bar.
export function miniature(mini, final) {
  const c = marbleCfg(mini), l = mini.last, on = l && l.hole < 0 && l.ex != null;
  const art = `<svg class="tmb" viewBox="0 0 100 120"><rect class="tmbt" x="2" y="2" width="96" height="116" rx="9"/>${mini.holes.map(h => `<circle class="tmbh" cx="${h.x}" cy="${h.y}" r="${h.r}"/>`).join('')}<circle class="tmbm ${l ? l.by : 'X'}" cx="${on ? l.ex : 50}" cy="${on ? l.ey : 110}" r="6"/></svg>`;
  return thumbArt(art, barRows(mini.score, c.target), 'tmbw', `Marble Toss: X ${mini.score.X}, O ${mini.score.O} of ${c.target} points`);
}
export function moveText(f, who) { const s = f.mb; return !s ? `${who} tossed` : s.hole >= 0 ? `${who} scored ${s.pts}` : `${who} missed`; }
// The flick (someone else's: a toss made here was heard as it was made), the marble's roll, a knock at each wall (the
// first few), a tick as it runs over a hole too fast, then where it ends: a drop and a chime in a hole, else nothing more.
export function sounds(f, add, won, mini, last) {
  const s = f.mb; if (!s) return;
  if (!ownMove(f)) add('mbFlick', 0, 0.9 + Math.min(1, Math.hypot(s.dx || 0, s.dy || 0) / 150) * 0.3);
  const R = marbleRollMs(s);
  add('mbRoll', 40);
  let walls = 0;
  for (const e of s.ev || []) { if (e[1] === 'r') add('clink', e[0]); else if (e[1] === 'w' && e[2] >= 12 && walls++ < 5) add('mbStop', e[0], 0.8 + Math.min(1, e[2] / 120) * 0.5); }
  if (s.hole >= 0) { add('mbDrop', R + MARB.drop * 0.6); add('ding', R + MARB.drop); }
}
