// Block Drop: the computer's play. Every place the piece can go is scored by the board it leaves: rows cleared are
// good; height, holes under blocks and an uneven top are bad; filling the board is worst. By level (below): Normal takes
// the best place give or take a little; Hard also plays the piece after it in its best place and takes the pair worth
// most; Easy takes one of the best third at random.
import { tune } from '../../core/tune.js';
import { blockKind, blockPlaces, blockTry, blocksCfg } from './rules.js';
import * as R from './rules.js';

function shape(g) {
  const cols = g[0].length, rows = g.length; let agg = 0, holes = 0, bump = 0, prev = null, max = 0;
  for (let x = 0; x < cols; x++) { let h = 0; for (let y = rows - 1; y >= 0; y--) if (g[y][x]) { h = y + 1; break; } for (let y = 0; y < h; y++) if (!g[y][x]) holes++; agg += h; max = Math.max(max, h); if (prev != null) bump += Math.abs(h - prev); prev = h; }
  return { agg, holes, bump, max };
}
const value = t => { if (t.over) return -60; const s = shape(t.grid); return t.cleared.length * 12 - s.agg * 0.5 - s.holes * 3.2 - s.bump * 0.4; };
const battle = m => m.v >= 3;
const other = p => p === 'X' ? 'O' : 'X';
// Junk rises from the bottom. A clear wins only if an occupied row would leave
// the opponent's board, rather than merely reaching a running lines total.
const attackWins = (g, n) => n > 0 && g.slice(Math.max(0, g.length - n)).some(row => row.some(Boolean));
function battleValue(t, opponent, attackRows) {
  if (t.over) return -1000000;
  if (attackWins(opponent, t.cleared.length * attackRows)) return 10000;
  const s = shape(t.grid), headroom = t.grid.length - s.max;
  return t.cleared.length * 14 * attackRows - s.agg * .5 - s.holes * 3.2 - s.bump * .4 - Math.max(0, 3 - headroom) ** 2 * 4;
}
const order = (a, b) => Number(b.win) - Number(a.win) || b.v - a.v;
function ranked(pm, me, deep) {
  const g = pm.grid[me], kind = blockKind(pm, me, pm.k[me]), next = blockKind(pm, me, pm.k[me] + 1);
  const combat = battle(pm), opponent = pm.grid[other(me)], attackRows = blocksCfg(pm).attackRows || 1;
  const val = t => combat ? battleValue(t, opponent, attackRows) : value(t);
  return blockPlaces(g, kind).map(m => {
    const t = blockTry(g, kind, m.r, m.c); let v = val(t);
    if (deep && !t.over && !(combat && attackWins(opponent, t.cleared.length * attackRows))) v = t.cleared.length * (combat ? 14 * attackRows : 12) + blockPlaces(t.grid, next).reduce((b, n) => Math.max(b, val(blockTry(t.grid, next, n.r, n.c))), -Infinity);
    return { m, v, lines: t.cleared.length, over: t.over, win: combat && !t.over && attackWins(opponent, t.cleared.length * attackRows) };
  }).sort(order);
}
// Holding is a separate move. Compare the best placement after a legal swap,
// but never report the swap itself as already winning the square.
function actions(pm, me, deep) {
  const all = ranked(pm, me, deep);
  if (pm.v < 4 || !R.blockCanHold?.(pm, me)) return all;
  const swapped = R.blockHold(pm, me);
  if (!swapped) return all;
  const after = ranked(swapped, me, deep)[0], current = all[0];
  if (after && (!current || (current.over && !after.over) || (!current.win && after.win) || after.v > current.v + .01)) {
    all.push({ m: 'hold', v: after.v, lines: 0, over: after.over, win: false, hold: true });
    all.sort(order);
  }
  return all;
}
const sameMove = (a, b) => typeof a === 'string' || typeof b === 'string' ? a === b : !!a && !!b && a.r === b.r && a.c === b.c;
export function needs(pm, p) {
  const c = blocksCfg(pm);
  if (battle(pm)) {
    const them = shape(pm.grid[other(p)]), mine = shape(pm.grid[p]);
    // The match picker needs a bounded estimate. Distance is remaining stack
    // headroom, adjusted for the player's own ability to keep placing pieces.
    return Math.max(1, (pm.rows - them.max + 1) / Math.max(.8, c.pieces * .35 * (c.attackRows || 1)) + mine.holes * .08);
  }
  const left = c.lines - pm.lines[p];
  return pm.final && pm.final.by === p ? 1 : left <= 0 ? 0 : Math.max(1, left * 2.3 / c.pieces);
}
export function lead(pm) {
  if (!battle(pm)) return pm.lines.X === pm.lines.O ? '' : pm.lines.X > pm.lines.O ? 'X' : 'O';
  const x = shape(pm.grid.X), o = shape(pm.grid.O);
  const danger = s => s.max + s.holes * .3 + s.agg * .02;
  const d = danger(x) - danger(o);
  return Math.abs(d) < .05 ? '' : d < 0 ? 'X' : 'O';
}
const LV = { easy: 'Easy', normal: 'Normal', hard: 'Hard' };
const lvNum = (pm, key, level, D) => { const L = LV[level] ? level : 'normal', v = tune(pm)[key + LV[L]]; return v != null && v !== '' && Number.isFinite(Number(v)) ? Number(v) : D[L]; };
// Each level's play is its settings (meta.js TUNE, Computer: Easy / Normal / Hard): how many pieces it thinks ahead
// (`aiLook<Level>`: 1 the piece in hand, 2 the next one too), how loosely it judges a place (`aiLoose<Level>`: a random
// amount up to that added to each place's worth) and how wide it picks (`aiShare<Level>`, %: one of that share of the
// best places at random).
export const LOOK = { easy: 1, normal: 1, hard: 2 }, LOOSE = { easy: 0, normal: 2.5, hard: 0 }, SHARE = { easy: 33, normal: 0, hard: 0 };
export function best(pm, me, rng, style, ctx) {
  const c = blocksCfg(pm), level = (ctx && ctx.level) || 'normal', all = actions(pm, me, lvNum(pm, 'aiLook', level, LOOK) >= 2);
  const safe = battle(pm) && all.some(q => !q.over);
  const surviving = safe ? all.filter(q => !q.over) : all;
  const opts = battle(pm) && surviving.some(q => q.win) ? surviving.filter(q => q.win) : surviving;
  const loose = lvNum(pm, 'aiLoose', level, LOOSE), share = lvNum(pm, 'aiShare', level, SHARE);
  if (loose > 0) { opts.forEach(q => { q.v += rng() * loose; }); opts.sort(order); }
  const e = share > 0 ? opts[Math.floor(rng() * Math.max(1, Math.ceil(opts.length * share / 100)))] : opts[0];
  return { move: e.m, q: battle(pm) ? (e.win ? 1 : 0) : pm.lines[me] + e.lines >= c.lines ? 1 : 0, ...(battle(pm) ? { qLose: e.hold ? 0 : e.over ? 1 : 0 } : {}) };
}
// A weaker place a person might choose (the mistake rate, core/ai.js aiSlip): one of the worse half of the places.
export function worse(pm, me, rng, ctx) {
  const all = actions(pm, me, false), opts = battle(pm) && all.some(q => !q.over) ? all.filter(q => !q.over) : all, b = ctx && ctx.best, rest = opts.slice(Math.floor(opts.length / 2)).filter(q => !sameMove(q.m, b));
  return rest.length ? rest[Math.floor(rng() * rest.length)].m : null;
}
