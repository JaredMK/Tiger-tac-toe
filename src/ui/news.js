// What's new: an admin post or a weekly rotation announcement, shown once on every device as a card over the main menu,
// the next time the game opens or the player comes back to the menu. config/news = { id, title, body, at, rotation?, visual? }
// (public read, written by the server). A rotation holds incoming and outgoing IDs and an admin post can include a visual.
// Read with the other settings at start and on coming back to the page (main.js loadConfigs: loadSettings, the last read
// kept on the device and used at once), and again whenever the main menu is shown (at most every NEWS_EVERY_MS). Seen is
// this device's own (KEY + '.newsSeen', the message's id). Never on a first visit (the message is marked seen there: a new
// player gets no old news), in the browser checks (the onboarding's quiet), in the offline demo, or once NEWS_MAX_AGE_MS old.
// Settings and the popup open the last 30 days of public newsArchive, fetched afresh so removed posts stay out of the list.
import { acct } from '../net/accounts.js';
import { configured, restGet } from '../net/connect.js';
import { loadSettings } from '../net/settings.js';
import { clientInfo } from '../net/platform.js';
import { clientHas } from '../core/client.js';
import { dur } from '../core/timer.js';
import { INFO } from '../games/index.js';
import { app, commit, esc, state } from './app.js';
import { CHEV } from './art.js';
import { softName } from './board.js';
import { KEY } from './config.js';
import { DEMO } from './demo.js';
import { cardPlaytest, lineupCanPlay, LU_FLIP_MS, newsCard, preview, turnCards } from './lineup.js';
import { renderNewsVisual } from './news-visual.js';
import { firstVisit, obState } from './onboard.js';

export const NEWS_EVERY_MS = 60000;                 // the menu reads it again at most once a minute
export const NEWS_MAX_AGE_MS = 30 * 86400000;       // a message older than 30 days is never shown
const SEEN_KEY = KEY + '.newsSeen';
const ROTATION_LABELS = { incoming: 'Joining the lineup', outgoing: 'Leaving the lineup' };
let news = null, readAt = Date.now();                // (read with the other settings as the page starts: main.js loadConfigs)
let archive = null, archiveError = false, archiveRead = 0, historyFrom = 'settings';
let flipped = null;
let render = () => {};                               // (ui/render.js hands its render over: no import of it here, kept light at load)
export const newsRedraw = f => { render = f; };

const knownGame = type => typeof type === 'string' && Object.hasOwn(INFO, type) && clientHas(clientInfo(), type);

// The text remains usable on clients that don't know one or both of the rotation games.
function rotationOf(value) {
  if (!value || typeof value !== 'object') return null;
  const rotation = {};
  for (const key of Object.keys(ROTATION_LABELS)) {
    const type = value[key];
    if (knownGame(type)) rotation[key] = type;
  }
  return Object.keys(rotation).length ? rotation : null;
}

function visualOf(value) {
  if (value?.kind === 'game' && knownGame(value.game)) return { kind: 'game', game: value.game };
  if (value?.kind === 'premium-gift') return { kind: 'premium-gift' };
  return null;
}

// A message as stored, or null: an ID, plain-text title and body, and optional cards.
export function newsOf(v) {
  if (!v || typeof v !== 'object') return null;
  const id = Number(v.id), at = Number(v.at) || id;
  if (!Number.isSafeInteger(id) || id <= 0 || !Number.isFinite(new Date(at).getTime()) || at <= 0) return null;
  const title = typeof v.title === 'string' ? v.title.trim() : '', body = typeof v.body === 'string' ? v.body.trim() : '';
  if (!title || !body) return null;
  const rotation = rotationOf(v.rotation), visual = visualOf(v.visual);
  return { id, title: title.slice(0, 60), body: body.slice(0, 600), at, ...(rotation && { rotation }), ...(visual && { visual }) };
}
export function setNews(v) {
  const was = newsPending();
  news = newsOf(v);
  const next = newsPending();
  if (state.screen === 'menu' && JSON.stringify(next) !== JSON.stringify(was)) render();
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
  setTimeout(() => loadSettings([['news', setNews, true]]), 0);
}
export function newsDone() { if (news) markSeen(news.id); flipped = null; render(); }

export function openNewsHistory(from) {
  if (DEMO) return;
  if (from === 'menu' && news) markSeen(news.id);
  flipped = null;
  historyFrom = from;
  state.screen = 'news-history';
  const loading = refreshNewsHistory();
  commit();
  return loading;
}

export async function refreshNewsHistory() {
  if (DEMO || state.screen !== 'news-history') return;
  const read = ++archiveRead;
  archive = null;
  archiveError = false;
  try {
    if (!configured()) throw new Error('News unavailable');
    const raw = await restGet('newsArchive', 4000, {
      orderBy: JSON.stringify('at'), startAt: Date.now() - NEWS_MAX_AGE_MS,
    });
    // During rollout, the latest popup can predate the archive. Use a fresh read only after a successful empty archive.
    const entries = raw === null ? [await restGet('config/news', 4000)] : Object.values(raw);
    if (read === archiveRead) archive = entries.map(newsOf).filter(Boolean).sort((a, b) => b.at - a.at || b.id - a.id);
  } catch (e) {
    if (read === archiveRead) archiveError = true;
  }
  if (read === archiveRead && state.screen === 'news-history') render();
}

const cardKey = (n, kind, type) => `${n.id}:${kind}:${type}`;
const flipSpeed = () => `--lufm:${Math.round(dur(LU_FLIP_MS, 'ui'))}ms`;
export function flipNewsCard(button) {
  const root = button.closest('.newsask, .news-scr');
  if (!root) return;
  const key = button.dataset.lu;
  flipped = flipped === key ? null : key;
  turnCards(root, flipped);
}

const newsScroller = screen => app.querySelector?.(screen === 'menu' ? '.newsask .card' : '.news-scr .newslist');
function postHasCard(n, key, type) {
  if (n.visual?.kind === 'game' && n.visual.game === type && key === cardKey(n, 'game', type)) return true;
  return Object.entries(n.rotation || {}).some(([kind, game]) => game === type && key === cardKey(n, kind, type));
}
export function newsPracticeOrigin(type, key) {
  if (flipped !== key || !lineupCanPlay(type)) return null;
  const { screen } = state;
  const posts = screen === 'menu' ? [newsPending()].filter(Boolean) : screen === 'news-history' ? archive || [] : [];
  if (!posts.some(n => Date.now() - n.at <= NEWS_MAX_AGE_MS && postHasCard(n, key, type))) return null;
  return { screen, key, scroll: newsScroller(screen)?.scrollTop || 0 };
}
export function returnToNews({ screen, key, scroll }) {
  flipped = key;
  state.screen = screen;
  commit();
  const scroller = newsScroller(screen);
  if (scroller) {
    scroller.scrollTop = scroll;
    scroller.querySelector('.luflip.on')?.focus({ preventScroll: true });
  }
}

function renderGameCard(n, kind, type) {
  const key = cardKey(n, kind, type), name = esc(INFO[type].name);
  const front = `<span class="lufin"><span class="news-game-art">${preview(type)}</span><b class="news-game-name">${softName(name)}</b><span class="news-game-hint">Flip for details</span></span>`;
  return `${newsCard(key, type, front, flipped === key)}${cardPlaytest(type, 'news-try', key)}`;
}

function renderRotation(n) {
  if (!n.rotation) return '';
  const cards = Object.entries(n.rotation).map(([kind, type]) => `<li class="news-game">
    <span class="news-game-status">${ROTATION_LABELS[kind]}</span><div class="news-playcard">${renderGameCard(n, kind, type)}</div></li>`);
  return `<ul class="news-rotation">${cards.join('')}</ul>`;
}

function renderStory(n) {
  const visual = n.visual?.kind === 'game' ? `<div class="news-visual news-visual-game news-playcard">${renderGameCard(n, 'game', n.visual.game)}</div>`
    : renderNewsVisual(n.visual, { early: !!acct.user && acct.premium?.via === 'early' });
  return `<h2>${esc(n.title)}</h2>${visual}<p class="newsbody">${esc(n.body)}</p>${renderRotation(n)}`;
}

export function renderNewsHistory(now = Date.now()) {
  const back = historyFrom === 'menu' ? 'Menu' : 'Settings';
  const entries = archive?.filter(n => now - n.at <= NEWS_MAX_AGE_MS);
  const dates = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });
  return `<main class="scr setup news-scr cc calm" style="${flipSpeed()}">
    <div class="bar"><button class="back" data-act="${historyFrom}" aria-label="Back to ${back}">${CHEV}${back}</button>
      <div class="ttl"><b>What's new</b></div></div>
    <div class="setup-box newslist" data-keep-scroll="news-history">${archiveError
      ? '<p role="status">Couldn’t load recent updates.</p><button class="btn" data-act="news-retry">Try again</button>'
      : !entries ? '<p role="status">Loading recent updates…</p>'
      : !entries.length ? '<p role="status">No updates in the last 30 days.</p>'
      : entries.map(n => `<article class="newsitem"><time datetime="${new Date(n.at).toISOString()}">${esc(dates.format(n.at))}</time>
        ${renderStory(n)}</article>`).join('')}
    </div></main>`;
}

// The card over the main menu (ui/render.js, the menu alone; never over the lineup, a question or the busy overlay).
export function renderNews(screen, covered) {
  const n = screen === 'menu' && !covered ? newsPending() : null;
  if (!n) return '';
  return `<div class="flash pause ask newsask" role="dialog" aria-modal="true" aria-label="What's new" style="${flipSpeed()}"><div class="card" data-keep-scroll="news-popup">${renderStory(n)}
    <div class="row"><button class="btn go" data-act="news-ok" autofocus>Got it</button>
    <button class="btn" data-act="news-recent">See recent updates</button></div></div></div>`;
}
// (the tests)
export function _newsReset() {
  news = null; readAt = Date.now(); seenNow = 0; flipped = null;
  archive = null; archiveRead++; archiveError = false; historyFrom = 'settings';
  try { localStorage.removeItem(SEEN_KEY); } catch (e) { /* none */ }
}
