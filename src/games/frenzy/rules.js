// Fish Frenzy: the rules (pure: no page, no clock; the server runs the same code).
// Each player has their own sea and their own fish. A move is ONE timed round, played in real time on the mover's
// phone: the fish swims towards the finger's place; other fish swim across from the sides, of five sizes. Touching a
// fish SMALLER than yours eats it: its points are yours and your fish grows (so bigger fish become food); touching a
// fish as big as yours or bigger ends the round there (what was earned stands). The round also ends when its time is
// up or the goal is reached.
// How the square is won is a setting (`win`):
//   'points' (the default): every round starts with a small fish; a round's points add to the player's total; first
//     to `target` points.
//   'size': the fish keeps its size from round to round (its growth is the total), but a round that ends in a bigger
//     fish's mouth costs `shrink`% of it; first to grow to size `sizeTarget`.
// Equal turns (`even`, off by default): a player who gets there having played a round more than the other does not
// take the square yet (`mini.final = { by, total }`, note `reached`; their round plays on to its end, so they can run
// the total up); the other player gets one round to answer: a higher total takes it (`passed`), level is a draw
// (`tie`, the square resets), lower leaves it with the first (`held`, with `winner`). An answer never made is taken by
// the leader's next move there (`unanswered`).
// A round is worked out here in fixed steps of whole-number arithmetic (FF.hz a second, places in hundredths of a
// unit), so the same inputs give the same round everywhere: the phone sends where the finger was, step by step (the
// log), with what it says came of it, and the server plays it through again and takes the result only when it is the
// same (frenzyCheck; core/verify.js holds the round to the time the turn has lasted). The fish of a round come from
// the square's seed, the player and the round's number, so the server has them too, and no two rounds are alike (the
// second player learns nothing from watching the first).
import { gaussOf, makeRng, needRng, randInt } from '../../core/random.js';
import { tune } from '../../core/tune.js';
import { fingLog, fingUnlog } from '../shared/finger.js';

// W, H: the sea, in units; Q: a unit in the sim's whole numbers; every: the finger is read every 2 steps; r0: the
// player's fish at no growth (its body's half height, units); rmax: the biggest it is drawn and reckoned; R: the five
// sizes of the other fish; val: what eating each is worth; fast: each size's share of the fish speed (the small ones
// dart, the giants cruise); long: a body is this many times as long as it is tall (touches are reckoned so); eat,
// bite: how near a touch is, as a share of the two sizes together (a meal is taken from a little further than a
// bigger fish bites: generous both ways); warn: a fish is on its way this long before it shows at the edge (ms);
// rep: someone else's round replays this many times as fast; end: a round's last moment on show, ms, by how it ended.
export const FF = { W: 100, H: 120, Q: 100, hz: 60, every: 2, r0: 3.9, top: 8.6, rmax: 11, R: [2.3, 3.7, 5.2, 7, 9], val: [1, 2, 3, 5, 8], fast: [1.25, 1.1, 1, 0.85, 0.7], long: 1.3, eat: 0.95, bite: 0.7, warn: 700, grace: 500, rep: 1.5, replayMax: 14000, pre: 250, end: { eaten: 900, time: 600, top: 800, stop: 300 }, slackSteps: 4 };
export const FF_ENDS = ['eaten', 'time', 'top', 'stop'];
const other = p => (p === 'X' ? 'O' : 'X');
const num = (v, d) => (Number.isFinite(Number(v)) ? Number(v) : d);
export function frenzyCfg(mini) {
  const t = tune(mini), lv = sfx => ({ react: Math.max(2, Math.round(num(t['aiReact' + sfx], 280) * FF.hz / 1000)), err: Math.max(0, num(t['aiErr' + sfx], 3)), care: Math.max(0, Math.min(1, num(t['aiCare' + sfx], 80) / 100)) });
  return { win: t.win === 'size' ? 'size' : 'points', target: Math.max(1, Math.round(num(t.target, 120))), sizeTarget: Math.max(1, Math.round(num(t.sizeTarget, 80))), secs: Math.max(3, num(t.secs, 15)), speed: Math.max(10, num(t.speed, 60)), fish: Math.max(4, num(t.fish, 26)), rate: Math.max(0.3, num(t.rate, 3)),
    small: Math.max(0, Math.min(100, num(t.small, 45))), big: Math.max(0, Math.min(100, num(t.big, 28))), grow: Math.max(0, Math.round(num(t.grow, 14))), shrink: Math.max(0, Math.min(100, num(t.shrink, 50))), even: t.even === 'on', ai: { normal: lv(''), hard: lv('Hard'), easy: lv('Easy') } };
}
export const frenzyTarget = (mini, c) => { c = c || frenzyCfg(mini); return c.win === 'size' ? c.sizeTarget : c.target; };
export const frenzyMaxSteps = c => Math.round(c.secs * FF.hz);
// The player's fish at growth g (the points eaten that count towards its size): its half height, in the sim's numbers.
// By points every point grows it `grow`; by size it grows evenly from r0 to FF.top (just under the biggest fish, which
// stay a danger to the end) over the sizes to the target.
export const frenzyR = (c, g) => Math.min(FF.rmax * FF.Q, FF.r0 * FF.Q + (c.win === 'size' ? Math.floor((FF.top - FF.r0) * FF.Q * g / c.sizeTarget) : c.grow * g));
// The total a round stops at: the target; in an answering round one more than the leader's total; with equal turns,
// for the player who would be a round ahead, none (their round plays on).
export function frenzyGoal(mini, p, c) {
  c = c || frenzyCfg(mini); const q = other(p), tg = frenzyTarget(mini, c);
  if (mini.final && mini.final.by === q) return mini.final.total + 1;
  if (c.even && mini.tries[p] >= mini.tries[q]) return 1e9;
  return tg;
}
// The fish of p's round k: [{ n (the step it sets out), t (its size, 0-4), dir (1: from the left), v (a step, in the
// sim's numbers), x0, y0, amp, P, ph (its bob: a triangle wave of amp over P steps) }], in the order they set out. A
// fish sets out off the edge, FF.warn before it shows.
export function frenzyFish(mini, p, k, c) {
  c = c || frenzyCfg(mini);
  const rng = makeRng(`ff:${mini.seed}:${p}:${k == null ? mini.tries[p] : k}`), out = [], Q = FF.Q, max = frenzyMaxSteps(c), warn = Math.round(FF.warn * FF.hz / 1000);
  const mid = Math.max(0, 100 - c.small - c.big), w = [c.small, mid * 0.6, mid * 0.4, c.big * 0.6, c.big * 0.4], sum = w.reduce((a, b) => a + b, 0) || 1;
  let n = Math.round(FF.grace * FF.hz / 1000) - warn;
  for (let i = 0; i < 400 && n < max; i++) {
    let u = rng() * sum, t = 0; while (t < 4 && u >= w[t]) { u -= w[t]; t++; }
    if (i < 3) t = 0;                                              // (the first three are always food: a round never starts with nothing to eat)
    const r = Math.round(FF.R[t] * Q), dir = rng() < 0.5 ? 1 : -1, v = Math.max(4, Math.round(c.fish * Q / FF.hz * FF.fast[t] * (0.7 + 0.6 * rng())));
    const y0 = Math.round((r / Q + 3 + rng() * (FF.H - 2 * (r / Q + 3))) * Q), amp = Math.round(rng() * 5 * Q), P = 90 + randInt(rng, 120), ph = randInt(rng, P);
    const edge = Math.round(r * FF.long * 1.25);                   // (its body and tail just out of sight)
    out.push({ n: Math.max(0, n), t, r, dir, v, x0: (dir > 0 ? -edge : FF.W * Q + edge) - dir * v * warn, y0, amp, P, ph });
    n += Math.max(4, Math.round(FF.hz / c.rate * (0.55 + 0.9 * rng())));
  }
  return out;
}
// Where a fish is at step n: [x, y].
export function frenzyAt(f, n) {
  const k = n - f.n, u = ((k + f.ph) % f.P + f.P) % f.P, tri = (u < f.P / 2 ? u : f.P - u) * 4 - f.P;   // -P..P
  return [f.x0 + f.dir * f.v * k, f.y0 + Math.round(f.amp * tri / f.P)];
}
// A round of p's from the square as it stands: the fish in the middle of the sea, the others still to come.
export function frenzyStart(mini, p) {
  const c = frenzyCfg(mini), Q = FF.Q, g0 = c.win === 'size' ? mini.total[p] : 0;
  return { type: 'frenzy', p, c, g0, from: mini.total[p], goal: frenzyGoal(mini, p, c), list: frenzyFish(mini, p, null, c), si: 0, fish: [], x: FF.W * Q / 2, y: FF.H * Q / 2, px: FF.W * Q / 2, py: FF.H * Q / 2, tx: FF.W * Q / 2, ty: FF.H * Q / 2,
    hv: Math.max(1, Math.round(c.speed * Q / FF.hz)), n: 0, got: 0, ate: 0, end: null, by: null, ev: [], max: frenzyMaxSteps(c) };
}
export const frenzySize = sim => frenzyR(sim.c, sim.g0 + sim.got);   // the player's fish now
export const frenzyNow = sim => (sim.c.win === 'size' ? sim.g0 + sim.got : sim.from + sim.got);   // the player's total as the round stands
export const frenzyCell = (x, y) => Math.max(0, Math.min(FF.H, Math.round(y))) * (FF.W + 1) + Math.max(0, Math.min(FF.W, Math.round(x)));   // a place in the sea (whole units) as the log's number
// Whether the player's fish (at x, y, half height R) touches fish f at (fx, fy), within `k` of their sizes together.
export function frenzyTouch(x, y, R, fx, fy, r, k) { const dx = (fx - x) / FF.long, dy = fy - y, d = (R + r) * k; return dx * dx + dy * dy < d * d; }
// One step: `cell` (a place, or null) is where the finger is from this step on. sim.ev: what happened this step
// ([kind, fish, x, y]: 'eat', 'grow' (a size of fish has just become food), 'eaten'), for the drawing and the sounds.
export function frenzyStep(sim, cell) {
  sim.ev = [];
  if (sim.end) return sim;
  const Q = FF.Q;
  if (cell != null) { sim.tx = (cell % (FF.W + 1)) * Q; sim.ty = Math.min(FF.H, Math.floor(cell / (FF.W + 1))) * Q; }
  sim.px = sim.x; sim.py = sim.y;
  const dx = sim.tx - sim.x, dy = sim.ty - sim.y, d = Math.sqrt(dx * dx + dy * dy);
  if (d <= sim.hv) { sim.x = sim.tx; sim.y = sim.ty; } else { sim.x += Math.round(dx * sim.hv / d); sim.y += Math.round(dy * sim.hv / d); }
  sim.n += 1;
  while (sim.si < sim.list.length && sim.list[sim.si].n <= sim.n) { const f = sim.list[sim.si]; sim.fish.push({ f, id: sim.si, x: f.x0, y: f.y0, r: f.r, t: f.t, dir: f.dir }); sim.si++; }
  let gone = false;
  for (const o of sim.fish) {
    const at = frenzyAt(o.f, sim.n); o.x = at[0]; o.y = at[1];
    if (o.dir > 0 ? o.x - o.r * 2 > FF.W * Q : o.x + o.r * 2 < 0) { o.out = true; gone = true; continue; }
    const R = frenzySize(sim);
    if (o.r < R) {
      if (frenzyTouch(sim.x, sim.y, R, o.x, o.y, o.r, FF.eat)) {
        o.out = true; gone = true; sim.got += FF.val[o.t]; sim.ate += 1; sim.ev.push(['eat', o.id, o.x, o.y, FF.val[o.t]]);
        const R2 = frenzySize(sim); if (FF.R.some(s => s * Q >= R && s * Q < R2)) sim.ev.push(['grow', o.id, sim.x, sim.y]);
      }
    } else if (frenzyTouch(sim.x, sim.y, R, o.x, o.y, o.r, FF.bite)) { sim.end = 'eaten'; sim.by = o.id; sim.ev.push(['eaten', o.id, sim.x, sim.y]); return sim; }
  }
  if (gone) sim.fish = sim.fish.filter(o => !o.out);
  if (frenzyNow(sim) >= sim.goal) sim.end = 'top';
  else if (sim.n >= sim.max) sim.end = 'time';
  return sim;
}
export const frenzyLog = fingLog;
export const frenzyUnlog = (str, steps) => fingUnlog(str, steps, (FF.W + 1) * (FF.H + 1) - 1);
// A round played through from its inputs ([step, place] pairs): the same steps the phone took.
export function frenzyReplay(mini, p, log, steps) {
  const sim = frenzyStart(mini, p);
  let k = 0;
  while (sim.n < steps && !sim.end) { let d = null; if (k < log.length && log[k][0] === sim.n) d = log[k++][1]; frenzyStep(sim, d); }
  return sim;
}
// A round as sent, played through again: { why } (refused: 'bad', 'replay') or { why: null, sim, end }.
export function frenzyCheck(mini, p, m) {
  if (!m || typeof m !== 'object') return { why: 'bad' };
  const steps = Number(m.steps), c = frenzyCfg(mini);
  if (!Number.isInteger(steps) || steps < 1 || steps > frenzyMaxSteps(c) + FF.slackSteps || !FF_ENDS.includes(m.end)) return { why: 'bad' };
  const log = frenzyUnlog(m.log, steps);
  if (!log) return { why: 'bad' };
  const sim = frenzyReplay(mini, p, log, steps), end = sim.end || 'stop';   // (not ended by its last step: the round was left there; what it ate stands)
  if (sim.n !== steps || m.end !== end || Number(m.n) !== sim.got) return { why: 'replay' };
  return { why: null, sim, end };
}
// The square as it was before a round (for its replay).
export function frenzyBefore(mini, b) { const m = JSON.parse(JSON.stringify(mini)); m.total[b.by] = b.from; m.tries[b.by] = b.try; m.final = b.fin0 || null; return m; }
export const frenzyRaw = b => (!b || b.auto ? 0 : Math.round(Number(b.steps || 0) * 1000 / FF.hz));
export const frenzyMs = b => Math.min(Math.round(frenzyRaw(b) / FF.rep), FF.replayMax);

// ---------- the square ----------
export function create(type, rng) {
  return { type, v: 1, seed: randInt(needRng(rng), 1e9), total: { X: 0, O: 0 }, tries: { X: 0, O: 0 }, final: null, last: null };   // total: each player's points (or their fish's growth, win 'size'); tries: their rounds so far
}
// One round: checked (played through again from its inputs), then what it earned goes on the total; a timed-out one
// ('auto': the server's, at the deadline) changes nothing but counts as a round.
export function apply(mini, p, m, rng, idx) {
  const c = frenzyCfg(mini), q = other(p), tg = frenzyTarget(mini, c), from = mini.total[p], fin0 = mini.final ? { by: mini.final.by, total: mini.final.total } : null;
  let to = from, last;
  if (m === 'auto') last = { by: p, auto: true, end: 'time', n: 0, ate: 0, from, to, try: mini.tries[p], win: c.win, fin0 };
  else {
    const ch = frenzyCheck(mini, p, m);
    if (ch.why) return { ok: false, reason: ch.why };
    const sim = ch.sim; let lost = 0;
    if (c.win === 'size') { to = from + sim.got; if (ch.end === 'eaten') { lost = Math.floor(to * c.shrink / 100); to -= lost; } } else to = from + sim.got;
    mini.total[p] = to;
    last = { by: p, log: m.log, steps: sim.n, end: ch.end, n: sim.got, ate: sim.ate, lost, from, to, try: mini.tries[p], win: c.win, fin0 };
  }
  mini.tries[p] += 1;
  mini.last = last;
  if (fin0 && fin0.by === p) return { ok: true, outcome: 'win', note: 'unanswered' };   // (the answer was never made: the square is the first's)
  if (fin0 && fin0.by === q) return to > fin0.total ? { ok: true, outcome: 'win', note: 'passed' } : to === fin0.total ? { ok: true, outcome: 'draw', note: 'tie' } : { ok: true, outcome: 'win', winner: q, note: 'held' };
  if (to >= tg) {
    if (c.even && mini.tries[p] > mini.tries[q]) { mini.final = { by: p, total: to }; return { ok: true, outcome: 'continue', note: 'reached' }; }
    return { ok: true, outcome: 'win', note: 'won' };
  }
  return { ok: true, outcome: 'continue', note: last.auto ? 'out' : last.end };
}
export function timeoutClose(mini, p) { return null; }          // (a round under way when the time runs out is not sent: the turn passes)
export function publicView(mini) { const c = JSON.parse(JSON.stringify(mini)); if (c.last) delete c.last.log; return c; }   // (the inputs ride the move's entry, not the square; nothing is hidden)
export function moveFlash(m, p, range, bjFrom, mini, flash) { flash.ff = Object.assign({ target: frenzyTarget(mini) }, JSON.parse(JSON.stringify(mini.last))); }
export function flashMs(f, winLen, won) { return (f.ff && !f.timeout && !f.ff.auto ? FF.pre + frenzyMs(f.ff) + (FF.end[f.ff.end] || 0) : 0) + 500 + (won ? 500 : 0); }

// ---------- the computer: a hand on the fish ----------
// Every `react` steps it LOOKS: it picks the meal worth most for the time it takes to reach (where that fish will be
// by then, aimed off by its error), leaving one that swims beside a bigger fish it has noticed; then it checks the way
// there against every bigger fish it has noticed (each is noticed with chance `care`, once, as it comes), half a
// second ahead, and if the way is not clear takes the clearest of the ways round. With nothing to eat it keeps to
// open water. Its finger's places are logged as a person's are, so its round replays through the same view.
export function frenzyHand(mini, level) { const c = frenzyCfg(mini); return c.ai[level] || c.ai.normal; }
const LOOK = [6, 12, 18, 24, 32];                                 // the steps ahead a way is checked at
export function frenzyLook(sim, rng, hand, memo) {
  const Q = FF.Q, R = frenzySize(sim), W = FF.W * Q, H = FF.H * Q, foes = [], food = [];
  for (const o of sim.fish) {
    if (!memo.has(o.id)) memo.set(o.id, { sees: rng() < hand.care, ex: gaussOf(rng) * hand.err * Q, ey: gaussOf(rng) * hand.err * Q });
    const m = memo.get(o.id);
    if (o.r >= R) { if (m.sees) foes.push(o); } else if (o.x > -o.r && o.x < W + o.r) food.push([o, m]);
  }
  const risk = (x, y, n, pad) => foes.some(o => { const a = frenzyAt(o.f, n); return frenzyTouch(x, y, R, a[0], a[1], o.r, FF.bite + pad); });
  let want = null, bestV = 0;
  for (const [o, m] of food) {
    const d0 = Math.hypot(o.x - sim.x, o.y - sim.y), k = Math.min(90, Math.round(d0 / sim.hv)), a = frenzyAt(o.f, sim.n + k);
    if (a[0] < 2 * Q || a[0] > W - 2 * Q) continue;                  // (gone by the time it gets there)
    if (risk(a[0], a[1], sim.n + k, 0.35)) continue;
    const v = FF.val[o.t] / (k + 18);
    if (v > bestV) { bestV = v; want = [a[0] + m.ex, a[1] + m.ey]; }
  }
  if (!want) want = [W / 2 + (sim.x - W / 2) * 0.5, H / 2 + (sim.y - H / 2) * 0.5];
  const clampX = x => Math.max(3 * Q, Math.min(W - 3 * Q, x)), clampY = y => Math.max(3 * Q, Math.min(H - 3 * Q, y));
  // how a way does: the first of the steps ahead at which a noticed bigger fish would have it (none: clear), and how far it ends from the meal
  const way = (tx, ty) => {
    const dx = tx - sim.x, dy = ty - sim.y, d = Math.hypot(dx, dy) || 1; let hit = 99;
    for (const k of LOOK) { const s = Math.min(d, sim.hv * k), x = sim.x + dx * s / d, y = sim.y + dy * s / d; if (risk(x, y, sim.n + k, 0.3)) { hit = k; break; } }
    const s = Math.min(d, sim.hv * 24), ex = sim.x + dx * s / d, ey = sim.y + dy * s / d;
    return { hit, far: Math.hypot(want[0] - ex, want[1] - ey) };
  };
  let pick = [clampX(want[0]), clampY(want[1])], w0 = way(pick[0], pick[1]);
  if (w0.hit < 99) {
    let bestS = w0.hit * 40 - w0.far / Q;
    for (let a = 0; a < 12; a++) {
      const ux = [1, 0.866, 0.5, 0, -0.5, -0.866, -1, -0.866, -0.5, 0, 0.5, 0.866][a], uy = [0, 0.5, 0.866, 1, 0.866, 0.5, 0, -0.5, -0.866, -1, -0.866, -0.5][a];
      for (const len of [8, 22]) {
        const tx = clampX(sim.x + ux * len * Q), ty = clampY(sim.y + uy * len * Q), w = way(tx, ty), s = w.hit * 40 - w.far / Q;
        if (s > bestS) { bestS = s; pick = [tx, ty]; }
      }
    }
    const st = way(sim.x, sim.y), ss = st.hit * 40 - st.far / Q; if (ss > bestS) pick = [sim.x, sim.y];
  }
  return frenzyCell(pick[0] / Q, pick[1] / Q);
}
export function frenzyAi(mini, p, rng, hand) {
  hand = hand || frenzyHand(mini, 'normal');
  const sim = frenzyStart(mini, p), pairs = [], memo = new Map();
  let cur = null;
  while (!sim.end) {
    let d = null;
    if (sim.n % hand.react === 0) { const cell = frenzyLook(sim, rng, hand, memo); if (cell !== cur) { d = cur = cell; pairs.push([sim.n, d]); } }
    frenzyStep(sim, d);
  }
  return { move: { log: frenzyLog(pairs), steps: sim.n, end: sim.end, n: sim.got }, sim };
}
export function randomMove(mini, p, rng, from, empties) { return frenzyAi(mini, p, needRng(rng), { react: 30, err: 8, care: 0.3 }).move; }
