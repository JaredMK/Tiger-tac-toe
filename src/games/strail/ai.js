// Stack Trail: the computer's play. A tray is scored by its tops alone (`score`: every run of the winning length
// counts for the side whose tops it holds, the more the better; a run holding both sides' tops counts for neither).
// Every level takes a win it sees. A tall stack has thousands of walks, so each level looks at a sample of them
// (`CAP` a stack; the short ones whole).
import { other } from '../../core/util.js';
import { tune } from '../../core/tune.js';
import { sktLines, sktMoves, sktPlay, sktLine, sktTop } from './rules.js';

const W = [0, 1, 5, 22, 120, 600];
export const CAP = { easy: 26, normal: 40, hard: 60 };
export function score(st, n, L, me) {
  let s = 0; const o = other(me);
  for (const w of sktLines(n, L)) { let a = 0, b = 0; for (const k of w) { const t = sktTop(st[k]); if (t === me) a++; else if (t === o) b++; } if (a && !b) s += W[a]; else if (b && !a) s -= W[b] * 1.1; }
  return s;
}
// Every move of p looked at, with the tray it leaves and what it is worth to p, best first.
function ranked(st, n, L, p, cap, rng) {
  const out = [], o = other(p);
  for (const m of sktMoves(st, n, cap, rng)) {
    const after = sktPlay(st, p, m.c, m.path);
    const end = sktLine(after, n, L, p).length ? 'win' : sktLine(after, n, L, o).length ? 'lose' : '';
    out.push({ m, after, end, v: end === 'win' ? 1e6 : end === 'lose' ? -1e6 : score(after, n, L, p) });
  }
  out.sort((x, y) => y.v - x.v); return out;
}
// The other side's best answer to a tray, as its own worth (a win 1e6).
function reply(st, n, L, o, cap, rng) { const r = ranked(st, n, L, o, cap, rng); return r.length ? r[0].v : 0; }
export function needs(pm, p) {
  let most = 0; const o = other(p);
  for (const w of sktLines(pm.n, pm.L)) { let a = 0, b = 0; for (const k of w) { const t = sktTop(pm.st[k]); if (t === p) a++; else if (t === o) b++; } if (!b) most = Math.max(most, a); }
  return Math.max(1, pm.L - most);
}
// Each level's play is its settings (meta.js TUNE, Computer: Easy / Normal / Hard): `aiGuard<Level>` how many of its
// best moves it checks against the other side's answer (0: none, it never sees a line it hands over), and its
// mistakes (`aiMiss<Level>`, `worse`). Hard weighs each of them by the answer's worth too; Normal only drops the ones
// that lose at once.
const LV = { easy: 'Easy', normal: 'Normal', hard: 'Hard' };
export const GUARD = { easy: 1, normal: 6, hard: 14 };
function guardOf(pm, level) { const v = tune(pm)['aiGuard' + LV[level]]; return v != null && v !== '' && Number.isFinite(Number(v)) ? Math.max(0, Number(v)) : GUARD[level]; }
export function best(pm, me, rng, style, ctx) {
  const level = LV[ctx && ctx.level] ? ctx.level : 'normal', n = pm.n, L = pm.L, o = other(me), until = ctx && typeof ctx.until === 'function' ? ctx.until : null;
  const all = ranked(pm.st, n, L, me, CAP[level], rng);
  if (!all.length) return null;
  const out = x => ({ move: { c: x.m.c, path: x.m.path }, q: x.end === 'win' ? 1 : 0.08 });
  if (all[0].end === 'win') return out(all[0]);
  const live = all.filter(x => x.end !== 'lose');
  if (!live.length) return out(all[0]);
  const guard = guardOf(pm, level), canAnswer = pm.left[o] > 0;
  if (!guard || !canAnswer) { const top = live.filter(x => x.v >= live[0].v - 1e-9); return out(top[Math.floor(rng() * top.length)]); }
  let pick = null, pv = -Infinity;
  for (let i = 0; i < live.length && i < guard; i++) {
    if (until && i > 2 && until() <= 0) break;   // (ctx.until: the ms a search may still spend; none: its fixed work)
    const x = live[i], r = reply(x.after, n, L, o, level === 'hard' ? CAP.normal : 12, rng);
    const v = r >= 1e6 ? -1e5 + x.v : level === 'hard' ? x.v - 0.8 * r : x.v;
    if (v > pv + 1e-9 || (Math.abs(v - pv) <= 1e-9 && rng() < 0.5)) { pv = v; pick = x; }
    if (level !== 'hard' && r < 1e6) break;                       // Normal: its best move that does not lose at once
  }
  return out(pick || live[0]);
}
// A weaker move a person might make (the mistake rate, core/ai.js aiSlip): one of its better-looking moves, not the
// one it would play, never one that hands the square over at once where it has another.
export function worse(pm, me, rng, ctx) {
  const b = ctx && ctx.best, same = x => b && x.m.c === b.c && Array.isArray(b.path) && x.m.path.join() === b.path.join();
  const pool = ranked(pm.st, pm.n, pm.L, me, CAP.easy, rng).filter(x => !x.end && !same(x));
  if (!pool.length) return null;
  const x = pool[Math.floor(rng() * Math.min(pool.length, 12))];
  return { c: x.m.c, path: x.m.path };
}
