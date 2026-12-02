// The busy overlay (December 2026): signing in (Google, Apple, email), setting up the account (a new email account, the
// username) and deleting the account can take several seconds, and the screen looked frozen. From the tap until the flow
// succeeds or fails a blocking overlay covers the page with a spinner and a short line ("Signing in…"); nothing under it
// takes a tap (it covers #app, and ui/input.js ignores every action while it is up). It ends:
//   on success, when the page leaves the screen it was raised on (the login screen for the menu or the username, Settings
//     for the menu after a deletion), or the staging gate changes;
//   on a failure or a cancel, by the flow itself (busyOff), which then shows the error it always showed;
//   at the latest after BUSY_MAX_MS, so a lost callback can never leave the page covered for good.
export const BUSY_MAX_MS = 45000;
let busy = null;                                  // { text, at: the screen's key when raised, t }
let screenKey = () => '', redraw = () => {}, timer = null;
export function busyKey(fn, draw) { screenKey = fn; if (draw) redraw = draw; }
export function busyOn(text) {
  busy = { text, at: screenKey(), t: Date.now() };
  clearTimeout(timer); timer = setTimeout(() => { if (busy) { busy = null; redraw(); } }, BUSY_MAX_MS);
}
export function busyOff() { busy = null; clearTimeout(timer); }
export function busyText(text) { if (busy) busy.text = text; }
export const busyNow = () => !!(busy && Date.now() - busy.t < BUSY_MAX_MS);
// The overlay's markup for this render (empty when nothing is under way); a screen change ends it.
export function renderBusy() {
  if (busy && (screenKey() !== busy.at || Date.now() - busy.t >= BUSY_MAX_MS)) busy = null;
  if (!busy) return '';
  return `<div class="busyov" role="alertdialog" aria-modal="true" aria-busy="true" aria-live="assertive" aria-label="${busy.text}"><div class="busycard"><span class="busyspin" aria-hidden="true"></span><b>${busy.text}</b></div></div>`;
}
