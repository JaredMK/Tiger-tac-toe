// Shuffleboard: the screen, the miniature, the move's words and sounds, and this phone's flick.
// The lane is a canvas seen from above: polished wood between two gutters, its three zones at the far end with their
// points, the mover's puck waiting below the launch line. A flick up the lane slides it (ui/flick.js): it leaves at
// once along its aim and, as the move comes back, runs on to where it stopped (rules.js: each puck's slide a segment
// with its own times; on a shared lane a struck puck goes on from the touch). A puck over the end or a side drops away.
import { tune } from '../../core/tune.js';
import { SHUF, shufAim, shufAt, shufCfg } from './rules.js';
import { flickReach } from '../shared/flick.js';
import { SND, ownPress } from '../../audio/sound.js';
import { attemptMove } from '../../net/moves.js';
import { haptic } from '../../net/platform.js';
import { blocked } from '../../net/room.js';
import { state } from '../../ui/app.js';
import { flickPad } from '../../ui/flick.js';
import { fxAt } from '../../ui/fx.js';
import { ownMove } from '../../ui/haptics.js';
import { lateAt } from '../../ui/progress.js';
import { runColors } from '../../ui/runner.js';
import { stage } from '../../ui/stage.js';
import { thumbArt } from '../../ui/thumbs.js';
import { barRows, ptsTally } from '../../ui/tok.js';

export const ownLine = true;
export const replay = { synth: () => [] };                         // the move is the flick: played from the flash
let src = null, pend = null, drag = null;
// The flick (November 2026, docs/flick-games-diagnosis.md; the view alone: the move stays { a, p }, the rules, server
// and computer untouched): the finger's speed sets the reach on a flatter line, the softest (`flickMin`, 0.3 px/ms) at
// SHUF_FLICK.near and the hardest (`flickMax`, 2.1) at SHUF_FLICK.far; slower than the softest: no throw.
export const SHUF_FLICK = { near: 45, far: 112, tip: 12, chalk: 2 };
export function shufScreenFlick(ang, v, t, cfg) {
  const d = flickReach(v, t, SHUF_FLICK.near, SHUF_FLICK.far); if (d == null) return null;
  const r3 = x => Math.round(x * 1000) / 1000 + 0;
  return { a: r3(Math.max(-0.75, Math.min(0.75, ang))), p: r3(Math.max(0, Math.min(1, d * cfg.friction / 100 / SHUF.reach))) };
}
// The slides as drawn: each one's time by its length (constant friction: a full slide's time × √(its length / the
// lane's reach), never more than the record's own, so the result never waits on the drawing), in order. A puck over the
// end or a side tips off at the line it crosses: `cross` (the share of its way at the line) and `tc` (that moment).
const VSEGS = new WeakMap();
export function shufViewSegs(s) {
  if (VSEGS.has(s)) return VSEGS.get(s);
  const e = v => 1 - (1 - Math.max(0, Math.min(1, v))) ** 2, inv = f => 1 - Math.sqrt(1 - Math.max(0, Math.min(1, f)));
  let t = 0;
  const out = s.segs.map(g => {
    const L = Math.hypot(g.x1 - g.x0, g.y1 - g.y0), frac = e((g.t1 - g.t0) / Math.max(1, g.d)) || 1, Lf = L / frac;
    const cap = g.id < 0 ? SHUF.slide : SHUF.knock, d = Math.max(140, Math.min(cap, SHUF.slide * Math.sqrt(Math.max(0, Lf) / SHUF.reach)));
    const dur = d * (g.t1 - g.t0) / Math.max(1, g.d), v = Object.assign({}, g, { t0: Math.round(t), t1: Math.round(t + dur), d: Math.round(d) });
    if (g.out) {                                                  // where its way crosses the lane's end or side
      let f = 1;
      const dx = g.x1 - g.x0, dy = g.y1 - g.y0;
      if (g.y1 > SHUF.len && dy > 0) f = Math.min(f, (SHUF.len - g.y0) / dy);
      if (g.x1 < 0 && dx < 0) f = Math.min(f, (0 - g.x0) / dx);
      if (g.x1 > SHUF.w && dx > 0) f = Math.min(f, (SHUF.w - g.x0) / dx);
      v.cross = Math.max(0, Math.min(1, f));
      v.tc = Math.round(v.t0 + (v.t1 - v.t0) * inv(v.cross * frac) / Math.max(1e-6, inv(frac)) * 1);
    }
    t += dur;
    return v;
  });
  VSEGS.set(s, out);
  return out;
}
export const shufViewEnd = s => { const g = shufViewSegs(s); return g.reduce((m, q) => Math.max(m, q.out ? q.tc + 260 : q.t1), 0); };
// This phone's chalk marks: each player's last stops on this square (the lane each: a flick's puck is gone by the next).
const CHALK = new Map();
function noteChalk(key, s) {
  const k = key + ':' + s.by, list = CHALK.get(k) || [], g = s.segs[0], id = `${s.n != null ? s.n : ''}:${g.x1}:${g.y1}`;
  if (list.some(q => q.id === id)) return;
  list.push({ id, x: Math.max(0, Math.min(SHUF.w, g.x1)), y: Math.min(SHUF.len + 4, g.y1) });
  CHALK.set(k, list.slice(-SHUF_FLICK.chalk));
}
const VIEW = { x0: -5, w: 60, y0: -15, h: 122 };                   // the lane's surroundings on the canvas (lane units)
const hook = flickPad('.sbfield.live', fl => {
  const sq = state.squares && state.squares[state.zoom], mini = sq && sq.mini;
  if (!mini || mini.type !== 'shuffle' || !src || !src.mine || state.flash || state.done || blocked()) return;
  const m = shufScreenFlick(fl.ang, fl.v, tune(mini), shufCfg(mini));
  if (!m) return;                                                // (slower than the softest: nothing, the turn kept)
  pend = { sq: state.zoom, m, t0: performance.now(), n: mini.n.X + mini.n.O };
  ownPress(); SND.play('mbFlick', { rate: 0.8 + m.p * 0.3 }); haptic('tap');
  attemptMove(m); go();
}, d => { drag = d && src && src.mine ? d : null; go(); });
// The zones' colors are the page's tokens (sky blue, green, purple: never near a player's red or yellow), flat on a flat wood lane.
const zcol = (P, z) => [P.sky, P.green, P.purple][z];
const mixHex = (a, b, t) => { const h = v => { let x = String(v).trim().replace('#', ''); if (x.length === 3) x = x.replace(/./g, '$&$&'); const n = parseInt(x, 16) || 0; return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }; const A = h(a), B = h(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
function puck(c, u, X, Y, x, y, col, P, k) {                       // k: 1 on the lane .. 0 gone (dropping away)
  const r = SHUF.r * u * (0.5 + 0.5 * k);
  c.save(); c.globalAlpha = Math.max(0, k);
  c.fillStyle = 'rgba(22,18,16,.25)'; c.beginPath(); c.arc(X(x) + 0.5 * u, Y(y) + 0.8 * u, r, 0, 7); c.fill();
  c.fillStyle = col; c.strokeStyle = P.ink; c.lineWidth = 0.7 * u; c.beginPath(); c.arc(X(x), Y(y), r, 0, 7); c.fill(); c.stroke();
  c.strokeStyle = P.paper; c.lineWidth = 0.6 * u; c.beginPath(); c.arc(X(x), Y(y), r * 0.55, 0, 7); c.stroke();
  c.restore();
}
const go = stage('canvas.sbcv', (c, W, H, now) => {
  if (!src) return false;
  const { mini, a, by } = src, P = runColors(), u = W / VIEW.w, cfg = shufCfg(mini), X = x => (x - VIEW.x0) * u, Y = y => (VIEW.y0 + VIEW.h - 2 - y) * u, col = q => (q === 'O' ? P.O : P.X);
  const lane = mixHex(P.wood, P.paper, 0.4);
  c.clearRect(0, 0, W, H); c.fillStyle = P.wall; c.fillRect(0, 0, W, H);
  c.fillStyle = mixHex(P.wall, P.ink, 0.55); c.fillRect(X(-4), Y(SHUF.len), 4 * u, Y(VIEW.y0) - Y(SHUF.len)); c.fillRect(X(SHUF.w), Y(SHUF.len), 4 * u, Y(VIEW.y0) - Y(SHUF.len));
  c.fillStyle = lane; c.fillRect(X(0), Y(SHUF.len), SHUF.w * u, Y(VIEW.y0) - Y(SHUF.len));
  for (let z = 0; z < 3; z++) {
    const lo = cfg.z0 + z * cfg.zl, hi = z === 2 ? SHUF.len : lo + cfg.zl;
    c.fillStyle = mixHex(lane, zcol(P, z), 0.6); c.fillRect(X(0), Y(hi), SHUF.w * u, Y(lo) - Y(hi));
    c.strokeStyle = P.ink; c.lineWidth = 0.6 * u; c.beginPath(); c.moveTo(X(0), Y(lo)); c.lineTo(X(SHUF.w), Y(lo)); c.stroke();
    c.font = `400 ${Math.round(Math.max(13, Math.min(cfg.zl * 0.7, 8) * u))}px 'Luckiest Guy', 'Bangers', sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = P.ink; c.fillText(String(cfg.vals[z]), X(6), Y((lo + hi) / 2) + 0.5 * u); c.fillText(String(cfg.vals[z]), X(SHUF.w - 6), Y((lo + hi) / 2) + 0.5 * u);
  }
  c.strokeStyle = P.ink; c.lineWidth = 0.9 * u; c.strokeRect(X(0), Y(SHUF.len), SHUF.w * u, Y(VIEW.y0) - Y(SHUF.len) + 4 * u);
  c.setLineDash([2 * u, 2 * u]); c.lineWidth = 0.6 * u; c.strokeStyle = 'rgba(22,18,16,.4)'; c.beginPath(); c.moveTo(X(0), Y(0)); c.lineTo(X(SHUF.w), Y(0)); c.stroke(); c.setLineDash([]);
  const s = a ? a.sb : null, at = s ? (src.own && pend && pend.sq === src.zoom ? pend.t0 : fxAt('move', a)) : null, t = s ? (at == null ? Infinity : now - at) : 0;
  let more = false;
  // chalk: the side about to flick, its last stops (lane each)
  if (!mini.shared) for (const q of CHALK.get(src.zoom + ':' + by) || []) { c.strokeStyle = P.paper; c.lineWidth = 0.6 * u; const cx = X(q.x), cy = Y(Math.min(q.y, SHUF.len + 2)), h = 1.6 * u; c.beginPath(); c.moveTo(cx - h, cy - h); c.lineTo(cx + h, cy + h); c.moveTo(cx + h, cy - h); c.lineTo(cx - h, cy + h); c.stroke(); }
  const vs = s ? shufViewSegs(s) : null;
  if (s && t < shufViewEnd(s) + 500) {                           // a flick playing: the lane as it was, each puck along its slide (timed by its length), a puck off the lane tipping at the line
    const drop = seg => (seg.out && t > seg.tc ? Math.max(0, 1 - (t - seg.tc) / 260) : 1);
    const along = (seg, tt) => { const e = shufAt(seg, tt); return seg.out ? Math.min(e, seg.cross + (e - seg.cross) * 0.35) : e; };   // past the line: slowed, as it tips
    s.was.forEach((q, i) => { const segs = vs.filter(g2 => g2.id === i), seg = segs[0]; if (!seg || t < seg.t0) puck(c, u, X, Y, q.x, q.y, col(q.by), P, 1); else { const e = along(seg, t); puck(c, u, X, Y, seg.x0 + (seg.x1 - seg.x0) * e, seg.y0 + (seg.y1 - seg.y0) * e, col(q.by), P, drop(seg)); } });
    const m0 = vs[0], e0 = along(m0, t); puck(c, u, X, Y, m0.x0 + (m0.x1 - m0.x0) * e0, -7 * (1 - Math.min(1, e0 * 12)) + m0.y0 + (m0.y1 - m0.y0) * e0, col(s.by), P, drop(m0));
    more = true;
  } else {
    if (mini.shared) mini.pucks.forEach(q => puck(c, u, X, Y, q.x, q.y, col(q.by), P, 1));
    else if (src.rest && !src.rest.out) puck(c, u, X, Y, src.rest.segs[0].x1, src.rest.segs[0].y1, col(src.rest.by), P, 1);
    if (pend && pend.sq === src.zoom && !s) { const [ax, ay] = shufAim(cfg, pend.m), dd = Math.max(140, Math.min(SHUF.slide, SHUF.slide * Math.sqrt(Math.hypot(ax - SHUF.w / 2, ay) / SHUF.reach))), e = Math.min(0.85, 1 - (1 - Math.min(1, (now - pend.t0) / dd)) ** 2); puck(c, u, X, Y, SHUF.w / 2 + (ax - SHUF.w / 2) * e, -7 + (ay + 7) * e, col(by), P, 1); more = now - pend.t0 < 6000; }
    else if (src.mine && drag) {                                 // the finger on the puck: it rides under the finger (below the launch line) and a tick on each edge of the lane shows how far a flick now would send it
      const px = Math.max(SHUF.r, Math.min(SHUF.w - SHUF.r, SHUF.w / 2 + drag.dx / u)), py = Math.max(VIEW.y0 + SHUF.r + 1, Math.min(-SHUF.r, -7 + drag.dy / u));
      puck(c, u, X, Y, px, py, col(by), P, 1);
      const reach = flickReach(drag.v, cfg.t, SHUF_FLICK.near, SHUF_FLICK.far);
      if (reach != null) {
        const ry = Math.min(SHUF.len + 6, Math.min(reach, SHUF.reach * 100 / cfg.friction) * Math.cos(Math.max(-0.75, Math.min(0.75, drag.ang))));
        c.strokeStyle = col(by); c.lineWidth = 1.2 * u; c.lineCap = 'round';
        for (const ex of [0, SHUF.w]) { c.beginPath(); c.moveTo(X(ex) + (ex ? 0.6 : -0.6) * u, Y(ry)); c.lineTo(X(ex) + (ex ? -3.4 : 3.4) * u, Y(ry)); c.stroke(); }
        c.setLineDash([1.2 * u, 1.6 * u]); c.lineWidth = 0.4 * u; c.globalAlpha = 0.6; c.beginPath(); c.moveTo(X(0), Y(ry)); c.lineTo(X(SHUF.w), Y(ry)); c.stroke(); c.setLineDash([]); c.globalAlpha = 1; c.lineCap = 'butt';
      }
      more = true;
    }
    else if (src.mine) puck(c, u, X, Y, SHUF.w / 2, -7, col(by), P, 1);
  }
  return more;
});
const words = l => (l.pts > 0 ? `+${l.pts}!` : l.out === 'end' ? 'Off the end' : l.out === 'side' ? 'In the gutter' : 'Too short') + (l.segs.length > 1 ? ' Knock!' : '');
export function screen(sq, f, d, mini, view, locked, a, anim, won, wk, fresh, turn, g) {
  hook();
  const c = shufCfg(mini), s = a && a.sb ? a.sb : null, own = !!s && ownMove(a), o = { view, locked, turn }, rest = !s && (view || d) && mini.last ? mini.last : null, l = s || rest;
  if (s && !mini.shared) noteChalk(state.zoom, Object.assign({ n: mini.n ? mini.n[s.by] : null }, s));
  const by = s ? a.by : rest ? rest.by : turn, mine = !view && !locked && !s && !d, end = s ? shufViewEnd(s) : 0;
  if (pend && ((s || pend.sq !== state.zoom) && !(s && own) || (!s && mini.n.X + mini.n.O !== pend.n))) pend = null;   // (the last: this phone's flick is on the record and has played, never left hanging on the other side's turn)
  const tal = p => ptsTally(p, o, c.target, mini.score[p], s ? s.from[p] : null, end);
  const line = s ? `<p ${lateAt('sbline ' + (s.pts > 0 ? 'ok' : 'no'), end)} role="status">${words(s)}</p>` : `<p class="sbline${l ? (l.pts > 0 ? ' ok' : ' no') : ''}">${l ? words(l) : ''}</p>`;
  src = { mini, a: s ? a : null, by, own, mine, zoom: state.zoom, rest };
  if (s && own) setTimeout(() => { if (pend && state.flash !== a) pend = null; }, 0);
  go();
  return `<div class="g-sb pc-${by}"><div class="ctals two">${tal('X')}${tal('O')}</div><div class="sbbox"><div class="sbfield${mine ? ' live' : ''}"><canvas class="sbcv" aria-label="The lane: zones worth ${c.vals.join(', ')}"></canvas></div></div>${line}</div>`;
}
// The miniature: the lane with its three zones and the pucks on it (the last one, with a lane each), beside each player's points as a bar.
export function miniature(mini, final) {
  const c = shufCfg(mini), l = mini.last, pk = mini.shared ? mini.pucks : l && !l.out ? [{ by: l.by, x: l.segs[0].x1, y: l.segs[0].y1 }] : [];
  const Y = y => 118 - y * 1.12, zone = z => { const lo = c.z0 + z * c.zl, hi = z === 2 ? SHUF.len : lo + c.zl; return `<rect class="tsbz z${z}" x="3" y="${Y(hi).toFixed(1)}" width="50" height="${(Y(lo) - Y(hi)).toFixed(1)}"/>`; };
  const art = `<svg class="tsb" viewBox="0 0 56 124"><rect class="tsbl" x="3" y="3" width="50" height="118" rx="3"/>${zone(0)}${zone(1)}${zone(2)}<rect class="tsbo" x="3" y="3" width="50" height="118" rx="3"/>${pk.map(q => `<circle class="tsbp ${q.by}" cx="${(3 + q.x).toFixed(1)}" cy="${Y(q.y).toFixed(1)}" r="5.500"/>`).join('')}</svg>`;
  return thumbArt(art, barRows(mini.score, c.target), 'tsbw', `Shuffleboard: X ${mini.score.X}, O ${mini.score.O} of ${c.target} points`);
}
export function moveText(f, who) { const s = f.sb; return !s ? `${who} flicked` : s.pts > 0 ? `${who} scored ${s.pts}` : `${who} scored nothing`; }
// The flick (someone else's), the puck's slide, a clack at each puck it or another strikes, then where it ends: a soft
// knock and a chime in a zone, a thud over the end or a side, the knock alone short of the zones.
export function sounds(f, add, won, mini, last) {
  const s = f.sb; if (!s) return;
  if (!ownMove(f)) add('mbFlick', 0, 0.8 + s.p * 0.3);
  add('sbSlide', 30);
  shufViewSegs(s).forEach((g, k) => { if (g.hit) add('sbClack', g.t1); if (g.out) add('thud', g.tc + 90); else if (!g.hit) add('mbStop', g.t1); });   // (the slides as drawn: timed by their length; a puck tipping off at its line)
  if (s.pts > 0) add('ding', shufViewEnd(s));
}
