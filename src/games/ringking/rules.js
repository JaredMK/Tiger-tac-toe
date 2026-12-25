// King of the Ring: the rules (pure: no page, no clock, no chance; the server runs the same code).
// One sheet of ice for both, 100 wide and 150 long (RK.w, RK.h), seen from above, with a ring painted near its far
// end (its middle RK.cx, RK.cy; its radius the setting `ringR`). A move is one stone slid from the near end,
// { x, a, p }: `x` where it starts along the line y = RK.y0 (RK.x0 to RK.x1), `a` its direction in tenths of a
// degree (900 straight up the sheet; RK.a0 to RK.a1) and `p` its power, 1 to 100. Stones slide, slowed evenly by the
// ice, and knock each other on along the line through their centres (equal weights); there are no walls: a stone
// whose middle leaves the sheet is gone, and so, once everything rests, is any stone short of the line y = RK.hog.
// Stones that stay lie where they stopped, both players', for the rest of the square (`st`: [x, y, owner], owner 1
// X's, 2 O's, places to 1/100). A player with `stones` on the sheet lifts the one furthest from the ring's middle as
// the next is thrown. Once all rests: `goal` of the mover's stones with their middles inside the ring takes the
// square; else that many of the other player's (knocked in by the mover) gives it to them. `maxTurns` throws each
// without that end it for whoever has more in the ring, level a draw (the square resets). The motion is fixed steps
// (RK.hz a second) of plain arithmetic (+ - * / and sqrt; the direction by dsin/dcos, never Math.sin), the same to
// the last bit on every phone and the server: nothing hidden, nothing by chance, and the move shows at once online.
import { tune } from '../../core/tune.js';
import { other } from '../../core/util.js';

export const RK = { w: 100, h: 150, hz: 120, cap: 1200, cx: 50, cy: 108, y0: 12, x0: 30, x1: 70, a0: 300, a1: 1500, hog: 36, e: 0.86, v0: 170, mu: 72, pmin: 5 };
export const RKT = { pre: 240, lift: 260, hold: 380, win: 500 };   // ms: the wind-up, a lifted stone going, the result, a win's moment
const r2 = v => Math.round(v * 100) / 100 + 0;
export function rkCfg(mini) {
  const t = tune(mini), num = (v, d, lo, hi) => { const x = Number(v); return Number.isFinite(x) ? Math.max(lo, Math.min(hi, x)) : d; };
  return { goal: Math.round(num(t.goal, 2, 2, 4)), stones: Math.round(num(t.stones, 5, 3, 8)), maxTurns: Math.round(num(t.maxTurns, 12, 4, 30)), ringR: num(t.ringR, 18, 14, 30), rs: num(t.stoneR, 5.5, 4, 7), friction: num(t.friction, 100, 50, 200), power: num(t.power, 100, 60, 140), t,
    controls: t.controls === 'pull' ? 'pull' : 'taps', tapMs: [num(t.spotMs, 1700, 600, 4000), num(t.aimMs, 1900, 600, 4000), num(t.powMs, 1500, 600, 4000)] };
}
// The three-tap throw (the view's alone: the move stays { x, a, p }, so the server, the replays and the computer are as
// they were). Three things sweep to and fro in real time, each stopped by a tap: the stone along the starting line
// (left to right), then the aim (from RKTAP.a1, up the left, to RKTAP.a0, up the right), then the power (RKTAP.p0 to
// p1). rkWave is where a sweep stands (0 to 1) `ms` after it began, `per` its time there and back; rkTapVal the value
// stop k (0 the place, 1 the aim, 2 the power) makes there.
export const RKTAP = { a0: 550, a1: 1250, p0: 30, p1: 100, show: 55 };
export function rkWave(ms, per) { const f = ((ms / Math.max(1, per)) % 1 + 1) % 1; return f < 0.5 ? 2 * f : 2 - 2 * f; }
export const rkTapVal = (k, u) => (k === 0 ? Math.round(RK.x0 + u * (RK.x1 - RK.x0)) : k === 1 ? Math.round(RKTAP.a1 - u * (RKTAP.a1 - RKTAP.a0)) : Math.round(RKTAP.p0 + u * (RKTAP.p1 - RKTAP.p0)));
// Sine and cosine by arithmetic alone (Pool Soccer's): the angle brought within a quarter turn, then the series.
export const dsin = a0 => {
  const TAU = 6.283185307179586, PI = 3.141592653589793;
  let a = a0 - TAU * Math.floor((a0 + PI) / TAU);
  if (a > PI / 2) a = PI - a; else if (a < -PI / 2) a = -PI - a;
  const x = a * a;
  return a * (1 - x / 6 * (1 - x / 20 * (1 - x / 42 * (1 - x / 72 * (1 - x / 110 * (1 - x / 156 * (1 - x / 210)))))));
};
export const dcos = a => dsin(a + 1.5707963267948966);
const DEG10 = 0.0017453292519943296;
export const rkOwner = s => (s[2] === 1 ? 'X' : 'O');
export const rkIn = (c, s) => { const dx = s[0] - RK.cx, dy = s[1] - RK.cy; return dx * dx + dy * dy <= c.ringR * c.ringR; };
export function rkCount(c, st) { const n = { X: 0, O: 0 }; for (const s of st) if (rkIn(c, s)) n[rkOwner(s)]++; return n; }
// The stone p lifts before throwing (its place in `st`), or -1: the one of theirs furthest from the ring's middle, once `stones` lie.
export function rkLift(c, st, p) {
  const own = p === 'X' ? 1 : 2; let n = 0, far = -1, fd = -1;
  st.forEach((s, i) => { if (s[2] !== own) return; n++; const d = (s[0] - RK.cx) ** 2 + (s[1] - RK.cy) ** 2; if (d > fd) { fd = d; far = i; } });
  return n >= c.stones ? far : -1;
}
// The speed a stone leaves at for power p, and how far a stone alone slides at it.
export const rkSpeed = (c, p) => RK.v0 * c.power / 100 * Math.max(RK.pmin, Math.min(100, p)) / 100;
export const rkReach = (c, p) => { const v = rkSpeed(c, p); return v * v / (2 * RK.mu * c.friction / 100); };
// One throw played out over the stones `st` (as they lie, the lifted one already gone): a new stone of `own` from
// (x, RK.y0) at angle `a` and power `p`. Returns `st` after (the stones that stayed, the thrown one last if it did),
// `steps`, and with `rec`: `frames` (every second step: each stone's place, flat, the thrown one last; a stone gone
// is at -999) and `ev` ([step, kind, speed, x, y]: 'c' two stones meeting, 'o' a stone off the sheet, 's' short of the line).
export function rkRun(c, st, own, x0, a, p, rec) {
  const N = st.length + 1, dt = 1 / RK.hz, dec = RK.mu * c.friction / 100 * dt, rr = 2 * c.rs;
  const x = new Array(N), y = new Array(N), vx = new Array(N).fill(0), vy = new Array(N).fill(0), gone = new Array(N).fill(false);
  for (let i = 0; i < N - 1; i++) { x[i] = st[i][0]; y[i] = st[i][1]; }
  const k = N - 1, v = rkSpeed(c, p);
  x[k] = x0; y[k] = RK.y0; vx[k] = v * dcos(a * DEG10); vy[k] = v * dsin(a * DEG10);
  const frames = rec ? [] : null, ev = rec ? [] : null;
  const note = (s, kind, sp, ex, ey) => { if (ev && ev.length < 60) ev.push([s, kind, Math.round(sp), r2(ex), r2(ey)]); };
  const snap = () => { const f = new Array(N * 2); for (let i = 0; i < N; i++) { f[2 * i] = gone[i] ? -999 : r2(x[i]); f[2 * i + 1] = gone[i] ? -999 : r2(y[i]); } frames.push(f); };
  let steps = 0;
  if (rec) snap();
  for (let s = 1; s <= RK.cap; s++) {
    steps = s;
    let moving = false;
    for (let i = 0; i < N; i++) {
      if (gone[i] || (vx[i] === 0 && vy[i] === 0)) continue;
      x[i] += vx[i] * dt; y[i] += vy[i] * dt;
      const sp = Math.sqrt(vx[i] * vx[i] + vy[i] * vy[i]);
      if (sp <= dec) { vx[i] = 0; vy[i] = 0; } else { const q = (sp - dec) / sp; vx[i] *= q; vy[i] *= q; moving = true; }
    }
    for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) {
      if (gone[i] || gone[j]) continue;
      const dx = x[j] - x[i], dy = y[j] - y[i], d2 = dx * dx + dy * dy;
      if (d2 >= rr * rr) continue;
      const d = Math.sqrt(d2), nx = d > 1e-9 ? dx / d : 1, ny = d > 1e-9 ? dy / d : 0, over = rr - d;
      x[i] -= nx * over / 2; y[i] -= ny * over / 2; x[j] += nx * over / 2; y[j] += ny * over / 2;
      const vn = (vx[j] - vx[i]) * nx + (vy[j] - vy[i]) * ny;
      if (vn >= 0) continue;
      const imp = -(1 + RK.e) * vn / 2;
      vx[i] -= imp * nx; vy[i] -= imp * ny; vx[j] += imp * nx; vy[j] += imp * ny;
      moving = true; if (-vn > 6) note(s, 'c', -vn, x[i] + nx * c.rs, y[i] + ny * c.rs);
    }
    for (let i = 0; i < N; i++) if (!gone[i] && (x[i] < 0 || x[i] > RK.w || y[i] < 0 || y[i] > RK.h)) { gone[i] = true; note(s, 'o', Math.sqrt(vx[i] * vx[i] + vy[i] * vy[i]), x[i], y[i]); vx[i] = 0; vy[i] = 0; }
    if (rec && s % 2 === 0) snap();
    if (!moving) break;
  }
  for (let i = 0; i < N; i++) if (!gone[i] && y[i] < RK.hog) { gone[i] = true; note(steps, 's', 0, x[i], y[i]); }
  if (rec) snap();
  const out = { st: [], steps, kept: !gone[k] };
  for (let i = 0; i < N; i++) if (!gone[i]) out.st.push([r2(x[i]), r2(y[i]), i === k ? own : st[i][2]]);
  if (rec) { out.frames = frames; out.ev = ev; out.gone = gone; }
  return out;
}
export function create(type, rng) { return { type, v: 1, st: [], n: { X: 0, O: 0 }, last: null }; }
export const rkOk = m => !!m && typeof m === 'object' && !Array.isArray(m) && Object.keys(m).length === 3 && Number.isInteger(m.x) && Number.isInteger(m.a) && Number.isInteger(m.p)
  && m.x >= RK.x0 && m.x <= RK.x1 && m.a >= RK.a0 && m.a <= RK.a1 && m.p >= 1 && m.p <= 100;
// A throw worked out on a copy (the rules' and the computer's): the stones after, each side's count in the ring, who it takes the square for.
export function rkTry(c, st, p, m, rec) {
  const lift = rkLift(c, st, p), base = lift < 0 ? st : st.filter((s, i) => i !== lift);
  const r = rkRun(c, base, p === 'X' ? 1 : 2, m.x, m.a, m.p, rec), n = rkCount(c, r.st), q = other(p);
  r.lift = lift; r.n = n; r.w = n[p] >= c.goal ? p : n[q] >= c.goal ? q : null;
  return r;
}
export function apply(mini, p, m, rng, idx) {
  if (!rkOk(m)) return { ok: false, reason: 'bad' };
  const c = rkCfg(mini), q = other(p), was = mini.st.map(s => s.slice()), from = rkCount(c, mini.st);
  const r = rkTry(c, mini.st, p, m, false);
  mini.st = r.st; mini.n[p]++;
  mini.last = { by: p, x: m.x, a: m.a, p: m.p, was, lift: r.lift, from, to: r.n, kept: r.kept, steps: r.steps };
  if (r.w === p) return { ok: true, outcome: 'win', note: 'ring' };
  if (r.w) return { ok: true, outcome: 'win', winner: q, note: 'gift' };
  if (mini.n.X >= c.maxTurns && mini.n.O >= c.maxTurns) {
    mini.last.out = true;
    if (r.n.X === r.n.O) return { ok: true, outcome: 'draw', note: 'tie' };
    return r.n[p] > r.n[q] ? { ok: true, outcome: 'win', note: 'ahead' } : { ok: true, outcome: 'win', winner: q, note: 'ahead' };
  }
  return { ok: true, outcome: 'continue', note: 'throw' };
}
// The throws still to come before the square ends on the count (each side's own share).
export function rkLeft(mini, c) { c = c || rkCfg(mini); return Math.max(0, c.maxTurns - mini.n.X) + Math.max(0, c.maxTurns - mini.n.O); }
export function timeoutClose(mini, p) { return null; }          // (a move is one throw: nothing is ever under way)
export function publicView(mini) { return JSON.parse(JSON.stringify(mini)); }   // (nothing hidden)
export function randomMove(mini, p, rng, from, empties) { return { x: RK.x0 + Math.floor(rng() * (RK.x1 - RK.x0 + 1)), a: 700 + Math.floor(rng() * 401), p: 55 + Math.floor(rng() * 40) }; }
// The flash: the throw, the stones before it and the settings the motion needs, so the view and the sounds play it
// again from the flash alone.
export function moveFlash(m, p, range, bjFrom, mini, flash) {
  const c = rkCfg(mini);
  flash.rk = Object.assign(JSON.parse(JSON.stringify(mini.last)), { cfg: { goal: c.goal, stones: c.stones, ringR: c.ringR, rs: c.rs, friction: c.friction, power: c.power } });
}
export const rkMs = s => RKT.pre + s.steps / RK.hz * 1000;
export function flashMs(f, winLen, won) { return f.rk ? rkMs(f.rk) + RKT.hold + (won ? RKT.win : 0) : 0; }
