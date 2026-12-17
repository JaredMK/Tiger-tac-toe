// The Game lineup (December 2026): a reason to come back. On the main menu's top row, left (so Play never moves), a small
// skewed panel: a fan of three game previews and GAME LINEUP in Bangers, a NEW burst on its corner while a game is new to
// either list since this device last opened it (kept on the device, KEY + '.lineup': the lists as last seen; never opened:
// NEW). Hidden until this device has finished a match (ui/onboard.js matchesDone), so never on a first visit.
// A tap opens the lineup over the menu, full screen and loud (the menu's own red and yellow page, its turning rays and
// halftone): "Coming soon" first, as big cards (the game's art large, its name, a tilted release sticker from the date,
// core/games.js soonSticker, as this phone's own day has it), popping in one after another; then "In rotation now", a grid
// of cards (each game's art and name). The art is each game's own board miniature (its view's `miniature`, the very
// drawing a square of the board shows), dealt fresh and drawn at the card's real size, so it is as sharp as the board's
// (the miniatures size from their container: cq units), never a picture scaled up; a game with no miniature yet (its view
// not loaded, or a drawing that fails) is a mystery card: a dark silhouette, a big "?", its name and its sticker.
// Released here: core/games.js releasedOn (the release switches, the platform's own); coming soon: soonOn (the admin's
// flag and date, releases/soon/{type}, never on a platform the game is released on). The cards are information: flat,
// outlined, never shadowed or skewed; the stickers flat and tilted.
// Every card flips (November 2026): a tap (or Enter / Space: each card is a button) turns it over in 3-D to its back (the
// game's name, a line on what it is and how you win, a luck-to-skill meter of five pips with its place filled, a Race or
// Head-to-head tag, and on a Coming soon card its sticker again); a tap again, or on another card, turns it back: one
// card over at a time. The flip is the interface's own moment (dur(LU_FLIP_MS, 'ui'): Speed halves it), a card's height
// never changes (both faces in one grid cell; the back's words shrink to the front's height, fitLineupBacks), and with
// reduced motion the faces crossfade instead. The back's words: each game's meta.js (lineupBlurb, luckSkill, format),
// overridden by the admin's Lineup card (config/lineup/{type}, read at the start: setLineupCfg; core/games.js lineupInfo).
import { clientHas } from '../core/client.js';
import { NEW_WORDS, leavingDate, leavingSticker, lineup, lineupInfo, newReleaseOn, soonDate, soonSticker } from '../core/games.js';
import { dur } from '../core/timer.js';
import { SND } from '../audio/sound.js';
import { applyMove, newMini, randomLegalMove } from '../core/minis.js';
import { makeRng } from '../core/random.js';
import { INFO, VIEWS, viewOf } from '../games/index.js';
import { PLATFORM, clientInfo, haptic } from '../net/platform.js';
import { nowReleases, releaseAt, releases } from '../net/releases.js';
import { esc } from './app.js';
import { softName } from './board.js';
import { rays } from './comic.js';
import { KEY } from './config.js';
import { fxAttr } from './fx.js';
import { matchesDone } from './onboard.js';
import { closeWords, liveWords, vote, voteNow, watchVotes } from '../net/votes.js';
import { isPremium } from '../net/accounts.js';
import { premiumVisible } from '../net/releases.js';

const LU_KEY = KEY + '.lineup';
const lu = (() => { try { const v = JSON.parse(localStorage.getItem(LU_KEY) || 'null'); if (v && typeof v === 'object' && v.seen && typeof v.seen === 'object') return { seen: v.seen, nw: v.nw && typeof v.nw === 'object' ? v.nw : {} }; } catch (e) { /* none kept */ } return { seen: null, nw: {} }; })();   // (nw: the new releases seen in the lineup, by type: their release moment)
const save = () => { try { localStorage.setItem(LU_KEY, JSON.stringify(lu)); } catch (e) { /* no storage: NEW again next visit */ } };
export const luState = lu;

// The lists for this platform and client (an older app leaves out the games it does not have).
const todayStr = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };   // (this phone's own day)
export const lineupNow = () => lineup(nowReleases(), PLATFORM, t => clientHas(clientInfo(), t), todayStr());
const keysOf = L => L.now.map(t => 'r:' + t).concat(L.soon.map(t => 's:' + t), (L.leaving || []).map(t => 'l:' + t));   // (a game newly flagged Leaving soon is NEW too)
// Shown on the menu: once this device has finished a match.
export const lineupShown = () => matchesDone() >= 1;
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
  freshNow = new Set(L.now.filter(isFresh));
  lu.nw = Object.fromEntries(Object.keys(lu.nw).filter(t => lu.nw[t] === releaseAt[t]).map(t => [t, lu.nw[t]]));   // (games no longer new dropped)
  for (const t of freshNow) lu.nw[t] = releaseAt[t];
  save();
}

// ----- the art: a game's own board miniature, dealt fresh (a move or two in, so it looks played), once a visit -----
const artMemo = new Map();
export function gameArt(t) {
  if (artMemo.has(t)) return artMemo.get(t);
  const view = viewOf(t);
  if (!VIEWS.ready || !view || !view.miniature) return '';            // (not loaded yet: a mystery card until it is, not remembered)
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
const preview = t => { const a = gameArt(t); return a ? `<div class="sq luart" aria-hidden="true"><div class="thumb">${a}</div></div>` : `<div class="lumys" aria-hidden="true"><b>?</b></div>`; };
export function fitLineupArt(root) {
  if (!root || !root.querySelectorAll) return;
  for (const e of root.querySelectorAll('.lupage .sq.luart, .lucard .sq.luart')) {
    const box = e.parentElement, w = box ? box.clientWidth : 0;
    if (w > 0) e.style.scale = String(Math.round((w / ART_PX) * 1000) / 1000);
  }
  fitLineupBacks(root);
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

// ----- the cards' backs: the admin's overrides (config/lineup), kept for the next visit by fetchAttConfig -----
let luCfg = null;
export function setLineupCfg(v) { luCfg = v && typeof v === 'object' ? v : null; }
export const cardInfo = t => lineupInfo(t, luCfg);
// The back's fixed words (registered in scripts/help-text.js).
const LU_WORDS = { luck: 'Luck', skill: 'Skill', race: 'Race', shared: 'Head-to-head' };
export const LU_FLIP_MS = 400;
const meter = n => `<span class="lumeter" aria-hidden="true"><small>${LU_WORDS.luck}</small><span class="lupips">${[1, 2, 3, 4, 5].map(k => `<i${k === n ? ' class="on"' : ''}></i>`).join('')}</span><small>${LU_WORDS.skill}</small></span>`;
const fmtTag = f => `<i class="lufmt ${f === 'race' ? 'race' : 'h2h'}">${f === 'race' ? LU_WORDS.race : LU_WORDS.shared}</i>`;
const backOf = (t, soon, leave, fresh) => { const c = cardInfo(t); return `<span class="lubin"><b class="lubn">${name(t)}</b><span class="lubl">${esc(c.blurb)}</span><span class="lubf">${meter(c.luckSkill)}${fmtTag(c.format)}</span>${soon ? sticker(t) : ''}${leave ? `<i class="lustk lulvs">${esc(leaveWords(t))}</i>` : fresh ? `<i class="lustk lulvs lunws">${esc(NEW_WORDS)}</i>` : ''}</span>`; };
const ariaOf = (t, soon, leave, fresh) => { const c = cardInfo(t); return esc(`${INFO[t].name}${soon ? ', ' + soonSticker(soonDate(t, releases)) : ''}${leave ? ', ' + leaveWords(t) : fresh ? ', ' + NEW_WORDS : ''}. ${c.blurb} ${LU_WORDS.luck} to ${LU_WORDS.skill}: ${c.luckSkill} of 5. ${c.format === 'race' ? LU_WORDS.race : LU_WORDS.shared}.`); };
// The one card turned over (its list and type, 's:dominoes' / 'r:ttt'), or null; kept across a redraw, dropped as the lineup shuts.
let flipped = null;
export const flippedCard = () => flipped;
const card = (key, t, soon, front, back, leave = false, fresh = false) => { const on = flipped === key; return `<button type="button" class="luflip${on ? ' on' : ''}" data-act="lu-flip" data-lu="${key}" aria-pressed="${on}" aria-label="${ariaOf(t, soon, leave, fresh)}"><span class="luin"><span class="luface luf"${on ? ' aria-hidden="true"' : ''}>${front}</span><span class="luface lub"${on ? '' : ' aria-hidden="true"'}>${back}</span></span></button>`; };
// A tap on a card: it turns over (another turned back first), or back again. Straight on the page, no redraw (the lineup's
// own entrances never play again); the state kept for the next redraw.
export function flipCard(el) {
  if (!el || !el.dataset) return;
  const key = el.dataset.lu, on = flipped !== key, root = el.closest('.lupage') || document;
  flipped = on ? key : null;
  for (const b of root.querySelectorAll('.luflip')) {
    const me = b.dataset.lu === flipped;
    b.classList.toggle('on', me); b.setAttribute('aria-pressed', String(me));
    const f = b.querySelector('.luf'), k = b.querySelector('.lub');
    if (f) { if (me) f.setAttribute('aria-hidden', 'true'); else f.removeAttribute('aria-hidden'); }
    if (k) { if (me) k.removeAttribute('aria-hidden'); else k.setAttribute('aria-hidden', 'true'); }
  }
  SND.play(on ? 'flipUp' : 'flipDown', { ui: true });
  haptic('tap');
}
// The back's words fit the card: a card's height is its front's (the art and the name), and a back with more to say than
// that room shrinks its words (--lufs, to 0.72 at the least) rather than growing the card or cutting a word off.
export function fitLineupBacks(root) {
  if (!root || !root.querySelectorAll) return;
  for (const b of root.querySelectorAll('.lupage .luflip')) {
    const fi = b.querySelector('.luf > .lufin'), bi = b.querySelector('.lub > .lubin');
    if (!fi || !bi) continue;
    let s = 1;
    bi.style.setProperty('--lufs', '1');
    const h = fi.offsetHeight;
    if (!(h > 0)) continue;
    while (bi.offsetHeight > h + 0.5 && s > 0.72) { s = Math.round((s - 0.04) * 100) / 100; bi.style.setProperty('--lufs', String(s)); }
  }
}

// ----- the full-screen lineup -----
export let lineupOpen = false;
let openAt = 0;
export function setLineupOpen(v) { lineupOpen = !!v; flipped = null; if (lineupOpen) { openAt = performance.now(); markSeen(); fitWatch(); } else freshNow = new Set(); }
const name = t => softName(esc(INFO[t].name));
const soonCard = (t, k) => `<li class="lusoonc${gameArt(t) ? '' : ' mys'}" style="--k:${k}">${card('s:' + t, t, true, `<span class="lufin"><div class="lubig">${preview(t)}</div><div class="lutxt"><b>${name(t)}</b>${sticker(t)}</div></span>`, backOf(t, true))}</li>`;
const nowCard = (t, k, leave, fresh = !leave && freshNow.has(t)) => `<li class="lunowc${gameArt(t) ? '' : ' mys'}${leave ? ' leaving' : fresh ? ' fresh' : ''}" style="--k:${k}">${card('r:' + t, t, false, `<span class="lufin"><div class="lusm">${preview(t)}${leave ? leaveTape(t) : fresh ? newTape() : ''}</div><b>${name(t)}</b></span>`, backOf(t, false, leave, fresh), leave, fresh)}</li>`;
// The weekly vote (December 2026, premium; net/votes.js): at the top of the lineup while premium is visible and a vote
// is planned. Two votes, each two candidates side by side (the art, the name, the count and a bar of the share): which
// game comes in, which game leaves. Everyone sees both and the live counts; a premium member votes (a tap on Vote; their
// pick ringed, changeable until the close) and playtests the games that may come in; anyone else sees "Go premium to
// vote". Once closed: each winner and when it goes live.
const VOTE_Q = { add: 'Which game comes in?', leave: 'Which game leaves?' };
function voteCand(v, kind, t, n, all) {
  const mine = v.ballot[kind] === t, won = v.done && v.done[kind] && v.done[kind].win === t, open = v.phase === 'open';
  const pct = all ? Math.round(100 * n / all) : 0;
  const acts = !open ? '' : isPremium() ? `<span class="vtacts">${kind === 'add' ? `<button class="pn w vttry" data-act="vote-try" data-t="${t}"><b>Playtest</b></button>` : ''}<button class="pn ${mine ? 'on' : 'y'} vtgo" data-act="vote" data-kind="${kind}" data-t="${t}"${vote.busy ? ' disabled' : ''} aria-pressed="${mine}"><b>${mine ? 'Your vote' : 'Vote'}</b></button></span>` : '';
  return `<li class="vtc${mine ? ' mine' : ''}${won ? ' won' : ''}"><div class="lusm">${preview(t)}</div><b class="vtn">${name(t)}</b><span class="vtbar" aria-hidden="true"><i style="width:${pct}%"></i></span><span class="vtcount">${n} ${n === 1 ? 'vote' : 'votes'}${won ? ' · <em>Winner!</em>' : ''}</span>${acts}</li>`;
}
function voteSection() {
  if (!premiumVisible()) return '';
  watchVotes();
  const v = voteNow();
  if (!v) return '';
  const blocks = ['add', 'leave'].filter(k => v.plan[k]).map(k => {
    const pr = v.plan[k], c = t => Math.max(0, Number(v.tally[k] && v.tally[k][t]) || 0), all = c(pr.a) + c(pr.b);
    return `<div class="vtvote"><h3 class="vtq">${VOTE_Q[k]}</h3><ul class="vtl">${voteCand(v, k, pr.a, c(pr.a), all)}${voteCand(v, k, pr.b, c(pr.b), all)}</ul></div>`;
  }).join('');
  const foot = v.phase === 'closed' ? liveWords(v) : `${closeWords(v)}${isPremium() ? '' : ' · <b class="vtprem">Go premium to vote</b>'}`;
  return `<h2 class="cap luh">This week's vote</h2><div class="vtbox">${blocks}<p class="vtfoot">${foot}</p>${vote.msg ? `<p class="vtmsg">${esc(vote.msg)}</p>` : ''}</div>`;
}
export function renderLineup(screen) {
  if (screen !== 'menu') { lineupOpen = false; flipped = null; }          // (shut once the menu is left)
  if (!lineupOpen) return '';
  const L = lineupNow();
  return `<div class="lupage cc loud" role="dialog" aria-modal="true" aria-label="Game lineup"${fxAttr(Math.round(openAt))} style="--lufm:${Math.round(dur(LU_FLIP_MS, 'ui'))}ms"><div class="luback" aria-hidden="true">${rays()}</div>
    <div class="luhead"><h1 class="lutitle ccpunch"><span>Game</span> <span>lineup</span></h1><button class="pn y gdone" data-act="lineup"><b>Done</b></button></div>
    <div class="lubody" data-keep-scroll="lineup">
      ${voteSection()}
      ${L.soon.length ? `<h2 class="cap luh">Coming soon</h2><ul class="lusoonl">${L.soon.map((t, k) => soonCard(t, k)).join('')}</ul>` : ''}
      <h2 class="cap luh">In rotation now</h2><ul class="lunowl">${L.now.map((t, k) => nowCard(t, k + L.soon.length, L.leaving.includes(t))).join('')}</ul>
    </div></div>`;
}
// The menu's card (its top row, left): a fan of three previews (coming soon first, then in rotation) and GAME LINEUP.
export function lineupButton() {
  if (!lineupShown()) return '';
  const L = lineupNow(), isNew = lineupNew(L), fan = L.soon.concat(L.now).slice(0, 3);
  return `<button class="btn lucard" data-act="lineup" aria-haspopup="dialog" aria-label="Game lineup${isNew ? ': new games' : ''}"><span class="lufan" aria-hidden="true">${fan.map((t, k) => `<span class="lufc f${k}">${preview(t)}</span>`).join('')}</span><span class="luword"><b>Game</b><b>Lineup</b></span>${isNew ? '<i class="lunew" aria-hidden="true">NEW</i>' : ''}</button>`;
}
