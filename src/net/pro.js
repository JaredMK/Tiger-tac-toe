// The premium tag (December 2026, Jared's pick of the mock-ups: "★ PRO" after a member's name, on the main menu's chip
// and wherever others see the name). Who is a member is public as pro/{uid} (true, or the moment it ends; the server's
// alone: functions/index.js proSync), read once a session per player and kept here; this account's own comes from its
// premium node (net/accounts.js). Nothing at all while premium is hidden (net/releases.js premiumVisible).
import { fb, configured } from './connect.js';
import { acct, isPremium } from './accounts.js';
import { premiumVisible } from './releases.js';

const known = new Map();                             // uid -> true | false, 'wait' while reading
let again = null, due = 0;
export function proWatch(render) { again = render; } // the page's redraw, for a reading that lands (ui/render.js)
export function proReset() { known.clear(); }
function landed() {                                  // many names on one screen (a leaderboard): one redraw for all of them
  if (due || !again) return;
  due = setTimeout(() => { due = 0; if (again) again(); }, 60);
}
export const proValue = (v, t = Date.now()) => v === true || (typeof v === 'number' && v > t);

export function isPro(uid) {
  if (!uid || !premiumVisible()) return false;
  if (acct && acct.user && uid === acct.user.uid) return isPremium();
  if (known.has(uid)) return known.get(uid) === true;
  if (!configured() || !fb || !fb.db) return false;
  known.set(uid, 'wait');
  fb.m.get(fb.m.ref(fb.db, `pro/${uid}`)).then(s => { const on = proValue(s.val()); known.set(uid, on); if (on) landed(); }).catch(() => known.set(uid, false));
  return false;
}
export const PRO_TAG = '<mark class="protag" aria-label="Premium member">★ PRO</mark>';
export const PRO_STAR = '<mark class="protag prostar" aria-label="Premium member">★</mark>';   // the match's top bar: no room after a name there, so a star on the character's corner
export const proTag = uid => (isPro(uid) ? PRO_TAG : '');

// The account on a side of the match on screen (online: the match's players, never a bot; against the computer: this
// player's own side), for the tag beside its name in the top bar and the side reveal.
import { room } from './room.js';
import { state } from '../ui/app.js';
export function sideUid(p) {
  if (state.online) { const pl = room && room.pub && room.pub.players; return pl && pl[p] && !pl[p].bot ? pl[p].uid || null : null; }
  if (state.cpu === 'X' || state.cpu === 'O') return state.cpu !== p && acct && acct.user ? acct.user.uid : null;
  return null;
}
export const proSide = p => proTag(sideUid(p));
export function proKnown(uid, on) { known.set(uid, !!on); }   // (a reading already in hand; the tests)
