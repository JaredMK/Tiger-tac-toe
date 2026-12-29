// Which mini-games are released (the admin's switches), and whether this player is an admin.
import { SUPER_CHAOS_ENABLED } from '../core/config.js';
import { platformOff } from '../core/client.js';
import { timerSpec, TIMER_DEFAULT } from '../core/timer.js';
import { PICK_MIN, allowedTypes, isReleased, vaultTypes, vaultOn } from '../core/games.js';
import { NO_SAME_PHONE, SC_ONLY } from '../games/index.js';
import { PLATFORM } from './platform.js';
import { acct, isPremium } from './accounts.js';
import { FIREBASE_CONFIG, configured } from './connect.js';
import { state } from '../ui/app.js';
import { KEY, premStar } from '../ui/config.js';
import { render } from '../ui/render.js';

// Release control (engine.js: isReleased): which mini-games are released, as the database last said
// (releases/{type}, read at every start and followed live once online; kept for the next visit). An
// admin-only game exists only for the admin: in their local matches and the friend games they host.
const REL_KEY = KEY + '.releases';
// The server evaluates the schedule. Offline play uses the last published switches.
export let releases = (() => { try { const v = JSON.parse(localStorage.getItem(REL_KEY) || '{}'); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; } })();
export function nowReleases() { return releases; }
export function setReleases(v) {
  const next = v && typeof v === 'object' ? v : {};
  if (JSON.stringify(next) === JSON.stringify(releases)) return;
  releases = next;
  try { localStorage.setItem(REL_KEY, JSON.stringify(releases)); } catch (e) { /* no storage: read again next visit */ }
  if (['menu', 'setup', 'howto', 'join', 'profile', 'profstats', 'news-history'].includes(state.screen) || (state.screen === 'win' && state.practice?.from === 'news')) render();
}
// When each game was released (releaseAt/{type}, ms, the server's: the Game lineup's "New release" tape, core/games.js
// newReleaseOn), read with the switches and followed live once online; kept for the next visit.
const RAT_KEY = KEY + '.releaseAt';
export let releaseAt = (() => { try { const v = JSON.parse(localStorage.getItem(RAT_KEY) || '{}'); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; } })();
export function setReleaseAt(v) {
  const next = v && typeof v === 'object' ? v : {};
  if (JSON.stringify(next) === JSON.stringify(releaseAt)) return;
  releaseAt = next;
  try { localStorage.setItem(RAT_KEY, JSON.stringify(next)); } catch (e) { /* no storage: read again next visit */ }
  if (state.screen === 'menu') render();
}
// Out of lineup (December 2026, Jared): when each game left the lineup (outLineup/{type}, ms; stamped by the server's
// outLineupSync as a game is un-released, the admin's too), read with the switches, followed live, kept for the next visit.
// Anyone sees them on the Game lineup; only a premium member plays them (vaultOpen: Play Computer, a challenge, a code).
const OUT_KEY = KEY + '.outLineup';
export let outLineup = (() => { try { const v = JSON.parse(localStorage.getItem(OUT_KEY) || '{}'); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; } })();
export function setOutLineup(v) {
  const next = v && typeof v === 'object' ? v : {};
  if (JSON.stringify(next) === JSON.stringify(outLineup)) return;
  outLineup = next;
  try { localStorage.setItem(OUT_KEY, JSON.stringify(next)); } catch (e) { /* no storage: read again next visit */ }
  if (['menu', 'setup', 'friend', 'howto'].includes(state.screen)) render();
}
export const vaultNow = () => vaultTypes(nowReleases(), outLineup);   // the out-of-lineup games (core/games.js vaultOn)
export const isVault = t => vaultOn(t, nowReleases(), outLineup);
// A premium member (premium launched) plays them; the admin already sees every game (allowedTypes).
export const vaultOpen = () => premiumVisible() && !isAdmin() && isPremium();
export const vaultPlay = () => premiumVisible() && (isAdmin() || isPremium());   // Playtest an out-of-lineup game (the lineup's card): a member or the admin (December 2026, Jared)
// The admin's Timer (config/timer/spec): Find Match's clock and the default a friend room opens with ('off' never: 30 s
// a turn). Kept live (net/connect.js).
export let timerDefault = TIMER_DEFAULT;                    // the admin's Timer (config/timer/spec): Find Match's, and a friend game's to begin with
export function setTimerDefault(v) { const s = timerSpec(v || TIMER_DEFAULT); timerDefault = s === 'off' ? TIMER_DEFAULT : s; }
export function fetchReleases() {                                     // a plain read of the public node, SDK or no SDK
  if (!configured()) return;
  const hook = window.TTT_FIREBASE, c = (hook && hook.config) || FIREBASE_CONFIG;
  const url = hook && hook.emulator ? `http://${hook.emulator.host}:${hook.emulator.port}/releases.json?ns=${c.projectId}-default-rtdb` : `${c.databaseURL}/releases.json`;
  try { fetch(url, { cache: 'no-store' }).then(r => (r.ok ? r.json() : undefined)).then(v => { if (v !== undefined) setReleases(v || {}); }).catch(() => {}); } catch (e) { /* offline: as last known */ }   // (an empty node, null: nothing released any more)
  try { fetch(url.replace('/releases.json', '/outLineup.json'), { cache: 'no-store' }).then(r => (r.ok ? r.json() : undefined)).then(v => { if (v !== undefined) setOutLineup(v || {}); }).catch(() => {}); } catch (e) { /* offline: as last known */ }
  try { fetch(url.replace('/releases.json', '/releaseAt.json'), { cache: 'no-store' }).then(r => (r.ok ? r.json() : undefined)).then(v => { if (v !== undefined) setReleaseAt(v || {}); }).catch(() => {}); } catch (e) { /* offline: as last known */ }
}
// Staging's access switch (config/staging/mode, the admin's Staging access: 'open' or 'allowlist'), a plain read of the
// public node before anyone logs in (net/accounts.js gate): 'open' only when it says so; unread or anything else: 'allowlist'.
export function fetchStagingMode() {
  if (!configured()) return Promise.resolve('allowlist');
  const hook = window.TTT_FIREBASE, c = (hook && hook.config) || FIREBASE_CONFIG;
  const url = hook && hook.emulator ? `http://${hook.emulator.host}:${hook.emulator.port}/config/staging/mode.json?ns=${c.projectId}-default-rtdb` : `${c.databaseURL}/config/staging/mode.json`;
  try { return fetch(url, { cache: 'no-store' }).then(r => (r.ok ? r.json() : null)).then(v => (v === 'open' ? 'open' : 'allowlist')).catch(() => 'allowlist'); } catch (e) { return Promise.resolve('allowlist'); }
}
const isAdmin = () => !!(acct && acct.admin);
const isPremiumTester = () => !!(acct && acct.premiumTester);   // a staging sandbox account (scripts/seed-premium-sandbox.js): Premium while hidden, nothing else of the admin's
// The games this player may see and play: the released ones (every one for the admin), less any the admin has switched
// off for this platform (releases/platform/{p}/{type} false: core/client.js; the admin still sees them, to test).
export const visibleTypes = () => { const r = nowReleases(), a = allowedTypes(r, isAdmin()).filter(t => isAdmin() || !platformOff(t, r, PLATFORM)); return vaultOpen() ? a.concat(vaultNow().filter(t => !a.includes(t))) : a; };   // (a premium member: the out-of-lineup games too)
// The friend games' picker (December 2026: a challenge, a code, Same phone): the mini-games this player picked, kept on the
// device as the ones they turned OFF (setup.foff), so a game released later, or one they never saw, is on by default. The
// picked set is those of the visible games not turned off (on one phone: never a game with hidden hands). Sent with a
// challenge or a code (the server deals from it, at least PICK_MIN); Random opponent and Daily Random never send it.
export const friendOff = setup => new Set(setup && Array.isArray(setup.foff) ? setup.foff : []);
export const friendTypes = same => visibleTypes().filter(t => !SC_ONLY.includes(t) && !(same && NO_SAME_PHONE.includes(t)));
// An out-of-lineup game is OFF until picked (kept as setup.fon, the ones turned on), so a premium member's friend games stay the lineup by default.
export const friendOn = setup => new Set(setup && Array.isArray(setup.fon) ? setup.fon : []);
export function friendPick(same) { const off = friendOff(state.setup), on = friendOn(state.setup); return friendTypes(same).filter(t => (isVault(t) ? on.has(t) : !off.has(t))); }
// A rematch's mini-games: the finished match's own list, plus every released game added to the lineup since release moments
// were kept (releaseAt) that it lacks, unless this player turned it off (December 2026, Jared: a new game counts as ticked
// for rematches), less every game that has left the lineup (29 December 2026, Jared: a member's or the admin's rematch kept
// dealing Apple Pick), unless this player has it picked among the out-of-lineup games (setup.fon). A list too short to deal
// from, before or after, or none: null, so the friend picker's set is used.
export function rematchPick(games) {
  if (!Array.isArray(games) || games.length < PICK_MIN) return null;
  const on = friendOn(state.setup), kept = games.filter(t => !isVault(t) || on.has(t));
  const list = kept.concat(friendPick().filter(t => releaseAt[t] && isReleased(t, releases) && !kept.includes(t)));
  return list.length >= PICK_MIN ? list : null;
}
export const pickOk = same => friendPick(same).length >= PICK_MIN;
export const testBadge = t => (isVault(t) ? premStar('vlt') : !isReleased(t, releases) ? '<i class="tst">Testing</i>' : platformOff(t, releases, PLATFORM) ? `<i class="tst">Off on ${PLATFORM === 'ios' ? 'iOS' : PLATFORM}</i>` : '');   // (only the admin ever sees one)
// Super Chaos (simultaneous rounds) is off everywhere for now, admins included (core/config.js SUPER_CHAOS_ENABLED):
// every match is Classic and no mode is offered anywhere. Its code stays: with the switch back on, it is always open
// against the computer, and online (a friend room's host; Find Match is the server's) it has its own release switch,
// releases/superchaos, admin only until the admin's dashboard releases it (true). (Each environment has its own
// database, so that switch is set per environment.)
// The leaderboard's launch switch (December 2026, Jared: ship it in the app, launch it once there are players): features/leaderboard
// true shows it to everyone (the main menu's trophy, the screen, Settings' Show me / Hide me); off (no value) only the admin
// sees it, for testing. The server records ratings and the boards either way, so they are full on the day it launches.
const LB_KEY = KEY + '.lbLive';
export let lbLive = (() => { try { return localStorage.getItem(LB_KEY) === 'on'; } catch (e) { return false; } })();
export function setLbLive(on) {
  on = on === true;
  if (on === lbLive) return;
  lbLive = on;
  try { localStorage.setItem(LB_KEY, on ? 'on' : 'off'); } catch (e) { /* this visit only */ }
  if (!on && !isAdmin() && state.screen === 'leaderboard') state.screen = 'menu';
  render();
}
export const lbVisible = () => lbLive || isAdmin();
// Typed chat in online matches (December 2026, Jared's ask), the admin's switch features/textChat: true opens the chat
// panel to everyone (ui/chat.js), off (no value) leaves the reactions as they were, emoji alone.
export let textChat = false;
export function setTextChat(on) { if ((on === true) !== textChat) { textChat = on === true; render(); } }
// Premium's launch switch (December 2026, Jared: built over time, hidden until launched): features/premium true shows
// premium to everyone; off (no value) only the admin sees it, for testing. Who has premium is premium/{uid} (the server's).
const PREM_KEY = KEY + '.premLive';
export let premiumLive = (() => { try { return localStorage.getItem(PREM_KEY) === 'on'; } catch (e) { return false; } })();
export function setPremiumLive(on) {
  on = on === true;
  if (on === premiumLive) return;
  premiumLive = on;
  try { localStorage.setItem(PREM_KEY, on ? 'on' : 'off'); } catch (e) { /* this visit only */ }
  if (!on && !isAdmin() && !isPremiumTester() && state.screen === 'premium') state.screen = 'menu';
  render();
}
// The founding members' free Premium (the admin's Giving / Held, admin/config/premium/early): read by every page, so a guest
// is offered it only while the server would really give it (ui/foundask.js).
const FOUND_KEY = KEY + '.foundersOn';
export let foundersOn = (() => { try { return localStorage.getItem(FOUND_KEY) === 'on'; } catch (e) { return false; } })();
export function setFoundersOn(on) {
  on = on === true;
  if (on === foundersOn) return;
  foundersOn = on;
  try { localStorage.setItem(FOUND_KEY, on ? 'on' : 'off'); } catch (e) { /* this visit only */ }
  render();
}
// When paid Premium opened (config/premiumSale, ms; the admin's Paid Premium switch). None: nothing is for sale, no price or
// Restore is shown, and every new account is a founding member (functions/premium.js). A purchase tester always sees the prices.
const SALE_KEY = KEY + '.premSale';
export let premiumSaleAt = (() => { try { return Number(localStorage.getItem(SALE_KEY)) || 0; } catch (e) { return 0; } })();
export function setPremiumSale(v) {
  v = v > 0 ? Number(v) : 0;
  if (v === premiumSaleAt) return;
  premiumSaleAt = v;
  try { localStorage.setItem(SALE_KEY, String(v)); } catch (e) { /* this visit only */ }
  render();
}
export const salesOpen = () => !!premiumSaleAt || isPremiumTester();
export const premiumVisible = () => premiumLive || isAdmin() || isPremiumTester();
export const chaosReleased = () => SUPER_CHAOS_ENABLED && releases.superchaos === true;
export const chaosVisible = () => SUPER_CHAOS_ENABLED && (isAdmin() || chaosReleased());
// The game mode, Super Chaos or Classic: one choice for Play Local and the host's room, kept on this device. Super
// Chaos by default; in Play Local always offered (scPicked), in a host's room only where it is open (scMode).
const MODE_KEY = KEY + '.mode';
let modePick = (() => { try { return localStorage.getItem(MODE_KEY); } catch (e) { return null; } })();
export const scPicked = () => SUPER_CHAOS_ENABLED && modePick !== 'classic';
export const scMode = () => chaosVisible() && scPicked();
export function setMode(m) { modePick = m === 'classic' ? 'classic' : 'chaos'; try { localStorage.setItem(MODE_KEY, modePick); } catch (e) { /* this visit only */ } }
export const chaosBadge = () => (chaosReleased() ? '' : '<i class="tst">Testing</i>');
