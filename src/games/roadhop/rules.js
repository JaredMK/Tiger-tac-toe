// Road Hop: the rules (pure: no page, no clock; the server runs the same code).
// Each player has their own road: `lanes` lanes of cars between the near kerb and the far one, with tokens lying in
// the lanes: some carry the player's own mark, some the other player's. A move is ONE crossing attempt, played in real
// time on the mover's phone: the hopper starts on the near kerb and hops a square at a time (up, down, left, right);
// hopping onto one of its own tokens picks it up; reaching the far kerb BANKS what it carries. A car, or a square
// holding the other player's token, ends the attempt and drops what was carried (the tokens lie where they were); so
// does the attempt's time running out. First to bank `target` takes the square.
// An attempt is worked out here in fixed steps of whole-number arithmetic (RH.hz a second), so the same inputs give
// the same attempt everywhere: the phone sends its hops, step by step (the log), with what it says came of them, and
// the server plays them through again and takes the result only when it is the same (rhCheck; core/verify.js holds the
// attempt to the time the turn has lasted). The cars of a road come from the square's seed (the same lanes for both
// players), their places at an attempt's start from its number too. Both roads start with the same squares for their
// player's own tokens and for the other player's, so neither road is the harder; a banked token is replaced at a
// drawn free square (seeded: the phone and the server place it alike).
import { makeRng, needRng, randInt } from '../../core/random.js';
import { tune, tuneLive } from '../../core/tune.js';
import { fingLog, fingUnlog } from '../shared/finger.js';

// cols: squares across; Q: a square in the cars' whole-number units; loop: a lane's length (the cars leave one side
// and come back in on the other, a while later); hop: steps between hops (a hop is one square, then this long before
// the next); fx0, fx1: the hopper's width within its square (a car over that span hits it); end: an attempt's last
// moment on show, ms, by how it ended; replayMax: a long attempt replays no longer than this.
export const RH = { cols: 7, hz: 60, Q: 1000, loop: 10000, hop: 8, fx0: 220, fx1: 780, replayMax: 14000, end: { home: 750, car: 750, opp: 750, time: 500, stop: 300 }, slackSteps: 4 };
export const RH_ENDS = ['home', 'car', 'opp', 'time', 'stop'];
const DIRS = [[0, 1], [1, 0], [0, -1], [-1, 0]];                  // a hop's [across, up]: 0 up, 1 right, 2 down, 3 left
const other = p => (p === 'X' ? 'O' : 'X');
export const rhCfg = mini => { const t = tune(mini); return { lanes: mini.lanes, target: Math.max(1, Math.round(Number(t.target)) || 3), speed: Number(t.speed) || 100, cars: Math.max(1, Math.min(3, Math.round(Number(t.cars)) || 2)), own: Math.max(1, Math.round(Number(t.ownTokens)) || 2), opp: Math.max(0, Math.round(Number(t.oppTokens))), maxSecs: Number(t.maxSecs) || 12 }; };
export const rhMaxSteps = c => Math.round(c.maxSecs * RH.hz);
// A road's lanes (row 1 nearest the start): { dir, v (units a step), cars: [{ x0, len }] }, the same for both players.
export function rhLanes(mini) {
  const c = rhCfg(mini), r = makeRng(`rh:${mini.seed}:lanes`), out = [];
  let dir = r() < 0.5 ? 1 : -1;
  for (let i = 0; i < c.lanes; i++) {
    const v = Math.max(4, Math.round(22 * (c.speed / 100) * (0.7 + 0.6 * r()))), cars = [];
    for (let k = 0; k < c.cars; k++) cars.push({ x0: Math.round((k + 0.15 + 0.5 * r()) * RH.loop / c.cars), len: 1250 + Math.round(450 * r()) });
    out.push({ dir, v, cars }); dir = -dir;
  }
  return out;
}
// Where a car's back end is at step t of p's attempt k (units; the car covers x to x + len; on show from 0 to cols x Q).
export function rhCarX(lane, car, t, phase) { const m = RH.loop, x = (((car.x0 + phase + lane.dir * lane.v * t) % m) + m) % m; return x - car.len; }
export const rhPhase = (mini, p, k) => Math.floor(makeRng(`rh:${mini.seed}:${p}:${k == null ? mini.n[p] : k}:phase`)() * RH.loop);
// Free squares of the lanes for tokens: [row, col], rows 1..lanes; never the square straight ahead of the start.
function freeCells(c, taken) { const out = []; for (let r = 1; r <= c.lanes; r++) for (let x = 0; x < RH.cols; x++) if (!(r === 1 && x === 3) && !taken.some(t => t[0] === r && t[1] === x)) out.push([r, x]); return out; }
// Whether a road's tokens leave every one of p's own within reach of the start, and the far kerb too, round the other
// player's (the squares a hopper may never enter): a road dealt or refilled is always one that can be crossed.
export function rhOpen(lanes, toks, p) {
  const W = RH.cols, H = lanes + 2, seen = new Set(['3,0']), todo = [[3, 0]], shut = (x, y) => toks.some(t => t[0] === y && t[1] === x && t[2] !== p);
  while (todo.length) { const [x, y] = todo.shift(); if (y === H - 1) continue;   /* the far kerb ends the crossing: never a way back into the lanes */
    for (const [dx, dy] of DIRS) { const nx = x + dx, ny = y + dy, k = nx + ',' + ny; if (nx < 0 || nx >= W || ny < 0 || ny >= H || seen.has(k) || shut(nx, ny)) continue; seen.add(k); todo.push([nx, ny]); } }
  return toks.every(t => t[2] !== p || seen.has(t[1] + ',' + t[0])) && Array.from({ length: W }, (_, x) => x).some(x => seen.has(x + ',' + (H - 1)));
}
export function create(type, rng) {
  const t = tuneLive(type), r = needRng(rng), lanes = Math.max(3, Math.min(7, Math.round(Number(t.lanes)) || 5)), seed = randInt(r, 1e9);
  const mini = { type, v: 1, seed, lanes, bank: { X: 0, O: 0 }, n: { X: 0, O: 0 }, tok: { X: [], O: [] }, last: null };
  const own = Math.max(1, Math.round(Number(t.ownTokens)) || 2), opp = Math.max(0, Math.round(Number(t.oppTokens)) || 0), cells = [];   // (the settings as they stand: the square keeps them from here on)
  for (let tries = 0; tries < 40; tries++) {                       // (drawn again in the rare case the other player's tokens wall one of the road's own in)
    cells.length = 0;
    for (let k = 0; k < own + opp; k++) { const free = freeCells({ lanes }, cells); if (!free.length) break; cells.push(free[randInt(r, free.length)]); }
    for (const p of ['X', 'O']) mini.tok[p] = cells.map((cell, k) => [cell[0], cell[1], k < own ? p : other(p)]);
    if (rhOpen(lanes, mini.tok.X, 'X')) break;
    if (tries === 39) for (const p of ['X', 'O']) mini.tok[p] = mini.tok[p].filter(t => t[2] === p);   // (never found: the road goes without the other player's tokens)
  }   // the same squares on both roads: the first for the road's own player, the rest the other player's
  return mini;
}
// An attempt of p's from the road as it stands: the hopper on the near kerb, the cars where this attempt finds them.
export function rhStart(mini, p) {
  const c = rhCfg(mini);
  return { type: 'roadhop', p, c, lanes: rhLanes(mini), phase: rhPhase(mini, p), tok: mini.tok[p].map(t => t.slice()), x: 3, y: 0, px: 3, py: 0, cool: 0, want: null, n: 0, carry: 0, got: [], end: null, last: null, hopAt: -99, max: rhMaxSteps(c) };
}
export function rhHit(sim) {                                      // a car over the hopper's span, in its lane
  if (sim.y < 1 || sim.y > sim.c.lanes) return false;
  const lane = sim.lanes[sim.y - 1], a = sim.x * RH.Q + RH.fx0, b = sim.x * RH.Q + RH.fx1;
  for (const car of lane.cars) { const x = rhCarX(lane, car, sim.n, sim.phase); if (x < b && x + car.len > a) return true; }
  return false;
}
// One step: a hop asked for (dir, or null) is taken as soon as the last one is done; then the cars move on.
// sim.last names what happened this step ('hop', 'pick', 'edge'), sim.end how the attempt ended.
export function rhStep(sim, dir) {
  if (sim.end) return sim;
  sim.last = null;
  if (dir != null) sim.want = dir;
  if (sim.cool > 0) sim.cool -= 1;
  if (sim.cool === 0 && sim.want != null) {
    const [dx, dy] = DIRS[sim.want], nx = sim.x + dx, ny = sim.y + dy; sim.want = null;
    if (nx < 0 || nx >= RH.cols || ny < 0 || ny > sim.c.lanes + 1) sim.last = 'edge';
    else {
      sim.px = sim.x; sim.py = sim.y; sim.x = nx; sim.y = ny; sim.cool = RH.hop; sim.hopAt = sim.n; sim.last = 'hop';
      const k = sim.tok.findIndex(t => t[0] === ny && t[1] === nx);
      if (k >= 0) { if (sim.tok[k][2] === sim.p) { sim.got.push(sim.tok[k].slice(0, 2)); sim.tok.splice(k, 1); sim.carry += 1; sim.last = 'pick'; } else { sim.end = 'opp'; sim.n += 1; return sim; } }
      if (ny === sim.c.lanes + 1) { sim.end = 'home'; sim.n += 1; return sim; }
    }
  }
  sim.n += 1;
  if (rhHit(sim)) sim.end = 'car';
  else if (sim.n >= sim.max) sim.end = 'time';
  return sim;
}
export const rhLog = fingLog;
export const rhUnlog = (str, steps) => fingUnlog(str, steps, 3);
// An attempt played through from its inputs ([step, way] pairs): the same steps the phone took.
export function rhReplay(mini, p, log, steps) {
  const sim = rhStart(mini, p);
  let k = 0;
  while (sim.n < steps && !sim.end) { let d = null; if (k < log.length && log[k][0] === sim.n) d = log[k++][1]; rhStep(sim, d); }
  return sim;
}
// An attempt as sent, played through again: { why } (refused: 'bad', 'replay') or { why: null, sim, end }.
export function rhCheck(mini, p, m) {
  if (!m || typeof m !== 'object') return { why: 'bad' };
  const steps = Number(m.steps), c = rhCfg(mini);
  if (!Number.isInteger(steps) || steps < 1 || steps > rhMaxSteps(c) + RH.slackSteps || !RH_ENDS.includes(m.end)) return { why: 'bad' };
  const log = rhUnlog(m.log, steps);
  if (!log) return { why: 'bad' };
  const sim = rhReplay(mini, p, log, steps), end = sim.end || 'stop';   // (not ended by its last step: the attempt was left there, and what it carried is dropped)
  if (sim.n !== steps || m.end !== end || Number(m.got) !== sim.carry) return { why: 'replay' };
  return { why: null, sim, end };
}
// The road as it was before an attempt (for its replay): the tokens it banked back on their squares, the ones laid
// for them gone, the attempt's number as it was.
export function rhBefore(mini, b) {
  const m = JSON.parse(JSON.stringify(mini)), p = b.by;
  if (b.banked) { m.tok[p] = m.tok[p].slice(0, Math.max(0, m.tok[p].length - (b.added || 0))).concat((b.picked || []).map(g => [g[0], g[1], p])); m.bank[p] = b.from; }
  m.n[p] = b.try;
  return m;
}
export const rhRaw = b => (!b || b.auto ? 0 : Math.round(Number(b.steps || 0) * 1000 / RH.hz));
export const rhMs = b => Math.min(rhRaw(b), RH.replayMax);
export function apply(mini, p, m, rng, idx) {
  const c = rhCfg(mini), from = mini.bank[p];
  let last;
  if (m === 'auto') last = { by: p, auto: true, end: 'time', got: 0, banked: 0, from, to: from, try: mini.n[p] };
  else {
    const ch = rhCheck(mini, p, m);
    if (ch.why) return { ok: false, reason: ch.why };
    const banked = ch.end === 'home' ? ch.sim.carry : 0; let added = 0;
    if (banked) {                                                 // banked: those tokens leave the road, and as many new ones of the player's own are laid at drawn free squares
      mini.tok[p] = mini.tok[p].filter(t => !ch.sim.got.some(g => g[0] === t[0] && g[1] === t[1]));
      const r = makeRng(`rh:${mini.seed}:${p}:${mini.n[p]}:new`);
      for (let k = 0; k < banked; k++) { const free = freeCells(c, mini.tok[p]).filter(cell => rhOpen(c.lanes, mini.tok[p].concat([[cell[0], cell[1], p]]), p)); if (!free.length) break; const cell = free[randInt(r, free.length)]; mini.tok[p].push([cell[0], cell[1], p]); added += 1; }
      mini.bank[p] = Math.min(c.target, from + banked);
    }
    last = { by: p, log: m.log, steps: Number(m.steps), end: ch.end, got: ch.sim.carry, banked, from, to: mini.bank[p], try: mini.n[p], picked: ch.sim.got, added };
  }
  mini.n[p] += 1;
  mini.last = last;
  if (mini.bank[p] >= c.target) return { ok: true, outcome: 'win', note: 'won' };
  return { ok: true, outcome: 'continue', note: last.banked ? 'bank' : last.end };
}
export function timeoutClose(mini, p) { return null; }          // (an attempt under way when the time runs out is not sent: the turn passes)
export function publicView(mini) { const c = JSON.parse(JSON.stringify(mini)); if (c.last) delete c.last.log; return c; }   // (the inputs ride the move's entry, not the square)
export function moveFlash(m, p, range, bjFrom, mini, flash) { flash.rh = Object.assign({ target: rhCfg(mini).target }, JSON.parse(JSON.stringify(mini.last))); }
export function flashMs(f, winLen, won) { return (f.rh && !f.timeout && !f.rh.auto ? rhMs(f.rh) + (RH.end[f.rh.end] || 0) : 0) + 500 + (won ? 500 : 0); }

// ---------- the computer: a hand on the hopper ----------
// Each time it may hop it PLANS: from where it stands, hop by hop (a hop, or a wait, every RH.hop steps), which
// squares it could be on and still be alive: a square is open for a hop when no car is over it at any step until the
// next hop, and it never holds the other player's token. It takes the first hop of the quickest such way to its goal:
// its nearest own token while it still wants one (`greed`: how many it tries to carry), then the far kerb. `look` is
// how many hops ahead it plans (no way found that far: the hop that keeps it alive longest, nearest its goal). Now and
// then (`lapse`) it does not plan at all and just goes for the goal if the square is clear at that moment.
export function rhHand(mini, level) {
  const t = tune(mini), sfx = level === 'hard' ? 'Hard' : level === 'easy' ? 'Easy' : '', v = k => (t[k + sfx] != null ? t[k + sfx] : t[k]);
  return { lapse: Math.min(1, Number(v('aiLapse')) / 100), greed: Math.min(1, Number(v('aiGreed')) / 100), look: Math.max(1, Math.round(Number(v('aiLook')) || 1)) };
}
function clearFor(sim, x, y, from, steps) {                       // no car over (x, y) at any step from `from` on, for `steps` more
  if (y < 1 || y > sim.c.lanes) return true;
  const lane = sim.lanes[y - 1], a = x * RH.Q + RH.fx0, b = x * RH.Q + RH.fx1;
  for (let s = 0; s <= steps; s++) for (const car of lane.cars) { const cx = rhCarX(lane, car, from + s, sim.phase); if (cx < b && cx + car.len > a) return false; }
  return true;
}
// Hops from every square to the nearest of `goals` ([x, y] squares), round the other player's tokens (the cars apart).
function rhDist(sim, goals) {
  const W = RH.cols, H = sim.c.lanes + 2, dist = Array(W * H).fill(999), todo = [];
  const shut = (x, y) => sim.tok.some(t => t[0] === y && t[1] === x && t[2] !== sim.p);
  for (const [x, y] of goals) { dist[y * W + x] = 0; todo.push([x, y]); }
  while (todo.length) { const [x, y] = todo.shift(); if (y === H - 1) continue;   /* the far kerb ends the crossing: never a way back into the lanes */
    for (const [dx, dy] of DIRS) { const nx = x + dx, ny = y + dy; if (nx < 0 || nx >= W || ny < 0 || ny >= H || shut(nx, ny) || dist[ny * W + nx] <= dist[y * W + x] + 1) continue; dist[ny * W + nx] = dist[y * W + x] + 1; todo.push([nx, ny]); } }
  return dist;
}
// The hop to make now (0-3), or null to wait: the first of the quickest way to a square `dist` calls 0, planned
// `look` hops ahead; none that far: the first hop of the way that lives longest and ends nearest.
function rhPlan(sim, dist, look) {
  const W = RH.cols, H = sim.c.lanes + 2, S = RH.hop, shut = (x, y) => sim.tok.some(t => t[0] === y && t[1] === x && t[2] !== sim.p);
  let layer = new Map([[sim.y * W + sim.x, -2]]), bestAlive = null;   // square -> the first hop that led to it (-2: none yet, -1: a wait)
  for (let k = 0; k < look; k++) {
    const next = new Map(), from = sim.n + k * S + 1;
    for (const [cell, first] of layer) {
      const x = cell % W, y = Math.floor(cell / W);
      for (const mvk of [-1, 0, 1, 3, 2]) {
        const nx = mvk < 0 ? x : x + DIRS[mvk][0], ny = mvk < 0 ? y : y + DIRS[mvk][1], nc = ny * W + nx;
        if (nx < 0 || nx >= W || ny < 0 || ny >= H || shut(nx, ny) || next.has(nc) || !clearFor(sim, nx, ny, from, S - 1)) continue;
        const f = first === -2 ? mvk : first;
        if (dist[nc] === 0) return f < 0 ? null : f;
        next.set(nc, f);
      }
    }
    if (!next.size) break;
    layer = next; bestAlive = next;
  }
  if (!bestAlive) return undefined;                               // (no square to be alive on, even for one hop)
  let pick = null; for (const [cell, f] of bestAlive) if (!pick || dist[cell] < pick[0]) pick = [dist[cell], f];
  return pick[1] < 0 ? null : pick[1];
}
export function rhAi(mini, p, rng, hand) {
  hand = hand || rhHand(mini, 'normal');
  const sim = rhStart(mini, p), pairs = [], own = sim.tok.filter(t => t[2] === p).length, W = RH.cols;
  const want = Math.min(own, sim.c.target - mini.bank[p], 1 + (rng() < hand.greed ? 1 : 0) + (rng() < hand.greed * hand.greed ? 1 : 0));   // how many tokens it tries to carry this time
  while (!sim.end) {
    let d = null;
    if (sim.cool <= 1 && sim.want == null) {
      const mine = sim.carry < want ? sim.tok.filter(t => t[2] === p).sort((a, b) => (Math.abs(a[0] - sim.y) + Math.abs(a[1] - sim.x)) - (Math.abs(b[0] - sim.y) + Math.abs(b[1] - sim.x)))[0] : null;
      const dist = rhDist(sim, mine ? [[mine[1], mine[0]]] : Array.from({ length: W }, (_, x) => [x, sim.c.lanes + 1]));
      if (rng() < hand.lapse) {                                   // a lapse: no plan, just the hop towards the goal if its square is clear this moment
        const here = dist[sim.y * W + sim.x], e = [0, 1, 3, 2].map(k => [k, sim.x + DIRS[k][0], sim.y + DIRS[k][1]]).find(q => q[1] >= 0 && q[1] < W && q[2] >= 0 && q[2] <= sim.c.lanes + 1 && dist[q[2] * W + q[1]] < here);
        if (e && clearFor(sim, e[1], e[2], sim.n + 1, 1)) d = e[0];
      } else { const pl = rhPlan(sim, dist, hand.look); d = pl === undefined ? null : pl; }
    }
    if (d != null) pairs.push([sim.n, d]);
    rhStep(sim, d);
  }
  return { move: { log: rhLog(pairs), steps: sim.n, end: sim.end, got: sim.carry }, sim };
}
export function randomMove(mini, p, rng) { return rhAi(mini, p, needRng(rng), rhHand(mini, 'easy')).move; }
