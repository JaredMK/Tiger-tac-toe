// Coin Flip Race: the rules (pure: no page, no clock; the server runs the same code).
// Each player has their own `coins` coins (10), all starting wrong side up. A move is one tap, 'flip': every coin of
// the mover's still wrong side up is tossed, each landing right side up with chance `chance` (50%; the move's rng: the
// server's online); a coin that lands right stays right for good. All of a player's coins right side up takes the
// square. Nothing hidden, no choice to make.
// Equal turns (`even`, a setting, off by default): with a flip a turn both players finish on the same turn of theirs
// in 18% of squares, and whoever flipped first takes those: the first to flip wins 58.9% at 10 coins (exactly: half of
// one plus the chance of that tie), under the 60% line, so the plain rule is the default. On: a player who finishes
// having flipped more often here than the other (`mini.final = { by }`, note `reached`) does not take the square yet:
// the other player gets one flip to answer. All of theirs right too: a draw (`tie`, the square resets); else it is the
// first one's (`held`, with `winner`). An answer never made is taken by the leader's next move there (`unanswered`).
import { needRng } from '../../core/random.js';
import { tune, tuneLive } from '../../core/tune.js';

// A flip's moments, ms from the move (view.js and the stylesheet's [coinrace] block mirror them): every tossed coin is
// in the air `len` (down at `land`, 78% of it, a small bounce after), each `gap` after the one before; a single last
// coin is tossed higher and slower (`solo` times as long); then the result is held, a win's wave a little longer.
export const CRT = { land: 780, len: 1000, gap: 70, solo: 1.5, hold: 520, win: 650 };
const other = p => (p === 'X' ? 'O' : 'X');
export function raceCfg(mini) { const t = tune(mini); return { chance: Math.max(0.05, Math.min(0.95, (Number(t.chance) || 50) / 100)), even: t.even === 'on' }; }
export const raceRight = (mini, p) => mini.up[p].reduce((s, v) => s + (v ? 1 : 0), 0);
export const raceWrong = (mini, p) => mini.up[p].length - raceRight(mini, p);
export function create(type, rng) {
  const n = Math.max(2, Math.min(16, Math.round(Number(tuneLive(type).coins) || 10)));
  return { type, v: 1, n, up: { X: Array(n).fill(0), O: Array(n).fill(0) }, turns: { X: 0, O: 0 }, final: null, last: null };
}
export function apply(mini, p, m, rng, idx) {
  if (m !== 'flip') return { ok: false, reason: 'bad' };
  const c = raceCfg(mini), o = other(p), mine = mini.up[p];
  const tossed = []; mine.forEach((v, i) => { if (!v) tossed.push(i); });
  if (!tossed.length) {                                            // (only a player waiting on an answer has none left: the answer was never made, the square is theirs)
    if (mini.final && mini.final.by === p) { mini.last = null; return { ok: true, outcome: 'win', note: 'unanswered' }; }
    return { ok: false, reason: 'none' };
  }
  const r = needRng(rng), from = raceRight(mini, p), res = tossed.map(() => (r() < c.chance ? 1 : 0));
  tossed.forEach((i, j) => { if (res[j]) mine[i] = 1; });
  mini.turns[p] = (mini.turns[p] || 0) + 1;
  const to = raceRight(mini, p), all = to === mini.n, answering = !!mini.final && mini.final.by === o;
  mini.last = { by: p, tossed, res, from, to, n: mini.n };
  if (answering) return all ? { ok: true, outcome: 'draw', note: 'tie' } : { ok: true, outcome: 'win', winner: o, note: 'held' };
  if (!all) return { ok: true, outcome: 'continue', note: 'flip' };
  if (c.even && mini.turns[p] > (mini.turns[o] || 0)) { mini.final = { by: p }; return { ok: true, outcome: 'continue', note: 'reached' }; }
  return { ok: true, outcome: 'win', note: 'won' };
}
export function canMove(mini, p) { return raceWrong(mini, p) > 0 || !!(mini.final && mini.final.by === p); }
export function timeoutClose(mini, p) { return null; }          // (a move is one tap: nothing is ever under way)
export function publicView(mini) { return JSON.parse(JSON.stringify(mini)); }   // (nothing hidden)
export function randomMove(mini, p, rng, from, empties) { return 'flip'; }
// The expected flips to turn k wrong coins, each landing right with chance q a flip.
const NEED = new Map();
export function raceNeeds(k, q) {
  if (k <= 0) return 0;
  const key = k + ':' + q; if (NEED.has(key)) return NEED.get(key);
  const E = [0], C = (a, b) => { let v = 1; for (let i = 0; i < b; i++) v = v * (a - i) / (i + 1); return v; };
  for (let n = 1; n <= k; n++) { let s = 1; for (let j = 1; j < n; j++) s += C(n, j) * Math.pow(1 - q, j) * Math.pow(q, n - j) * E[j]; E[n] = s / (1 - Math.pow(1 - q, n)); }   // (j of the n still wrong after the flip)
  NEED.set(key, E[k]); return E[k];
}
export function moveFlash(m, p, range, bjFrom, mini, flash) { flash.cr = mini.last ? JSON.parse(JSON.stringify(mini.last)) : null; }   // (which coins were tossed and how each landed: the view plays the move's own toss)
export const raceMs = l => { const k = l && l.tossed ? l.tossed.length : 0; return !k ? 0 : k === 1 ? Math.round(CRT.len * CRT.solo) : CRT.len + (k - 1) * CRT.gap; };   // a flip, played: the last coin down and settled
export function flashMs(f, winLen, won) { return raceMs(f.cr) + CRT.hold + (won ? CRT.win : 0); }
