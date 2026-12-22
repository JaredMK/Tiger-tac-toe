// What walkthroughs there are (ui/clips.js): for each game its film's version, length, size and parts, and the captions.
// On the web they are the page's own (clipcues.js, cliptext.js), the films fetched as they are played. The iOS app plays
// them with no connection (December 2026, Jared: Airplane Mode), and still gets a new or changed one with the site's
// deploy, no new build of the app: its build carries the films of the day; as it starts, and as a card opens (at most every
// LIST.every), it reads the live site's list (assets/clips/clips.json, written by scripts/build-site.js) and saves on the
// phone each film the build has not got (store below, IndexedDB); a game takes up the site's walkthrough only once its
// film is here, so every card on show has its film. A build newer than the saved list starts from its own again.
import { CLIP_CUES } from './clipcues.js';
import { CLIP_TEXT } from './cliptext.js';
import { APP_VERSION, KEY } from './config.js';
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
// (a game that came over the air, net/liveupdate.js, carries no films: those saved on the phone, whatever build saved them, and the site's)
const AIR = typeof document !== 'undefined' && !!document.querySelector?.('meta[name="ttc-live"]');
export const OWN = AIR ? {} : Object.fromEntries(Object.keys(CLIP_CUES).filter(t => Object.hasOwn(CLIP_TEXT, t)).map(t => [t, { ...CLIP_CUES[t], text: CLIP_TEXT[t] }]));
const id = (t, c) => t + '@' + c.v, ours = (t, c) => Object.hasOwn(OWN, t) && OWN[t].v === c.v;
// The site's list as this phone can play it: a walkthrough whose film is here (the build's own, or saved: `has`), else the
// build's own of that game, else none. One the site has taken down goes.
export function playable(raw, has) {
  const out = {};
  for (const [t, c] of Object.entries(raw)) if (ours(t, c) || has(id(t, c))) out[t] = c; else if (Object.hasOwn(OWN, t)) out[t] = OWN[t];
  return out;
}
const films = new Map();                                           // the saved films: id -> { mp4, jpg: the picture's address }
const keep = (k, f) => films.set(k, { mp4: f.mp4, jpg: URL.createObjectURL(new Blob([f.jpg], { type: 'image/jpeg' })) });
// The phone's store of films: { mp4, jpg } (bytes) by id. Anything it refuses (no room, no store) is only not kept: the film is in memory for this visit.
const store = (mode, f) => new Promise((ok, no) => {
  const o = indexedDB.open(KEY + '.films', 1);
  o.onupgradeneeded = () => o.result.createObjectStore('films');
  o.onerror = () => no(o.error);
  o.onsuccess = () => {
    const db = o.result, tx = db.transaction('films', mode), r = f(tx.objectStore('films'));
    tx.oncomplete = () => { db.close(); ok(r && r.result); };
    tx.onerror = tx.onabort = () => { db.close(); no(tx.error); };
  };
});
let list = OWN, next = null, asked = 0;
export const clipOf = t => (Object.hasOwn(list, t) ? list[t] : null);
// The film's first picture, and the film: the saved one, else the page's own file.
export const clipPic = t => films.get(id(t, clipOf(t)))?.jpg || `assets/clips/${t}.jpg?v=${clipOf(t).v}`;
export async function clipFilm(t) {
  const c = clipOf(t), f = films.get(id(t, c));
  if (f) return new Blob([f.mp4], { type: 'video/mp4' });
  // (in the app Capacitor answers a film asked for whole with no status, which a fetch reads as 0, a failure; asked for as a range it is a plain 206)
  const r = await fetch(`assets/clips/${t}.mp4?v=${c.v}`, NATIVE ? { headers: { Range: 'bytes=0-' } } : {});
  if (!r.ok && !(NATIVE && r.status === 0)) throw new Error(String(r.status));
  const b = await r.arrayBuffer();
  if (!b.byteLength) throw new Error('empty');
  return new Blob([b], { type: r.headers.get('content-type') || 'video/mp4' });
}
// What the phone saved, back as the app starts (once): the films, and the site's list as last read under this build.
let back = null;
const restore = () => (back = back || (async () => {
  try {
    const s = JSON.parse(localStorage.getItem(SAVED)), was = s && (AIR || s.app === APP_VERSION) && clipList(s);
    if (!was) return;
    const want = Object.entries(was).filter(([t, c]) => !ours(t, c)).map(([t, c]) => id(t, c));
    for (const k of want) try { const f = await store('readonly', o => o.get(k)); if (f) keep(k, f); } catch (e) { /* (fetched again) */ }
    next = playable(was, k => films.has(k));
  } catch (e) { /* (nothing saved) */ }
})());
const bytes = async url => { const r = await fetch(url); if (!r.ok) throw new Error(String(r.status)); return r.arrayBuffer(); };
// The site's list asked for (the app alone) and the films this phone lacks fetched, one at a time; what came takes the
// place of the list in use when no card is open (clipSwap).
export async function clipsFetch(now = Date.now()) {
  if (!NATIVE || (asked && now - asked < LIST.every)) return false;
  asked = now;
  await restore();
  try {
    const site = inviteSite(), r = await fetch(site + 'assets/clips/clips.json', { cache: 'no-cache' }), got = clipList(r.ok ? await r.json() : null);
    if (!got) return false;
    try { localStorage.setItem(SAVED, JSON.stringify({ app: APP_VERSION, games: got })); } catch (e) { /* (no room: this visit alone) */ }
    for (const [t, c] of Object.entries(got)) {
      const k = id(t, c);
      if (ours(t, c) || films.has(k)) continue;
      try {
        const [mp4, jpg] = await Promise.all(['mp4', 'jpg'].map(ext => bytes(`${site}assets/clips/${t}.${ext}?v=${c.v}`)));
        keep(k, { mp4, jpg });
        await store('readwrite', o => { o.put({ mp4, jpg }, k); }).catch(() => {});
      } catch (e) { asked = 0; }                                   // (this one did not come: asked again at the next card)
    }
    next = playable(got, k => films.has(k));
    const live = new Set(Object.entries(got).map(([t, c]) => id(t, c)));   // (the films the site no longer has, off the phone)
    await store('readwrite', o => { const q = o.getAllKeys(); q.onsuccess = () => { for (const k of q.result) if (!live.has(k)) o.delete(k); }; }).catch(() => {});
    return true;
  } catch (e) { asked = 0; return false; }                          // (no connection: asked again at the next card)
}
export function clipSwap() { if (next) { list = next; next = null; } }
