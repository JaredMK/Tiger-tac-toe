// No word twice in a while (December 2026, Jared: "I've seen the same word a couple times"): the words a player was dealt
// lately in the word games, so the next ones are drawn from the rest. Pure: lists in, lists out.
// A skip list is { h, w, v, p, t, e, s, c }: Hangman's words, Five Letters' words (capitals), Letter Hive's puzzle numbers,
// Drop a Pin's photo numbers (`p`: every one a player has had, so none comes back before they have had them all), Trivia's
// questions (`t`: the first six letters of their ids), History Line's events (`e`, their numbers), Patterns' puzzles (`s`, what
// is shown as a short code: patSeenKey) and Palette Duel's colors (`c`), each the latest first. A match dealt with one carries it as `state.skip` (core/match.js dealOpts, core/minis.js newMini), and every
// word dealt in the match joins it there and in its `fresh` (what this change dealt: the server's to write back). With none,
// every draw is as it was, number for number. It says which words are in play: on this phone's own state for a local match,
// in the secrets alone for an online one (core/records.js), never in what a phone is sent.
export const WORD_LISTS = { hangman: 'h', wordle: 'w', hive: 'v', geopin: 'p', trivia: 't', timeline: 'e', patterns: 's', palette: 'c' };
const KEYS = ['h', 'w', 'v', 'p', 't', 'e', 's', 'c'], NUMS = ['v', 'p', 'e'];
export const WORD_KEEP = { h: 400, w: 400, v: 80, p: 5000, t: 1500, e: 700, s: 400, c: 100 };            // (a player's own memory: a quarter of Hangman's and Five Letters' words)
export const MATCH_KEEP = { h: 160, w: 160, v: 100, p: 5000, t: 800, e: 700, s: 300, c: 100 };          // (what an online match carries on with once its first nine are dealt)
const shaped = { h: x => typeof x === 'string' && /^[A-Z]{2,15}$/.test(x), w: x => typeof x === 'string' && /^[A-Z]{5}$/.test(x), v: x => Number.isInteger(x) && x >= 0 && x < 100000 };
shaped.p = shaped.e = shaped.v;
shaped.t = shaped.s = shaped.c = x => typeof x === 'string' && /^[0-9a-f]{6}$/.test(x);
export const triviaKey = id => String(id).slice(0, 6);
export const colorKey = c => c.map(v => v.toString(16).padStart(2, '0')).join('');
// A Patterns puzzle as it is shown, as six hex letters: the same numbers, dots or shapes again are the same puzzle in any
// color, unless its colors are what changes.
export function patSeenKey(seq) {
  const colors = new Set(seq.filter(Boolean).map(it => it.c)).size > 1;
  const text = seq.map(it => (!it ? '?' : 'n' in it ? it.n : 'd' in it ? `d${it.d}` : `${it.g}.${it.r}.${it.z}.${it.f}`) + (it && colors ? `c${it.c}` : '')).join(' ');
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return ((h ^ (h >>> 24)) & 0xffffff).toString(16).padStart(6, '0');
}

// A list as kept on a device or in the database ({ h: 'OCEAN WINTER', w: '…', v: '12 40' }), read back: anything out of shape left out.
export function readWords(v) {
  const out = {};
  for (const k of KEYS) {
    const raw = v && typeof v === 'object' ? v[k] : null, list = typeof raw === 'string' ? raw.split(' ') : Array.isArray(raw) ? raw : [];
    out[k] = [...new Set(list.map(x => (NUMS.includes(k) && x !== '' ? Number(x) : x)).filter(shaped[k]))].slice(0, WORD_KEEP[k]);
  }
  return out;
}
export const packWords = s => Object.fromEntries(KEYS.map(k => [k, (s[k] || []).join(' ')]));
export const anyWords = s => !!s && KEYS.some(k => Array.isArray(s[k]) && s[k].length > 0);
// `add` on top of `list`, each once, cut to `keep`.
export function addWords(list, add, keep = WORD_KEEP) {
  return Object.fromEntries(KEYS.map(k => [k, [...new Set((add && add[k] || []).concat(list && list[k] || []))].slice(0, keep[k])]));
}
// Two players' lists as one, taken in turn, so a cut leaves as much of each.
export function mergeWords(a, b) {
  const out = {};
  for (const k of KEYS) {
    const x = a && a[k] || [], y = b && b[k] || [], all = [];
    for (let n = 0; n < Math.max(x.length, y.length); n++) { if (n < x.length) all.push(x[n]); if (n < y.length) all.push(y[n]); }
    out[k] = [...new Set(all)];
  }
  return out;
}
// types: the games a match can deal; the lists of the others stay out of it.
export function trimWords(s, keep, types) {
  const out = addWords(s, null, keep);
  if (Array.isArray(types) && types.length) for (const [t, k] of Object.entries(WORD_LISTS)) if (!types.includes(t)) out[k] = [];
  return out;
}
const triviaIds = m => { const both = ['X', 'O'].flatMap(p => [m.side && m.side[p] && m.side[p].ask, m.tq && m.tq[p]]); return (m.asked || []).concat([m.ask, ...both].map(a => a && a.id).filter(Boolean)); };
const puzzlesOf = m => (m.race ? ['X', 'O'].flatMap(p => [m.side && m.side[p] && m.side[p].puz].concat(((m.pq || {})[p] || []).map(g => g.puz))) : [m.puz]).map(z => z && z.seq).filter(Array.isArray);
// The words a square holds, as far as this copy of it knows them.
export function wordsOf(mini) {
  const k = mini && WORD_LISTS[mini.type];
  if (!k) return null;
  const got = k === 't' ? triviaIds(mini).map(triviaKey) : k === 'e' ? (mini.line || []).concat(...Object.values(mini.hand || {})) : k === 's' ? puzzlesOf(mini).map(patSeenKey)
    : k === 'c' ? (Array.isArray(mini.t) ? [colorKey(mini.t)] : []) : k === 'p' ? mini.used || [mini.ph] : k === 'v' ? [mini.pz, mini.last && mini.last.pz] : mini.tg ? [mini.tg.X, mini.tg.O] : [mini.word];
  const list = [...new Set(got.map(x => (k === 'h' || k === 'w' ? String(x || '').toUpperCase() : x)).filter(shaped[k]))];
  return list.length ? { [k]: list } : null;
}
// A square just dealt (or Letter Hive's letters, or Drop a Pin's next photo, just drawn) in a match with a skip list: its words join it, in place.
export function noteDealt(skip, mini) {
  const add = skip && wordsOf(mini);
  if (!add) return;
  for (const k of Object.keys(add)) {
    skip[k] = [...new Set(add[k].concat(skip[k] || []))];
    if (!skip.fresh) skip.fresh = {};
    skip.fresh[k] = [...new Set((skip.fresh[k] || []).concat(add[k]))];
  }
}
// What to draw from: `list` without what was dealt lately; when that is all of it, the half of it (`share`) seen longest ago.
// No skip list (or nothing in it): `list` itself.
export function freshest(list, seen, of = x => x, share = 0.5) {
  if (!Array.isArray(seen) || !seen.length || !list.length) return list;
  const at = new Map(seen.map((w, i) => [w, i])), left = list.filter(x => !at.has(of(x)));
  if (left.length) return left;
  return list.slice().sort((a, b) => at.get(of(b)) - at.get(of(a))).slice(0, Math.ceil(list.length * share));
}
