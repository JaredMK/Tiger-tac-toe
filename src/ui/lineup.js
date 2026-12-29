// The Game lineup (December 2026): a reason to come back. On the main menu's top row, left (so Play never moves), a small
// skewed panel: a fan of three game previews and GAME LINEUP in Bangers, a NEW burst on its corner while a game is new to
// either list since this device last opened it (kept on the device, KEY + '.lineup': the lists as last seen; never opened:
// NEW). On every full menu; never on a first visit (its menu has no top row: ui/screens/menu.js menuTop).
// A tap opens the lineup over the menu, full screen and loud (the menu's own red and yellow page, its turning rays and
// halftone): "Coming soon" first, as regular-sized cards (the game's art, its name, a tilted release sticker from the date,
// core/games.js soonSticker, as this phone's own day has it), popping in one after another; then "In rotation now", a grid
// of cards (each game's art and name). The art is each game's own board miniature (its view's `miniature`, the very
// drawing a square of the board shows), dealt fresh and drawn at the card's real size, so it is as sharp as the board's
// (the miniatures size from their container: cq units), never a picture scaled up; a game with no miniature yet (its view
// not loaded, or a drawing that fails) is a mystery card: a dark silhouette, a big "?", its name and its sticker.
// Released here: core/games.js releasedOn (the release switches, the platform's own); coming soon: soonOn (the admin's
// flag and date, releases/soon/{type}, never on a platform the game is released on). The cards are information: flat,
// outlined, never shadowed or skewed; the stickers flat and tilted.
// Every card flips (November 2026): a tap (or Enter / Space: each card is a button) turns it over in 3-D to its back (the
// game's name, a line on what it is and how you win, a luck-to-skill meter of five pips with its place filled, and on a
// Coming soon card its sticker again); a tap again, or on another card, turns it back: one
// card over at a time. The flip is the interface's own moment (dur(LU_FLIP_MS, 'ui'): Speed halves it), a card's height
// never changes (both faces in one grid cell; the back's words shrink to the front's height, fitLineupBacks), and with
// reduced motion the faces crossfade instead. The back's words: each game's meta.js (lineupBlurb, luckSkill),
// overridden by the admin's Lineup card (config/lineup/{type}, read at the start: setLineupCfg; core/games.js lineupInfo).
import { clientHas } from '../core/client.js';
import { NEW_WORDS, leavingDate, leavingSticker, lineup, lineupInfo, newReleaseOn, releasedOn, soonDate, soonOn, soonSticker } from '../core/games.js';
import { dur } from '../core/timer.js';
import { SND } from '../audio/sound.js';
import { applyMove, newMini, randomLegalMove } from '../core/minis.js';
import { makeRng } from '../core/random.js';
import { requestPreview } from './views.js';
import { INFO, SC_ONLY, TYPES, viewOf } from '../games/index.js';
import { PLATFORM, clientInfo, haptic } from '../net/platform.js';
import { isVault, nowReleases, outLineup, premiumVisible, releaseAt, releases, vaultPlay } from '../net/releases.js';
import { esc } from './app.js';
import { softName } from './board.js';
import { rays } from './comic.js';
import { KEY, premStar } from './config.js';
import { fxAttr } from './fx.js';
import { RATE_WORDS, closeRating, openRatings, rateRow } from './rate.js';

const LU_KEY = KEY + '.lineup';
const lu = (() => { try { const v = JSON.parse(localStorage.getItem(LU_KEY) || 'null'); if (v && typeof v === 'object' && v.seen && typeof v.seen === 'object') return { seen: v.seen, nw: v.nw && typeof v.nw === 'object' ? v.nw : {} }; } catch (e) { /* none kept */ } return { seen: null, nw: {} }; })();   // (nw: the new releases seen in the lineup, by type: their release moment)
const save = () => { try { localStorage.setItem(LU_KEY, JSON.stringify(lu)); } catch (e) { /* no storage: NEW again next visit */ } };
export const luState = lu;

// The lists for this platform and client (an older app leaves out the games it does not have).
const todayStr = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };   // (this phone's own day)
export const lineupNow = () => lineup(nowReleases(), PLATFORM, t => clientHas(clientInfo(), t), todayStr(), premiumVisible() ? outLineup : null);   // (out of lineup: shown once premium is)
export const lineupCanPlay = t => TYPES.includes(t) && !SC_ONLY.includes(t) && (releasedOn(t, releases, PLATFORM) || soonOn(t, releases, PLATFORM) || (isVault(t) && vaultPlay())) && clientHas(clientInfo(), t);   // (out of lineup: a premium member's or the admin's)
const keysOf = L => L.now.map(t => 'r:' + t).concat(L.soon.map(t => 's:' + t), (L.leaving || []).map(t => 'l:' + t), (L.out || []).map(t => 'o:' + t));   // (a game newly flagged Leaving soon is NEW too)
// Shown on the menu: once this device has finished a match.
export const lineupShown = () => true;   // (December 2026, Jared: it waited for a match finished on this device, so a player logged in on a new phone or browser had none: now on every full menu; a first visit's menu has no top row, ui/screens/menu.js)
// NEW: never opened, or a game in a list it was not in when the lineup was last opened.
export function lineupNew(L = lineupNow()) {
  if (!lu.seen) return true;
  return keysOf(L).some(k => !lu.seen[k]) || L.now.some(t => newReleaseOn(t, releases, PLATFORM, releaseAt, Date.now(), false) && !newSeen(t));
}
// New release (core/games.js newReleaseOn): the tape shows for a week after the release and after that until the lineup
// has been opened with it on (newSeen: kept by the game's release moment, so a game released again is new again). The
// lineup's tapes are worked out as it opens and kept while it is open (freshNow), so the tape this visit marks seen still shows.
const newSeen = t => !!lu.nw[t] && lu.nw[t] === releaseAt[t];
const isFresh = t => newReleaseOn(t, releases, PLATFORM, releaseAt, Date.now(), newSeen(t));
let freshNow = new Set();
export const freshCards = () => freshNow;
export function markSeen(L = lineupNow()) {
  lu.seen = Object.fromEntries(keysOf(L).map(k => [k, 1]));
  for (const t of L.now) if (isFresh(t)) freshNow.add(t);
  lu.nw = Object.fromEntries(Object.keys(lu.nw).filter(t => lu.nw[t] === releaseAt[t]).map(t => [t, lu.nw[t]]));   // (games no longer new dropped)
  for (const t of freshNow) if (releaseAt[t]) lu.nw[t] = releaseAt[t];
  save();
}
// The switches or the release moments can arrive with the lineup already open (the app just started, last visit's lists on
// the page): a game that joins it then gets its tape too, and counts as seen (December 2026, Jared: Paint Mix, just
// released, had none beside Gem Swap's until the lineup was opened again).
function catchUp(L) {
  if (keysOf(L).some(k => !lu.seen || !lu.seen[k]) || L.now.some(t => !freshNow.has(t) && isFresh(t))) markSeen(L);
}

// ----- the art: a game's own board miniature, dealt fresh (a move or two in, so it looks played), once a visit -----
const artMemo = new Map();
export function gameArt(t) {
  if (artMemo.has(t)) return artMemo.get(t);
  const view = viewOf(t);
  if (!view.miniature) { requestPreview(t); return ''; }            // (not loaded yet: a mystery card until it is, not remembered)
  let html = '';
  try {
    const rng = makeRng('lineup-' + t), mini = newMini(t, rng, { shared: true });
    if (typeof view.preview === 'function') view.preview(mini, rng);   // (a view's own example move where a random one would read oddly: Five Letters' CHAOS)
    else for (const p of ['X', 'O']) {                                  // a move each where a random one plays cleanly and leaves the game open
      try {
        const copy = JSON.parse(JSON.stringify(mini)), m = randomLegalMove(copy, p, rng);
        if (m == null) break;
        const r = applyMove(copy, p, m, rng);
        if (!r || !r.ok || r.outcome !== 'continue') break;
        Object.keys(mini).forEach(k => delete mini[k]); Object.assign(mini, copy);
      } catch (e) { break; }
    }
    html = view.miniature(mini, false) || '';
  } catch (e) { html = ''; }
  artMemo.set(t, html);
  return html;
}
// A preview: the board square's own frame (its classes) at a board square's size, ART_PX, so the drawing is exactly the
// board's (its sizes from that square: cq units, and the px floors the board's text keeps), then scaled to its box
// (fitLineupArt, after each render and on a resize): a scaled drawing, never a picture, so it stays sharp at any size.
export const ART_PX = 128;
export const preview = t => { const a = gameArt(t); return a ? `<div class="sq luart" aria-hidden="true"><div class="thumb">${a}</div></div>` : `<div class="lumys" aria-hidden="true"><b>?</b></div>`; };
// Every box measured first, then every scale written (December 2026: a read after each write made the browser lay the
// whole lineup out again per card, 120 layouts a render).
export function fitLineupArt(root, only) {
  if (!root || !root.querySelectorAll) return;
  const els = only || [...root.querySelectorAll('.lupage .sq.luart, .lucard .sq.luart, .news-game-art .sq.luart, .news-visual-art .sq.luart')];
  const lists = new Map();                                          // (a lineup list's cards are all one width: its first measured stands for all, so a card out of view is never laid out for it)
  const ws = els.map(e => {
    const ul = e.closest('.lupage ul');
    if (ul && lists.has(ul)) return lists.get(ul);
    const w = e.parentElement ? e.parentElement.clientWidth : 0;
    if (ul && w > 0) lists.set(ul, w);
    return w;
  });
  els.forEach((e, k) => {
    const s = String(Math.round((ws[k] / ART_PX) * 1000) / 1000);
    if (ws[k] > 0 && e.style.scale !== s) e.style.scale = s;
    if (e.parentElement?.matches('.news-game-art, .news-visual-art')) fitWatch();
  });
  if (!only) fitLineupBacks(root);
}
// A game's view came in while the lineup is open (ui/views.js requestPreview): its cards' mystery art is swapped for the
// drawing in place, nothing else redrawn (a whole redraw of the lineup's 120 cards for each view that arrived made it
// stutter as it opened). False where a card cannot be patched (the caller draws the page again).
export function patchLineupArt(root, types) {
  const page = root && root.querySelector ? root.querySelector('.lupage') : null;
  if (!page) return false;
  const added = [];
  for (const t of types) {
    if (!gameArt(t)) continue;
    for (const b of page.querySelectorAll('.luflip[data-lu]')) {
      const key = b.dataset.lu;
      if (key.slice(key.indexOf(':') + 1) !== t) continue;
      const m = b.querySelector('.lumys');
      if (!m) continue;
      m.insertAdjacentHTML('afterend', preview(t));
      const art = m.nextElementSibling;
      m.remove();
      b.closest('.mys')?.classList.remove('mys');
      if (art && art.matches('.sq.luart')) added.push(art);
    }
  }
  if (added.length) fitLineupArt(page, added);
  return true;
}
let fitOn = false;
function fitWatch() {
  if (fitOn || typeof window === 'undefined' || !window.addEventListener) return;
  fitOn = true;
  const again = () => { try { fitLineupArt(document.getElementById('app')); } catch (e) { /* (none) */ } };
  window.addEventListener('resize', again);
  try { if (document.fonts && document.fonts.ready) document.fonts.ready.then(again); } catch (e) { /* (no font API) */ }   // (the words measured in their own font)
}
const sticker = t => `<i class="lustk">${esc(soonSticker(soonDate(t, releases)))}</i>`;
// Leaving soon (core/games.js leavingOn): a skewed tape across the top corner of the card's art, on the front (never over
// the name) and as a sticker on the back, its words from the date as this phone's own day has it (leavingSticker).
const leaveWords = t => leavingSticker(leavingDate(t, releases, PLATFORM));
const leaveTape = t => `<i class="luleave" aria-hidden="true"><span>${esc(leaveWords(t))}</span></i>`;
// New release: the same tape in green with its own words, front and back (never with Leaving soon's: that one wins).
const newTape = () => `<i class="luleave lunewr" aria-hidden="true"><span>${esc(NEW_WORDS)}</span></i>`;

// ----- the cards' backs: the admin's overrides (config/lineup), kept for the next visit by loadSettings -----
let luCfg = null;
export function setLineupCfg(v) { luCfg = v && typeof v === 'object' ? v : null; }
export const cardInfo = t => lineupInfo(t, luCfg);
// The back's fixed words (registered in scripts/help-text.js).
const LU_WORDS = { luck: 'Luck', skill: 'Skill' };
export const LU_FLIP_MS = 400;
const meter = n => `<span class="lumeter" aria-hidden="true"><small>${LU_WORDS.luck}</small><span class="lupips">${[1, 2, 3, 4, 5].map(k => `<i${k === n ? ' class="on"' : ''}></i>`).join('')}</span><small>${LU_WORDS.skill}</small></span>`;
const backOf = (t, soon, leave, fresh) => { const c = cardInfo(t); return `<span class="lubin"><b class="lubn">${name(t)}</b><span class="lubl">${esc(c.blurb)}</span>${meter(c.luckSkill)}${soon ? sticker(t) : ''}${leave ? `<i class="lustk lulvs">${esc(leaveWords(t))}</i>` : fresh ? `<i class="lustk lulvs lunws">${esc(NEW_WORDS)}</i>` : ''}</span>`; };
const ariaOf = (t, soon, leave, fresh) => { const c = cardInfo(t); return esc(`${INFO[t].name}${soon ? ', ' + soonSticker(soonDate(t, releases)) : ''}${leave ? ', ' + leaveWords(t) : fresh ? ', ' + NEW_WORDS : ''}. ${c.blurb} ${LU_WORDS.luck} to ${LU_WORDS.skill}: ${c.luckSkill} of 5.`); };
// The one card turned over (its list and type, 's:dominoes' / 'r:ttt'), or null; kept across a redraw, dropped as the lineup shuts.
let flipped = null;
export const flippedCard = () => flipped;
const card = (key, t, soon, front, back, leave = false, fresh = false, on = flipped === key, act = 'lu-flip') => `<button type="button" class="luflip${on ? ' on' : ''}" data-act="${act}" data-lu="${esc(key)}" aria-pressed="${on}" aria-label="${ariaOf(t, soon, leave, fresh)}"><span class="luin"><span class="luface luf"${on ? ' aria-hidden="true"' : ''}>${front}</span><span class="luface lub"${on ? '' : ' aria-hidden="true"'}>${back}</span></span></button>`;
// The weekly vote's candidates are the same flip cards (ui/votes.js): a front of its own, the lineup's back.
export const voteCard = (t, front) => card('v:' + t, t, false, front, backOf(t, false, false, false));
export const newsCard = (key, t, front, on) => card(key, t, false, front, backOf(t, false, false, false), false, false, on, 'news-flip');
// A sibling so its keyboard and pointer events are independent from the flip button, positioned on the back by CSS.
export const cardPlaytest = (t, act, key = '', allowed = lineupCanPlay(t)) => allowed ? `<button type="button" class="btn luplay" data-act="${act}" data-t="${t}"${key ? ` data-lu="${esc(key)}"` : ''} aria-label="Playtest ${esc(INFO[t].name)}"><b>Playtest</b></button>` : '';
export function resetFlip() { flipped = null; }
// A tap on a card: it turns over (another turned back first), or back again. Straight on the page, no redraw (the lineup's
// own entrances never play again); the state kept for the next redraw.
export function flipCard(el) {
  if (!el || !el.dataset) return;
  const key = el.dataset.lu, root = el.closest('.lupage') || document;
  flipped = flipped === key ? null : key;
  turnCards(root, flipped);
}
const stillOnly = () => { try { return !!(typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; } };
// A card turning: 3-D for the turn alone (.lu3d: set first in the pose it stands in, unanimated; then .lu3t and the
// turn), flat again once it has turned (comic.css). Reduced motion: the crossfade, never 3-D.
function turnOne(b, me) {
  try {
    if (b.classList.contains('on') !== me && !stillOnly()) {
      clearTimeout(b._lu3d);
      if (!b.classList.contains('lu3d')) { b.classList.remove('lu3t'); b.classList.add('lu3d'); void b.offsetWidth; }
      b.classList.add('lu3t');
      b._lu3d = setTimeout(() => b.classList.remove('lu3d', 'lu3t'), Math.round(dur(LU_FLIP_MS, 'ui')) + 80);
    }
  } catch (e) { /* (no layout here: it just turns) */ }
  b.classList.toggle('on', me);
}
export function turnCards(root, key) {
  for (const b of root.querySelectorAll('.luflip')) {
    const me = b.dataset.lu === key;
    turnOne(b, me); b.setAttribute('aria-pressed', String(me));
    const f = b.querySelector('.luf'), k = b.querySelector('.lub');
    if (f) { if (me) f.setAttribute('aria-hidden', 'true'); else f.removeAttribute('aria-hidden'); }
    if (k) { if (me) k.removeAttribute('aria-hidden'); else k.setAttribute('aria-hidden', 'true'); }
  }
  SND.play(key ? 'flipUp' : 'flipDown', { ui: true });
  haptic('tap');
}
// The back's words fit the card: a card's height is its front's (the art and the name), and a back with more to say than
// that room shrinks its words (--lufs, to 0.72 at the least) rather than growing the card or cutting a word off.
export function fitLineupBacks(root) {
  if (!root || !root.querySelectorAll) return;
  const cards = [];
  for (const b of root.querySelectorAll('.lupage:not(.vtpage) .luflip')) {
    const fi = b.querySelector('.luf > .lufin'), bi = b.querySelector('.lub > .lubin');
    // (a card with Playtest under it: its back's box scrolls above the button, so what must fit is the box's own height:
    // December 2026, a New release sticker sat out of sight under Playtest at 360px)
    if (fi && bi) cards.push({ fi, bi, box: !!(b.nextElementSibling && b.nextElementSibling.classList && b.nextElementSibling.classList.contains('luplay')) });
  }
  for (const c of cards) if (c.bi.style.getPropertyValue('--lufs') !== '1') c.bi.style.setProperty('--lufs', '1');   // (all written, then all read: one layout)
  const tall = c => c.box ? c.bi.scrollHeight > c.bi.clientHeight + 0.5 : c.bi.offsetHeight > c.h + 0.5;
  const over = cards.filter(c => { c.h = c.box ? c.bi.clientHeight : Math.max(c.fi.offsetHeight, (c.bi.parentElement.clientHeight || 0) - 12); return c.h > 0 && tall(c); });
  for (const c of over) {                                          // (only a back with too much to say shrinks, a step at a time)
    let s = 1;
    while (tall(c) && s > 0.72) { s = Math.round((s - 0.04) * 100) / 100; c.bi.style.setProperty('--lufs', String(s)); }
  }
}

// ----- the full-screen lineup -----
export let lineupOpen = false;
let openAt = 0;
export function setLineupOpen(v, card = null) { lineupOpen = !!v; flipped = v ? card : null; if (lineupOpen) { openAt = performance.now(); freshNow = new Set(); markSeen(); fitWatch(); openRatings(); } else { freshNow = new Set(); closeRating(); } }
const name = t => softName(esc(INFO[t].name));
const soonCard = (t, k) => `<li class="lunowc lusoonc${gameArt(t) ? '' : ' mys'}" style="--k:${k}">${card('s:' + t, t, true, `<span class="lufin"><div class="lusm">${preview(t)}${sticker(t)}</div><b>${name(t)}</b></span>`, backOf(t, true))}${cardPlaytest(t, 'lineup-try')}</li>`;
const nowCard = (t, k, leave, fresh = !leave && freshNow.has(t)) => `<li class="lunowc rated${gameArt(t) ? '' : ' mys'}${leave ? ' leaving' : fresh ? ' fresh' : ''}" style="--k:${k}">${card('r:' + t, t, false, `<span class="lufin"><div class="lusm">${preview(t)}${leave ? leaveTape(t) : fresh ? newTape() : ''}</div><b>${name(t)}</b></span>`, backOf(t, false, leave, fresh), leave, fresh)}${cardPlaytest(t, 'lineup-try')}${rateRow(t)}</li>`;
// Out of lineup (December 2026, Jared): the games that were in rotation and left it, seen by everyone, played only by a
// premium member (its star on the art; its Playtest: a member's practice, anyone else's the Go premium card).
const PREM_TAG = premStar('luprem');
const outCard = (t, k) => `<li class="lunowc luoutc${gameArt(t) ? '' : ' mys'}" style="--k:${k}">${card('o:' + t, t, false, `<span class="lufin"><div class="lusm">${preview(t)}${PREM_TAG}</div><b>${name(t)}</b></span>`, backOf(t, false))}${cardPlaytest(t, 'lineup-out', 'o:' + t, TYPES.includes(t) && clientHas(clientInfo(), t))}</li>`;
export const OUT_WORDS = { head: 'Out of lineup', note: 'Premium members can still play these.' };
export function renderLineup(screen) {
  if (screen !== 'menu') { if (lineupOpen) closeRating(); lineupOpen = false; flipped = null; }          // (shut once the menu is left)
  if (!lineupOpen) return '';
  const L = lineupNow();
  catchUp(L);
  return `<div class="lupage cc loud" role="dialog" aria-modal="true" aria-label="Game lineup"${fxAttr(Math.round(openAt))} style="--lufm:${Math.round(dur(LU_FLIP_MS, 'ui'))}ms"><div class="luback" aria-hidden="true">${rays()}</div>
    <div class="luhead"><h1 class="lutitle ccpunch"><span>Game</span> <span>lineup</span></h1><button class="pn y gdone" data-act="lineup"><b>Done</b></button></div>
    <div class="lubody" data-keep-scroll="lineup">
      ${L.soon.length ? `<h2 class="cap luh">Coming soon</h2><ul class="lusoonl">${L.soon.map((t, k) => soonCard(t, k)).join('')}</ul>` : ''}
      <h2 class="cap luh">In rotation now</h2><p class="luoutn">${RATE_WORDS.hint}</p><ul class="lunowl">${L.now.map((t, k) => nowCard(t, k + L.soon.length, L.leaving.includes(t))).join('')}</ul>
      ${L.out.length ? `<h2 class="cap luh">${OUT_WORDS.head}</h2><p class="luoutn">${OUT_WORDS.note}</p><ul class="lunowl luoutl">${L.out.map((t, k) => outCard(t, k + L.soon.length + L.now.length)).join('')}</ul>` : ''}
    </div></div>`;
}
// The menu's card (its top row, left): a fan of three previews (coming soon first, then in rotation) and GAME LINEUP.
export function lineupButton() {
  if (!lineupShown()) return '';
  const L = lineupNow(), isNew = lineupNew(L), fan = L.soon.concat(L.now).slice(0, 3);
  return `<button class="btn lucard" data-act="lineup" aria-haspopup="dialog" aria-label="Game lineup${isNew ? ': new games' : ''}"><span class="lufan" aria-hidden="true">${fan.map((t, k) => `<span class="lufc f${k}">${preview(t)}</span>`).join('')}</span><span class="luword"><b>Game</b><b>Lineup</b></span>${isNew ? '<i class="lunew" aria-hidden="true">NEW</i>' : ''}</button>`;
}
