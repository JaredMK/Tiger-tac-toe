// A free tap on Vote or Playtest opens an invitation. Settings and Your look go straight to
// membership, including Restore Purchases for existing members. Apple alone shows a payment sheet.
import { acct, appleMembership, isPremium, loggedIn, syncAccountPremium } from '../net/accounts.js';
import { APPLE_IDS, appleStore, canRefundSandbox, purchaseApplePremium, requestSandboxRefund, restoreApplePremium } from '../net/apple-premium.js';
import { NATIVE, privacyUrl, storeUrl } from '../net/platform.js';
import { foundersOn, premiumVisible, salesOpen } from '../net/releases.js';
import { esc, state } from './app.js';
import { foundingOffer } from './foundask.js';
import { render } from './render.js';

export const PREM_WORDS = { vote: 'Go premium to vote', test: 'Go premium to playtest',
  body: 'Vote on the weekly lineup, playtest games, dress up your X and O, and show your ★ PRO badge.',
  go: 'Go premium', no: 'Not now',
  // (nothing for sale yet: net/releases.js salesOpen)
  freeVote: 'Voting comes with Premium', freeTest: 'Playtesting comes with Premium' };
const notes = {
  active: 'Premium confirmed.',
  inactive: 'This purchase is no longer active.',
  empty: 'No active Premium purchases found.',
  pending: 'Waiting for Apple approval. Premium will turn on after verification.',
  cancelled: 'Cancelled.',
  other: 'Log in to the game account you used for this purchase, then restore again.',
  unverified: 'Apple couldn’t verify this purchase. Try Restore Purchases later.',
  failed: 'Couldn’t confirm Premium. Check your connection. Already paid? Try Restore Purchases.'
};
let ask = null;
export const premiumAsking = () => !!ask;
export function premiumAsk(why) {
  if (!premiumVisible()) return;
  ask = { me: acct, screen: state.screen, wasMember: isPremium(), why: why === 'vote' || why === 'test' ? why : null, note: '', busy: false };
  if (why === 'vote' || why === 'test') render();
  else goPremium();
}
export function premiumAskClose() { if (ask) { ask = null; render(); } }

const open = card => card && ask === card && card.me === acct && card.screen === state.screen && premiumVisible();
export async function goPremium() {
  const card = ask;
  if (!open(card) || card.busy) return false;
  card.why = null;
  if (!loggedIn() || acct.premiumSuspended || isPremium() || !salesOpen() || !appleStore()) { render(); return isPremium(); }
  card.busy = true; card.note = 'Checking your account…'; render();
  try {
    if (!acct.premiumReady && !await syncAccountPremium()) {
      card.note = 'Couldn’t check your Premium status. Try again.';
      return false;
    }
    if (!open(card) || isPremium()) { card.note = ''; return isPremium(); }
    card.note = 'Loading prices…'; render();
    const { prices } = await appleStore().products();
    card.prices = prices;
    card.note = Object.keys(APPLE_IDS).some(k => prices?.[k]) ? '' : 'Prices unavailable. Try again later.';
  } catch (e) {
    card.note = e?.code === 'disabled' ? 'Purchases are disabled on this device.' : 'Couldn’t reach the App Store. Try again.';
  } finally {
    card.busy = false;
    if (open(card)) render();
  }
  return false;
}

export async function premiumAction(action, plan) {
  const card = ask;
  if (!open(card) || card.busy || !appleStore() || !loggedIn()) return;
  const buy = action === 'prem-buy', manage = action === 'prem-manage', refund = action === 'prem-refund';
  if (refund && !canRefundSandbox()) return;
  if (buy && (!salesOpen() || !Object.hasOwn(APPLE_IDS, plan) || !card.prices?.[plan] || card.blockBuy || acct.premiumSuspended || isPremium())) return;
  card.busy = true; card.wasMember = isPremium();
  card.note = manage ? '' : buy || refund ? 'Checking purchase…' : 'Restoring purchases…';
  render();
  try {
    if (manage) { await appleStore().manage(); return; }
    if (refund) {
      const result = await requestSandboxRefund(() => open(card));
      card.note = result === 'submitted' ? 'Sandbox refund requested. Waiting for Apple.' : result === 'cancelled' ? notes.cancelled : 'Sandbox refund unavailable.';
      return;
    }
    const status = buy ? await purchaseApplePremium(plan, () => open(card)) : await restoreApplePremium();
    card.note = notes[status];
    if (status === 'pending' || status === 'active' || status === 'other') card.blockBuy = true;
  } catch {
    card.note = manage ? 'Manage subscriptions in your Apple Account settings.' : refund ? 'No matching sandbox purchase available for refund.' : notes.failed;
  } finally {
    card.busy = false;
    if (open(card)) render();
  }
}

const link = (url, label) => `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${label}</a>`;
function plans(card, dis) {
  if (card.blockBuy) return '';
  const prices = card.prices || {};
  const offer = (plan, label, per = '') => prices[plan] ? `<button class="btn go" data-act="prem-buy" data-plan="${plan}"${dis}>${label} <bdi>${esc(prices[plan])}${per}</bdi></button>` : '';
  const buttons = offer('monthly', 'Monthly', ' / month') + offer('lifetime', 'Lifetime · Pay once');
  if (!buttons) return card.busy ? '' : '<button class="btn" data-act="prem-go">Try again</button>';
  return `<div class="premplans">${buttons}</div>${prices.monthly ? '<p class="premterms">Apple charges you at confirmation. Monthly Premium auto-renews unless you cancel at least 24 hours before renewal in Apple Account subscriptions.</p>' : ''}`;
}
function membership() {
  const p = acct.premium;
  if (p.via === 'early') return 'Premium is included. Thank you for being a founding member!';
  if (p.via === 'admin') return 'Premium is included with your account.';
  return p.until ? 'Monthly Premium · Active through ' + new Date(p.until).toLocaleDateString() : 'Lifetime Premium is active.';
}

// Not a member while nothing is for sale: an account is what brings Premium (the founding members' free grant).
const free = () => loggedIn() ? '<p>Premium isn’t available on this account yet.</p>'
  : foundingOffer() ? '<p>Create an account now and get <b>Premium free</b>.</p><button class="btn go" data-act="found-join">Create account</button>'
  : `<p>${foundersOn ? 'Premium comes free with an account.' : 'Log in to see your Premium.'}</p><button class="btn go" data-act="login">Log in</button>`;
export function renderPremiumAsk(screen) {
  if (!open(ask) || ask.screen !== screen || (ask.why && isPremium())) { ask = null; return ''; }
  const suspended = acct.premiumSuspended, why = !suspended && ask.why, busy = ask.busy, member = isPremium(), dis = busy ? ' disabled' : '';
  // A pending purchase can be approved, or a retry accepted, while this card is still open.
  const note = member && !ask.wasMember && !busy ? notes.active : ask.note;
  const sales = salesOpen(), apple = sales || !!appleMembership();   // (nothing for sale: no price, and Restore only for someone who has bought)
  const title = why ? sales ? PREM_WORDS[why] : why === 'vote' ? PREM_WORDS.freeVote : PREM_WORDS.freeTest : member && acct.premium.via === 'early' ? 'Founding member' : 'Tic Tac Chaos Premium';
  let content = '', extras = '';
  if (why && sales) content = `<button class="btn go" data-act="prem-go" autofocus>${PREM_WORDS.go}</button>`;
  else {
    if (suspended) content = '<p>PRO access is suspended. Contact support in Settings for help. Apple subscriptions continue until canceled.</p>';
    else if (member) content = `<p>${esc(membership())}</p>`;
    else if (!sales) content = free();
    else if (!NATIVE) content = `<p>To buy or restore Premium, open the ${link(storeUrl('web-premium'), 'iPhone app')} and log in to the same game account. Premium works here too.</p>`;
    else if (!loggedIn()) content = '<p>Log in to buy or restore Premium for your game account.</p><button class="btn go" data-act="login">Log in</button>';
    else if (appleStore()) content = plans(ask, dis);
    if (sales && !suspended && NATIVE && !appleStore()) content += '<p>Update the app to buy or restore Premium.</p>';
    if (!apple) extras = '';
    else if (loggedIn() && appleStore()) {
      extras = `<button data-act="prem-restore"${dis}>Restore Purchases</button>`;
      if (appleMembership()?.until) extras += `<button data-act="prem-manage"${dis}>Manage subscription</button>`;
      if (canRefundSandbox()) extras += `<button data-act="prem-refund"${dis}>Request sandbox refund</button>`;
    } else if (!NATIVE && (member || suspended)) extras = link('https://apps.apple.com/account/subscriptions', 'Manage Apple subscriptions');
    if (apple) extras += link('https://www.apple.com/legal/internet-services/itunes/dev/stdeula/', 'Terms of Use') + link(privacyUrl(), 'Privacy Policy');
  }
  return `<div class="flash pause ask premask" role="dialog" aria-modal="true" aria-label="${title}"><div class="card" data-keep-scroll="premium">
    <h2>${title}</h2>${suspended ? '' : `<p>${PREM_WORDS.body}</p><button class="premmore" data-act="perks">See everything you get</button>`}${content}
    ${!why && apple && appleStore() && loggedIn() ? `<p class="premnote" role="status">${esc(note || 'Game account · ' + acct.profile.username)}</p>` : ''}
    ${extras ? `<div class="premlinks">${extras}</div>` : ''}
    <button class="btn" data-act="prem-no">${why ? PREM_WORDS.no : 'Done'}</button></div></div>`;
}
