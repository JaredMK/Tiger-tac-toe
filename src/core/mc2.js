// The computer's choice of square (docs/ai.md): a Monte Carlo search over the rest of the match. Every open square is
// a race between the two sides, as each game's tactics reckon it (`needs`: the turns each side still needs there). A
// playout plays the match out on that model, turn by turn, each side choosing its square the way the plain computer
// would (the square's worth on the board times what a turn there gains, with some exploring), each turn making its
// progress with the weights' chance, a square claimed once its side needs nothing more, until the board decides the
// match. The candidate's own first move is played as the game's tactics judge it (a win now, a loss now, or the
// position after).
//
// The candidates are compared on the same luck (December 2026): a round draws one seed, and every candidate still in
// the running plays that round out with it: whether a side's third try in a square comes off, and when a side
// strays from its best square, are the same in each (a draw is a hash of the seed and of what it is for: the
// square, the side and the try's number; the ply). What differs between two candidates' playouts of a round is then
// what the first move itself changed, so their difference is known from fewer rounds than with luck of their own
// each (about two fifths as many: tests/core/ai.test.js holds its spread to under two thirds; P.indep, for that
// test, gives every candidate its own luck). A candidate clearly behind the leader (its paired difference more than
// `drop` standard errors under zero, looked at every `MC2.look` rounds from `MC2.min` on) is let go, and at each
// quarter of the budget the worse half goes too, so the rounds that are left settle the close calls: against the
// model's own values (20,000 rounds a candidate, 1,000 decisions) the worth lost a decision fell from 1.4 to 0.4 in
// a thousand. The candidate whose playouts win the match most often is the move, but for the tempo rules (ai.js
// closeTo, safeLead). Pure: the clock, where there is one, is passed in (until: the ms left), every random choice
// from the rng (one draw a round).
//
// Who chooses by it: a level with Search and without the trained judgment (Normal), and Hard when a game its
// judgment was not trained on is on the board (judge.js). The model is the limit, not the playouts: it is far too
// sure of itself, and in whole matches its choice wins no more than the plain score's (docs/ai.md).
import { LINES } from './board.js';
import { AI, CATCH, catchUp, needsOf } from './ai.js';
import { publicMini } from './minis.js';

const TIE = 0.005, PLIES = 60, SIDE = { X: 1, O: 2 }, INST = 1e300;
export const MC2 = { look: 16, min: 48, halve: [0.25, 0.5, 0.75] };
let LOFS = null;                                                // (the board's lines, taken at the first search, lines(): nothing of another module while loading)

// A draw in [0, 1) from a round's seed and what the draw is for (a 32-bit mix: the same on every device).
function h01(seed, i) {
  let a = (seed + Math.imul(i, 0x9e3779b1)) | 0;
  a = Math.imul(a ^ (a >>> 16), 0x85ebca6b); a = Math.imul(a ^ (a >>> 13), 0xc2b2ae35);
  return ((a ^ (a >>> 16)) >>> 0) / 4294967296;
}
// The decision as the search sees it: who holds what (own: 0, 1 X, 2 O), the turns each side needs in every open
// square (need[2i] X's, need[2i + 1] O's), and each candidate's first move as its game's tactics judge it: its square,
// the chance it claims the square now (q) or hands it over (ql), and what it leaves otherwise (kind 1: the square as
// it was; 2: the needs ax, ao; 3: a turn less for the mover; 4: a turn less for both).
export function mc2Problem(state, me, cands) {
  const own = Int8Array.from(state.squares, sq => (sq.owner === 'X' ? 1 : sq.owner === 'O' ? 2 : 0)), need = new Float64Array(18);
  state.squares.forEach((sq, i) => {
    if (sq.owner) return;
    const c = cands.find(x => x.square === i), pm = c ? c.pm : publicMini(sq.mini, me);
    need[2 * i] = needsOf(pm, 'X'); need[2 * i + 1] = needsOf(pm, 'O');
  });
  const K = cands.length, sq = new Int8Array(K), q = new Float64Array(K), ql = new Float64Array(K), kind = new Int8Array(K), ax = new Float64Array(K), ao = new Float64Array(K);
  cands.forEach((c, k) => {
    const L = c.local;
    sq[k] = c.square; q[k] = L.win ? 1 : L.q || 0; ql[k] = L.qLose || 0;
    if (L.stay) kind[k] = 1;
    else if (L.after) { kind[k] = 2; ax[k] = needsOf(L.after, 'X'); ao[k] = needsOf(L.after, 'O'); }
    else kind[k] = L.shared ? 4 : 3;
  });
  if (!THRU) lines();
  const cnt = new Int8Array(16); count(own, cnt);
  return { me: SIDE[me], own, need, cnt, K, sq, q, ql, kind, ax, ao };
}
// cands: [{ square, pm, local, value, score, close, safe }] (ai.js); P: the search's settings (aiw.js: playouts, explore, prog, fresh, drop);
// st: the style (attack, defend).
export function mc2Pick(state, me, cands, rng, P, st, until) {
  const PB = mc2Problem(state, me, cands), K = PB.K, r = mc2Run(PB, rng, P, st, until), wins = r.wins, n = r.n, live = r.live;
  const rate = k => wins[k] / Math.max(1, n[k]);
  // The move: the candidate that won most; among those the playouts cannot tell apart (within TIE of the top),
  // the one the plain weighing scores highest (a lost position's block, a level choice).
  let top = 0;
  for (const k of live) top = Math.max(top, rate(k));
  let best = -1;
  for (const k of live) if (rate(k) >= top - TIE && (best < 0 || cands[k].score > cands[best].score)) best = k;
  if (P.close) {                                                  // a square it is close to winning (ai.js closeTo): played ahead of the rest, unless the best square is a block of the other side's match
    let near = -1;
    for (let k = 0; k < K; k++) if (cands[k].close && (near < 0 || rate(k) > rate(near))) near = k;
    if (near >= 0 && !(cands[best].value >= AI.block && cands[near].value < AI.block)) best = near;
  }
  if (P.safe && cands[best].safe) {                               // tempo play (ai.js safeLead): a square it leads safely waits; the best of the rest by the playouts
    let alt = -1;
    for (let k = 0; k < K; k++) if (!cands[k].safe && (alt < 0 || rate(k) > rate(alt) + 1e-9)) alt = k;
    if (alt >= 0) best = alt;
  }
  const c = cands[best];
  return { square: c.square, move: c.local.move, score: c.score, value: c.value, gain: c.gain, mc: { n: r.N, p: cands.map((x, k) => Number(rate(k).toFixed(3))), each: Array.from(n) } };
}
// The playouts: { wins, n (each candidate's rounds), live (the candidates never let go), N (playouts in all) }.
export function mc2Run(PB, rng, P, st, until) {
  if (!THRU) lines();
  const K = PB.K, per = Math.max(8, Math.round(P.playouts)), budget = per * K, maxR = Math.min(budget, per * (P.stretch || 4));
  const wins = new Float64Array(K), n = new Int32Array(K), out = new Uint8Array(K * maxR), S = scratch();
  const z = P.drop, look = P.look || MC2.look, halve = P.halve || MC2.halve, min = P.min || MC2.min;
  const sd = new Float64Array(K), sq = new Float64Array(K);     // each candidate's paired difference from the leader `lead`, summed over the rounds up to `upto` (and its square)
  let live = Array.from({ length: K }, (_, k) => k), N = 0, R = 0, lead = -1, upto = 0, hi = 0;
  while (R < maxR && N < budget && live.length > 1) {
    if (until && (R & 15) === 15 && until() <= 0) break;
    const seed = (rng() * 4294967296) | 0;
    for (let j = 0; j < live.length; j++) { const k = live[j], x = playout(S, PB, k, P.indep ? (seed + Math.imul(k + 1, 0x632be5ab)) | 0 : seed, P, st); out[k * maxR + R] = x; wins[k] += x / 2; n[k]++; N++; }
    R++;
    if (R < min || R % look) continue;
    let L = live[0];
    for (const k of live) if (wins[k] > wins[L]) L = k;
    if (L !== lead) { lead = L; upto = 0; sd.fill(0); sq.fill(0); }
    for (let j = live.length - 1; j >= 0; j--) {
      const k = live[j];
      if (k === L) continue;
      let a = sd[k], b = sq[k];
      for (let r = upto, ok = k * maxR, oL = L * maxR; r < R; r++) { const d = (out[ok + r] - out[oL + r]) / 2; a += d; b += d * d; }
      sd[k] = a; sq[k] = b;
      const mean = a / R, se = Math.sqrt(Math.max(1e-9, b / R - mean * mean) / R);
      if (z > 0 && mean + z * se < 0) live.splice(j, 1);
    }
    upto = R;
    while (hi < halve.length && N >= budget * halve[hi]) {      // a quarter of the budget gone: the worse half goes
      hi++;
      if (live.length > 2) { live.sort((x, y) => wins[y] - wins[x] || x - y); live.length = Math.ceil(live.length / 2); live.sort((x, y) => x - y); }
    }
  }
  return { wins, n, live, N, R };
}
// Every candidate's share of the playouts won over `rounds` rounds, nothing let go (the tests and the measuring tools).
export function mc2Values(PB, rng, P, st, rounds) {
  if (!THRU) lines();
  const K = PB.K, wins = new Float64Array(K), S = scratch();
  for (let R = 0; R < rounds; R++) { const seed = (rng() * 4294967296) | 0; for (let k = 0; k < K; k++) wins[k] += playout(S, PB, k, P.indep ? (seed + Math.imul(k + 1, 0x632be5ab)) | 0 : seed, P, st) / 2; }
  return Array.from(wins, w => w / rounds);
}
const scratch = () => ({ own: new Int8Array(9), need: new Float64Array(18), val: new Float64Array(18), sc: new Float64Array(18), att: new Uint8Array(18), ok: new Uint8Array(3), cnt: new Int8Array(16) });

// The board's lines for the playouts: THRU[i] the lines through square i; a playout keeps, for every line, how many of
// its squares each side holds (cnt[l] X's, cnt[8 + l] O's), so a square's worth and the board's result are a few
// lookups.
let THRU = null;
function lines() {
  LOFS = LINES.map(l => l.slice());
  THRU = Array.from({ length: 9 }, (_, i) => Int8Array.from(LOFS.map((l, k) => (l.includes(i) ? k : -1)).filter(k => k >= 0)));
}
function count(own, cnt) { cnt.fill(0); for (let l = 0; l < 8; l++) for (let k = 0; k < 3; k++) { const c = own[LOFS[l][k]]; if (c) cnt[(c - 1) * 8 + l]++; } }
// squareValue (ai.js) of the open square i for side p (1 or 2), from the lines' counts.
const LV = [1, 3, 0];
function lineValue(cnt, i, p, st) {
  const mb = (p - 1) * 8, tb = (2 - p) * 8, th = THRU[i];
  let v = 0.5, win = false, block = false;
  for (let k = 0; k < th.length; k++) {
    const l = th[k], mine = cnt[mb + l], theirs = cnt[tb + l];
    if (mine === 2) win = true;
    if (theirs === 2) block = true;
    if (!theirs) v += st.attack * LV[mine];
    if (!mine) v += st.defend * LV[theirs];
  }
  if (win) return AI.win;
  if (block) return AI.block * Math.min(1, st.defend) + v;
  return v;
}
// mainResult (board.js) from the lines' counts: 1 or 2 the winner, 3 a draw (no line left for either), 0 nothing yet.
function result(cnt) {
  let x = false, o = false;
  for (let l = 0; l < 8; l++) {
    const a = cnt[l], b = cnt[8 + l];
    if (a === 3) return 1;
    if (b === 3) return 2;
    if (!b) x = true;
    if (!a) o = true;
  }
  return x || o ? 0 : 3;
}
const wc = (a, b) => (a <= 0 ? 1 : b <= 0 ? 0 : a === Infinity && b === Infinity ? 0.5 : a === Infinity ? 0 : b === Infinity ? 1 : b / (a + b));
// What square i is worth to side p as its next move: the plain computer's score (the square's worth on the board times
// what a turn there gains); -1 where p cannot play (taken, or dead for p alone); INST for a square that wins p the
// match with a turn or less to go (played at once).
function rescore(S, i, p, prog) {
  const at = (p - 1) * 9 + i, a = S.need[2 * i + p - 1], b = S.need[2 * i + 2 - p];
  if (S.own[i] || (a === Infinity && b !== Infinity)) { S.sc[at] = -1; return; }
  const v = S.val[at];
  if (v >= AI.win && a <= 1) { S.sc[at] = INST; return; }
  const w = wc(a, b), gain = a === Infinity ? 0.01 : a <= 1 ? prog * (1 - w) : wc(a - 1 > 0.5 ? a - 1 : 0.5, b) - w;
  S.sc[at] = v * (gain > 0.01 ? gain : 0.01) * (a - b >= CATCH.lead ? catchUp(a, b, v) : 1);   // (catchUp is 1 unless the other side leads by CATCH.lead: not asked the rest of the time)
}
function take(own, cnt, i, p) { own[i] = p; const th = THRU[i], b = (p - 1) * 8; for (let k = 0; k < th.length; k++) cnt[b + th[k]]++; }
function refresh(S, p, prog, st) {
  const own = S.own, base = (p - 1) * 9;
  for (let i = 0; i < 9; i++) { S.val[base + i] = own[i] ? 0 : lineValue(S.cnt, i, p, st); rescore(S, i, p, prog); }
  S.ok[p] = 1;
}
// One playout of candidate k on the round's luck (seed): 2 a win for the side to move, 0 a loss, 1 a draw or no end
// in PLIES turns. Every open square a race in turns still needed; each side in turn plays the square the plain
// computer would (its best by rescore; with chance P.explore any open square by its score), and its move there
// makes a turn's progress with chance P.prog (else none), a square claimed once its side needs nothing more.
function playout(S, PB, k, seed, P, st) {
  const own = S.own, need = S.need, att = S.att, sc = S.sc, ok = S.ok, cnt = S.cnt, ME = PB.me, OP = 3 - ME, prog = P.prog, explore = P.explore;
  own.set(PB.own); need.set(PB.need); cnt.set(PB.cnt); att.fill(0);
  const i = PB.sq[k], u = h01(seed, 0), q0 = PB.q[k];
  if (u < q0) take(own, cnt, i, ME);
  else if (u < q0 + PB.ql[k]) take(own, cnt, i, OP);
  else {
    const kd = PB.kind[k];
    if (kd === 2) { need[2 * i] = PB.ax[k]; need[2 * i + 1] = PB.ao[k]; }
    else if (kd >= 3) { const a = 2 * i + ME - 1; need[a] = need[a] - 1 > 0.5 ? need[a] - 1 : 0.5; if (kd === 4) { const b = 2 * i + OP - 1; need[b] = need[b] - 1 > 0.5 ? need[b] - 1 : 0.5; } }
  }
  ok[1] = ok[2] = 0;
  let res = own[i] ? result(cnt) : 0, p = OP;
  for (let ply = 0; !res && ply < PLIES; ply++) {
    if (!ok[p]) refresh(S, p, prog, st);
    // the square: one that wins the match now; else the best, or with chance `explore` any by its score
    const base = (p - 1) * 9;
    let j = -1, open = 0, top = -1, sum = 0;
    for (let c = 0; c < 9; c++) { const s = sc[base + c]; if (s < 0) continue; if (s >= INST) { j = c; open = -1; break; } open++; sum += s; if (j < 0 || s > top) { top = s; j = c; } }
    if (open > 1 && h01(seed, 1 + 2 * ply) < explore) {
      let v = h01(seed, 2 + 2 * ply) * sum;
      for (let c = 0; c < 9; c++) { const s = sc[base + c]; if (s < 0) continue; j = c; v -= s; if (v <= 0) break; }
    }
    const o = 3 - p;
    if (j >= 0) {
      const a = 2 * j + p - 1, b = 2 * j + o - 1;
      if (need[a] === Infinity && need[b] === Infinity) { need[a] = P.fresh; need[b] = P.fresh; if (ok[1]) rescore(S, j, 1, prog); if (ok[2]) rescore(S, j, 2, prog); }   // a dead square resets
      else if (need[a] !== Infinity) {
        const t = att[a]; if (t < 31) att[a] = t + 1;
        if (h01(seed, 128 + (a << 5) + t) < prog) {
          if (need[a] <= 1) { take(own, cnt, j, p); ok[1] = ok[2] = 0; res = result(cnt); }
          else { need[a] -= 1; if (ok[1]) rescore(S, j, 1, prog); if (ok[2]) rescore(S, j, 2, prog); }
        }
      }
    }
    p = o;
  }
  return res === ME ? 2 : res === OP ? 0 : 1;
}
