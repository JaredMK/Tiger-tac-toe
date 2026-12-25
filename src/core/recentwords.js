// No word twice in a while (December 2026, Jared: "I've seen the same word a couple times"): the words a player was dealt
// lately in the word games, so the next ones are drawn from the rest. Pure: lists in, lists out.
// A skip list is { h, w, v, p }: Hangman's words, Five Letters' words (capitals), Letter Hive's puzzle numbers and Drop a
// Pin's photo numbers (`p`: every one a player has had, so none comes back before they have had them all), each the latest first. A match dealt with one carries it as `state.skip` (core/match.js dealOpts, core/minis.js newMini), and every
// word dealt in the match joins it there and in its `fresh` (what this change dealt: the server's to write back). With none,
// every draw is as it was, number for number. It says which words are in play: on this phone's own state for a local match,
// in the secrets alone for an online one (core/records.js), never in what a phone is sent.
export const WORD_LISTS = { hangman: 'h', wordle: 'w', hive: 'v', geopin: 'p' };
const KEYS = ['h', 'w', 'v', 'p'], NUMS = ['v', 'p'];
export const WORD_KEEP = { h: 400, w: 400, v: 80, p: 5000 };            // (a player's own memory: a quarter of Hangman's and Five Letters' words)
export const MATCH_KEEP = { h: 160, w: 160, v: 100, p: 5000 };          // (what an online match carries on with once its first nine are dealt)
const shaped = { h: x => typeof x === 'string' && /^[A-Z]{2,15}$/.test(x), w: x => typeof x === 'string' && /^[A-Z]{5}$/.test(x), v: x => Number.isInteger(x) && x >= 0 && x < 100000 };
shaped.p = shaped.v;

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
export const trimWords = (s, keep) => addWords(s, null, keep);
// The words a square holds, as far as this copy of it knows them.
export function wordsOf(mini) {
  const k = mini && WORD_LISTS[mini.type];
  if (!k) return null;
  const got = k === 'p' ? mini.used || [mini.ph] : k === 'v' ? [mini.pz, mini.last && mini.last.pz] : mini.tg ? [mini.tg.X, mini.tg.O] : [mini.word];
  const list = [...new Set(got.map(x => (typeof x === 'string' ? x.toUpperCase() : x)).filter(shaped[k]))];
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
