// "New outfit unlocked!" (28 December 2026): a member's challenge done (ui/gearlocks.js) says so with a card over the
// match's result, or over the main menu if they are back there first. The stats read after a match (net/statscache.js,
// about 2.5 s after its end) are held against the pieces this device already knew were earned: the new ones go on one
// card together, once. The first look on a device, and any while the player has no Premium, only takes note, so nothing
// earned long ago is announced; a piece worn or kept for good (gearKeep) was theirs already and never is.
import { acct, isPremium, loggedIn } from '../net/accounts.js';
import { gearMine, wearAll } from '../net/gear.js';
import { premiumVisible } from '../net/releases.js';
import { state } from './app.js';
import { toon } from './art.js';
import { KEY } from './config.js';
import { DEMO } from './demo.js';
import { GEAR_ITEMS, gearOf } from './gear.js';
import { GEAR_CHALLENGES, challengeCount, challengeText } from './gearlocks.js';

const KNOWN_KEY = KEY + '.unlocked3';                    // (3: none about one mini-game, 28 December 2026)
let known = null;                                    // { uid, ids }: as stored (this visit's memory, for a device with no storage)
let fresh = [];                                      // the pieces to announce
let preview = false;                                 // staging's ?unlock= link: the card shown on demand, whoever is looking
// Staging alone, for trying the card without the long challenges: /?unlock=fedora (or fedora,glasses; none named: the
// fedora) shows it over the main menu as if they had just been earned. Nothing is noted as earned.
export function previewUnlock(url) {
  if (typeof window === 'undefined' || !window.TTC_ENV || !window.TTC_ENV.staging) return false;
  let q = null; try { q = new URL(url).searchParams.get('unlock'); } catch (e) { /* no address */ }
  if (q === null) return false;
  const ids = [...new Set(q.split(','))].filter(id => Object.hasOwn(GEAR_CHALLENGES, id)).slice(0, 5);
  fresh = ids.length ? ids : ['fedora']; preview = true;
  return true;
}
const readKnown = uid => {
  if (known && known.uid === uid) return known.ids;
  try { const v = JSON.parse(localStorage.getItem(KNOWN_KEY) || 'null'); if (v && v.uid === uid && Array.isArray(v.ids)) return v.ids; } catch (e) { /* none */ }
  return null;
};
export const earnedIds = d => Object.keys(GEAR_CHALLENGES).filter(id => challengeCount(id, d) >= GEAR_CHALLENGES[id][1]);
// The account's stats as just read: true when there is something new to say.
export function noteUnlocks(uid, d) {
  if (DEMO || !uid || !d || !d.user) return false;
  const was = readKnown(uid), ids = earnedIds(d);
  if (known && known.uid !== uid) fresh = [];
  known = { uid, ids: [...new Set([...(was || []), ...ids])] };
  try { localStorage.setItem(KNOWN_KEY, JSON.stringify(known)); } catch (e) { /* this visit only */ }
  if (!was || !premiumVisible() || !isPremium()) return false;
  const look = gearMine.look || {}, keep = gearMine.keep || {};
  const add = ids.filter(id => !was.includes(id) && !fresh.includes(id) && look[GEAR_ITEMS[id].spot] !== id && keep[id] !== true);
  fresh.push(...add);
  return add.length > 0;
}

// What the characters on the card wear: the player's own look with the new pieces over it (two of one spot: the last).
const dressed = () => gearOf({ ...(gearMine.look || {}), ...Object.fromEntries(fresh.map(id => [GEAR_ITEMS[id].spot, id])) });
export function renderUnlocked(screen, covered) {
  if (!fresh.length || covered || (screen !== 'win' && screen !== 'menu') || state.practice) return '';
  if (!preview && (!loggedIn() || !acct.user || !known || known.uid !== acct.user.uid || !premiumVisible() || !isPremium())) return '';
  const many = fresh.length > 1, look = dressed();
  return `<div class="flash pause ask fmask ulask" role="dialog" aria-modal="true" aria-labelledby="ultitle"><div class="card">
    <h2 class="fmtitle" id="ultitle"><span>New ${many ? 'outfits' : 'outfit'}</span> <span>unlocked!</span></h2>
    <span class="pkcast" aria-hidden="true">${toon('X', look)}${toon('O', look)}</span>
    <ul class="ullist">${fresh.map(id => `<li><b>${GEAR_ITEMS[id].name}</b><span>✓ ${challengeText(id)}</span></li>`).join('')}</ul>
    <button class="btn go" data-act="unlock-wear" autofocus>${many ? 'Wear them' : 'Wear it'}</button>
    <button class="btn" data-act="unlock-ok">Not now</button></div></div>`;
}
// Wear it, or Not now: the card is done with either way (the pieces stay unlocked on Your look).
export function unlockDone(wear) {
  if (wear) wearAll(dressed());
  fresh = []; preview = false;
}
// (the tests)
export function _unlockReset() { known = null; fresh = []; preview = false; }
