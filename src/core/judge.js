// The computer's judgment of where to play (docs/ai.md, "The trained judgment"): Hard's choice of square.
//
// What a turn in a square is really worth is not something the race model of the playouts (mc2.js) gets right: it is
// far too sure of itself (where it says nine matches in ten, the computer wins seven), and its choice of square wins
// no more matches than the plain score does. So Hard's choice is learned from play instead. At tens of thousands of
// decisions taken from matches of the computer against itself, every candidate square was tried for real: its move
// played, then the whole match played out, several times over on the same seeds (scripts/ai-judge-data.js). A small
// network was then fitted to say, from what the computer knows at a decision, each candidate's share of those matches
// won (scripts/ai-judge-train.py; its numbers are judge-data.js). Here the network is asked about every candidate and
// the best one is the move.
//
// What it is shown, all of it public: for each of the nine squares who holds it, and for an open one the turns each
// side still needs there (the game's own `needs`) and which game it is (a few learned numbers a game: how its `needs`
// really turn into wins; a game it was not trained on takes the average game's); for the candidate, its tactics' reckoning of
// the move (the chance it claims the square now or hands it over, the needs it leaves) and the plain score's parts
// (the square's worth on the board, the move's gain, its score). The squares are read through the board's eight lines
// (every line the same small net, either way round, then summed and maxed), so it knows the board's shape from the
// start and plays a turned or mirrored board the same.
//
// Pure arithmetic on a few thousand numbers: under a millisecond for nine candidates, no clock, no rng.
import { LINES } from './board.js';
import { needsOf } from './ai.js';
import { publicMini } from './minis.js';
import { other } from './util.js';
import { JUDGE } from './judge-data.js';

const L31 = Math.log(31), phi = x => Math.log1p(x < 30 ? x : 30) / L31;   // a count of turns on a scale that flattens out (Infinity: the top, with its own flag)
const IN = 16, GF = 7;
// The open squares holding a game it was not trained on that it will still judge, each as the average game (a game
// not met has numbers of its own in the network, fitted by hiding one square's game in ten): all nine. Measured
// against the old Hard (docs/ai.md): with two such games among the live ones 70%, as on the live games alone, where
// leaving those boards to the playouts took 60%; on boards of nothing but games it had never met, 57%. (Fewer, and
// cpuMove would choose a board with more of them by the playouts: the training tools can set it, `unmet` in the
// numbers given to setJudge.)
const UNMET = 9;
let DATA = JUDGE, M = null;
// Another set of numbers for the network (the training tools: a network still being tried; null: the game's own again).
export function setJudge(data) { DATA = data || JUDGE; M = null; }
// The network's numbers, laid out for the arithmetic (once): each layer its rows.
// (The game's own numbers come packed, DATA.t: a layer is [rows, columns, what one step is worth, its numbers as
// 16-bit whole numbers in base 64]; the training tools' come as plain lists, DATA.w.)
function unpack(t) {
  const [r, c, step, b64] = t, raw = atob(b64), out = [];
  for (let i = 0; i < r; i++) { const row = new Float64Array(c); for (let j = 0; j < c; j++) { const k = 2 * (i * c + j), v = raw.charCodeAt(k) | (raw.charCodeAt(k + 1) << 8); row[j] = (v >= 32768 ? v - 65536 : v) * step; } out.push(row); }
  return out;
}
function model() {
  if (M) return M;
  if (!DATA || !(DATA.t || DATA.w)) return null;
  const rows = k => (DATA.t ? unpack(DATA.t[k]) : DATA.w[k].map(r => Float64Array.from(r))), vec = k => (DATA.t ? unpack(DATA.t[k])[0] : Float64Array.from(DATA.w[k]));
  const known = new Set(DATA.trained || DATA.types);
  M = { D: DATA.D, H: DATA.H, types: new Map(DATA.types.map((t, i) => [t, i]).filter(e => known.has(e[0]))), none: DATA.types.length, known, unmet: DATA.unmet >= 0 ? DATA.unmet : UNMET, emb: rows('emb.weight'),
    f0: rows('f.0.weight'), f0b: vec('f.0.bias'), f2: rows('f.2.weight'), f2b: vec('f.2.bias'), g0: rows('g.0.weight'), g0b: vec('g.0.bias'), g2: rows('g.2.weight'), g2b: vec('g.2.bias'),
    h0: rows('head.0.weight'), h0b: vec('head.0.bias'), h2: rows('head.2.weight')[0], h2b: vec('head.2.bias')[0] };
  M.G = M.g2.length;
  return M;
}
export const judgeReady = () => !!model();
// One layer: out = relu(W x + b).
function layer(W, b, x, out) {
  for (let i = 0; i < W.length; i++) { const w = W[i]; let s = b[i]; for (let j = 0; j < w.length; j++) s += w[j] * x[j]; out[i] = s > 0 ? s : 0; }
  return out;
}
// A candidate as the network is shown it, from cpuMove's ({ square, pm, local, value, gain, score, close, safe }) and
// the turns each side needs in its square now (a the mover's, b the other side's): the chance its move claims the
// square (q) or hands it over (ql), and the needs it leaves (aa, ab: as its tactics say, `after`; a move that fails
// and leaves the square as it was, `stay`; else a turn less for the mover, and for the other side too where the
// progress is shared), with which of the four it is (kind).
export function judgeCand(c, a, b, me) {
  const L = c.local, o = other(me);
  let kind = 3, aa = a - 1 > 0.5 ? a - 1 : 0.5, ab = b;
  if (L.stay) { kind = 1; aa = a; } else if (L.after) { kind = 2; aa = needsOf(L.after, me); ab = needsOf(L.after, o); } else if (L.shared) { kind = 4; ab = b - 1 > 0.5 ? b - 1 : 0.5; }
  return { square: c.square, q: L.win ? 1 : L.q || 0, ql: L.qLose || 0, kind, aa, ab, value: c.value, gain: c.gain, score: c.score, close: c.close ? 1 : 0, safe: c.safe ? 1 : 0 };
}
// The network itself. own[j]: 0 an open square, 1 the mover's, 2 the other side's; type[j], a[j], b[j]: an open square's
// game and the turns the mover and the other side need there; cs: the candidates (judgeCand); moves: the moves made
// in the match. Each candidate's share of matches won from here (0 to 1), in their order; null without the network.
export function judgeCore(own, type, a, b, cs, moves) {
  const m = model();
  if (!m || !cs.length) return null;
  const D = m.D, H = m.H, G = m.G;
  const x = new Float64Array(IN + D), t32 = new Float64Array(m.f0.length), tri = new Float64Array(3 * H), u32 = new Float64Array(m.g0.length), v1 = new Float64Array(G), v2 = new Float64Array(G);
  const read = (j, c) => {                                       // square j's reading; c: the candidate played there, or null
    x.fill(0);
    if (own[j]) x[own[j]] = 1;
    else {
      x[0] = 1; x[3] = phi(a[j]); x[4] = phi(b[j]); x[5] = a[j] >= 99 ? 1 : 0; x[6] = b[j] >= 99 ? 1 : 0;
      const e = m.emb[m.types.has(type[j]) ? m.types.get(type[j]) : m.none];
      for (let d = 0; d < D; d++) x[IN + d] = e[d];
      if (c) { x[7] = 1; x[8] = c.q; x[9] = c.ql; x[10] = phi(c.aa); x[11] = phi(c.ab); x[11 + c.kind] = 1; }
    }
    layer(m.f0, m.f0b, x, t32);
    return layer(m.f2, m.f2b, t32, new Float64Array(H));
  };
  const base = [];
  for (let j = 0; j < 9; j++) base.push(read(j, null));
  const line = (l, h, out) => {                                  // a line's reading: the same net on its three squares, both ways round, averaged
    const ln = LINES[l];
    tri.set(h[ln[0]], 0); tri.set(h[ln[1]], H); tri.set(h[ln[2]], 2 * H); layer(m.g0, m.g0b, tri, u32); layer(m.g2, m.g2b, u32, v1);
    tri.set(h[ln[2]], 0); tri.set(h[ln[0]], 2 * H); layer(m.g0, m.g0b, tri, u32); layer(m.g2, m.g2b, u32, v2);
    for (let i = 0; i < G; i++) out[i] = (v1[i] + v2[i]) / 2;
    return out;
  };
  const lines0 = LINES.map((_, l) => line(l, base, new Float64Array(G)));
  const head = new Float64Array(2 * G + GF), hid = new Float64Array(m.h0.length), lv = new Float64Array(G), out = [];
  for (const c of cs) {
    const h = base.slice(); h[c.square] = read(c.square, c);
    for (let i = 0; i < G; i++) { head[i] = 0; head[G + i] = -Infinity; }
    for (let l = 0; l < LINES.length; l++) {
      const v = LINES[l].includes(c.square) ? line(l, h, lv) : lines0[l];
      for (let i = 0; i < G; i++) { head[i] += v[i]; if (v[i] > head[G + i]) head[G + i] = v[i]; }
    }
    const g = 2 * G;
    head[g] = Math.log1p(c.value) / 7; head[g + 1] = c.gain; head[g + 2] = Math.log1p(c.score > 0 ? c.score : 0) / 7; head[g + 3] = c.close; head[g + 4] = c.safe;
    head[g + 5] = (moves || 0) / 60; head[g + 6] = cs.length / 9;
    layer(m.h0, m.h0b, head, hid);
    let s = m.h2b; for (let i = 0; i < hid.length; i++) s += m.h2[i] * hid[i];
    out.push(1 / (1 + Math.exp(-s)));
  }
  return out;
}
// Has the network been trained on this game?
export const judgeKnows = type => { const m = model(); return !!m && m.known.has(type); };
// Will the network judge this board? Not without its numbers, and not with more games on the board that it was not
// trained on than it takes as the average game (UNMET: as shipped, it judges every board).
export function judgeReads(state) {
  const m = model();
  if (!m) return false;
  let unmet = 0;
  for (const s of state.squares) if (!s.owner && (!s.mini || (!m.known.has(s.mini.type) && ++unmet > m.unmet))) return false;
  return true;
}
// The candidates' worth, as the network judges it: each one's share of matches won from here (0 to 1), in their order;
// null where it does not judge the board (judgeReads). cands: cpuMove's ({ square, pm, local, value, gain, score, close, safe }).
export function judgeValues(state, me, cands) {
  const m = model();
  if (!m || !cands.length || !judgeReads(state)) return null;
  const o = other(me), own = new Int8Array(9), type = new Array(9), a = new Float64Array(9), b = new Float64Array(9);
  for (let j = 0; j < 9; j++) {
    const s = state.squares[j];
    if (s.owner) { own[j] = s.owner === me ? 1 : 2; continue; }
    const c = cands.find(k => k.square === j), pm = c ? c.pm : publicMini(s.mini, me);
    type[j] = pm.type; a[j] = needsOf(pm, me); b[j] = needsOf(pm, o);
  }
  return judgeCore(own, type, a, b, cands.map(c => judgeCand(c, a[c.square], b[c.square], me)), state.moves || 0);
}
// The candidate to play, from the network's values (judgeValues): the one it rates highest, the first of equals.
// (No hand rule on top: letting the plain score choose among candidates within half a point of its best, or two
// points, cost matches, and so would always finishing a square it is about to win: docs/ai.md.)
export function judgeBest(v) {
  let k = 0;
  for (let i = 1; i < v.length; i++) if (v[i] > v[k]) k = i;
  return k;
}
// The candidate to play (its place among cands); -1 where the network does not judge the board.
export function judgePick(state, me, cands) {
  const v = judgeValues(state, me, cands);
  return v ? judgeBest(v) : -1;
}
