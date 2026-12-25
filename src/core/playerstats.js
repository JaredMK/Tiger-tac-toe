// A player's stats page (December 2026): what a player's matches say about them, counted the same way by the server (at a
// match's end, functions/index.js psAdd), the one-time back-fill (scripts/backfill-pstats.js) and the tests. Pure.
//
// One match is an entry { at, res: 'win'|'loss'|'draw', side, own: [9 owners, 'X'|'O'|null], pf }:
//   own is the final board (who holds each square, 0-8 left to right, top to bottom), from the match's final record;
//   pf is the order facts (orderFacts below), present only where the match's plays were recorded in order.
// The stats (users/{uid}/ps, copied to the public profile):
//   n matches counted; h[i] = { w, l } squares at position i won and lost (claimed by either side: the board heat map);
//   po matches with order facts; o[i] how often the player opened that square first; f[i] where they won their first square;
//   og[type] how often the first square the player opened was that mini-game, of ogn matches that say which (December 2026,
//   Jared's ask: the page's First pick);
//   cb comeback wins (won after the other side reached match point first) of cbn such matches;
//   mp = { n, w } matches where the player reached match point first, and won; sb the best win streak, sc the current one;
//   so shutouts: wins where the other side held no square on the final board (and the player at least one: never a
//   resignation before a square was claimed).
//   ln[k] wins by three in a row on line k (LINES order: the rows, the columns, the two diagonals), lw the wins by a line
//   (December 2026, Jared's ask: the page's Winning lines; from the final board, so back-filled for all time).
// Kept three ways (December 2026): ps every match, pso the online ones against a person ("vs Human": Find Match, friends,
// daily; never a bot), psl the vs Computer ones (logged in): the stats page reads the one its tab names.
export const PS_VERSION = 5;
export const PS_KEYS = { all: 'ps', online: 'pso', local: 'psl' };   // the stats page's tab -> the node it reads
const SQ = [0, 1, 2, 3, 4, 5, 6, 7, 8];
export const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];   // (core/board.js LINES)
const L8 = [0, 1, 2, 3, 4, 5, 6, 7];
// The line a win was made on: the record's own winLine where it names one, else the first line the side holds whole on
// the final board; -1 none (a win by resignation, time or most squares).
export function winLineOf(own, side, winLine) {
  if (Array.isArray(winLine) && winLine.length === 3) {
    const w = winLine.map(Number).slice().sort((a, b) => a - b);
    const k = LINES.findIndex(l => l[0] === w[0] && l[1] === w[1] && l[2] === w[2]);
    if (k >= 0 && (!Array.isArray(own) || LINES[k].every(i => own[i] === side))) return k;
  }
  const o = Array.isArray(own) ? own : [];
  return LINES.findIndex(l => l.every(i => o[i] === side));
}

// The order facts of one match for one side, from its plays (core/stats.js matchStats squares, or a match row's `sq`):
// o the square they opened first (-1 none), g the mini-game in it (left out where the play doesn't say), fw the first square they won (-1 none), d the most squares they were ever
// behind (claims in the order they were made), m 1 if they reached match point first, -1 if the other side did, 0 neither.
// null when the plays carry no squares (a match from before the plays were recorded in order).
export function orderFacts(plays, mp, side) {
  const ps = (Array.isArray(plays) ? plays : []).filter(p => p && Number.isInteger(p.i) && p.i >= 0 && p.i <= 8);
  if (!ps.length || (side !== 'X' && side !== 'O')) return null;
  const byK = ps.filter(p => Number.isInteger(p.k)).sort((a, b) => a.k - b.k);
  const opened = byK.find(p => p.f === side);
  const at = p => (Number.isFinite(p.e) ? p.e : Number.isInteger(p.k) ? 1e12 + p.k : 2e12);
  const claims = ps.filter(p => p.end === 'won' && (p.w === 'X' || p.w === 'O')).sort((a, b) => at(a) - at(b));
  const fw = claims.find(p => p.w === side);
  let me = 0, them = 0, d = 0;
  for (const c of claims) { if (c.w === side) me++; else them++; d = Math.max(d, them - me); }
  return Object.assign({ o: opened ? opened.i : -1, fw: fw ? fw.i : -1, d, m: mp === side ? 1 : mp === 'X' || mp === 'O' ? -1 : 0 }, opened && gameId(opened.t) ? { g: opened.t } : {});
}
// A mini-game's id as a database key ('ttt', 'hot-potato').
const gameId = t => typeof t === 'string' && /^[a-z0-9][a-z0-9-]{0,31}$/.test(t);
// pf as stored, checked (from a phone's report or an old row; one from before `g`, or with a bad one, simply has none).
export function cleanPf(pf) {
  if (!pf || typeof pf !== 'object') return null;
  const sq = v => (Number.isInteger(v) && v >= -1 && v <= 8 ? v : null);
  const o = sq(pf.o), fw = sq(pf.fw);
  if (o === null || fw === null || !Number.isInteger(pf.d) || pf.d < 0 || pf.d > 9 || ![-1, 0, 1].includes(pf.m)) return null;
  return Object.assign({ o, fw, d: pf.d, m: pf.m }, o >= 0 && gameId(pf.g) ? { g: pf.g } : {});
}

export const blankStats = () => ({ v: PS_VERSION, n: 0, h: SQ.map(() => ({ w: 0, l: 0 })), po: 0, o: SQ.map(() => 0), f: SQ.map(() => 0), cb: 0, cbn: 0, mp: { n: 0, w: 0 }, sb: 0, sc: 0, so: 0, ln: L8.map(() => 0), lw: 0, og: {}, ogn: 0 });
// The database keeps arrays as objects when a slot is 0 or missing: read any of them back as nine numbers.
const nine = (a, f) => SQ.map(i => f(a && a[i]));
const num = v => (Number.isFinite(Number(v)) ? Number(v) : 0);
export function readStats(ps) {
  if (!ps || typeof ps !== 'object') return blankStats();
  return { v: PS_VERSION, n: num(ps.n), h: nine(ps.h, c => ({ w: num(c && c.w), l: num(c && c.l) })), po: num(ps.po), o: nine(ps.o, num), f: nine(ps.f, num),
    cb: num(ps.cb), cbn: num(ps.cbn), mp: { n: num(ps.mp && ps.mp.n), w: num(ps.mp && ps.mp.w) }, sb: num(ps.sb), sc: num(ps.sc), so: num(ps.so), ln: L8.map(k => num(ps.ln && ps.ln[k])), lw: num(ps.lw),
    og: Object.fromEntries(Object.entries(ps.og && typeof ps.og === 'object' ? ps.og : {}).map(([t, n]) => [t, num(n)])), ogn: num(ps.ogn) };
}
// One match added (entries in the order they ended: the streaks read them so).
export function addEntry(ps, e) {
  const s = readStats(ps);
  if (!e || !['win', 'loss', 'draw'].includes(e.res) || (e.side !== 'X' && e.side !== 'O')) return s;
  s.n++;
  const own = Array.isArray(e.own) ? e.own : [];
  for (const i of SQ) { if (own[i] === e.side) s.h[i].w++; else if (own[i] === 'X' || own[i] === 'O') s.h[i].l++; }
  if (e.res === 'win' && isShutout(own, e.side)) s.so++;
  if (e.res === 'win') {
    const k = Number.isInteger(e.ln) && e.ln >= -1 && e.ln <= 7 ? e.ln : winLineOf(own, e.side);
    if (k >= 0) { s.ln[k]++; s.lw++; }
  }
  const pf = cleanPf(e.pf);
  if (pf) {
    s.po++;
    if (pf.o >= 0) s.o[pf.o]++;
    if (pf.g) { s.og[pf.g] = num(s.og[pf.g]) + 1; s.ogn++; }
    if (pf.fw >= 0) s.f[pf.fw]++;
    if (pf.m === -1) { s.cbn++; if (e.res === 'win') s.cb++; }
    if (pf.m === 1) { s.mp.n++; if (e.res === 'win') s.mp.w++; }
  }
  s.sc = e.res === 'win' ? s.sc + 1 : 0;
  s.sb = Math.max(s.sb, s.sc);
  return s;
}
// A shutout: the final board has a square of the player's and none of the other side's.
export function isShutout(own, side) {
  const o = Array.isArray(own) ? own : [];
  return SQ.some(i => o[i] === side) && !SQ.some(i => (o[i] === 'X' || o[i] === 'O') && o[i] !== side);
}
export const statsFrom = entries => (entries || []).slice().sort((a, b) => (a.at || 0) - (b.at || 0)).reduce(addEntry, blankStats());
// An entry from a game-history record (history/{uid} or localHistory/{uid}: its side, result, final board and pf).
export function entryOf(h, pf) {
  if (!h || typeof h !== 'object') return null;
  let f = h.final;
  try { if (typeof f === 'string') f = JSON.parse(f); } catch (e) { f = null; }
  const own = f && Array.isArray(f.squares) ? f.squares.map(q => (q && (q.owner === 'X' || q.owner === 'O') ? q.owner : null)) : [];
  const ln = h.result === 'win' ? winLineOf(own, h.side, f && f.winLine) : -1;
  return { at: Number(h.date) || 0, res: h.result, side: h.side, own, ln, pf: cleanPf(pf || h.pf) };
}

// ---------- what the page shows ----------
export const LINE_NAMES = ['Top row', 'Middle row', 'Bottom row', 'Left column', 'Middle column', 'Right column', 'Diagonal ↘', 'Diagonal ↙'];
export const SQUARE_NAMES = ['top left', 'top middle', 'top right', 'middle left', 'centre', 'middle right', 'bottom left', 'bottom middle', 'bottom right'];
const pct = (a, b) => (b ? Math.round((100 * a) / b) : null);
// The square counted most (its index, its share of the matches counted), or null.
function most(arr, of) {
  let i = -1;
  arr.forEach((v, k) => { if (v > 0 && (i < 0 || v > arr[i])) i = k; });
  return i < 0 ? null : { i, n: arr[i], pct: pct(arr[i], of) };
}
// The heat map, the openers and the highlights, read for the page.
export function statsView(ps) {
  const s = readStats(ps);
  return {
    n: s.n,
    heat: s.h.map(c => ({ w: c.w, l: c.l, n: c.w + c.l, pct: pct(c.w, c.w + c.l) })),
    order: s.po,
    open: most(s.o, s.po), first: most(s.f, s.po),
    picks: Object.entries(s.og).filter(([, n]) => n > 0).map(([t, n]) => ({ t, n, of: s.ogn })).sort((a, b) => b.n - a.n || a.t.localeCompare(b.t)),   // (the mini-games opened first, most often first)
    lw: s.lw, lines: L8.map(k => ({ k, n: s.ln[k], pct: pct(s.ln[k], s.lw) })).filter(l => l.n).sort((a, b) => b.n - a.n || a.k - b.k),
    cb: s.cb, cbn: s.cbn, mp: { n: s.mp.n, w: s.mp.w, pct: pct(s.mp.w, s.mp.n) }, best: s.sb, cur: s.sc, so: s.so,
  };
}
// The mini-games picked out: most played, most squares won, the nemesis (most squares lost), best and worst by win % (at
// least MIN_SQ squares each for the last two).
export const MIN_SQ = 3;
export function miniPicks(rows) {
  const r = (rows || []).map(x => Object.assign({}, x, { n: x.won + x.lost, pct: pct(x.won, x.won + x.lost) })).filter(x => x.n > 0);
  if (!r.length) return null;
  const byN = r.slice().sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));
  const rated = r.filter(x => x.n >= MIN_SQ).sort((a, b) => b.pct - a.pct || b.n - a.n || a.name.localeCompare(b.name));
  // the most of k, a level count to the higher share of it; none at all: null
  const top = k => r.filter(x => x[k] > 0).sort((a, b) => b[k] - a[k] || a.n - b.n || a.name.localeCompare(b.name))[0] || null;
  return { all: byN, most: byN[0], won: top('won'), nemesis: top('lost'), best: rated[0] || null, worst: rated.length > 1 ? rated[rated.length - 1] : null };
}
