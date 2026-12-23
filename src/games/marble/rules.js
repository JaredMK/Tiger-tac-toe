// Marble Toss: the rules (pure: no page, no clock; the server runs the same code).
// Each player their own score. The table is 100 wide and 120 long, seen from above, walled all round, with holes in
// it, each worth points. The roll (December 2026, `v: 3` squares, Jared: toss from anywhere, and a marble that really
// rolls, as on a wooden labyrinth board): a marble is set down anywhere in the strip along the walls (`rim` deep, any
// side) and flicked; the move is where it was set down and how it left, `{ x, y, dx, dy }` (table units, and units a
// second). It then rolls by itself in fixed steps of plain arithmetic (MARB.hz a second; + - * / and sqrt, nothing by
// chance, the same on every phone and the server): slowing evenly (`friction`), bouncing off the walls (`bounce`),
// pulled towards a hole's middle while over it (`pull`: a fast marble is bent off its line and rims out, a slow one
// curls in), and dropping in once it is over a hole slowly enough (`drop`, said for a middle hole: a wider hole swallows a quicker marble, a small one wants a slower). In a hole: its points. At rest on the
// table: nothing. A turn is `marbles` tosses, one a move (the turn held between them, `again`). First to the target
// takes the square. A turn left unfinished when its time runs out ends there ('end', timeoutClose).
import { tune, tuneLive } from '../../core/tune.js';

export const MARB = { w: 100, h: 120, r: 3.4, hz: 120, cap: 1440, lip: 1.5, deep: 0.4, mid: 8.5, drop: 240, hold: 380, evMax: 14 };   // (cap: steps a roll may last; lip: how far outside a hole its slope reaches; deep: the share of a hole's radius within which a quicker marble still drops; mid: the hole radius `drop` is said for; drop, hold: the view's ms into the hole and after)
// The layouts: holes as [x, y, class] (class 0 the big ones, 1 the middle, 2 the small ones). Every hole stands clear
// of the strip marbles are set down in.
export const LAYOUTS = {
  classic: [[50, 28, 0], [50, 92, 0], [27, 42, 1], [73, 42, 1], [27, 78, 1], [73, 78, 1], [50, 60, 2]],
  ladder: [[50, 97, 0], [50, 76, 1], [50, 60, 2], [50, 44, 1], [50, 23, 0]],
  corners: [[50, 60, 0], [27, 31, 1], [73, 31, 1], [27, 89, 1], [73, 89, 1], [26, 60, 2], [74, 60, 2]],
};
export const RAD = [11, 8.5, 6.5];
const r1 = v => Math.round(v * 10) / 10 + 0;
const num = v => typeof v === 'number' && Number.isFinite(v);
export function marbleCfg(mini) {
  const t = tune(mini), d = (v, x) => (v == null ? x : v);
  return { target: t.target, marbles: t.marbles, rim: d(t.rim, 10), vmin: d(t.slow, 65), vmax: d(t.power, 150), mu: d(t.friction, 46), e: d(t.bounce, 60) / 100, drop: d(t.drop, 30), pull: d(t.pull, 60), ai: { easy: [d(t.aiAngEasy, 145), d(t.aiPowEasy, 23)], normal: [d(t.aiAng, 90), d(t.aiPow, 13)], hard: [d(t.aiAngHard, 60), d(t.aiPowHard, 8)] }, t };
}
// Where a marble may be set down: on the table, no further than `rim` from a wall. `marbleSnap`: the nearest such
// place to a point (a touch in the middle of the table goes to the strip's inner edge on its nearest side).
export function marbleStartOk(c, x, y) { const r = MARB.r; return num(x) && num(y) && x >= r && x <= MARB.w - r && y >= r && y <= MARB.h - r && Math.min(x, MARB.w - x, y, MARB.h - y) <= c.rim + 1e-6; }
export function marbleSnap(c, x, y) {
  const r = MARB.r; x = Math.max(r, Math.min(MARB.w - r, x)); y = Math.max(r, Math.min(MARB.h - r, y));
  const d = [x, MARB.w - x, y, MARB.h - y], k = d.indexOf(Math.min(...d));
  if (d[k] > c.rim) { if (k === 0) x = c.rim; else if (k === 1) x = MARB.w - c.rim; else if (k === 2) y = c.rim; else y = MARB.h - c.rim; }
  return [r1(x), r1(y)];
}
// The move for a marble set down at x, y and sent along ux, uy (any length) with power p (0 the softest, 1 the
// hardest; even steps of p are even steps of how far it would roll).
export function marbleFlick(c, x, y, ux, uy, p) {
  const l = Math.sqrt(ux * ux + uy * uy), s = Math.sqrt(c.vmin * c.vmin + (c.vmax * c.vmax - c.vmin * c.vmin) * Math.max(0, Math.min(1, p)));
  return l > 0 ? { x: r1(x), y: r1(y), dx: r1(ux / l * s), dy: r1(uy / l * s) } : null;
}
// The move aimed from a place at a point, at a speed (the computer's, the tests').
export function marbleShot(c, x, y, tx, ty, speed) {
  const ux = tx - x, uy = ty - y, l = Math.sqrt(ux * ux + uy * uy), s = Math.max(c.vmin, Math.min(c.vmax, speed));
  return l > 0 ? { x: r1(x), y: r1(y), dx: r1(ux / l * s), dy: r1(uy / l * s) } : null;
}
export function marbleOk(c, m) {
  if (!m || typeof m !== 'object' || !num(m.x) || !num(m.y) || !num(m.dx) || !num(m.dy) || !marbleStartOk(c, m.x, m.y)) return false;
  const s = Math.sqrt(m.dx * m.dx + m.dy * m.dy);
  return s >= c.vmin - 0.2 && s <= c.vmax + 0.2;
}
// The roll: from x, y at vx, vy until it drops or rests. Returns { hole (-1 none), x, y (where it ended), steps,
// ev: [[step, kind, n]] } (kind 'w' a wall, n its speed into it; 'r' over a hole and out again, n the hole); with
// `trace` (an array) every second step's place is pushed onto it (x, y, x, y…: the view's frames, 60 a second).
export function marbleRun(c, holes, x, y, vx, vy, trace) {
  const dt = 1 / MARB.hz, r = MARB.r, W = MARB.w - r, H = MARB.h - r, dec = c.mu * dt, ev = [];
  let hole = -1, steps = 0, over = -1;
  for (steps = 1; steps <= MARB.cap; steps++) {
    let near = -1, nd = 0, inR = false;
    for (let j = 0; j < holes.length; j++) { const h = holes[j], ax = h.x - x, ay = h.y - y, d2 = ax * ax + ay * ay, R = h.r + MARB.lip; if (d2 < R * R) { near = j; nd = Math.sqrt(d2); inR = nd < h.r; break; } }
    let s = Math.sqrt(vx * vx + vy * vy);
    if (inR) {
      const cap = c.drop * holes[near].r / MARB.mid;                // (a wider hole swallows a quicker marble)
      if (s <= cap || (nd < holes[near].r * MARB.deep && s <= cap * 1.5)) { hole = near; break; }
      over = near;
    } else if (over >= 0) { if (ev.length < MARB.evMax) ev.push([steps, 'r', over]); over = -1; }
    if (near >= 0 && nd > 1e-6) { const h = holes[near], a = c.pull * (inR ? 1 : 0.3) * dt / nd; vx += (h.x - x) * a; vy += (h.y - y) * a; s = Math.sqrt(vx * vx + vy * vy); }
    if (s <= dec) break; else { const k = (s - dec) / s; vx *= k; vy *= k; }
    x += vx * dt; y += vy * dt;
    if (x < r) { x = r + (r - x) * c.e; if (ev.length < MARB.evMax) ev.push([steps, 'w', Math.round(-vx)]); vx = -vx * c.e; } else if (x > W) { x = W - (x - W) * c.e; if (ev.length < MARB.evMax) ev.push([steps, 'w', Math.round(vx)]); vx = -vx * c.e; }
    if (y < r) { y = r + (r - y) * c.e; if (ev.length < MARB.evMax) ev.push([steps, 'w', Math.round(-vy)]); vy = -vy * c.e; } else if (y > H) { y = H - (y - H) * c.e; if (ev.length < MARB.evMax) ev.push([steps, 'w', Math.round(vy)]); vy = -vy * c.e; }
    if (trace && steps % 2 === 0) trace.push(x, y);
  }
  if (steps > MARB.cap) steps = MARB.cap;
  if (trace) trace.push(x, y);
  return { hole, x: r1(x), y: r1(y), steps, ev };
}
export const marbleMs = steps => Math.round(steps * 1000 / MARB.hz);
function deal(t) {
  const lay = LAYOUTS[t.layout] ? t.layout : 'classic', vals = [t.v1, t.v2, t.v3];
  return { lay, holes: LAYOUTS[lay].map(([x, y, k]) => ({ x, y, r: Math.round(RAD[k] * t.hole) / 100, v: vals[k] })) };
}
export function create(type, rng) { return Object.assign({ type, v: 3 }, deal(tuneLive(type)), { score: { X: 0, O: 0 }, run: null, n: { X: 0, O: 0 }, last: null }); }
// A square dealt before the roll (v 1, v 2: one start point, a flick up the table): its table is laid again by these
// rules, its points kept. Online such a square is dealt afresh as the record is read (`stale`).
export const stale = mini => !!mini && mini.v !== 3;
function marbleUp(mini) { if (mini.v === 3) return; Object.assign(mini, deal(tune(mini)), { v: 3, run: null, last: null }); }
export function apply(mini, p, m, rng, idx) {
  marbleUp(mini);
  const c = marbleCfg(mini), mine = mini.run && mini.run.by === p;
  if (m === 'end') { if (!mine) return { ok: false, reason: 'norun' }; mini.run = null; return { ok: true, outcome: 'continue', note: 'end' }; }
  if (!marbleOk(c, m)) return { ok: false, reason: 'bad' };
  const roll = marbleRun(c, mini.holes, m.x, m.y, m.dx, m.dy), hole = roll.hole;
  const left = (mine ? mini.run.left : c.marbles) - 1, k = c.marbles - left, from = mini.score[p], pts = hole >= 0 ? mini.holes[hole].v : 0;
  mini.score[p] = Math.min(c.target, from + pts); mini.n[p]++;
  mini.last = { by: p, x: m.x, y: m.y, dx: m.dx, dy: m.dy, hole, pts, from, to: mini.score[p], left, k, ex: roll.x, ey: roll.y, t: marbleMs(roll.steps), ev: roll.ev.map(e => [marbleMs(e[0]), e[1], e[2]]) };   // (x, y, dx, dy: the toss; ex, ey where it dropped or came to rest; t the roll's time; ev what it met on the way)
  if (mini.score[p] >= c.target) { mini.run = null; return { ok: true, outcome: 'win', note: 'won' }; }
  mini.run = left > 0 ? { by: p, left } : null;
  return { ok: true, outcome: 'continue', note: hole >= 0 ? 'in' : 'miss', again: left > 0 };
}
export function timeoutClose(mini, p) { return mini.run && mini.run.by === p ? 'end' : null; }
export function publicView(mini) { return JSON.parse(JSON.stringify(mini)); }
// The nearest place in the strip to a hole, and the speed that would bring a marble from a place to rest q units past a point.
export function marbleNear(c, h) { const d = [h.x, MARB.w - h.x, h.y, MARB.h - h.y], k = d.indexOf(Math.min(...d)); return k === 0 ? [c.rim, h.y] : k === 1 ? [MARB.w - c.rim, h.y] : k === 2 ? [h.x, c.rim] : [h.x, MARB.h - c.rim]; }
export const marbleSpeedFor = (c, dist) => Math.sqrt(2 * c.mu * Math.max(0, dist));
export function randomMove(mini, p, rng, from, empties) {
  const c = marbleCfg(mini), h = from(mini.holes && mini.holes.length ? mini.holes : deal(tune(mini)).holes), [sx, sy] = marbleNear(c, h), d = Math.hypot(h.x - sx, h.y - sy);
  return marbleShot(c, sx, sy, h.x + (rng() - 0.5) * 10, h.y + (rng() - 0.5) * 10, marbleSpeedFor(c, d * (0.7 + rng())));
}
export function moveFlash(m, p, range, bjFrom, mini, flash) { if (m !== 'end') flash.mb = JSON.parse(JSON.stringify(mini.last)); }
export const marbleRollMs = l => (l && Number.isFinite(l.t) ? l.t : 600);
export function flashMs(f, winLen, won) { return f.mb ? marbleRollMs(f.mb) + (f.mb.hole >= 0 ? MARB.drop : 0) + MARB.hold + (won ? 500 : 0) : 0; }
