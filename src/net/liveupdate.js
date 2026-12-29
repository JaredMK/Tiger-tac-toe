// Live updates (December 2026, Jared): the iOS app takes the site's newer game by itself, with no new App Store build. Every
// deploy publishes the game's files as one signed zip and a small note about it (<site>/app/live.zip, latest.json:
// scripts/build-live.js; staging's for a staging build, the live site's, so a release, for a production one). The app reads
// the note a few seconds after it starts and as it comes back to the front, downloads a newer one in the background (the
// plugin, @capgo/capacitor-updater in manual mode, checks the signature against the key inside the app and refuses
// anything else; nothing goes to Capgo's servers), and changes over only where nobody is in the middle of anything: as the
// app next starts, or once it is put away from the main menu. Never in a match.
// What keeps a phone safe: a game that does not start and draw its first screen is taken back by the plugin (liveReady is
// what says it did), and is tried LIVE_UP.tries times at most; only a build number above the running one is taken (seqOf:
// going back is a newer commit); one needing newer native parts than this app has (`native`) waits for the App Store; the
// admin's switch (config/live/ios, off = false) stops any further update.
import { NATIVE, inviteSite, openUpdate, plugin } from './platform.js';
import { devError } from './tracking.js';
import { busyNow, busyOff, busyOn } from '../ui/busy.js';
import { APP_VERSION, KEY } from '../ui/config.js';
import { state } from '../ui/app.js';

export const LIVE_UP = { every: 15 * 60e3, first: 5000, tries: 2, again: [5000, 30e3, 120e3], setMs: 2500, maxBytes: 80e6 };
const SAVED = KEY + '.live';
const meta = name => { try { return document.querySelector(`meta[name="${name}"]`)?.content || ''; } catch (e) { return ''; } };
const own = () => Number(meta('ttc-seq')) || 0;                // (none: a build without the key, or a development one: never updated)
const up = () => (NATIVE && own() ? plugin('CapacitorUpdater') : null);

// What this phone keeps: p the update downloaded and waiting { id, v, seq, build }, t how often each was tried, off the switch.
const read = () => { try { const s = JSON.parse(localStorage.getItem(SAVED)); return s && typeof s === 'object' ? s : {}; } catch (e) { return {}; } };
const write = s => { try { localStorage.setItem(SAVED, JSON.stringify(s)); return true; } catch (e) { return false; } };
const tries = (s, v) => (s.t && s.t[v]) || 0;

// The note held to its shape; null: none to take.
export function liveNote(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const { v, seq, native, url, checksum, sessionKey, size } = raw;
  if (!/^[0-9a-f]{7,40}$/.test(v) || !Number.isSafeInteger(seq) || seq <= 0 || !Number.isSafeInteger(native)) return null;
  if (typeof url !== 'string' || !/^app\/live\.zip\?v=[0-9a-f]{7,40}$/.test(url)) return null;
  if (typeof checksum !== 'string' || !/^[0-9a-f]{512}$/.test(checksum) || typeof sessionKey !== 'string' || !/^[A-Za-z0-9+/=]+:[A-Za-z0-9+/=]+$/.test(sessionKey)) return null;
  if (!(size > 0 && size <= LIVE_UP.maxBytes)) return null;
  return { v, seq, native, url, checksum, sessionKey };
}
const nativeBuild = async () => { const i = await plugin('App').getInfo(); return Number(i && i.build) || 0; };

// The admin's switch (config/live), as read.
export function setLive(v) {
  if (!up()) return;
  const s = read(), off = !!v && v.ios === false;
  if (!!s.off !== off) write({ ...s, off });
}

// Change over to the update waiting: the page starts again on the new game. False: it did not (none, or it is gone).
let switching = false;
async function apply() {
  const s = read(), p = s.p, u = up();
  if (!u || !p || s.off || switching) return false;
  const drop = () => { const now = read(); delete now.p; write(now); return false; };
  if (p.seq <= own() || tries(s, p.v) >= LIVE_UP.tries) return drop();
  switching = true;
  try {
    if (p.build !== await nativeBuild()) return drop();          // (the App Store brought a newer app since)
    if (!write({ ...s, t: { ...s.t, [p.v]: tries(s, p.v) + 1 } })) return false;   // (not counted: never risked)
    await Promise.race([u.set({ id: p.id }), new Promise((ok, no) => setTimeout(() => no(new Error('slow')), LIVE_UP.setMs))]);
    return true;
  } catch (e) {
    devError('live', 'set ' + p.v + ': ' + (e && e.message));
    return drop();
  } finally { switching = false; }
}

// The first thing of a start: the update waiting, taken before anything is drawn. True: the page is about to start again.
export async function liveBoot() {
  const s = up() && read();
  return !!(s && s.p) && apply();
}
// This start went well (a real screen is drawn): the plugin keeps this game from here on.
export async function liveReady() {
  if (!NATIVE) return;
  const u = plugin('CapacitorUpdater');
  if (!u) return;
  try { await u.notifyAppReady(); } catch (e) { devError('live', 'ready: ' + (e && e.message)); }
  if (!own()) return;
  const s = read();
  if (tries(s, APP_VERSION) || (s.p && s.p.seq <= own())) {      // (running it: nothing left to do)
    if (s.t) delete s.t[APP_VERSION];
    if (s.p && s.p.seq <= own()) delete s.p;
    write(s);
  } else if (s.p && tries(s, s.p.v)) devError('live', `${s.p.v} did not start (try ${tries(s, s.p.v)})`);
  setTimeout(() => liveCheck(), LIVE_UP.first);
}

// Look for a newer game and download it. True: one is waiting.
// A download that fails (a connection that goes quiet for a minute is given up on by the phone, and starts over from nothing) is
// tried again while the app stays open, LIVE_UP.again apart, not left for the next opening (December 2026, Jared's phone:
// five openings in a row on the old game).
let asked = 0, looking = null, fails = 0, retry = null;
function lookAgain() {
  const ms = LIVE_UP.again[fails++];
  if (ms == null || retry) return;
  retry = setTimeout(() => { retry = null; if (document.visibilityState !== 'hidden') liveCheck(true); }, ms);   // (hidden: looked for as it comes back, liveSeen)
}
export function liveCheck(force = false, now = Date.now()) {
  if (!up() || (!force && asked && now - asked < LIVE_UP.every)) return Promise.resolve(false);
  asked = now;
  return (looking = looking || look().then(r => { fails = 0; return r; }, e => { asked = 0; devError('live', 'look: ' + (e && e.message)); lookAgain(); return false; }).finally(() => { looking = null; }));
}
async function look() {
  const u = up(), s = read();
  if (s.off) return false;
  let raw = null;
  try { const r = await fetch(inviteSite() + 'app/latest.json', { cache: 'no-store' }); raw = r.ok ? await r.json() : null; }
  catch (e) { asked = 0; return !!s.p; }                         // (no connection: asked again next time)
  const n = liveNote(raw), build = await nativeBuild();
  if (!n || n.seq <= own() || n.native > build || tries(s, n.v) >= LIVE_UP.tries) return false;
  if (s.p && s.p.v === n.v && s.p.build === build) return true;
  const { bundles = [] } = await u.list(), here = (await u.current()).bundle || {};
  for (const b of bundles) if (b.id !== 'builtin' && b.id !== here.id) try { await u.delete({ id: b.id }); } catch (e) { /* (the plugin's own to keep) */ }
  const got = await u.download({ url: inviteSite() + n.url, version: n.v, checksum: n.checksum, sessionKey: n.sessionKey });
  const after = read();
  write({ ...after, p: { id: got.id, v: n.v, seq: n.seq, build }, t: tries(after, n.v) ? { [n.v]: tries(after, n.v) } : {} });
  return true;
}

// Nobody is in the middle of anything: the main menu with nothing over it.
export function liveIdle() {
  if (state.screen !== 'menu' || state.online || busyNow()) return false;
  const a = document.activeElement;
  if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return false;
  return !document.querySelector('[role="dialog"],[role="alertdialog"],.lupage');
}
// The app put away or back in front (main.js).
export function liveSeen(visible) {
  if (!up()) return;
  if (visible) liveCheck();
  else if (read().p && liveIdle()) apply();
}
// Update now ("Please update", "Update to play people", a match with a game this version lacks): a live update where there
// is one, at once; none: the App Store, or on the web the page's latest (platform.js openUpdate).
export async function updateNow(draw) {
  if (!up()) { openUpdate(); return false; }
  busyOn('Updating…'); draw();
  let ok = false;
  try { ok = (await liveCheck(true)) && await apply(); } catch (e) { /* (the App Store) */ }
  if (!ok) { busyOff(); draw(); openUpdate(); }
  return ok;
}
