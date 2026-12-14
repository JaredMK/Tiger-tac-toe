// Brick Break: the rules (pure: no page, no clock; the server runs the same code).
// The target-brick race (v 2, November 2026): each player has `targets` bricks of their own colour somewhere in the wall,
// never in the row nearest the paddle, and wins by breaking all of THEIR OWN before the other player's are all broken.
// Two modes (the `boards` setting): SHARED, one wall for both (mini.wall.S) holding both players' targets, where any
// plain brick is broken by either ball and stays broken for both, but a target breaks only for its owner's ball: the
// other player's bounces off it (the `theirs` setting 'solid'; 'break': any ball breaks it and it counts for its owner,
// so breaking the other player's last one hands them the square); SEPARATE, a wall each (mini.wall.X, mini.wall.O) with the same layout, each holding
// its own player's targets. Where the targets lie is brkDeal (the depth range and the spread are settings).
// A go is one ball, served onto the player's paddle; the ball bounces off the sides, the top, the paddle and the
// bricks, and every brick it hits breaks and stays broken. The ball past the paddle (or the go's time up) ends the
// go, and so does the last of a player's targets falling. A square dealt before (no `tg`) plays on by its old rule:
// a wall each, every brick a target (clear your wall). A go is worked out here in fixed steps of plain arithmetic, so the
// same inputs give the same go everywhere: the phone sends where the finger put the paddle, step by step (the log),
// with the result, and the server plays the inputs through again and takes the result only when it is the same.
// The serve's angle comes from the square's seed and the go's number, so every phone and the server serve alike.
import { courseSeed, gaussOf, makeRng } from '../../core/random.js';
import { tune, tuneLive } from '../../core/tune.js';
import { fingLog, fingRecorder, fingUnlog } from '../shared/finger.js';

// The field is w wide and h high (units; y up, the floor at 0). The paddle's top is at padY; the ball's radius r; the
// paddle slides at up to pv units a second towards the finger; a go begins with the ball riding the paddle for grace
// seconds, then it is served at an angle between serve[0] and serve[1] degrees off straight up, left or right. The
// bricks hang from top, each bh high. maxAng: the widest angle off straight up a paddle hit sends the ball; cap: how
// much faster the ball may get. step: the simulation step; every: the finger is read every 2 steps; q: the finger's
// place is kept to 1/50 of a unit; replayMax: a longer go replays faster, in this long (ms); slackSteps: a go may
// run this many steps past its time, for the step the time ran out on.
export const BRK = { w: 10, h: 14, step: 1 / 120, every: 2, q: 50, r: 0.22, padY: 1.2, padH: 0.3, pv: 26, grace: 0.7, serve: [15, 40], bh: 0.6, top: 13.1, maxAng: 60, cap: 1.6, replayMax: 30000, slackSteps: 4, end: { miss: 650, clear: 700, out: 400 } };
const DEG = Math.PI / 180;
export const brkCfg = mini => tune(mini);
export const brkClampX = (x, half) => Math.max(half, Math.min(BRK.w - half, x));
export const brkGrid = cfg => ({ rows: cfg.rows, cols: cfg.cols, n: cfg.rows * cfg.cols, bw: BRK.w / cfg.cols });
export const brkSpeed = (cfg, t) => cfg.speed * Math.min(BRK.cap, 1 + (cfg.speedUp / 100) * t);
export const brkShared = mini => !!(mini.wall && mini.wall.S);
export const brkWall = (mini, p) => (mini.wall.S || mini.wall[p]);                      // the wall p's ball plays on
const other = p => (p === 'X' ? 'O' : 'X');
// p's target cells (a square from before: every brick of their wall).
export const brkTargets = (mini, p) => (mini.tg ? mini.tg[p] : mini.wall[p].map((b, k) => k));
export const brkTotal = (mini, p) => brkTargets(mini, p || 'X').length;                 // targets a player has
export const brkLeft = (mini, p) => { const w = brkWall(mini, p); return brkTargets(mini, p).reduce((s, k) => s + (w[k] ? 1 : 0), 0); };   // p's targets still standing
export const brkBroken = (mini, p) => brkTotal(mini, p) - brkLeft(mini, p);
// Whose target a cell of the wall p plays on is: 'X', 'O' or null (a plain brick).
export function brkOwners(mini, p) {
  const own = Array(brkWall(mini, p).length).fill(null);
  for (const q of brkShared(mini) ? ['X', 'O'] : [p]) for (const k of brkTargets(mini, q)) own[k] = q;
  return own;
}
// Where the targets lie. A row's depth counts from the paddle: 1 the row the ball meets first (never a target's),
// `rows` the top. Targets go in the rows depthMin..depthMax, by the spread: 'even' shares them over those rows as
// evenly as it can (which rows take one more: drawn); 'random' anywhere in them; 'cluster' one clump, grown cell by
// cell from a drawn start. SHARED: X's and O's are mirror images left to right (a cell and its mirror are a pair, one
// side of it drawn for X, the other O's, or with `sides` 'split' X's always the left; the middle column, or an even wall's middle two, holds none), so both have
// the same depths and the same distances from the sides, and no X brick touches an O brick. SEPARATE: the same cells on both walls. Fewer places than targets: as many
// as fit. Returns { X: [cells], O: [cells] }, each sorted.
export function brkDeal(cfg, rng, shared) {
  const rows = cfg.rows, cols = cfg.cols, lo = Math.max(2, Math.min(rows, Math.round(cfg.depthMin || 2))), hi = Math.max(lo, Math.min(rows, Math.round(cfg.depthMax || rows)));
  const per = shared ? Math.floor((cols - 1) / 2) : cols, depths = [];   // (shared: the pairs clear of the middle: a pair either side of an even wall's middle would touch)
  for (let d = lo; d <= hi; d++) depths.push(d);
  const n = Math.max(0, Math.min(Math.round(cfg.targets || 5), per * depths.length)), cell = (d, j) => (rows - d) * cols + j;
  const pick = a => a.splice(Math.floor(rng() * a.length), 1)[0], units = [];                // a unit: [depth, column] (shared: the left column of its pair)
  const free = new Map(depths.map(d => [d, Array.from({ length: per }, (_, j) => j)]));
  if (cfg.spread === 'cluster') {
    const key = (d, j) => d * 100 + j, has = new Set(), edge = [];
    const add = (d, j) => { has.add(key(d, j)); units.push([d, j]); for (const [e, i] of [[d + 1, j], [d - 1, j], [d, j + 1], [d, j - 1]]) if (e >= lo && e <= hi && i >= 0 && i < per && !has.has(key(e, i)) && !edge.some(u => u[0] === e && u[1] === i)) edge.push([e, i]); };
    if (n) add(depths[Math.floor(rng() * depths.length)], Math.floor(rng() * per));
    while (units.length < n && edge.length) { const u = pick(edge); if (!has.has(key(u[0], u[1]))) add(u[0], u[1]); }
  } else if (cfg.spread === 'random') {
    const all = []; for (const d of depths) for (let j = 0; j < per; j++) all.push([d, j]);
    while (units.length < n) units.push(pick(all));
  } else {
    let order = [];
    while (units.length < n) {                                     // a round of the rows in a drawn order, one target each, until all are placed
      if (!order.length) order = shuffled(depths.filter(d => free.get(d).length), rng);
      const d = order.shift(); units.push([d, pick(free.get(d))]);
    }
  }
  const X = [], O = [];
  if (!shared) for (const [d, j] of units) { X.push(cell(d, j)); O.push(cell(d, j)); }
  else {                                                           // which side of each pair is X's: drawn, but pairs that touch take the same side, so no X brick ever lies against an O brick (one could wall the other in)
    const split = cfg.sides === 'split';                           // split: every pair's left cell is X's, so X's targets all lie on the left half and O's on the right (no draw)
    const side = new Map(), touch = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) === 1;
    for (const u of units) {
      if (side.has(u)) continue;
      const left = split || rng() < 0.5, todo = [u]; side.set(u, left);
      while (todo.length) { const a = todo.pop(); for (const b of units) if (!side.has(b) && touch(a, b)) { side.set(b, left); todo.push(b); } }
    }
    for (const u of units) { const [d, j] = u, left = side.get(u); X.push(cell(d, left ? j : cols - 1 - j)); O.push(cell(d, left ? cols - 1 - j : j)); }
  }
  const num = (a, b) => a - b;
  return { X: X.sort(num), O: O.sort(num) };
}
function shuffled(a, rng) { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; }
// A deal's shape, for the admin and the tests: each player's targets by depth, and how far apart they lie.
export function brkLayout(mini, p) {
  const cfg = brkCfg(mini), cols = cfg.cols, rows = brkWall(mini, p).length / cols, t = brkTargets(mini, p).map(k => ({ k, depth: rows - Math.floor(k / cols), col: k % cols }));
  return { depths: t.map(c => c.depth), cols: t.map(c => c.col), mean: t.length ? t.reduce((s, c) => s + c.depth, 0) / t.length : 0 };
}
export const brkMaxSteps = cfg => Math.round(cfg.runSecs / BRK.step) + BRK.slackSteps;
// The serve of p's next go: its angle (radians, signed), the same on every phone and the server.
export function brkServe(mini, p, k) {
  const rng = makeRng(`brk:${mini.seed[p]}:${p}:${k == null ? mini.tries[p] : k}`);
  const a = (BRK.serve[0] + (BRK.serve[1] - BRK.serve[0]) * rng()) * DEG;
  return rng() < 0.5 ? -a : a;
}
// A go from the wall as it stands for p: the ball on the paddle in the middle, the serve to come. own: whose target
// each cell is; tl: each player's targets standing on this wall; got: the targets this go has broken, by owner;
// won: the player whose last target fell (the go ends there).
export function brkStart(mini, p) {
  const cfg = brkCfg(mini), g = brkGrid(cfg), wall = brkWall(mini, p).slice(), own = brkOwners(mini, p), tl = { X: 0, O: 0 };
  for (let k = 0; k < wall.length; k++) if (wall[k] && own[k]) tl[own[k]] += 1;
  const half = cfg.paddle / 2;
  return { type: 'bricks', p, cfg, rows: g.rows, cols: g.cols, bw: g.bw, wall, own, tl, got: { X: 0, O: 0 }, won: null, legacy: !mini.tg, shared: brkShared(mini), solid: brkShared(mini) && cfg.theirs !== 'break', left: wall.reduce((s, b) => s + (b ? 1 : 0), 0), half, px: BRK.w / 2, tx: BRK.w / 2, x: BRK.w / 2, y: BRK.padY + BRK.r, vx: 0, vy: 0, flying: false, ang: brkServe(mini, p), t: 0, n: 0, broke: [], end: null, last: null, hit: null, pads: 0 };
}
// One step: the paddle slides towards the finger, the ball flies, bounces and breaks. sim.last names what happened this
// step ('serve', 'wall', 'top', 'pad', 'brick', or 'block': a brick that did not break), sim.hit the brick just hit,
// sim.hitOwn whose target it was when it broke (null: a plain brick).
export function brkStep(sim, tx) {
  if (sim.end) return sim;
  const h = BRK.step, W = BRK.w, H = BRK.h, r = BRK.r, cfg = sim.cfg;
  if (tx != null) sim.tx = brkClampX(tx, sim.half);
  const d = sim.tx - sim.px, m = BRK.pv * h;
  sim.px = brkClampX(sim.px + (d > m ? m : d < -m ? -m : d), sim.half);
  sim.n += 1; sim.t = sim.n * h; sim.last = null; sim.hit = null; sim.hitOwn = null;
  if (!sim.flying) {                                              // riding the paddle until the serve
    sim.x = sim.px; sim.y = BRK.padY + r;
    if (sim.t >= BRK.grace - 1e-9) { const s = brkSpeed(cfg, sim.t); sim.flying = true; sim.vx = s * Math.sin(sim.ang); sim.vy = s * Math.cos(sim.ang); sim.last = 'serve'; }
    return sim;
  }
  const s = brkSpeed(cfg, sim.t), cur = Math.sqrt(sim.vx * sim.vx + sim.vy * sim.vy);
  if (cur > 0) { sim.vx *= s / cur; sim.vy *= s / cur; }           // (the ball keeps its speed, gaining a little with time)
  const x0 = sim.x, y0 = sim.y;
  sim.x += sim.vx * h; sim.y += sim.vy * h;
  if (sim.x < r) { sim.x = r; sim.vx = Math.abs(sim.vx); sim.last = 'wall'; }
  else if (sim.x > W - r) { sim.x = W - r; sim.vx = -Math.abs(sim.vx); sim.last = 'wall'; }
  if (sim.y > H - r) { sim.y = H - r; sim.vy = -Math.abs(sim.vy); sim.last = 'top'; }
  if (sim.vy < 0 && y0 - r >= BRK.padY - 1e-9 && sim.y - r < BRK.padY) {   // the ball's bottom crosses the paddle's top this step
    const u0 = (y0 - r - BRK.padY) / Math.max(1e-9, y0 - sim.y), xc = x0 + (sim.x - x0) * u0;   // where it crosses
    if (Math.abs(xc - sim.px) <= sim.half + r) {
      const u = Math.max(-1, Math.min(1, (xc - sim.px) / (sim.half + r))), a = u * BRK.maxAng * DEG;   // the edge sends it wide, the middle straight up
      sim.vx = s * Math.sin(a); sim.vy = s * Math.cos(a); sim.y = BRK.padY + r; sim.x = xc; sim.last = 'pad'; sim.pads += 1;
    }
  }
  const bottom = BRK.top - sim.rows * BRK.bh;
  if (sim.y + r > bottom && sim.y - r < BRK.top) {              // among the bricks: the one it is deepest into breaks, and it bounces off it
    const bw = sim.bw, bh = BRK.bh, j0 = Math.floor(sim.x / bw), i0 = Math.floor((BRK.top - sim.y) / bh);
    let best = null;
    for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) {
      if (i < 0 || i >= sim.rows || j < 0 || j >= sim.cols) continue;
      const k = i * sim.cols + j;
      if (!sim.wall[k]) continue;
      const bx0 = j * bw, by1 = BRK.top - i * bh, by0 = by1 - bh;
      const cx = Math.max(bx0, Math.min(bx0 + bw, sim.x)), cy = Math.max(by0, Math.min(by1, sim.y)), dx = sim.x - cx, dy = sim.y - cy, dd = dx * dx + dy * dy;
      if (dd < r * r && (!best || dd < best.dd)) best = { k, dd, i, j, bx0, by0, by1 };
    }
    if (best) {
      const ndx = (sim.x - (best.bx0 + bw / 2)) / (bw / 2), ndy = (sim.y - (best.by0 + bh / 2)) / (bh / 2);
      if (Math.abs(ndx) > Math.abs(ndy)) { const sg = ndx < 0 ? -1 : 1; sim.vx = sg * Math.abs(sim.vx); sim.x = best.bx0 + bw / 2 + sg * (bw / 2 + r); }   // in from the side: out the way it came
      else { const sg = ndy < 0 ? -1 : 1; sim.vy = sg * Math.abs(sim.vy); sim.y = best.by0 + bh / 2 + sg * (bh / 2 + r); }
      if (sim.x < r) sim.x = r; else if (sim.x > W - r) sim.x = W - r;
      const o = sim.own[best.k];
      sim.hit = best.k;
      if (o && o !== sim.p && sim.solid) sim.last = 'block';       // the other player's brick on a shared wall: only their own ball breaks it; this one bounces off
      else {
        sim.wall[best.k] = 0; sim.left -= 1; sim.broke.push(best.k); sim.last = 'brick';
        if (o) { sim.hitOwn = o; sim.tl[o] -= 1; sim.got[o] += 1; if (sim.tl[o] <= 0) { sim.end = 'clear'; sim.won = o; return sim; } }   // a player's last target: the go ends there, the square is theirs
        if (sim.left <= 0) { sim.end = 'out'; return sim; }         // (nothing left to hit: never with a target standing)
      }
    }
  }
  if (Math.abs(sim.vy) < s * 0.18) sim.vy = (sim.vy < 0 ? -1 : 1) * s * 0.18;   // (never a ball skimming level for ever)
  if (sim.y + r < BRK.padY - 0.6) sim.end = 'miss';
  else if (sim.t >= cfg.runSecs - 1e-9) sim.end = 'out';
  return sim;
}
export const brkResult = sim => ({ n: sim.broke.length, end: sim.end || 'out', steps: sim.n });
// The inputs: [step, finger x] pairs, written small (finger.js fingLog); the recorder notes the finger as it changes.
export const brkLog = fingLog;
export const brkUnlog = (str, steps) => fingUnlog(str, steps, Math.ceil(BRK.w * BRK.q));
export const brkRecorder = fingRecorder;
// A go played through from its inputs (the phone's, the computer's): the same steps the phone took.
export function brkReplay(mini, p, log, steps) {
  const sim = brkStart(mini, p);
  let k = 0;
  while (sim.n < steps && !sim.end) {
    let tx = null;
    if (k < log.length && log[k][0] === sim.n) tx = log[k++][1] / BRK.q;
    brkStep(sim, tx);
  }
  return sim;
}
// A go as sent, played through again: { why } (refused: 'bad', 'replay') or { why: null, sim }.
export function brkCheck(mini, p, m) {
  if (!m || typeof m !== 'object' || m.fing) return { why: 'bad' };
  const steps = Number(m.steps), cfg = brkCfg(mini);
  if (!Number.isInteger(steps) || steps < 1 || steps > brkMaxSteps(cfg)) return { why: 'bad' };
  const log = brkUnlog(m.log, steps);
  if (!log) return { why: 'bad' };
  const sim = brkReplay(mini, p, log, steps), end = sim.end || 'out';
  if (sim.n !== steps || String(m.end) !== end || Number(m.n) !== sim.broke.length) return { why: 'replay' };   // (ended sooner, or not as said)
  return { why: null, sim };
}
// How long a go lasted, and how long it takes to play through on another phone (as it was, or faster past replayMax), ms.
export const brkRaw = b => (!b || b.auto ? 0 : Math.round(Number(b.steps || 0) * BRK.step * 1000));
export const brkMs = b => Math.min(brkRaw(b), BRK.replayMax);

export function create(type, rng) {
  const t = tuneLive(type), n = t.rows * t.cols, shared = t.boards !== 'separate', seed = courseSeed(rng);
  const tg = brkDeal(t, rng, shared), full = () => Array(n).fill(1);
  return { type, v: 2, seed, wall: shared ? { S: full() } : { X: full(), O: full() }, tg, tries: { X: 0, O: 0 }, last: null };   // seed: the serves; wall: 1 standing, 0 broken (S: the one wall both play on; X, O: a wall each); tg: each player's target cells; tries: goes taken
}
// One go: checked (played through again), then its bricks come off the wall it was played on; a timed-out one ('auto')
// changes nothing. The last of a player's targets broken wins the square for that player: the mover's own, or on a
// shared wall the other player's (note 'gift').
export function apply(mini, p, m, rng, idx) {
  const q = other(p), from = brkBroken(mini, p), ofrom = brkBroken(mini, q);
  let last, won = null;
  if (m === 'auto') last = { by: p, auto: true, from, to: from, ofrom, oto: ofrom, try: mini.tries[p] };
  else {
    const c = brkCheck(mini, p, m);
    if (c.why) return { ok: false, reason: c.why };
    const w = brkWall(mini, p);
    for (const k of c.sim.broke) w[k] = 0;
    won = c.sim.won;
    last = { by: p, from, to: brkBroken(mini, p), ofrom, oto: brkBroken(mini, q), log: m.log, steps: Number(m.steps), end: c.sim.end || 'out', broke: c.sim.broke.slice(), n: c.sim.broke.length, pads: c.sim.pads, try: mini.tries[p] };   // from/to: the mover's targets broken, before and after; ofrom/oto: the other player's (they move only on a shared wall)
    if (won) last.won = won;
  }
  mini.tries[p] += 1;
  mini.last = last;
  if (won === p || (!won && brkLeft(mini, p) === 0)) return { ok: true, outcome: 'win', note: 'clear' };
  if (won === q) return { ok: true, outcome: 'win', winner: q, note: 'gift' };
  return { ok: true, outcome: 'continue', note: last.auto ? 'out' : last.to > last.from ? 'up' : last.oto > last.ofrom ? 'oops' : 'none' };
}
export function publicView(mini) {
  const c = JSON.parse(JSON.stringify(mini)); if (c.last) delete c.last.log; return c;   // (the inputs ride the move's entry, not the square)
}
export function moveFlash(m, p, range, bjFrom, mini, flash) {
  flash.brk = Object.assign({ total: brkTotal(mini, p), shared: brkShared(mini), at: { X: brkBroken(mini, 'X'), O: brkBroken(mini, 'O') } }, JSON.parse(JSON.stringify(mini.last)));
}
export function flashMs(f, winLen, won) {
  return (f.brk && !f.timeout && !f.brk.auto ? brkMs(f.brk) + (BRK.end[f.brk.end] || 0) : 0) + 500 + (won ? 600 : 0);   // someone else's go plays through first, then its end, then the result (the phone that played it skips to the result)
}
// A careless go (Easy's slips; the tests' random play): an unsteady hand.
export function randomMove(mini, p, rng) {
  return brkAi(mini, p, rng, brkHand(mini, 'easy')).move;
}

// ---------- the computer: an autopilot on the paddle ----------
// Normal's hand sees the ball react seconds late, aims a little off (aim: the spread, in units) and now and then
// misjudges a return altogether (lapse); Hard reacts faster, aims truer, and tilts the paddle to send the ball at
// the column where its own targets are nearest the open (away from the other player's on a shared wall); Easy is
// slower and wider still.
// A level's hand: its settings (Computer: Normal's aiReact0, aiAim...; Easy's and Hard's the same keys with the level after
// them); Hard may also tilt the paddle to aim (aiSteerHard).
export function brkHand(mini, level) {
  const t0 = brkCfg(mini), sfx = level === 'hard' ? 'Hard' : level === 'easy' ? 'Easy' : '', t = k => (t0[k + sfx] != null ? t0[k + sfx] : t0[k]);
  return { react: [t('aiReact0') / 1000, t('aiReact1') / 1000], aim: t('aiAim') / 100, lapse: Math.min(1, t('aiLapse') / 100), steer: level === 'hard' && t0.aiSteerHard !== 'off' };
}
// Where the ball comes down to the paddle's height, flying on as it is (the sides folding it back).
export function brkLanding(sim) {
  if (!sim.flying || sim.vy >= 0) return null;
  const r = BRK.r, dt = (sim.y - (BRK.padY + r)) / -sim.vy, span = BRK.w - 2 * r;
  let x = sim.x - r + sim.vx * dt;
  x = ((x % (2 * span)) + 2 * span) % (2 * span);
  if (x > span) x = 2 * span - x;
  return { x: x + r, dt };
}
// The column to send the ball up (the nearest of the best to x), its middle: each of the mover's standing targets in
// it counts the more the fewer bricks stand under it; on a shared wall the other player's count against, the more the
// fewer they have left (their last one most of all). No target to be had anywhere: the fullest column.
export function brkAimCol(sim, x) {
  const q = sim.p === 'X' ? 'O' : 'X';
  let best = null, any = false;
  for (let j = 0; j < sim.cols; j++) {
    let n = 0, under = 0, v = 0;
    for (let i = sim.rows - 1; i >= 0; i--) {                       // from the row nearest the paddle up
      const k = i * sim.cols + j;
      if (!sim.wall[k]) continue;
      n += 1;
      if (sim.own[k] === sim.p) { v += 1 / (1 + under); any = true; }
      else if (sim.own[k] === q) { if (sim.solid) { v -= 0.4 / (1 + under); under += 3; } else v -= (sim.tl[q] <= 1 ? 4 : 1.2) / (1 + under); }   // theirs: in the way (solid), or a gift to them
      under += 1;
    }
    const cx = (j + 0.5) * sim.bw;
    if (!best || v > best.v + 1e-9 || (Math.abs(v - best.v) <= 1e-9 && Math.abs(cx - x) < Math.abs(best.cx - x))) best = { v, n, cx };
  }
  if (any) return best.cx;
  let full = null;
  for (let j = 0; j < sim.cols; j++) { let n = 0; for (let i = 0; i < sim.rows; i++) n += sim.wall[i * sim.cols + j] ? 1 : 0; const cx = (j + 0.5) * sim.bw; if (!full || n > full.n || (n === full.n && Math.abs(cx - x) < Math.abs(full.cx - x))) full = { n, cx }; }
  return full ? full.cx : BRK.w / 2;
}
// The hand's plan for the paddle this moment: under the landing (judged with this flight's error), tilted to steer;
// the ball on its way up: under the ball.
function brkPlan(sim, hand, rng, memo) {
  if (!sim.flying) return BRK.w / 2;
  const land = brkLanding(sim);
  if (!land) return sim.x;
  if (memo.flight !== sim.pads) {                                 // a new flight down: judged afresh
    memo.flight = sim.pads;
    memo.err = gaussOf(rng) * hand.aim;
    memo.slip = rng() < hand.lapse ? (rng() < 0.5 ? -1 : 1) * (sim.half + BRK.r + 0.5 + rng()) : 0;   // a lapse: the paddle a good way off
    memo.u = hand.steer ? null : (rng() - 0.5) * 0.5;
  }
  let u = memo.u;
  if (u == null) { const dx = brkAimCol(sim, land.x) - land.x; u = Math.max(-0.8, Math.min(0.8, Math.atan2(dx, BRK.top - BRK.padY) / (BRK.maxAng * DEG))); }   // (the angle that would carry it to that column, by the paddle's offset)
  return land.x - u * (sim.half + BRK.r) + memo.err + memo.slip;
}
// The computer's go: the move (its inputs, its result), played through.
export function brkAi(mini, p, rng, hand) {
  hand = hand || brkHand(mini, 'normal');
  const sim = brkStart(mini, p), rec = brkRecorder(), memo = { flight: -1, err: 0, slip: 0, u: 0 }, lag = Math.round((hand.react[0] + (hand.react[1] - hand.react[0]) * rng()) / BRK.step), queue = [];
  let aim = sim.px;
  while (!sim.end) {
    if (sim.n % BRK.every === 0) queue.push([sim.n + lag, brkClampX(brkPlan(sim, hand, rng, memo), sim.half)]);
    while (queue.length && queue[0][0] <= sim.n) aim = queue.shift()[1];
    brkStep(sim, rec.at(sim.n, aim));
  }
  const r = brkResult(sim);
  return { move: { log: brkLog(rec.pairs), steps: r.steps, n: r.n, end: r.end }, sim };
}
