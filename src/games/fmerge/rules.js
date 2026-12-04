// Fruit Merge: the rules (pure: no page, no clock; the server runs the same code).
// ONE JAR FOR BOTH. A turn is one drop: the mover is handed a small fruit (its kind from the square's public seed and
// the drop's number, `fmKind`: on show before the drop, and the one after it too) and lets it go somewhere along the
// top of the jar (the move, `{ x }`: 0..1000, thousandths of the way from the left wall to the right). It falls, rolls
// and settles; two fruit of the same kind that touch merge into one of the next kind up (FM.R: eight kinds, the
// biggest never merges), which can set off more merges. Every merge the drop causes scores for the mover, the chain's
// too (`p2`..`p8`: the points for making each kind). Each player has `turns` drops here; a player out of drops cannot
// play here (canMove), and the square ends as soon as it is decided: a player out of drops with the other ahead loses
// it; both out: the more points wins, level points are a draw (the square resets, note 'tie').
// THE JAR NEVER OVERFLOWS: its walls go on up past the rim, so fruit piled over the rim just stands there (with the
// drops a square can have, at most 8 each of the 4 smallest kinds on 10 to begin with in a jar 80 wide, it stays under the rim).
// THE PHYSICS is a fixed-step simulation in plain arithmetic (+ - * / and sqrt: the same on every phone and the server),
// every fruit in a fixed order, a fixed number of passes a step: gravity, then the overlaps pushed apart (a bigger fruit
// gives way less), the speed read back from where each fruit ended up. A drop runs until nothing moves (FM.rest steps
// in a row under FM.still) or FM.cap steps, then the jar is kept in whole units (FM.Q to a unit) until the next drop,
// which starts from exactly that: so a drop is its `x` alone, and anyone can play it again from the jar before it
// (fmReplay: the view's frames and merges).
import { makeRng, needRng, randInt } from '../../core/random.js';
import { tune, tuneLive } from '../../core/tune.js';

export const FM = { h: 120, Q: 100, hz: 60, iters: 8, g: 520, grow: 7, cap: 420, min: 24, still: 0.02, rest: 14, vmax: 420, slide: 0.9, touch: 0.35, hold: 650,
  R: [5.6, 7.6, 9.8, 12.2, 15, 18, 21.5, 25.5] };                 // (the jar's height; the fruit's radii, smallest first: jar units)
export const FM_KINDS = FM.R.length;
export const FM_NAMES = ['blueberry', 'cherry', 'grape', 'lime', 'orange', 'coconut', 'peach', 'melon'];
export function fmCfg(mini) {
  const t = tune(mini);
  return { w: Math.max(80, Math.min(140, t.width || 100)), turns: Math.max(1, Math.min(8, t.turns | 0)), kinds: Math.max(1, Math.min(4, t.kinds | 0)), start: Math.max(0, Math.min(10, t.start | 0)), pts: [0, t.p2, t.p3, t.p4, t.p5, t.p6, t.p7, t.p8].map(v => Math.max(0, v | 0)), t };
}
// The fruit handed out for drop number n of the square (0 the first): one of the `kinds` smallest, from the public seed.
export const fmKind = (mini, n, kinds) => Math.min(kinds - 1, Math.floor(makeRng(`fmerge:${mini.seed == null ? 0 : mini.seed}:${n}`)() * kinds));
export const fmDrops = mini => (mini.n ? mini.n.X + mini.n.O : 0);   // the drops made here so far
// Where a drop's fruit is let go: its middle, from one wall's touch to the other's.
export const fmDropX = (c, k, x) => FM.R[k] + (c.w - 2 * FM.R[k]) * Math.max(0, Math.min(1000, x)) / 1000;
// A fruit's size now: one just merged grows from the size of the fruit that made it to its own over FM.grow steps.
const rad = o => (o.age >= FM.grow ? FM.R[o.k] : FM.R[o.k - 1] + (FM.R[o.k] - FM.R[o.k - 1]) * o.age / FM.grow);

// ---- the simulation, a step at a time ----
export function fmInit(c, jar, frames) {
  return { c, s: 0, quiet: 0, nextId: jar.length, pts: 0, n: 0, ev: [], frames: frames ? [] : null, last: null,
    list: jar.map((a, i) => ({ x: a[0] / FM.Q, y: a[1] / FM.Q, vx: 0, vy: 0, k: a[2], age: FM.grow, id: i })) };
}
export function fmAdd(sim, k, x) {
  const o = { x: fmDropX(sim.c, k, x), y: -FM.R[k] - 3, vx: 0, vy: 0, k, age: FM.grow, id: sim.nextId++, drop: 1 };
  sim.list.push(o); return o;
}
export function fmStep(sim) {
  const c = sim.c, W = c.w, H = FM.h, dt = 1 / FM.hz, list = sim.list, n = list.length, now = [];
  const px = new Array(n), py = new Array(n), rr = new Array(n), hit = new Array(n).fill(false);
  for (let i = 0; i < n; i++) {
    const o = list[i];
    if (o.age < FM.grow) o.age++;
    rr[i] = rad(o); px[i] = o.x; py[i] = o.y;
    o.vy += FM.g * dt; o.x += o.vx * dt; o.y += o.vy * dt;
  }
  for (let it = 0; it < FM.iters; it++) {
    for (let i = 0; i < n; i++) {
      const a = list[i], ra = rr[i];
      for (let j = i + 1; j < n; j++) {
        const b = list[j], lim = ra + rr[j], dx = b.x - a.x, dy = b.y - a.y, q = dx * dx + dy * dy;
        if (q >= lim * lim) continue;
        hit[i] = hit[j] = true;
        const ma = ra * ra, mb = rr[j] * rr[j], sa = mb / (ma + mb), sb = ma / (ma + mb);   // (the bigger fruit gives way less)
        if (q === 0) { a.y -= lim * sa; b.y += lim * sb; continue; }
        const d = Math.sqrt(q), push = (lim - d) / d, ax = dx * push, ay = dy * push;
        a.x -= ax * sa; a.y -= ay * sa; b.x += ax * sb; b.y += ay * sb;
      }
    }
    for (let i = 0; i < n; i++) {
      const o = list[i], r = rr[i];
      if (o.x < r) { o.x = r; hit[i] = true; } else if (o.x > W - r) { o.x = W - r; hit[i] = true; }
      if (o.y > H - r) { o.y = H - r; hit[i] = true; }
    }
  }
  let mv = 0, growing = false;
  for (let i = 0; i < n; i++) {
    const o = list[i], dx = o.x - px[i], dy = o.y - py[i], f = hit[i] ? FM.slide : 1;
    mv = Math.max(mv, dx < 0 ? -dx : dx, dy < 0 ? -dy : dy);
    o.vx = dx / dt * f; o.vy = dy / dt * f;
    const v2 = o.vx * o.vx + o.vy * o.vy;
    if (v2 > FM.vmax * FM.vmax) { const k = FM.vmax / Math.sqrt(v2); o.vx *= k; o.vy *= k; }
    if (o.drop && hit[i]) { o.drop = 0; now.push({ s: sim.s + 1, kind: 'land', x: o.x, y: o.y, k: o.k }); }
    if (o.age < FM.grow) growing = true;
  }
  // the merges: two of a kind touching, both full grown, each fruit once a step, in the list's order
  const gone = new Array(n).fill(false);
  let merged = false;
  for (let i = 0; i < n; i++) {
    const a = list[i];
    if (gone[i] || a.k >= FM_KINDS - 1 || a.age < FM.grow) continue;
    for (let j = i + 1; j < n; j++) {
      const b = list[j];
      if (gone[j] || b.k !== a.k || b.age < FM.grow) continue;
      const lim = rr[i] + rr[j] + FM.touch, dx = b.x - a.x, dy = b.y - a.y;
      if (dx * dx + dy * dy > lim * lim) continue;
      gone[j] = true; merged = true;
      const k = a.k + 1, pts = c.pts[k] || 0;
      list[i] = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, vx: (a.vx + b.vx) / 2, vy: (a.vy + b.vy) / 2, k, age: 0, id: sim.nextId++ };
      sim.n++; sim.pts += pts; growing = true;
      now.push({ s: sim.s + 1, kind: 'merge', x: list[i].x, y: list[i].y, k, n: sim.n, pts, id: list[i].id });
      break;
    }
  }
  if (merged) sim.list = list.filter((o, i) => !gone[i]);
  sim.s++; sim.last = now; for (const e of now) sim.ev.push(e);
  sim.quiet = !growing && mv < FM.still ? sim.quiet + 1 : 0;
  if (sim.frames) sim.frames.push(sim.list.map(o => [o.x, o.y, o.k, rad(o), o.id]));
  return sim;
}
export const fmOver = sim => sim.s >= FM.cap || (sim.s >= FM.min && sim.quiet >= FM.rest);
// The jar at rest, in whole units, in a fixed order (bottom first, then left to right) for the next drop.
export function fmRest(sim) {
  const rest = sim.list.map(o => [Math.round(o.x * FM.Q), Math.round(o.y * FM.Q), o.k]);
  rest.sort((a, b) => b[1] - a[1] || a[0] - b[0] || a[2] - b[2]);
  return rest;
}
// A whole drop run through: from the jar (whole units), a fruit of kind k let go at x. Returns the jar at rest, the
// points and merges it made, its events ([{ s, kind: 'land' | 'merge', x, y, k, n, pts }]), its steps and time (ms at
// Normal), and its frames when asked ([[x, y, kind, radius, id]...] a step).
export function fmSim(c, jar, k, x, frames) {
  const sim = fmInit(c, jar, frames);
  fmAdd(sim, k, x);
  while (!fmOver(sim)) fmStep(sim);
  return { jar: fmRest(sim), pts: sim.pts, n: sim.n, events: sim.ev, steps: sim.s, ms: Math.round(sim.s * 1000 / FM.hz), frames: sim.frames };
}
export function create(type, rng) {
  const r = needRng(rng), mini = { type, v: 1, seed: randInt(r, 1e9), jar: [], score: { X: 0, O: 0 }, n: { X: 0, O: 0 }, last: null };
  const c = fmCfg(Object.assign({ tune: tuneLive(type) }, mini));
  for (let i = 0; i < c.start; i++) mini.jar = fmSim(c, mini.jar, randInt(r, c.kinds), randInt(r, 1001), false).jar;   // (the fruit it starts with: let go one by one; what they merge into is nobody's)
  return mini;
}
export const fmMove = m => (m && typeof m === 'object' && Number.isInteger(m.x) && m.x >= 0 && m.x <= 1000 ? { x: m.x } : null);
export const fmLeft = (mini, p) => Math.max(0, fmCfg(mini).turns - mini.n[p]);   // p's drops still to make here
export function canMove(mini, p) { return fmLeft(mini, p) > 0; }
export function apply(mini, p, m, rng, idx) {
  const c = fmCfg(mini), mv = fmMove(m), o = p === 'X' ? 'O' : 'X';
  if (!mv) return { ok: false, reason: 'bad' };
  if (mini.n[p] >= c.turns) return { ok: false, reason: 'nodrops' };
  const k = fmKind(mini, fmDrops(mini), c.kinds), from = mini.jar.map(a => a.slice()), res = fmSim(c, from, k, mv.x, false), before = mini.score[p];
  mini.jar = res.jar; mini.score[p] = before + res.pts; mini.n[p] += 1;
  mini.last = { by: p, x: mv.x, k, from, pts: res.pts, n: res.n, before, after: mini.score[p], ms: res.ms, steps: res.steps };
  const outP = mini.n[p] >= c.turns, outO = mini.n[o] >= c.turns, sp = mini.score[p], so = mini.score[o];
  if (outP && outO) return sp === so ? { ok: true, outcome: 'draw', note: 'tie' } : { ok: true, outcome: 'win', winner: sp > so ? p : o, note: 'most' };
  if (outO && sp > so) return { ok: true, outcome: 'win', winner: p, note: 'ahead' };   // (the other side has no drop left to answer with)
  if (outP && so > sp) return { ok: true, outcome: 'win', winner: o, note: 'ahead' };
  return { ok: true, outcome: 'continue', note: res.pts > 0 ? 'merged' : 'none' };
}
export function publicView(mini) { return JSON.parse(JSON.stringify(mini)); }   // (nothing hidden: the jar, the seed and so every fruit to come are on show)
export function randomMove(mini, p, rng) { return { x: randInt(needRng(rng), 1001) }; }
export function moveFlash(m, p, range, bjFrom, mini, flash) {
  const l = mini.last, c = fmCfg(mini);
  flash.fm = { by: p, x: l.x, k: l.k, from: l.from.map(a => a.slice()), pts: l.pts, n: l.n, before: l.before, after: l.after, ms: l.ms, w: c.w, pv: c.pts.slice(), score: { X: mini.score.X, O: mini.score.O }, left: { X: fmLeft(mini, 'X'), O: fmLeft(mini, 'O') } };
}
// The drop's frames and events, worked out again from the flash (the same as the server's).
export function fmReplay(g) { return fmSim({ w: g.w, pts: g.pv }, g.from, g.k, g.x, true); }
export function flashMs(f, winLen, won) { return (f.fm ? f.fm.ms : 1500) + FM.hold + (won ? 500 : 0); }
