// Knockout: the rules (pure: no page, no clock, no chance; the server runs the same code).
// One round table for both, seen from above, with no rim: its middle (KO.c, KO.c), its radius the setting `tableR`.
// Each player starts with `discs` discs dealt on their own half (koStart). A move is
// one flick of one of the mover's own discs, { k, a, p }: `k` the disc (its number in `ds`, which never changes), `a`
// its direction in tenths of a degree (0 along +x, 900 up the table, 0 to 3599) and `p` its power, 1 to 100. Discs
// slide, slowed evenly by the table, and knock each other on along the line through their centres (equal weights). A
// disc whose middle goes over the table's edge has fallen off and is gone for good (`ds[i]`: [x, y] to 1/100, or 0
// once gone; the first `discs` are X's). Once all rests: a player with no disc left has lost the square (the mover
// too, if only theirs are gone); both players' last discs gone at once is a draw. `maxTurns` flicks each without
// that end it for whoever has more discs left, level a draw (the square resets). The motion is fixed steps (KO.hz a
// second) of plain arithmetic (+ - * / and sqrt; the direction by dsin/dcos, never Math.sin), the same to the last
// bit on every phone and the server: nothing hidden, nothing by chance, and the move shows at once online. A player
// alone in the square can knock every disc of the other's off, so it can always be won alone.
import { needRng, randInt } from '../../core/random.js';
import { tune, tuneLive } from '../../core/tune.js';
import { other } from '../../core/util.js';
import { dcos, dsin } from '../ringking/rules.js';

export const KO = { c: 60, hz: 120, cap: 1200, e: 0.9, eRail: 0.5, v0: 115, mu: 85, pmin: 5 };
export const KOT = { pre: 240, hold: 380, win: 500 };             // ms: the wind-up, the result, a win's moment
const r2 = v => Math.round(v * 100) / 100 + 0;
const DEG10 = 0.0017453292519943296;
export function koCfg(mini) {
  const t = tune(mini), num = (v, d, lo, hi) => { const x = Number(v); return Number.isFinite(x) ? Math.max(lo, Math.min(hi, x)) : d; };
  return { rail: Math.round(num(t.rail, 1, 0, 3)), discs: Math.round(num(t.discs, 3, 2, 4)), maxTurns: Math.round(num(t.maxTurns, 10, 4, 30)), R: num(t.tableR, 52, 40, 58), edge: num(t.edge, 10, 7, 30), rd: num(t.discR, 6.5, 5, 8), friction: num(t.friction, 100, 50, 200), power: num(t.power, 100, 60, 140), t };
}
// The start: X's discs dealt at random on the bottom half of the table (whole units, at least `edge` inside the rim
// line, clear of the middle line and of each other), O's the same turned half way round the table: the same for both,
// and different every square.
export function koStart(c, rng) {
  const n = c.discs, out = [], lim = c.R - c.edge, gap = 2 * c.rd + 3;
  for (let tries = 0; out.length < n && tries < 400; tries++) {
    const x = randInt(rng, 2 * lim + 1) - lim, y = -(c.rd + 3 + randInt(rng, Math.max(1, Math.floor(lim - c.rd - 2))));
    if (x * x + y * y > lim * lim) continue;
    if (out.some(q => (q[0] - x) ** 2 + (q[1] - y) ** 2 < gap * gap) || out.some(q => (q[0] + x) ** 2 + (q[1] + y) ** 2 < gap * gap)) continue;
    out.push([x, y]);
  }
  while (out.length < n) out.push([(out.length - (n - 1) / 2) * (gap + 4), -c.R * 0.5]);   // (never needed at the settings' sizes: a plain row)
  return out.map(q => [KO.c + q[0], KO.c + q[1]]).concat(out.map(q => [KO.c - q[0], KO.c - q[1]]));
}
// The rail is up for each player's own first `rail` flicks in the square (no disc can be knocked off by them).
export const koShut = (mini, c, p) => (mini.n && mini.n[p] || 0) < c.rail;
export const koCfgFor = (mini, p) => { const c = koCfg(mini); if (koShut(mini, c, p)) c.shut = true; return c; };
export const koSide = (c, i) => (i < c.discs ? 'X' : 'O');
export function koCount(c, ds) { const n = { X: 0, O: 0 }; ds.forEach((d, i) => { if (d) n[koSide(c, i)]++; }); return n; }
export const koMine = (c, ds, p) => ds.map((d, i) => (d && koSide(c, i) === p ? i : -1)).filter(i => i >= 0);
// One flick played out from the discs `ds` (0: gone): disc `idx` leaves at angle `a` and power `p`. Returns `ds`
// after, `steps`, and with `rec`: `frames` (every second step: each disc's place, flat; a disc gone is at -999) and
// `ev` ([step, kind, speed, x, y]: 'c' two discs meeting, 'o' a disc over the edge).
export function koRun(c, ds, idx, a, p, rec) {
  const N = ds.length, dt = 1 / KO.hz, dec = KO.mu * c.friction / 100 * dt, rr = 2 * c.rd, R2 = c.R * c.R;
  const x = new Array(N).fill(0), y = new Array(N).fill(0), vx = new Array(N).fill(0), vy = new Array(N).fill(0), gone = ds.map(d => !d);
  for (let i = 0; i < N; i++) if (ds[i]) { x[i] = ds[i][0]; y[i] = ds[i][1]; }
  const v = KO.v0 * c.power / 100 * Math.max(KO.pmin, Math.min(100, p)) / 100;
  vx[idx] = v * dcos(a * DEG10); vy[idx] = v * dsin(a * DEG10);
  const frames = rec ? [] : null, ev = rec ? [] : null;
  const note = (s, kind, sp, ex, ey, who) => { if (ev && ev.length < 60) ev.push([s, kind, Math.round(sp), r2(ex), r2(ey), who]); };
  const snap = () => { const f = new Array(N * 2); for (let i = 0; i < N; i++) { f[2 * i] = gone[i] ? -999 : r2(x[i]); f[2 * i + 1] = gone[i] ? -999 : r2(y[i]); } frames.push(f); };
  let steps = 0;
  if (rec) snap();
  for (let s = 1; s <= KO.cap; s++) {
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
      const imp = -(1 + KO.e) * vn / 2;
      vx[i] -= imp * nx; vy[i] -= imp * ny; vx[j] += imp * nx; vy[j] += imp * ny;
      moving = true; if (-vn > 6) note(s, 'c', -vn, x[i] + nx * c.rd, y[i] + ny * c.rd, -1);
    }
    for (let i = 0; i < N; i++) {
      if (gone[i]) continue;
      const dx = x[i] - KO.c, dy = y[i] - KO.c;
      if (c.shut) {                                                 // the rail is up: a disc bounces off the edge
        const lim = c.R - c.rd, d2 = dx * dx + dy * dy;
        if (d2 > lim * lim) { const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, vn = vx[i] * nx + vy[i] * ny; x[i] = KO.c + nx * lim; y[i] = KO.c + ny * lim; if (vn > 0) { vx[i] -= (1 + KO.eRail) * vn * nx; vy[i] -= (1 + KO.eRail) * vn * ny; if (vn > 6) note(s, 'w', vn, x[i], y[i], i); } }
      } else if (dx * dx + dy * dy > R2) { gone[i] = true; note(s, 'o', Math.sqrt(vx[i] * vx[i] + vy[i] * vy[i]), x[i], y[i], i); vx[i] = 0; vy[i] = 0; }
    }
    if (rec && s % 2 === 0) snap();
    if (!moving) break;
  }
  if (rec) snap();
  const out = { ds: ds.map((d, i) => (gone[i] ? 0 : [r2(x[i]), r2(y[i])])), steps };
  if (rec) { out.frames = frames; out.ev = ev; }
  return out;
}
export function create(type, rng) { const c = koCfg({ type, tune: tuneLive(type) }); return { type, v: 1, ds: koStart(c, needRng(rng)), n: { X: 0, O: 0 }, last: null }; }
export const koOk = (m, c, ds, p) => !!m && typeof m === 'object' && !Array.isArray(m) && Object.keys(m).length === 3 && Number.isInteger(m.k) && Number.isInteger(m.a) && Number.isInteger(m.p)
  && m.k >= 0 && m.k < ds.length && !!ds[m.k] && koSide(c, m.k) === p && m.a >= 0 && m.a < 3600 && m.p >= 1 && m.p <= 100;
// Who a flick's outcome takes the square for: null (play on), 'X', 'O' or 'draw'.
export function koEnd(c, ds, p) {
  const q = other(p);
  const n = koCount(c, ds); return !n.X && !n.O ? 'draw' : !n[q] ? p : !n[p] ? q : null;
}
export function apply(mini, p, m, rng, idx) {
  const c = koCfgFor(mini, p);
  if (!koOk(m, c, mini.ds, p)) return { ok: false, reason: 'bad' };
  const q = other(p), was = mini.ds.map(d => (d ? d.slice() : 0)), from = koCount(c, mini.ds);
  const r = koRun(c, mini.ds, m.k, m.a, m.p, false);
  mini.ds = r.ds; mini.n[p]++;
  const to = koCount(c, r.ds), end = koEnd(c, r.ds, p);
  mini.last = { by: p, k: m.k, a: m.a, p: m.p, was, from, to, steps: r.steps };
  if (c.shut) mini.last.shut = true;
  if (end === 'draw') return { ok: true, outcome: 'draw', note: 'tie' };
  if (end === p) return { ok: true, outcome: 'win', note: 'cleared' };
  if (end) return { ok: true, outcome: 'win', winner: q, note: 'gift' };
  if (mini.n.X >= c.maxTurns && mini.n.O >= c.maxTurns) {
    mini.last.out = true;
    if (to.X === to.O) return { ok: true, outcome: 'draw', note: 'tie' };
    return to[p] > to[q] ? { ok: true, outcome: 'win', note: 'ahead' } : { ok: true, outcome: 'win', winner: q, note: 'ahead' };
  }
  return { ok: true, outcome: 'continue', note: 'flick' };
}
export function koLeft(mini, c) { c = c || koCfg(mini); return Math.max(0, c.maxTurns - mini.n.X) + Math.max(0, c.maxTurns - mini.n.O); }
export function timeoutClose(mini, p) { return null; }          // (a move is one flick: nothing is ever under way)
export function publicView(mini) { return JSON.parse(JSON.stringify(mini)); }   // (nothing hidden)
export function randomMove(mini, p, rng, from, empties) { const c = koCfg(mini); return { k: from(koMine(c, mini.ds, p)), a: Math.floor(rng() * 3600), p: 30 + Math.floor(rng() * 60) }; }
export function moveFlash(m, p, range, bjFrom, mini, flash) {
  const c = koCfg(mini);
  flash.ko = Object.assign(JSON.parse(JSON.stringify(mini.last)), { cfg: Object.assign({ discs: c.discs, R: c.R, rd: c.rd, friction: c.friction, power: c.power }, mini.last.shut ? { shut: true } : null) });
}
export const koMs = s => KOT.pre + s.steps / KO.hz * 1000;
export function flashMs(f, winLen, won) { return f.ko ? koMs(f.ko) + KOT.hold + (won ? KOT.win : 0) : 0; }
