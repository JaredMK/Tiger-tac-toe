// What walkthroughs there are (ui/clips.js): for each game its film's version, length, size and parts, and the captions.
// On the web they are the page's own (clipcues.js, cliptext.js). The iOS app takes them from the live site, films and
// words alike, so a new or changed walkthrough reaches it with the site's deploy and no new build of the app (December
// 2026, Jared): assets/clips/clips.json, written by scripts/build-site.js from the same two files, read as the app
// starts and again as a card opens (at most every LIST.every), kept on the phone for the next start; the app's build
// carries the list as it was, no films. With no connection a card has the films this phone has already played (their
// addresses carry the version and are cached for good), else its words alone, as ever.
import { CLIP_CUES } from './clipcues.js';
import { CLIP_TEXT } from './cliptext.js';
import { KEY } from './config.js';
import { NATIVE, inviteSite } from '../net/platform.js';

export const LIST = { every: 10 * 60e3, max: 200 };
const SAVED = KEY + '.clips';
const num = (v, lo, hi) => Number.isFinite(v) && v >= lo && v <= hi;
// A list from the site held to its shape: a game with anything amiss is left out; null: no list at all.
export function clipList(raw) {
  if (!raw || typeof raw !== 'object' || !raw.games || typeof raw.games !== 'object') return null;
  const out = {};
  for (const [t, c] of Object.entries(raw.games).slice(0, LIST.max)) {
    if (!/^[a-z0-9-]{1,30}$/.test(t) || !c || !/^[0-9a-f]{8}$/.test(c.v) || !num(c.ms, 1000, 120e3)) continue;
    if (!Array.isArray(c.size) || c.size.length !== 2 || !c.size.every(v => num(v, 50, 4000))) continue;
    if (!Array.isArray(c.at) || !c.at.length || c.at.length > 9 || c.at[0] !== 0 || !c.at.every((v, i) => num(v, 0, c.ms) && (!i || v > c.at[i - 1]))) continue;
    if (!Array.isArray(c.text) || c.text.length !== c.at.length || !c.text.every(s => typeof s === 'string' && s.length > 0 && s.length <= 120)) continue;
    out[t] = { v: c.v, ms: c.ms, size: c.size.slice(), at: c.at.slice(), text: c.text.slice() };
  }
  return Object.keys(out).length ? out : null;
}
const own = Object.fromEntries(Object.keys(CLIP_CUES).filter(t => Object.hasOwn(CLIP_TEXT, t)).map(t => [t, { ...CLIP_CUES[t], text: CLIP_TEXT[t] }]));
const saved = () => { try { return clipList(JSON.parse(localStorage.getItem(SAVED))); } catch (e) { return null; } };
let list = (NATIVE && saved()) || own, next = null, asked = 0;
export const clipOf = t => (Object.hasOwn(list, t) ? list[t] : null);
const site = NATIVE ? inviteSite() : '';
export const clipUrl = (t, ext) => `${site}assets/clips/${t}.${ext}?v=${clipOf(t).v}`;
// The site's list asked for (the app alone); it takes the place of the one in use when no card is open (clipSwap).
export async function clipsFetch(now = Date.now()) {
  if (!NATIVE || (asked && now - asked < LIST.every)) return false;
  asked = now;
  try {
    const r = await fetch(site + 'assets/clips/clips.json', { cache: 'no-cache' });
    const raw = r.ok ? await r.json() : null, got = clipList(raw);
    if (!got) return false;
    next = got;
    try { localStorage.setItem(SAVED, JSON.stringify({ games: got })); } catch (e) { /* (no room: the one in the app's build next time) */ }
    return true;
  } catch (e) { asked = 0; return false; }                          // (no connection: asked again at the next card)
}
export function clipSwap() { if (next) { list = next; next = null; } }
