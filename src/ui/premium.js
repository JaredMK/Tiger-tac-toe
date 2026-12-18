// Go premium (December 2026, Jared): the one way into buying premium. Anything premium that a free player taps (the
// weekly vote's Vote and Playtest, ui/votes.js) opens this card: what premium would let them do there, a Go premium
// button and Not now. The button calls goPremium(), THE hook the App Store purchase (StoreKit) is to fill in: no
// purchase exists yet, so for now it only says premium is coming soon, in the card's reserved line. Shown only while
// premium is visible (net/releases.js premiumVisible) and the player is not a member.
import { isPremium } from '../net/accounts.js';
import { premiumVisible } from '../net/releases.js';
import { render } from './render.js';

// The fixed words. why: what was tapped.
export const PREM_WORDS = { vote: 'Go premium to vote', test: 'Go premium to playtest',
  body: 'Premium members vote on which games come in and which leave, and playtest them first.',
  go: 'Go premium', no: 'Not now', soon: 'Premium is coming soon.' };
let ask = null;   // { why, note } while the card is up
export const premiumAsking = () => !!ask;
export function premiumAsk(why) { ask = { why: PREM_WORDS[why] ? why : 'vote', note: '' }; render(); }
export function premiumAskClose() { if (ask) { ask = null; render(); } }

// THE hook: start the purchase of premium. Resolves true once this account has premium. Until the App Store purchase
// is built it buys nothing and says so.
export async function goPremium() {
  if (isPremium()) return true;
  if (ask) { ask.note = PREM_WORDS.soon; render(); }
  return false;
}
// The card's button.
export async function premiumGo() { if (await goPremium()) premiumAskClose(); }

export function renderPremiumAsk(screen) {
  if (ask && (screen !== 'menu' || !premiumVisible() || isPremium())) ask = null;
  if (!ask) return '';
  const h = PREM_WORDS[ask.why];
  return `<div class="flash pause ask premask" role="dialog" aria-modal="true" aria-label="${h}"><div class="card"><h2>${h}</h2>
    <p>${PREM_WORDS.body}</p>
    <p class="premnote" role="status">${ask.note}</p>
    <div class="row"><button class="btn go" data-act="prem-go" autofocus>${PREM_WORDS.go}</button><button class="btn" data-act="prem-no">${PREM_WORDS.no}</button></div></div></div>`;
}
