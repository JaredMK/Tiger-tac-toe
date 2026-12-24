// Page Turner: the rules (pure: no page, no clock; the server runs the same code).
// Each player their own points and their own targets. A big book of `pages` pages (1000), open as two-page spreads:
// spread s shows pages 2s (left) and 2s + 1 (right), s from 1 to pages / 2 - 1. An attempt: the player is given a target
// page (`ptTarget`), opens the book at a random spread at least `gap` pages from it (`ptStart`), and flips: a hold on
// the right turns leaves forwards, a hold on the left backwards, one leaf on the press and then faster the longer the
// hold lasts (`ptFlips`: `v0` leaves a second, rising by `acc` a second, to `vmax`). The page numbers are hidden while
// flipping: the player judges by how thick each side of the book looks. Both the target and the start come from the
// square's public seed, the player and the attempt's number, so every phone and the server agree. The move is the
// holds themselves, `{ h: [[t0, t1, d], ...] }` (ms from the book opening, d 1 forwards, -1 back), and the rules work
// out the spread it ends on (`ptPos`), so the other phone replays the flipping as it was done. How far off it was
// (pages from the target to the nearer page of the spread, as a share of the book) picks the band (`ptBand`: within
// `b1` 1% scores `p1` 5, within `b2` 3% `p2` 2, within `b3` 8% `p3` 1, else nothing); first to `goal` 8 takes the
// square. The target page on the spread (`perfect`, on by default) takes the square at once, whatever the points.
// Equal turns (`even`, on by default) as Stop Watch's: a player who reaches the goal with an attempt more waits
// (`mini.final`) for one answering attempt: more points takes it, then the nearer page, else a draw; never answered,
// the leader's next move there takes it ('claim'). Where the flipping stopped is the phone's word (the server cannot
// time a finger), so the game is held out of Find Match (core/games.js FIND_MATCH_HOLD).
import { makeRng, needRng, randInt } from '../../core/random.js';
import { tune } from '../../core/tune.js';

// ms: the book opening; the beat before the page numbers show; the result on show; a pause in a replay at most; a
// replay's flipping squeezed into at most this; the most holds and the longest attempt a move may hold.
export const PT = { open: 650, beat: 450, show: 1800, gap: 380, rep: 7000, holds: 400, maxMs: 1800000 };
export function ptCfg(mini) {
  const t = tune(mini), pages = Math.max(100, Math.round(t.pages / 2) * 2);
  const b1 = Math.min(t.b1, t.b2, t.b3), b3 = Math.max(t.b1, t.b2, t.b3), b2 = Math.min(Math.max(t.b2, b1), b3);
  return { pages, leaves: pages / 2, gap: Math.min(t.gap, pages / 3), goal: t.goal, even: t.even !== 'off', perfect: t.perfect !== 'off', b: [b1, b2, b3], p: t.p1 > 0 || t.p2 > 0 || t.p3 > 0 ? [t.p1, t.p2, t.p3] : [1, 0, 0]   /* (never a square nobody can score in: the nearest band is worth a point at least) */,
    v0: t.v0, acc: t.acc, vmax: Math.max(t.v0, t.vmax), ai: { easy: t.aiErrEasy, normal: t.aiErr, hard: t.aiErrHard } };
}
export function create(type, rng) { return { type, seed: randInt(needRng(rng), 1e9), pts: { X: 0, O: 0 }, n: { X: 0, O: 0 }, final: null, last: null }; }
// p's attempt n (default: the next): its target page (2 to pages - 1) and the spread the book opens at.
function draw(mini, p, n) {
  const c = ptCfg(mini), r = makeRng(`pageturn:${mini.seed}:${p}:${n == null ? mini.n[p] : n}`);
  const target = 2 + Math.floor(r() * (c.pages - 2));
  let s = 1;
  for (let k = 0; k < 60; k++) { s = 1 + Math.floor(r() * (c.leaves - 1)); if (ptOff(target, s) >= c.gap) break; }
  return { target, start: s };
}
export const ptTarget = (mini, p, n) => draw(mini, p, n).target;
export const ptStart = (mini, p, n) => draw(mini, p, n).start;
export const ptPages = s => [2 * s, 2 * s + 1];
// Pages from the target to the nearer page of spread s (0: the target is on it).
export function ptOff(target, s) { const a = 2 * s, b = a + 1; return target === a || target === b ? 0 : Math.min(Math.abs(target - a), Math.abs(target - b)); }
export const ptPct = (c, off) => Math.round(off / c.pages * 1000) / 10;   // % of the book, one decimal
export function ptBand(c, off) { if (off === 0) return 0; const pc = ptPct(c, off); for (let i = 0; i < 3; i++) if (pc <= c.b[i]) return i; return 3; }
export const ptPts = (c, band) => (band < 3 ? c.p[band] : 0);
// The leaves a hold has passed after h ms (counted the leaf on the press itself: a tap turns one).
export function ptDist(c, h) {
  const t = Math.max(0, h) / 1000, tc = (c.vmax - c.v0) / Math.max(1e-9, c.acc);
  return t <= tc ? c.v0 * t + c.acc * t * t / 2 : c.v0 * tc + c.acc * tc * tc / 2 + c.vmax * (t - tc);
}
export const ptFlips = (c, h) => 1 + Math.floor(ptDist(c, h));
export const ptSpeed = (c, h) => Math.min(c.vmax, c.v0 + c.acc * Math.max(0, h) / 1000);   // leaves a second at h ms into a hold
const clampS = (c, s) => Math.max(1, Math.min(c.leaves - 1, s));
// The spread after the holds `h` from `start`; `now` (ms) counts a hold still going (t1 null) up to then.
export function ptPos(c, start, h, now) {
  let s = start;
  for (const [t0, t1, d] of h || []) { const e = t1 == null ? now : t1; if (e == null || e < t0) continue; s = clampS(c, s + d * ptFlips(c, e - t0)); }
  return s;
}
export function ptHoldsOk(h) {
  if (!Array.isArray(h) || h.length > PT.holds) return false;
  let prev = 0;
  for (const x of h) {
    if (!Array.isArray(x) || x.length !== 3) return false;
    const [t0, t1, d] = x;
    if (!Number.isInteger(t0) || !Number.isInteger(t1) || t0 < prev || t1 < t0 || t1 > PT.maxMs || (d !== 1 && d !== -1)) return false;
    prev = t1;
  }
  return true;
}
const other = p => (p === 'X' ? 'O' : 'X');
export const ptWaits = (mini, p) => !!(mini.final && mini.final.by === p);
export function apply(mini, p, m, rng, idx) {
  const c = ptCfg(mini), o = other(p);
  if (ptWaits(mini, p)) { mini.last = null; return { ok: true, outcome: 'win', note: 'unanswered' }; }
  if (!m || typeof m !== 'object' || !ptHoldsOk(m.h)) return { ok: false, reason: 'bad' };
  const { target, start } = draw(mini, p), s = ptPos(c, start, m.h), off = ptOff(target, s), band = ptBand(c, off), pts = ptPts(c, band), from = mini.pts[p], f = mini.final;
  mini.pts[p] = from + pts;
  mini.last = { by: p, n: mini.n[p], target, start, s, off, pct: ptPct(c, off), band, pts, from, to: mini.pts[p] };
  mini.n[p]++;
  if (c.perfect && off === 0) { mini.last.perfect = true; mini.final = null; return { ok: true, outcome: 'win', note: 'perfect' }; }
  const there = mini.pts[p] >= c.goal;
  if (f && f.by === o) {                                          // the answer: there too with more points takes it; level on points, the nearer page; level on both, a draw
    const d = there ? (mini.pts[p] - f.pts) || (f.off - off) : -1;
    mini.last.ans = d > 0 ? 'passed' : d < 0 ? 'held' : 'tie';
    return d > 0 ? { ok: true, outcome: 'win', note: 'passed' } : d < 0 ? { ok: true, outcome: 'win', winner: o, note: 'held' } : { ok: true, outcome: 'draw', note: 'tie' };
  }
  if (!there) return { ok: true, outcome: 'continue', note: pts ? 'score' : 'miss' };
  if (c.even && mini.n[p] > mini.n[o]) { mini.final = { by: p, pts: mini.pts[p], off }; mini.last.reached = true; return { ok: true, outcome: 'continue', note: 'reached' }; }
  return { ok: true, outcome: 'win', note: 'won' };
}
export function timeoutClose(mini, p) { return null; }          // (no move is played for a player out of time; an attempt under way goes in from the phone as it stands)
export function publicView(mini) {
  return { type: 'pageturn', seed: mini.seed, pts: { X: mini.pts.X, O: mini.pts.O }, n: { X: mini.n.X, O: mini.n.O }, final: mini.final ? { ...mini.final } : null, last: mini.last ? { ...mini.last } : null };
}
// The holds that turn `k` leaves (signed: forwards or back) from the book opening at `at` ms: one long hold short of it,
// then single taps to finish (a person's way; the tests' stand-in and the computer's).
export function ptHoldsFor(c, k, at = 400, taps = 2) {
  const h = [], d = k < 0 ? -1 : 1; let left = Math.abs(k), t = at;
  if (!left) return h;
  const tap = Math.min(taps, left - 1), main = left - tap;
  let lo = 0, hi = 600000;                                         // the shortest hold that turns `main` leaves
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (ptFlips(c, mid) >= main) hi = mid; else lo = mid; }
  if (ptFlips(c, 0) >= main) hi = 0;
  h.push([t, t + hi, d]); t += hi + 300;
  for (let i = 0; i < tap; i++) { h.push([t, t + 90, d]); t += 330; }
  return h;
}
export function randomMove(mini, p, rng, from, empties) {        // (the tests' stand-in: a spread within 5% of the book either way)
  if (ptWaits(mini, p)) return 'claim';
  const c = ptCfg(mini), { target, start } = draw(mini, p), aim = clampS(c, Math.round((target + (needRng(rng)() * 2 - 1) * c.pages * 0.05) / 2));
  return { h: ptHoldsFor(c, aim - start) };
}
export function moveFlash(m, p, range, bjFrom, mini, flash) { if (mini.last) flash.pt = { ...mini.last, h: m && Array.isArray(m.h) ? m.h.map(x => x.slice()) : [] }; }
// Someone else's attempt as shown: the book opening, the holds as they were made with each pause between them cut to
// PT.gap (and the whole squeezed into PT.rep when longer: `k` the speed), the beat, the reveal.
export function ptReplay(h) {
  const segs = []; let raw = 0, prev = 0;
  for (const [t0, t1, d] of h || []) { raw += Math.min(PT.gap, t0 - prev); segs.push({ at: raw, len: t1 - t0, d }); raw += t1 - t0; prev = t1; }
  raw += h && h.length ? PT.gap : 0;
  const k = Math.max(1, raw / PT.rep);
  return { segs, k, ms: Math.round(raw / k) };
}
export const ptRunMs = l => PT.open + ptReplay(l.h).ms;
// The spread, the hold under way (its d and how long it has lasted, ms of the original) at t ms into the replay's flipping.
export function ptReplayAt(c, start, rp, t) {
  let s = start; const raw = Math.max(0, t) * rp.k;
  for (const g of rp.segs) {
    if (raw < g.at) return { s, d: 0, h: 0 };
    if (raw < g.at + g.len) { const hh = raw - g.at; return { s: clampS(c, s + g.d * ptFlips(c, hh)), d: g.d, h: hh }; }
    s = clampS(c, s + g.d * ptFlips(c, g.len));
  }
  return { s, d: 0, h: 0 };
}
export function flashMs(f, winLen, won) { return f.pt ? ptRunMs(f.pt) + PT.beat + PT.show + (won ? 400 : 0) + (f.pt.perfect ? 300 : 0) : 0; }
