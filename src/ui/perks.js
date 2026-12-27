// Founding members and what Premium gets you (December 2026, Jared): every account made before paid Premium opens has it
// for life (functions/premium.js, the 'early' source), and the first time its owner reaches the main menu on a version
// that has this file, a big card says thank you, once per account on a device. Its button opens the perks page, which
// Settings' Premium card and the Go premium card link to too. Nothing shows while Premium is hidden from the player
// (net/releases.js premiumVisible), before the first match, in the offline demo or in the browser checks (quiet).
import { acct, isPremium, loggedIn } from '../net/accounts.js';
import { premiumVisible, salesOpen } from '../net/releases.js';
import { esc, state } from './app.js';
import { CHEV, toon } from './art.js';
import { KEY } from './config.js';
import { gearLocks } from './gearlocks.js';
import { DEMO } from './demo.js';
import { FOUND_BY, foundingOffer, foundShown } from './foundask.js';
import { firstVisit, obState } from './onboard.js';

const SEEN_KEY = KEY + '.founder';
let seenNow = null;                                  // (this visit's memory, for a device with no storage)
const LOOKS = { X: { head: 'tophat', face: 'shades' }, O: { head: 'cowboy', neck: 'scarf' } };
const cast = () => `<span class="pkcast" aria-hidden="true">${toon('X', LOOKS.X)}${toon('O', LOOKS.O)}</span>`;

const icon = d => `<svg viewBox="0 0 48 48" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
export const PERKS = [
  { art: cast, title: 'Customize your X and O', get text() { return Object.keys(gearLocks).length ? 'Mix and match hats, glasses, and more. Some you unlock by playing.' : 'Mix and match hats, glasses, and more.'; } },
  { art: () => icon('<path d="M8 25v15h32V25M5 25h8m22 0h8"/><path d="m16 20 6 6 11-14"/>'), title: 'Vote for games', text: 'Every week help pick which game joins the lineup and which one leaves.' },
  { art: () => icon('<path d="M19 6h10M21 6v13L9 38a3 3 0 0 0 3 4h24a3 3 0 0 0 3-4L27 19V6"/><path d="M15 30h18"/>'), title: 'Play unreleased games', text: 'Playtest the new games up for the vote before they join the lineup.' },
  { art: () => icon('<path d="M7 9h34v9H7zM10 18v21h28V18"/><path d="M19 26h10"/>'), title: 'Keep the games that left', text: 'Games out of the lineup stay open to you. Add them to matches against the computer or friends.' }
];

// ----- the thank-you -----
const seen = uid => { try { return seenNow === uid || localStorage.getItem(SEEN_KEY) === uid; } catch (e) { return false; } };
export function founderPending() {
  if (DEMO || obState.quiet || !loggedIn() || !acct.user || !premiumVisible() || !isPremium() || acct.premium.via !== 'early') return false;
  return !firstVisit() && !seen(acct.user.uid);
}
function founderSeen() {
  if (!acct.user) return;
  seenNow = acct.user.uid;
  try { localStorage.setItem(SEEN_KEY, seenNow); } catch (e) { /* no storage: shown once this visit */ }
}
export function renderFounder(screen, covered) {
  if (screen !== 'menu' || covered || perksOpen || !founderPending()) return '';
  return `<div class="flash pause ask fmask" role="dialog" aria-modal="true" aria-labelledby="fmtitle"><div class="card">
    <h2 class="fmtitle" id="fmtitle"><span>Thank</span> <span>you!</span></h2>
    ${cast()}
    <p class="fmlead">${esc(acct.profile.username)}, you’re a founding member</p>
    <p>You were here at the very start, so you’re getting <b>Premium free</b>.</p>
    <button class="btn go" data-act="founder-perks" autofocus>See what you get</button>
    <button class="btn" data-act="founder-ok">Got it</button></div></div>`;
}

// ----- the page -----
export let perksOpen = false;
let openOn = null;                                   // (the screen it was opened over: it shuts when that is left)
export function setPerksOpen(v) { perksOpen = !!v && premiumVisible(); openOn = state.screen; }
export function founderDone(perks) { founderSeen(); if (perks) setPerksOpen(true); }
const BACK_TO = { profile: 'Profile', settings: 'Settings', menu: 'Menu' };   // (its Back, top left, as the profile's own pages: named for the screen under it)
export function renderPerks(screen) {
  if (perksOpen && (screen !== openOn || !premiumVisible())) perksOpen = false;
  if (!perksOpen) return '';
  const member = isPremium(), founder = member && acct.premium.via === 'early', offer = !member && foundingOffer();
  if (offer) foundShown();
  const line = founder ? 'Founding member' : member ? 'All yours' : offer ? `Free with an account by ${FOUND_BY}` : 'Everything you get';
  return `<div class="lupage pkpage cc loud" role="dialog" aria-modal="true" aria-label="What Premium gets you">
    <div class="luhead"><button class="back" data-act="perks-close">${CHEV}${BACK_TO[openOn] || 'Back'}</button><h1 class="lutitle"><span>${member ? 'Your' : offer ? 'Free' : salesOpen() ? 'Go' : 'About'}</span> <span>Premium</span></h1></div>
    <div class="lubody" data-keep-scroll="perks"><p class="pkline">${line}</p>
      <ul class="pkl">${PERKS.map((p, i) => `<li class="pk-perk" style="--k:${i}"><span class="pkart" aria-hidden="true">${p.art()}</span><span class="pktx"><b>${p.title}</b><span>${p.text}</span></span></li>`).join('')}</ul>
      ${offer || member || acct.premiumSuspended || !salesOpen() ? '' : '<button class="btn go pkgo" data-act="perks-go">Go premium</button>'}
    </div>${offer ? '<div class="pkfoot"><button class="btn go" data-act="found-join">Create account</button></div>' : ''}</div>`;   // (the offer's button stays in view under the list)
}
// (the tests)
export function _perksReset() { seenNow = null; perksOpen = false; try { localStorage.removeItem(SEEN_KEY); } catch (e) { /* none */ } }
