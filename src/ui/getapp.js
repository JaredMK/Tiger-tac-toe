// "Get the iPhone app" (December 2026, Jared's ask): on the web alone (never in the iOS app, never in the offline demo), a
// small link to the App Store in the main menu's foot and on the results screen. The link carries its own App Store Connect
// campaign (`ct`: web-menu, web-results), so what each brings in is counted apart. Beside it, index.html's
// <meta name="apple-itunes-app"> gives iPhone Safari its own Get/Open banner (taken out of the app's build: scripts/build-app.js).
import { NATIVE, storeUrl } from '../net/platform.js';
import { DEMO } from './demo.js';

export const getAppOn = () => !NATIVE && !DEMO;
const PHONE = '<svg viewBox="0 0 16 24" aria-hidden="true"><rect x="1.5" y="1.5" width="13" height="21" rx="3" fill="#fff" stroke="currentColor" stroke-width="2.5"/><rect x="5.5" y="18" width="5" height="1.8" rx=".9" fill="currentColor"/></svg>';
export function getAppLink(where, k = 0) {
  if (!getAppOn()) return '';
  return `<a class="getapp ${where}" href="${storeUrl('web-' + where).replace(/&/g, '&amp;')}" target="_blank" rel="noopener noreferrer" style="--k:${k}" aria-label="Get the iPhone app on the App Store (opens in a new tab)">${PHONE}<span>Get the iPhone app</span></a>`;
}
