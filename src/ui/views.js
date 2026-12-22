// Only the page and the offline demo install a view importer. Server, worker and unit tests use
// the same synchronous game registry without ever starting a download.
import { GAMES } from '../games/index.js';

let importer, report, redraw;
export let prepareDeal = null;
const loading = new Map(), failures = new Map();
function reportFailure(type) {
  const err = failures.get(type);
  if (err) { failures.set(type, null); report(type, err); }
}
export function initViews(load, onError, onPreview, beforeDeal) {
  prepareDeal = beforeDeal;
  importer = load;
  report = onError;
  redraw = onPreview;
}

// Return null on the hot path: no promise or delayed turn on a redraw, a second tap or a replay.
// A preview may be slow or missing without holding up any other card or reloading a live game.
export function loadViews(types, preview = false) {
  if (!importer) return null;
  const pending = [];
  for (const t of new Set(types)) {
    if (!GAMES[t] || GAMES[t].view) continue;
    if (failures.has(t)) { if (!preview) reportFailure(t); continue; }
    if (!loading.has(t)) {
      const job = importer(t).then(v => { GAMES[t].view = v; }, e => { failures.set(t, e); })
        .finally(() => loading.delete(t));
      loading.set(t, job);
    }
    pending.push(loading.get(t));
  }
  if (!pending.length) return null;
  return Promise.all(pending).then(() => {
    if (!preview) types.forEach(reportFailure);
  });
}

export const squareTypes = squares => (squares || []).map(s => s?.mini?.type);

const previews = new Set(), arrived = new Set();
let frame = null;
// The previews that came in since the last frame go to the page together, once a frame (redraw(types)): an open
// Game lineup patches those cards in place (ui/lineup.js patchLineupArt) instead of drawing its 120 cards again.
export function requestPreview(type) {
  if (!redraw || previews.has(type)) return;
  const wait = loadViews([type], true);
  if (!wait) return;
  previews.add(type);
  wait.then(() => {
    previews.delete(type);
    if (!GAMES[type].view) return;
    arrived.add(type);
    if (frame == null) frame = requestAnimationFrame(() => { frame = null; const ts = [...arrived]; arrived.clear(); redraw(ts); });
  });
}

// The web and iOS bundles keep game-only styles in their original places in the cascade. Unbundled
// development, admin and the single-file demo already include them in full.
let gameStyles;
function sheet(link, href) {
  return new Promise((resolve, reject) => {
    link.onload = resolve;
    link.onerror = reject;
    link.href = href;
  });
}
export function loadGameStyles() {
  if (gameStyles) return gameStyles;
  const slots = [...document.querySelectorAll('link[data-game-style]')];
  gameStyles = Promise.all(slots.map(link => sheet(link, link.dataset.gameStyle))).catch(async () => {
    // After a deploy or an interrupted transfer fall back to the unbundled sheet,
    // still before comic.css. A later view can retry if even this copy was offline.
    const full = document.createElement('link');
    full.rel = 'stylesheet';
    slots.at(-1).after(full);
    try { await sheet(full, 'src/ui/styles.css'); }
    catch (e) { full.remove(); gameStyles = null; }
  });
  return gameStyles;
}
