// "Please update": this client is older than the admin's minimum for its platform (config/clients: core/client.js
// needsUpdate), or the server said so when asked for a match. Nothing of the game shows until the player updates:
// the app takes a live update where there is one, else opens the App Store (net/liveupdate.js updateNow); the web page loads the latest.
// "Update to play people": older than the minimum for playing other people alone (config/online). The computer, Same
// phone, Practice and the games already under way stay open; starting one against a person shows this card instead.
import { needsUpdate } from '../core/client.js';
import { clientInfo, NATIVE } from '../net/platform.js';
import { toon } from './art.js';

let mins = null, told = false, onlineMins = null;
export function setClientMins(v) { mins = v && typeof v === 'object' ? v : null; }
export function mustUpdate() { told = true; }                 // the server refused a match: { update: true }
export const updateNeeded = () => told || needsUpdate(clientInfo(), mins);
export function renderUpdate() {
  return `<main class="scr setup acct-scr update-scr">
    <div class="bar"><div class="ttl"><b>Please update</b><small>A newer version of Tic Tac Chaos is out</small></div></div>
    <div class="setup-box"><div class="searching" role="status"><div class="spinner still" aria-hidden="true">${toon('X')}${toon('O')}</div>
      <h2>Update to keep playing</h2><p class="hint">This version can no longer play online with everyone else.</p></div>
      <button class="primary" data-act="update-app">${NATIVE ? 'Update now' : 'Load the latest version'}</button></div></main>`;
}

export function setOnlineMins(v) { onlineMins = v && typeof v === 'object' ? v : null; }
export const onlineBlocked = () => needsUpdate(clientInfo(), onlineMins);
export let onlineAsk = null;                                  // the card on show: { at }
export function openOnlineAsk() { if (!onlineAsk) onlineAsk = { at: Date.now() }; }   // (asked here, or the server refused: { update: true, online: true })
export function closeOnlineAsk() { onlineAsk = null; }
// playing: an online match is on screen, so the computer is not offered (it would walk out of that match).
export function renderOnlineAsk(playing) {
  if (!onlineAsk) return '';
  return `<div class="flash pause ask newask" role="dialog" aria-modal="true" aria-label="Update to play people"><div class="card"><button class="askx" data-act="online-close" aria-label="Close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6 18 18M18 6 6 18"/></svg></button><h2>Update to play people</h2>
    <p>This version is too old to start games against other people. You can still play the computer.</p>
    <div class="row"><button class="btn go" data-act="online-update" autofocus>Update now</button>${playing ? '' : '<button class="btn" data-act="online-cpu">Play the computer</button>'}</div></div></div>`;
}
