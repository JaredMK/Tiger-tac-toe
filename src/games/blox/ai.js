// Blocks: the computer's play. A clear only ever comes from a line someone left nearly full, so the game is to take the
// clears on offer and to leave none behind. Normal takes the placement that clears the most and, among those, the one
// that leaves the board least dangerous (`danger`: every row, column and box weighed by how few cells it still lacks).
// Easy plays Normal's move with its level's slips (a random legal placement: core/ai.js aiSlip, the game's own mistake
// setting). Hard takes Normal's best few and looks a reply ahead: for each, the clears the other player should expect
// from it, over every shape they could be offered (their offer is not on show, so it is weighed, not read), within the
// time it is given.
import { bloxLines, bloxN, SHAPES, bloxCfg, bloxMoves, bloxOffer, bloxPlaces, bloxPool, bloxTry } from './rules.js';

const other = p => (p === 'X' ? 'O' : 'X');
export const BLOX_AI = { w: [0, 10, 4, 1.5, 0.4], top: 12, win: 1000, clear: 100 };
export function needs(pm, p) { const c = bloxCfg(pm); return Math.max(1, (c.clears - pm.got[p]) * 1.5); }   // (a clear takes about a turn and a half: one to be left, one to take)
// How dangerous a board is to leave: each line's weight by the cells it still lacks (one short is a gift).
export function danger(cells) {
  let v = 0;
  for (const l of bloxLines(bloxN(cells))) { let miss = 0; for (const k of l.cells) if (!cells[k]) miss++; v += BLOX_AI.w[miss] || 0; }
  return v;
}
// The clears the other player should expect from this board: for each family of shapes the most one of its forms
// could clear (the forms averaged), then the best of three families drawn at random.
export function replyClears(cells, pool, need) {
  const fam = new Map();
  for (const s of pool) {
    let top = 0;
    for (const [r, c] of bloxPlaces(cells, s)) { const n = bloxTry(cells, s, r, c, 'X').lines.length; if (n > top) top = n; }
    const v = top + (top >= need ? 3 : 0);                          // (a reply that takes the square counts for much more)
    const f = fam.get(s.fam) || { sum: 0, n: 0 }; f.sum += v; f.n++; fam.set(s.fam, f);
  }
  const vals = [...fam.values()].map(f => f.sum / f.n).sort((a, b) => b - a), n = vals.length;
  if (n < 3) return vals[0] || 0;
  let e = 0; const all = n * (n - 1) * (n - 2) / 6;
  vals.forEach((v, i) => { const rest = n - 1 - i; e += v * (rest * (rest - 1) / 2) / all; });   // (the i-th best is the best of a draw of three when the other two come from the ones below it)
  return e;
}
export function best(pm, me, rng, style, ctx) {
  const moves = bloxMoves(pm);
  if (!moves.length) return { move: null, q: 0 };
  const c = bloxCfg(pm), offer = bloxOffer(pm), level = (ctx && ctx.level) || 'normal', until = ctx && typeof ctx.until === 'function' ? ctx.until : null;
  const need = c.clears - pm.got[me];
  let scored = moves.map(m => { const t = bloxTry(pm.cells, SHAPES[offer[m.k]], m.r, m.c, me), n = t.lines.length; return { m, t, n, v: (n >= need ? BLOX_AI.win : 0) + n * BLOX_AI.clear - danger(t.cells) + rng() * 0.01 }; });
  scored.sort((a, b) => b.v - a.v);
  if (level === 'hard' && scored[0].n < need) {
    const pool = bloxPool(c.maxSize, c.n, pm.v), oppNeed = c.clears - pm.got[other(me)];
    const top = scored.slice(0, BLOX_AI.top);
    for (const s of top) {
      if (until && until() <= 0) break;
      s.v = s.n * BLOX_AI.clear - BLOX_AI.clear * replyClears(s.t.cells, pool, oppNeed) - 0.2 * danger(s.t.cells) + rng() * 0.01; s.deep = true;
    }
    const deep = top.filter(s => s.deep);
    if (deep.length) scored = deep.sort((a, b) => b.v - a.v);
  }
  const lead = pm.got[me] - pm.got[other(me)];
  return { move: scored[0].m, q: scored[0].n ? 0.5 : lead > 0 ? 0.3 : 0.15 };
}
