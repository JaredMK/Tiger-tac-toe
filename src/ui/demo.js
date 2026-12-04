// The offline demo (scripts/build-demo.js, src/demo/main.js): a single page with nine fixed mini-games, played against the
// computer, no network of any kind. The demo's page sets window.TTC_DEMO before anything loads; everywhere else DEMO is
// false and nothing here shows. The few places that differ from the game call this module; what is merely hidden in the
// demo (the friend, Find Match, login and support parts) is hidden by src/demo/demo.css under `html.demo`.
export const DEMO = typeof window !== 'undefined' && window.TTC_DEMO === true;
// The App Store page the demo sends people to (the same link as the share card's: ui/sharecard.js APP_STORE_URL).
import { APP_STORE_URL as STORE_URL } from '../net/platform.js';
export { STORE_URL };
// "Get the full game on iPhone": a link, not a button, so it opens in a new tab even from inside an iframe (a sandboxed
// frame with allow-popups; the page has no click handler for it: it has no data-act). `cls`: the panel's colour and size.
export function storeLink(cls = 'y', k = 0) {
  return `<a class="pn ${cls} demostore" href="${STORE_URL.replace(/&/g, '&amp;')}" target="_blank" rel="noopener noreferrer" style="--k:${k}"><i class="ptag" aria-hidden="true">app store</i><b>Get the full game on iPhone</b></a>`;
}
