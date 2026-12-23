// The words this phone was dealt lately in Hangman, Five Letters and Letter Hive (core/recentwords.js), kept on the device
// (KEY + '.words'): a local match skips them. The server keeps an account's own for online matches (functions/index.js,
// words/{uid}); a match against the computer tells it the words it dealt (net/tracking.js), and an online match over adds
// the words its result shows, here.
import { KEY } from './config.js';
import { addWords, packWords, readWords, wordsOf } from '../core/recentwords.js';

const WORDS_KEY = KEY + '.words';
export const deviceWords = () => { try { return readWords(JSON.parse(localStorage.getItem(WORDS_KEY) || 'null')); } catch (e) { return readWords(null); } };
const keep = add => { try { localStorage.setItem(WORDS_KEY, JSON.stringify(packWords(addWords(deviceWords(), add)))); } catch (e) { /* no storage: only this match's own words are skipped */ } };
const count = f => (f ? Object.values(f).reduce((n, l) => n + l.length, 0) : 0);
let kept = null, keptN = 0;                                   // the match's list as last written, and how many it had
// With every save (ui/app.js): the words a local match has dealt since the last one.
export function noteWords(state) {
  const f = !state.online && state.skip && state.skip.fresh, n = count(f);
  if (!n || (f === kept && n === keptN)) return;
  kept = f; keptN = n; keep(f);
}
// An online match over: the words of its squares, once a match (from the result screen's render).
let overKey = null;
export function noteOnlineWords(state, key) {
  if (!state.online || key === overKey || !Array.isArray(state.squares)) return;
  overKey = key;
  const add = {};
  for (const sq of state.squares) { const w = wordsOf(sq && sq.mini); if (w) for (const k of Object.keys(w)) add[k] = (add[k] || []).concat(w[k]); }
  if (count(add)) keep(add);
}
