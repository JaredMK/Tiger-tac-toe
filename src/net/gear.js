// Accessories (premium, December 2026): who wears what. A player's look is `gear/{uid}` ({ head: 'tophat', ... }: ui/gear.js
// gearOf). Its owner writes it while premium, and other players see it while the owner has access.
// (ui/render.js) syncGear puts on each side what its player wears: online, the match's players by account (a bot or a
// guest none); against the computer, this player's look on their side; Same phone and the menus none (no side there is
// anyone's in particular). The screens a game starts from dress this player's own character themselves (myGear:
// Play Computer's card, Random opponent's search, a challenge's wait). Nothing at all while premium is hidden (net/releases.js premiumVisible).
import { fb, configured } from './connect.js';
import { acct, isPremium } from './accounts.js';
import { premiumVisible } from './releases.js';
import { isPro } from './pro.js';
import { room } from './room.js';
import { state } from '../ui/app.js';
import { gearClear, gearOf, gearTap, setGear } from '../ui/gear.js';

export const gearMine = { look: null, keep: null };  // this account's own look, and the pieces it keeps for good (gearKeep/{uid}: ui/gearlocks.js), each from its listener; null none
const others = new Map();                            // uid -> look (null none), or the pending read
const MATCH = ['board', 'mini', 'review', 'review-mini', 'win'];

// This player's own look where a character stands for them before a match (the setup and waiting screens): null
// unless premium is on show and theirs.
export const myGear = () => (premiumVisible() && acct && acct.user && isPremium() ? gearMine.look : null);
export function setMyGear(v) { gearMine.look = gearOf(v); }
export function setGearKeep(v) { gearMine.keep = v && typeof v === 'object' ? v : null; }
export function gearReset() { gearMine.look = null; gearMine.keep = null; others.clear(); }

function lookOf(uid, again) {
  if (!uid) return null;
  if (acct && acct.user && uid === acct.user.uid) return isPremium() ? gearMine.look : null;
  if (!isPro(uid)) { others.delete(uid); return null; }
  if (others.has(uid)) { const v = others.get(uid); return v instanceof Promise ? null : v; }
  if (!configured() || !fb || !fb.db) return null;
  const request = fb.m.get(fb.m.ref(fb.db, `gear/${uid}`));
  others.set(uid, request);
  request.then(s => {
    if (others.get(uid) !== request) return;
    others.set(uid, gearOf(s.val()));
    if (again) again();
  }).catch(() => { if (others.get(uid) === request) others.set(uid, null); });
  return null;
}

// Any player's look, for the characters at the top of their profile (null: none, or not read yet; `again` redraws).
export const playerGear = (uid, again) => (premiumVisible() ? lookOf(uid, again) : null);
// Their profile opened again: what they wear now, read behind the look already on show.
export function gearRefresh(uid, again) {
  if (!others.has(uid) || others.get(uid) instanceof Promise || !configured() || !fb || !fb.db) return;
  fb.m.get(fb.m.ref(fb.db, `gear/${uid}`)).then(s => {
    if (!others.has(uid) || others.get(uid) instanceof Promise) return;
    const was = JSON.stringify(others.get(uid)), now = gearOf(s.val());
    others.set(uid, now);
    if (JSON.stringify(now) !== was && again) again();
  }).catch(() => {});
}

// What each side wears for the screen about to be drawn. `again`: called when a look read from the server lands.
export function gearFor(again) {
  const none = { X: null, O: null };
  if (!premiumVisible() || !MATCH.includes(state.screen)) return none;
  if (state.online) {
    const pl = room && room.pub && room.pub.players;
    if (!pl) return none;
    const of = s => (pl[s] && !pl[s].bot ? lookOf(pl[s].uid, again) : null);
    return { X: of('X'), O: of('O') };
  }
  if (state.cpu === 'X' || state.cpu === 'O') {
    const me = state.cpu === 'X' ? 'O' : 'X';
    return { ...none, [me]: acct && acct.user && isPremium() ? gearMine.look : null };
  }
  return none;
}

export function syncGear(again) { const g = gearFor(again); setGear(g.X, g.O); }

// A tap on a piece on Your look (ui/screens/profile.js renderProfGear; ui/gear.js gearTap: on in its spot, or off),
// or on a spot's None (`spot`, no id: gearClear): shown at once, written to gear/{uid} (the rules take it only while
// premium); refused, the look as stored comes back by the listener. false: nothing changed (not premium, no such piece).
export function tapGear(id, spot) {
  if (!acct || !acct.user || !isPremium() || !configured() || !fb || !fb.db) return false;
  const was = gearMine.look, next = id ? gearTap(was, id) : gearClear(was, spot);
  return next ? wearAll(next) : false;
}
// A whole look put on at once (the unlock card's Wear it: ui/unlocked.js), written and taken back as a tap's is.
export function wearAll(look) {
  if (!acct || !acct.user || !isPremium() || !configured() || !fb || !fb.db) return false;
  const was = gearMine.look;
  gearMine.look = gearOf(look);
  fb.m.set(fb.m.ref(fb.db, `gear/${acct.user.uid}`), gearMine.look).catch(() => { gearMine.look = was; });
  return true;
}
