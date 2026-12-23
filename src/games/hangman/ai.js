// Hangman: the computer's play.
import { randInt } from '../../core/random.js';
import { goAgain, tune } from '../../core/tune.js';
import { hangLen, hangLetters, hangPart, hangmanCandidates } from './rules.js';
import { WORDS_HANG } from './words.js';

// Race mode (core/race.js, `rv: 2`): each player their own word: the computer reads its own letters and pattern alone
// (hangmanCandidates(pm, me): its own part), and the other side's own pattern, open to it, says how near they are (needs).
function raceEst(pm, p) {                                        // [words still possible to p, blanks they still have to fill]
  const part = hangPart(pm, p);
  if (part && Array.isArray(part.pattern)) return [hangmanCandidates(pm, p).length, part.pattern.filter(ch => !ch).length];
  return [WORDS_HANG.filter(w => w.length === hangLen(pm)).length, hangLen(pm)];   // (a part this copy has not got: a fresh word)
}
export function needs(pm, p) {
  const [n, missing] = pm.race ? raceEst(pm, p) : [hangmanCandidates(pm).length, pm.pattern.filter(ch => !ch).length];
  if (!goAgain(pm)) return Math.max(1, Math.ceil(missing * 0.75) + (n <= 1 ? 0 : Math.min(missing, 1 + Math.log(n))));   // ("Go again on success" off: a letter a turn, the word's letters to find (some come twice) and the misses on the way)
  return n <= 1 ? 1 : 1 + Math.min(missing, 1 + Math.log(n)) / 2;
}
export function best(pm, me, rng, style, ctx) {
  const cand = hangmanCandidates(pm, me), tried = new Set(hangLetters(pm, me).map(x => x.l)), shared = !pm.race;   // (a race: its own letters alone, and a letter found tells the other side nothing)
  const miss = tune(pm).miss;                                   // (the old level-blind rate, for squares dealt with it; the levels' own is aiMiss<Level>, worse below)
  if (miss && rng() * 100 < miss) {                            // a slip: any letter not tried yet
    const left = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').filter(l => !tried.has(l));
    if (left.length) return { move: left[randInt(rng, left.length)], q: 0, shared };
  }
  const lv = ctx && ctx.level, T = tune(pm), q = cand.length === 1 ? 1 : cand.length ? 1 / cand.length : 0;
  if (lv === 'hard' && cand.length > 1 && tried.size < 26) return pm.race ? hangSolo(cand, tried, ctx) : hangHard(pm, cand, tried, ctx);
  // Easy: the common letters of English, not the words that fit: one of the aiPoolEasy most common letters not yet
  // tried, at random, but for the share of its guesses (aiListEasy %) where it does read the words that fit.
  if (lv === 'easy' && !(cand.length === 1 && rng() < 0.5) && !(rng() * 100 < num(T.aiListEasy, 10))) {
    const left = ORDER.split('').filter(l => !tried.has(l)).slice(0, Math.max(1, num(T.aiPoolEasy, 6)));
    if (left.length) return { move: left[randInt(rng, left.length)], q, shared };
  }
  // Normal (and Easy reading the words): the letter in the most words that still fit, or by chance one of the
  // aiPoolNormal likeliest (1: always the likeliest).
  const top = ranked(cand, tried), k = lv === 'easy' ? 1 : Math.max(1, num(T.aiPoolNormal, 1));
  const best = top.length ? top[k > 1 ? randInt(rng, Math.min(k, top.length)) : 0] : ORDER.split('').find(ch => !tried.has(ch));
  return { move: best, q, shared };
}
const ORDER = 'ETAOINSRHLDCUMFPGWYBVKXJQZ';
const num = (v, d) => (Number.isFinite(Number(v)) && v !== '' && v != null ? Number(v) : d);
function ranked(cand, tried) {                                   // the untried letters in the words that fit, most words first (ties: the commoner letter)
  const count = {};
  for (const w of cand) for (const ch of new Set(w)) if (!tried.has(ch)) count[ch] = (count[ch] || 0) + 1;
  return ORDER.split('').filter(ch => count[ch]).sort((a, b) => count[b] - count[a] || ORDER.indexOf(a) - ORDER.indexOf(b));
}
// A level's mistake (aiMiss<Level>): a common letter it has not tried that few of the words that fit hold (a hunch
// at the alphabet's usual suspects), never the letter it meant.
export function worse(pm, me, rng, ctx) {
  const cand = hangmanCandidates(pm, me), tried = new Set(hangLetters(pm, me).map(x => x.l)), not = ctx && ctx.best;
  const count = {}; for (const w of cand) for (const ch of new Set(w)) count[ch] = (count[ch] || 0) + 1;
  const left = ORDER.split('').filter(l => !tried.has(l) && l !== not).slice(0, 12);
  if (!left.length) return null;
  const low = Math.min(...left.map(l => count[l] || 0)), pool = left.filter(l => (count[l] || 0) <= low);
  return pool[randInt(rng, pool.length)];
}

// ---- Hard, Race mode: the word alone ----
// Nothing the computer learns reaches the other side, and a right letter is a free go, so what a race costs is its
// misses: each one hands the turn over. The letter taken is the one with the fewest misses expected until the word is
// known (a word alone left: its letters, all hits), over the candidates: a letter splits them by where it sits, the words
// without it costing a miss; E(S) = min over letters of P(miss) (1 + E(misses)) + the sum of P(group) E(group). Solved
// in a memo, deeper as the budget allows (iterative deepening; past the depth a set of m words is worth HS.leaf log2 m,
// what the solved sets show), kept to ctx.until (a check every few sets), else to HS.work. Letters in every candidate at
// the same places, or in none, tell nothing and are skipped.
const HS = { leaf: 0.33, depth: 8, work: 3e5 };
function hangSolo(cand, triedSet, ctx) {
  const n = cand.length, until = ctx && ctx.until;
  const pos = cand.map(w => { const a = new Uint8Array(26); for (let i = 0; i < w.length; i++) a[w.charCodeAt(i) - 65] |= 1 << i; return a; });
  const memo = new Map();
  let work = 0, sets = 0, stop = false;
  const split = (S, l) => {                                      // [the words without l, the groups by where l sits] (null: l tells nothing)
    const gr = new Map(), miss = [];
    for (const c of S) { const p = pos[c][l]; if (!p) miss.push(c); else { let g = gr.get(p); if (!g) gr.set(p, (g = [])); g.push(c); } }
    return miss.length === S.length || (!miss.length && gr.size === 1) ? null : [miss, gr];
  };
  const worth = (S, sp, d) => {                                  // a letter's expected misses from S
    const [miss, gr] = sp, m = S.length;
    let v = miss.length ? miss.length / m * (1 + E(miss, d)) : 0;
    for (const g of gr.values()) v += g.length / m * E(g, d);
    return v;
  };
  const E = (S, d) => {
    const m = S.length;
    if (m <= 1) return 0;
    if (d <= 0 || stop) return HS.leaf * Math.log2(m);
    const key = S.join(','), hit = memo.get(key);
    if (hit && hit.d >= d) return hit.v;
    if (until ? (++sets & 15) === 0 && until() <= 0 : (work += m * 26) > HS.work) { stop = true; return HS.leaf * Math.log2(m); }
    let top = Infinity;
    for (let l = 0; l < 26; l++) { const sp = split(S, l); if (!sp) continue; const v = worth(S, sp, d - 1); if (v < top) top = v; }
    if (top === Infinity) top = 0;
    if (!stop) memo.set(key, { d, v: top });
    return top;
  };
  const C = cand.map((_, i) => i);
  let move = -1;
  for (let d = 1; d <= HS.depth && !stop; d++) {                 // deeper and deeper, the best letter of the last depth finished kept
    let best = Infinity, pick = -1, hits = -1;
    for (let l = 0; l < 26; l++) {
      if (triedSet.has(String.fromCharCode(65 + l))) continue;
      const sp = split(C, l); if (!sp) continue;
      const v = worth(C, sp, d - 1); if (stop) break;
      const h = n - sp[0].length;
      if (v < best - 1e-9 || (v < best + 1e-9 && h > hits)) { best = v; pick = l; hits = h; }
    }
    if (stop && move >= 0) break;
    move = pick;
  }
  let letter = move >= 0 ? String.fromCharCode(65 + move) : null;
  if (!letter) for (const l of 'ETAOINSRHLDCUMFPGWYBVKXJQZ') if (!triedSet.has(l)) { letter = l; break; }
  let q = 0;                                                     // the chance this turn ends it: a letter that leaves one word
  const one = new Map(); for (const w of cand) { let k = 0; for (let i = 0; i < w.length; i++) if (w[i] === letter) k |= 1 << i; if (k) one.set(k, (one.get(k) || 0) + 1); } for (const c of one.values()) if (c === 1) q += 1 / n;
  return { move: letter, q, shared: false };
}

// ---- Hard: the race for the word ----
// The word is shared and every letter found shows both players, so what counts is not the likeliest letter
// (Normal) but who reveals the last one. The value of a set of candidate words for the side to move: for each
// letter, the words that hold it, grouped by where it sits (the side goes again from that group; a group of one
// word is a win, the rest of its letters sure), and the words that do not (the other side moves from those).
// Solved over the letters in a memo: a set of HH.exact words or fewer to the end, a bigger one as deep as the work
// allows (iterative deepening from a plain one-letter look, the last depth finished kept), and out of reach worth
// what the solved game says of sets like it (HH.leaf: fitted to the exact values of 43,000 sets of the word list,
// `tests/sim/hangman-table.js`: more for a likely hit, for a second likely letter and for a short list). The first
// letter of a fresh word is a set one (HANG_OPEN: the best for each word length by whole squares played out).
// A letter in no candidate (a wasted go, to hand the move over) was weighed in the solved game for the 5 and 7 letter
// lists, the count of such letters left kept: it is the better move in no position, so it is never played.
const HH = { exact: 10, work: 3e5, depth: 14, leaf: [0.2934, 0.3016, 0.164, 0.7393] };
const HANG_OPEN = { 5: 'A', 6: 'E', 7: 'E' };   // (December 2026, the longer list: too many words to solve exactly, so by play, 1,500 squares a letter, Hard v Hard: the first mover's chance with it 54%, 52%, 58%; the next best 52%, 51%, 54%)
const HT = {};                                                  // per word length: its words, and where each letter sits in each (a bit per position)
function hangTable(len) {
  if (HT[len]) return HT[len];
  const words = [], at = new Map();
  for (const w of WORDS_HANG) if (w.length === len) { const W = w.toUpperCase(); if (!at.has(W)) { at.set(W, words.length); words.push(W); } }
  const pos = new Uint8Array(words.length * 26);
  words.forEach((w, i) => { for (let k = 0; k < len; k++) pos[i * 26 + w.charCodeAt(k) - 65] |= 1 << k; });
  return (HT[len] = { words, pos, at });
}
function hangHard(pm, cand, triedSet, ctx) {
  const len = pm.pattern.length, T = hangTable(len), pos = T.pos;
  const C = cand.map(w => T.at.get(w)).filter(i => i != null).sort((a, b) => a - b), n = C.length;
  let tried = 0;
  for (const l of triedSet) tried |= 1 << (l.charCodeAt(0) - 65);
  const until = ctx.until, memo = new Map();
  let nodes = 0, work = 0, stop = false;
  const cnt = new Int32Array(26), at = new Int32Array(26);
  const leaf = S => {                                            // out of reach: by the two likeliest letters to hit and the list's length
    const m = S.length;
    cnt.fill(0); at.fill(0);
    for (const w of S) for (let l = 0; l < 26; l++) { const p = pos[w * 26 + l]; if (p) { cnt[l]++; if (!at[l]) at[l] = p; else if (at[l] !== p) at[l] = -1; } }
    let h1 = 0, h2 = 0;
    for (let l = 0; l < 26; l++) { const c = cnt[l]; if (!c || (c === m && at[l] !== -1)) continue; if (c > h1) { h2 = h1; h1 = c; } else if (c > h2) h2 = c; }   // (a letter every word has in the same places tells nothing)
    const v = HH.leaf[0] + HH.leaf[1] * h1 / m + HH.leaf[2] * h2 / m + HH.leaf[3] / m;
    return v < 0.5 ? 0.5 : v > 0.98 ? 0.98 : v;
  };
  const V = (S, d) => {                                          // the side to move's chance from the words S, d letters deep
    const m = S.length;
    if (m <= 1) return 1;
    if (stop || (m > HH.exact && d <= 0)) return leaf(S);
    const key = S.join(','), hit = memo.get(key);
    if (hit && (hit.full || hit.d >= d)) return hit.v;
    if (until ? (++nodes & 15) === 0 && until() <= 0 : (work += m * 26) > HH.work) { stop = true; return leaf(S); }
    let top = 0;
    for (let l = 0; l < 26; l++) { const v = letter(S, l, d - 1); if (stop) return leaf(S); if (v > top) top = v; }
    memo.set(key, { d, v: top, full: m <= HH.exact });
    return top;
  };
  const letter = (S, l, d) => {                                  // a letter's worth (-1: in no candidate, or in all of them at the same places: it tells nothing)
    const m = S.length, gr = [], miss = [];
    let parts = 0;
    for (const c of S) { const p = pos[c * 26 + l]; if (p) { if (gr[p]) gr[p].push(c); else { gr[p] = [c]; parts++; } } else miss.push(c); }
    if (miss.length === m || (!miss.length && parts === 1)) return -1;
    let v = 0;
    for (const grp of gr) if (grp) { v += grp.length / m * V(grp, d); if (stop) return 0; }
    if (miss.length) v += miss.length / m * (1 - V(miss, d));
    return v;
  };
  let move = -1;
  const book = !tried ? HANG_OPEN[len] : null;
  if (book && n === T.words.length) move = book.charCodeAt(0) - 65;     // a fresh word: its set letter
  else {
    const look = d => {                                          // every untried letter at depth d: the best, or -1 when the work ran out
      let best = -1, pick = -1;
      for (let l = 0; l < 26; l++) {
        if (tried & (1 << l)) continue;
        const v = d < 0 ? plain(l) : letter(C, l, d); if (stop) return -1;
        if (v > best + 1e-12) { best = v; pick = l; }
      }
      return pick;
    };
    const plain = l => {                                         // a one-letter look, every set by its leaf (always finished)
      const m = n, gr = new Map(), miss = [];
      for (const c of C) { const p = pos[c * 26 + l]; if (p) { let g = gr.get(p); if (!g) gr.set(p, (g = [])); g.push(c); } else miss.push(c); }
      if (miss.length === m || (!miss.length && gr.size === 1)) return -1;
      let v = 0;
      for (const grp of gr.values()) v += grp.length / m * (grp.length <= 1 ? 1 : leaf(grp));
      if (miss.length) v += miss.length / m * (1 - (miss.length <= 1 ? 1 : leaf(miss)));
      return v;
    };
    move = look(-1);
    for (let d = 0; d <= HH.depth && !stop; d++) {
      const pick = look(d);
      if (stop || pick < 0) break;
      move = pick;
      if (n <= HH.exact) break;
    }
  }
  if (move < 0) { for (let l = 0; l < 26 && move < 0; l++) if (!(tried & (1 << l)) && C.some(c => pos[c * 26 + l])) move = l; }
  if (move < 0) { for (let l = 0; l < 26 && move < 0; l++) if (!(tried & (1 << l))) move = l; }
  let q = 0;                                                     // the chance this turn ends it: a letter that leaves one word
  const one = []; for (const c of C) if (pos[c * 26 + move]) (one[pos[c * 26 + move]] || (one[pos[c * 26 + move]] = [])).push(c); for (const g of one) if (g && g.length === 1) q += 1 / n;
  return { move: String.fromCharCode(65 + move), q, shared: true };
}
