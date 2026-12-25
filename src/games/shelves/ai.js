// Shelves: the computer's play (v 2, the wheel).
import { other } from '../../core/util.js';
import { randInt } from '../../core/random.js';
import { shelfAt, shelfCfg, shelfFaces, shelfMaj, shelfNeed, shelfOn, shelfOpen } from './rules.js';

// A shelf is over once a side has more than half its spots (or it is full).
const over = (a, b, per) => a >= shelfMaj(per) || b >= shelfMaj(per) || a + b >= per;
const add = (a, b, k, per) => Math.min(per - b, shelfMaj(per), a + k);   // the boxes stop at the one that wins the shelf

// A shelf as the mover sees it: [mine, theirs]. A position: every shelf, sorted (shelves are alike).
const shelvesOf = (pm, me, per) => { const o = other(me), out = []; for (let s = 0; s * per < pm.cells.length; s++) { const a = shelfAt(pm.cells, s, per); out.push([a[me], a[o]]); } return out; };
// How a position looks to the mover without playing on: shelves held, and a share of each open shelf by its lead.
function look(sh, per, need) {
  let v = 0, mine = 0, theirs = 0;
  for (const [a, b] of sh) {
    if (over(a, b, per)) { if (a > b) mine++; else if (b > a) theirs++; continue; }
    v += 0.8 * (a - b) / (per - a - b + 1);
  }
  if (mine >= need) return 1; if (theirs >= need) return -1;
  return Math.max(-0.95, Math.min(0.95, (mine - theirs + v) / need));
}
const MEMO = new Map();                                          // settings -> Map(position -> its value for the mover)
// The value of a position for the player to move: +1 the square, -1 the other's; the wheel's numbers as likely.
function solve(sh, c, need, depth, memo, clock) {
  let mine = 0, theirs = 0, open = 0;
  for (const [a, b] of sh) { if (over(a, b, c.per)) { if (a > b) mine++; else if (b > a) theirs++; } else open++; }
  if (mine >= need) return 1; if (theirs >= need) return -1; if (!open) return 0;
  if (depth <= 0 || clock.out) return look(sh, c.per, need);
  const key = sh.map(x => x[0] * 8 + x[1]).sort((x, y) => x - y).join(',') + '|' + (depth > 90 ? 'x' : depth);
  const got = memo.get(key); if (got !== undefined) return got;
  if (clock.until && (++clock.n & 127) === 0 && clock.until() <= 0) clock.out = true;
  let best = -Infinity; const seen = new Set();
  for (let s = 0; s < sh.length; s++) {
    const [a, b] = sh[s]; if (over(a, b, c.per)) continue;
    const kind = a * 8 + b; if (seen.has(kind)) continue; seen.add(kind);
    let v = 0;
    for (const k of c.faces) {
      const next = sh.map((x, i) => (i === s ? [x[1], add(a, b, k, c.per)] : [x[1], x[0]]));   // (the other side's view)
      v -= solve(next, c, need, depth - 1, memo, clock) / c.faces.length;
    }
    if (v > best) best = v;
  }
  if (!clock.out) memo.set(key, best);
  return best;
}
// Each shelf's value for the mover, looking `depth` moves on (Infinity: the square solved).
export function shelfValues(pm, me, depth, until) {
  const c = shelfCfg(pm); c.faces = shelfFaces(c).filter(k => k > 0);   // (a blank only passes the turn: the search weighs the faces that lay boxes, so a position never leads back to itself)
  const sh = shelvesOf(pm, me, c.per), need = shelfNeed(sh.length), clock = { until, n: 0, out: false };
  const id = [sh.length, c.per, c.faces.join('')].join(':'); let memo = MEMO.get(id); if (!memo) { memo = new Map(); MEMO.set(id, memo); }
  if (memo.size > 300000) memo.clear();
  const out = [];
  for (const s of shelfOpen(pm.cells, c.per)) {
    const [a, b] = sh[s]; let v = 0;
    for (const k of c.faces) v -= solve(sh.map((x, i) => (i === s ? [x[1], add(a, b, k, c.per)] : [x[1], x[0]])), c, need, depth - 1, memo, clock) / c.faces.length;
    out.push({ s, v });
  }
  return out;
}
// The turns still needed: the shelves short of the square, each about a turn and a half, less the leads it has.
export function needs(pm, p) {
  const c = shelfCfg(pm), n = pm.cells.length / c.per, need = shelfNeed(n);
  let lead = 0; for (let s = 0; s < n; s++) { const a = shelfAt(pm.cells, s, c.per); if (a.room) lead += Math.max(0, a[p] - a[other(p)]) / c.per; }
  return Math.max(0.3, (need - shelfOn(pm.cells, p, c.per)) * (c.per / (c.wheel + 1)) * 0.6 - lead);
}
// Easy looks no further than the boxes now (`aiLookEasy` 1), Normal a move on, Hard solves the square where it
// is small enough (the usual 5 shelves of 5), else looks four moves on, within ctx.until.
export function best(pm, me, rng, style, ctx) {
  const c = shelfCfg(pm), level = (ctx && ctx.level) || 'normal', n = pm.cells.length / c.per;
  const small = n * c.per <= 25;
  const depth = level === 'hard' ? (small ? Infinity : 4) : level === 'easy' ? Number(c.aiLookEasy) || 1 : Number(c.aiLookNormal) || 2;
  const vals = shelfValues(pm, me, depth === Infinity ? 99 : depth, level === 'hard' && ctx ? ctx.until : null);
  let top = null; for (const x of vals) { const v = x.v + (rng ? rng() * 0.01 : 0); if (!top || v > top.v) top = { s: x.s, v }; }
  return { move: top.s, i: top.s, v: top.v };
}
// A weaker pick (the level's mistakes, core/ai.js aiSlip): any other shelf with room.
export function worse(pm, me, rng, ctx) {
  const open = shelfOpen(pm.cells, shelfCfg(pm).per).filter(s => s !== (ctx && ctx.best));
  return open.length ? open[randInt(rng, open.length)] : null;
}
