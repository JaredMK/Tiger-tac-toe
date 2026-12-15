// What's new (December 2026, Jared's ask): a message the admin writes on the admin page's Settings (What's new card) and
// publishes, shown once on every device as a card over the main menu, the next time the game opens or the player comes back
// to the menu. config/news = { id, title, body, at } (public read; written by the server's newsPublish alone, plain text).
// Read with the other settings at start and on coming back to the page (main.js loadConfigs: fetchAttConfig, the last read
// kept on the device and used at once), and again whenever the main menu is shown (at most every NEWS_EVERY_MS). Seen is
// this device's own (KEY + '.newsSeen', the message's id). Never on a first visit (the message is marked seen there: a new
// player gets no old news), in the browser checks (the onboarding's quiet), in the offline demo, or once NEWS_MAX_AGE_MS old.
import { fetchAttConfig } from './attention.js';
import { esc, state } from './app.js';
import { KEY } from './config.js';
import { DEMO } from './demo.js';
import { firstVisit, obState } from './onboard.js';

export const NEWS_EVERY_MS = 60000;                 // the menu reads it again at most once a minute
export const NEWS_MAX_AGE_MS = 30 * 86400000;       // a message older than 30 days is never shown
const SEEN_KEY = KEY + '.newsSeen';
let news = null, readAt = Date.now();                // (read with the other settings as the page starts: main.js loadConfigs)
let render = () => {};                               // (ui/render.js hands its render over: no import of it here, kept light at load)
export const newsRedraw = f => { render = f; };

// A message as stored, or null: its id a number, a title and a body of plain text.
export function newsOf(v) {
  if (!v || typeof v !== 'object' || !(Number(v.id) > 0)) return null;
  const title = typeof v.title === 'string' ? v.title.trim() : '', body = typeof v.body === 'string' ? v.body.trim() : '';
  if (!title || !body) return null;
  return { id: Number(v.id), title: title.slice(0, 60), body: body.slice(0, 600), at: Number(v.at) || Number(v.id) };
}
export function setNews(v) {
  const id = n => (n ? n.id : 0);
  const was = id(newsPending());
  news = newsOf(v);
  if (id(newsPending()) !== was && state.screen === 'menu') render();
}
const seenId = () => { try { return Number(localStorage.getItem(SEEN_KEY)) || 0; } catch (e) { return 0; } };
const markSeen = id => { try { localStorage.setItem(SEEN_KEY, String(id)); } catch (e) { /* no storage: shown once this visit */ } seenNow = id; };
let seenNow = 0;                                     // (this visit's memory, for a device with no storage)

// The message to show now, or null.
export function newsPending(now) {
  if (!news || DEMO || obState.quiet) return null;
  if (news.id === seenId() || news.id === seenNow) return null;
  if ((now || Date.now()) - news.at > NEWS_MAX_AGE_MS) return null;
  if (firstVisit()) { markSeen(news.id); return null; }   // (a first visit: no old news for a new player)
  return news;
}
// The main menu is shown: read the message again now and then (a message published while the game is open).
export function newsMenuShown() {
  if (Date.now() - readAt < NEWS_EVERY_MS) return;
  readAt = Date.now();
  setTimeout(() => fetchAttConfig('news', setNews, true), 0);
}
export function newsDone() { if (news) markSeen(news.id); render(); }

// The card over the main menu (ui/render.js, the menu alone; never over the lineup, a question or the busy overlay).
export function renderNews(screen, covered) {
  const n = screen === 'menu' && !covered ? newsPending() : null;
  if (!n) return '';
  return `<div class="flash pause ask newsask" role="dialog" aria-modal="true" aria-label="What's new"><div class="card"><span class="cap newscap">What's new</span><h2>${esc(n.title)}</h2>
    <p class="newsbody">${esc(n.body)}</p>
    <div class="row"><button class="btn go" data-act="news-ok" autofocus>Got it</button></div></div></div>`;
}
// (the tests)
export function _newsReset() { news = null; readAt = Date.now(); seenNow = 0; try { localStorage.removeItem(SEEN_KEY); } catch (e) { /* none */ } }
