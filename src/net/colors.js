// Who has which color (ui/colors.js says what the colors are): this account's pick and the opponents', `color/{uid}`
// ('blue', or 'blue*' shiny), written by its owner while premium and read by others while the owner has access, as
// accessories are (net/gear.js). Without Premium, as a guest, and for the computer: red. The last picks read are kept on
// the device, so a match reopened starts in its colors rather than turning to them a moment later.
import { fb, configured } from './connect.js';
import { acct, isPremium } from './accounts.js';
import { premiumVisible } from './releases.js';
import { isPro } from './pro.js';
import { mySide, room } from './room.js';
import { state } from '../ui/app.js';
import { KEY } from '../ui/config.js';
import { COLORS, PLAIN, START, colorKey, colorOf, paint } from '../ui/colors.js';
import { setPaint } from '../ui/art.js';
import { recolor } from '../ui/runner.js';

const MATCH = ['board', 'mini', 'review', 'review-mini', 'win'], STORE = KEY + '.colors', KEEP_N = 60;
let mine = null;                                     // this account's stored pick (its listener's); null none
const others = new Map(), asked = new Map();         // uid -> pick; uid -> the read under way, or when it was last read
const AGAIN_MS = 60000;
let kept = null;                                     // { uid: pick } on the device
const keptAll = () => { if (!kept) { try { kept = JSON.parse(localStorage.getItem(STORE) || '{}') || {}; } catch (e) { kept = {}; } } return kept; };
function keep(uid, v) {
  const k = keptAll();
  if ((k[uid] || START) === (v || START)) return;
  delete k[uid]; if (v && v !== START) k[uid] = v;
  for (const u of Object.keys(k).slice(0, -KEEP_N)) delete k[u];
  try { localStorage.setItem(STORE, JSON.stringify(k)); } catch (e) { /* this visit only */ }
}
export function setMyColor(v) { mine = typeof v === 'string' ? v : null; if (acct && acct.user) keep(acct.user.uid, mine); }
export function colorReset() { mine = null; others.clear(); asked.clear(); }

// This player's own color, as stored picks are written.
export function myColor() {
  if (!premiumVisible() || !acct || !acct.user) return START;
  if (!acct.premiumReady && !isPremium()) return keptAll()[acct.user.uid] || START;   // (the account still loading: as last time)
  return isPremium() ? mine || START : START;
}
// Another player's. `again`: called when a fresh read changes it.
export function theirColor(uid, again) {
  if (!uid || !premiumVisible()) return START;
  if (acct && acct.user && uid === acct.user.uid) return myColor();
  const was = others.has(uid) ? others.get(uid) : keptAll()[uid] || START;
  const at = asked.get(uid);
  if (!configured() || !fb || !fb.db || at instanceof Promise || Date.now() - (at || 0) < AGAIN_MS) return was;
  if (!isPro(uid)) return others.has(uid) ? START : was;   // (not a member, or not known yet: pro.js draws the page again when it is)
  const req = fb.m.get(fb.m.ref(fb.db, `color/${uid}`));
  asked.set(uid, req);
  req.then(s => {
    if (asked.get(uid) !== req) return;
    const v = colorKey(...Object.values(colorOf(s.val())));
    others.set(uid, v); keep(uid, v); asked.set(uid, Date.now());
    if (v !== was && again) again();
  }).catch(() => { if (asked.get(uid) === req) asked.set(uid, Date.now()); });
  return was;
}

// The two sides of the screen about to be drawn. `past`: a past game open on the review board ({ side, uid }).
export function paintFor(again, past) {
  if (past && state.screen.startsWith('hreview')) return past.side ? paint(past.side, myColor(), theirColor(past.uid, again)) : PLAIN;
  if (!MATCH.includes(state.screen)) return PLAIN;
  const me = mySide();
  if (me !== 'X' && me !== 'O') return PLAIN;        // (two people on one phone: nobody's color in particular)
  if (!state.online) return paint(me, myColor(), START);
  const opp = room && room.pub && room.pub.players && room.pub.players[me === 'X' ? 'O' : 'X'];
  return paint(me, myColor(), opp && !opp.bot ? theirColor(opp.uid, again) : START);
}
// The CSS values of a pair (a row of its own colors on a page of many matches: Active Games).
export const pairStyle = p => ['X', 'O'].map(s => { const v = s.toLowerCase(), c = COLORS[p[s].id]; return `--${v}:${c.c};--${v}-soft:${c.soft};--${v}-t:${c.t};--${v}-d:${c.d}`; }).join(';');

let on = null;
// First thing in every render (ui/render.js): the page's --x and --o, the characters' shine and the canvases' colors.
export function syncColors(again, past) {
  const p = paintFor(again, past), key = JSON.stringify(p);
  setPaint(p);
  if (key === on) return;
  on = key;
  const root = typeof document !== 'undefined' && document.documentElement && document.documentElement.style;
  if (root && root.setProperty) for (const d of pairStyle(p).split(';')) { const i = d.indexOf(':'); root.setProperty(d.slice(0, i), d.slice(i + 1)); }
  recolor();
}

// A color tapped on Your look (unlocked: ui/gearlocks.js): shown at once, written, taken back if refused.
export function pickColor(v) {
  if (!acct || !acct.user || !isPremium() || !configured() || !fb || !fb.db) return false;
  const c = colorOf(v), next = colorKey(c.id, c.shiny), was = mine;
  if (next === (was || START)) return false;
  setMyColor(next);
  fb.m.set(fb.m.ref(fb.db, `color/${acct.user.uid}`), next).catch(() => { setMyColor(was); });
  return true;
}
