// The founding member offer to a player with no account (December 2026, Jared): every account made by the end of 2026
// (New York) has Premium for life (functions/premium.js: and after it too, until paid Premium opens), so a guest who already plays is told while there is
// still time: a big card over the main menu, once, again every 3 days, and once on each of the last two days. Its button
// is the existing sign-up. While the offer is open the results' "Create an account" (ui/acctask.js), the login screen and
// the perks page (ui/perks.js) say it too. The offer is open only when it is true: Premium launched (net/releases.js
// premiumLive), the admin's founding members switch on Giving (foundersOn) nothing for sale yet (premiumSaleAt), and the server's clock before the end. Never on
// a first visit, in the offline demo or the browser checks (quiet), nor to anyone who has had an account on this device.
import { serverNow } from '../net/connect.js';
import { foundersOn, premiumLive, premiumSaleAt } from '../net/releases.js';
import { devAct, guestTapped, isGuest } from '../net/tracking.js';
import { toon } from './art.js';
import { KEY } from './config.js';
import { DEMO } from './demo.js';
import { firstVisit, obState } from './onboard.js';

export const FOUND_END = Date.parse('2027-01-01T05:00:00Z');   // (midnight in New York as 2026 ends: the last day the offer names, Jared's choice; the server goes on giving until paid Premium opens, functions/premium.js)
const DAY = 86400000, AGAIN = 3 * DAY, SEEN_KEY = KEY + '.foundAsk';
const LOOKS = { X: { head: 'fedora', face: 'aviators' }, O: { face: 'rounds', neck: 'headphones' } };

export const foundingOffer = (now = serverNow()) => !DEMO && !obState.quiet && premiumLive && foundersOn && !premiumSaleAt && now < FOUND_END && isGuest();
// Due again: never shown, 3 days since, or not yet on December 30 or on December 31.
export const foundDue = (at, now) => !at || now - at >= AGAIN || [FOUND_END - 2 * DAY, FOUND_END - DAY].some(d => now >= d && at < d);
let seenNow = 0, told = false;                        // (this visit's memory, for a device with no storage; and shown counted once a visit)
const seenAt = () => { try { return Math.max(seenNow, Number(localStorage.getItem(SEEN_KEY)) || 0); } catch (e) { return seenNow; } };
export function foundPending(now = serverNow()) { return foundingOffer(now) && !firstVisit() && foundDue(seenAt(), now); }
export function renderFoundAsk(screen, covered, now = serverNow()) {
  if (screen !== 'menu' || covered || !foundPending(now)) return '';
  if (!told) { told = true; devAct('acct-shown'); }
  return `<div class="flash pause ask fmask fdask" role="dialog" aria-modal="true" aria-labelledby="fdtitle"><div class="card">
    <h2 class="fmtitle" id="fdtitle"><span>Free</span> <span>Premium!</span></h2>
    <span class="pkcast" aria-hidden="true">${toon('X', LOOKS.X)}${toon('O', LOOKS.O)}</span>
    <p class="fmlead">${now >= FOUND_END - DAY ? 'Last day to be a founding member' : 'Become a founding member'}</p>
    <p>Create an account by <b>December 31</b> and get <b>Premium free</b>.</p>
    <button class="btn go" data-act="found-join" autofocus>Create account</button>
    <button class="btn" data-act="perks">See what you get</button>
    <button class="asknot" data-act="found-not">Not now</button></div></div>`;
}
// Create account (the card's and the perks page's) or Not now: the card is put away until it is due again.
export function foundDone(join) {
  seenNow = serverNow();
  try { localStorage.setItem(SEEN_KEY, String(seenNow)); } catch (e) { /* this visit only */ }
  devAct(join ? 'acct-tap' : 'acct-no');
  if (join) guestTapped();
}
// (the tests)
export function _foundReset() { seenNow = 0; told = false; try { localStorage.removeItem(SEEN_KEY); } catch (e) { /* none */ } }
