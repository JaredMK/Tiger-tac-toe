// The words this phone was dealt lately in Hangman, Five Letters and Letter Hive, and the photos it has shown in Drop a Pin (core/recentwords.js), kept on the device
// (KEY + '.words'): a local match skips them. The server keeps an account's own for online matches (functions/index.js,
// words/{uid}); a match against the computer tells it the words it dealt (net/tracking.js), and an online match over adds
// the words its result shows, here.
import { KEY } from './config.js';
import { NATIVE } from '../net/platform.js';
import { PHOTOS, PHOTO_APP } from '../games/geopin/photos.js';
import { setPhotoReach } from '../games/geopin/rules.js';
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
  kept = f; keptN = n; keep({ ...f, p: [] });                  // (a photo counts once it has been on show: notePhoto below)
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
// Drop a Pin's photo on show here, in any match (games/geopin/view.js): never again until every other has been.
let photo = null;
export function notePhoto(ph) { if (ph === photo) return; photo = ph; keep({ p: [ph] }); }
// (the app with no connection deals the photos inside it alone; the rest are the site's)
setPhotoReach(() => (NATIVE && typeof navigator !== 'undefined' && navigator.onLine === false ? PHOTO_APP : PHOTOS.length));
