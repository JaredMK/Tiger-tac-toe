// The weekly vote's own screen (December 2026, premium; net/votes.js; Jared: a button under the Game lineup on the main
// menu, not a section inside the lineup). The menu's button (voteButton: under the lineup's card, shown only while
// premium is visible and a vote is planned; a count on it of the votes a premium member has still to cast, "Results"
// once the vote has closed) opens the screen over the menu, full screen like the lineup, on a page of its own colour
// (blue: never the lineup's red and yellow, so the two are told apart at a glance).
// The screen: a flat strip with the time left ("2d 4h left", then the close day and hour), then a ballot for each
// vote (which game comes IN, which game goes OUT): the two candidates face to face with a VS burst between them (each
// its board miniature and name), ONE tug-of-war bar under them split by the share of the votes (each side's percent
// and count at its end; level and grey with none cast), and under each candidate its buttons: Vote (a premium member's;
// the pick is the selected look, ink and yellow, with a tilted "Your pick" tape on its art; changeable until the close)
// and Playtest. (Cleaned up December 2026, Jared: each game is its title, plain, over its picture, then the one Vote panel
// and Playtest as a quiet underlined link; no "Your pick" tape, the ticked box and an ink frame say it.) Everyone sees both candidates and the live count; anyone not premium sees
// "Go premium to vote" in place of the buttons. Once closed: the winner under a WINNER! burst, the other set back, and
// when the result goes live.
// One screen (December 2026, Jared): both ballots fit with no scrolling, down to an iPhone SE: a candidate is a row (its
// picture at the left, its title over Vote and Playtest side by side at the right), no VS burst, the bar one line with a
// percent at each end ("No votes yet" on the grey bar itself); closed, the burst sits at the row's end.
// Cards (December 2026, Jared: more room for the picture and name): the two games of a vote stand side by side as cards of
// the lineup's kind, the picture big over the name; a tap turns one over (ui/lineup.js voteCard, flipCard) to the game's
// line, its luck-to-skill meter and its Race or Head-to-head tag. The two Vote buttons meet in the middle,
// with Playtest on each flipped card back. The other Vote button goes grey once picked and still lets the player switch.
// Not a member (December 2026, Jared): the very same screen, Vote and Playtest too; a tap on either opens the Go
// premium card (ui/premium.js: "Go premium to vote", a Go premium button), nothing is cast.
import { INFO } from '../games/index.js';
import { isPremium } from '../net/accounts.js';
import { serverNow, warm } from '../net/connect.js';
import { PRO_TAG } from '../net/pro.js';
import { premiumVisible } from '../net/releases.js';
import { closeWords, liveWords, vote, voteNow, watchVotes } from '../net/votes.js';
import { esc } from './app.js';
import { rays } from './comic.js';
import { KEY } from './config.js';
import { fxAttr } from './fx.js';
import { cardPlaytest, preview, resetFlip, voteCard } from './lineup.js';

// The fixed words (registered in scripts/help-text.js).
export const VOTE_WORDS = { title: 'Weekly vote', eligibility: 'Only Pro members can vote', add: 'What game comes in next week?', leave: 'What game leaves next week?', in: 'In', out: 'Out', vote: 'Vote', mine: 'Voted', test: 'Playtest', none: 'No votes yet',
  win: 'Winner!', outWin: 'Voted out!', results: 'Results', voting: 'Vote', coming: 'Coming in', leaving: 'Leaving' };
const KINDS = ['add', 'leave'];
const count = (v, k, t) => Math.max(0, Number(v.tally[k] && v.tally[k][t]) || 0);
// The time left until the close, coarse: "2d 4h left", "5h left", "12 min left", "Closing now".
export function leftWords(ms) {
  const m = Math.floor(ms / 60000);
  if (m < 1) return 'Closing now';
  if (m < 60) return `${m} min left`;
  const h = Math.floor(m / 60), d = Math.floor(h / 24);
  return d ? `${d}d ${h % 24}h left` : `${h}h left`;
}

// ----- the menu's button, under the Game lineup's card -----
// What it has to show now, or null: the vote in front (open or closed) and how many of its votes this member has still to cast.
export function voteMenu() {
  if (!premiumVisible()) return null;
  watchVotes();
  const v = voteNow();
  if (!v) return null;
  const todo = v.phase === 'open' && isPremium() ? KINDS.filter(k => v.plan[k] && !v.ballot[k]).length : 0;
  return { v, todo };
}
const BOX = '<svg class="vtico" viewBox="0 0 24 24" aria-hidden="true"><path d="M8.2 10.5 11 13.4l5-6.4" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M4 12.5v7.5h16v-7.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/><path d="M2.5 12.5h4M17.5 12.5h4" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>';
export function voteButton() {
  const m = voteMenu();
  if (!m) return '';
  const closed = m.v.phase === 'closed', word = closed ? VOTE_WORDS.results : VOTE_WORDS.voting;
  return `<button class="btn vtbtn${closed ? ' done' : ''}" data-act="votes" aria-haspopup="dialog" aria-label="${VOTE_WORDS.title}${closed ? ': results' : m.todo ? `: ${m.todo} to cast` : ''}">${BOX}<b>${word}</b>${m.todo ? `<i class="sobadge vtn" aria-hidden="true">${m.todo}</i>` : ''}</button>`;
}

// ----- the tap hint -----
// A first-time hint (December 2026, Jared: people must see that a card can be tapped for more about the game and its
// Playtest): a drawn finger taps over the first card of an open vote until this device has turned a vote card over or
// started a vote's Playtest, then never again (kept on the device, KEY + '.voteTip'). Decoration: it takes no tap.
const TIP_KEY = KEY + '.voteTip';
let tipSeen = (() => { try { return localStorage.getItem(TIP_KEY) === '1'; } catch (e) { return false; } })();
export const voteTipOn = () => !tipSeen;
export function voteTipDone() {
  if (!tipSeen) { tipSeen = true; try { localStorage.setItem(TIP_KEY, '1'); } catch (e) { /* no storage: shown again next visit */ } }
  try { for (const n of document.querySelectorAll('.vttip')) n.remove(); } catch (e) { /* no page */ }
}
const TIP = '<i class="vttip" aria-hidden="true"><u></u><svg viewBox="0 0 40 48"><path d="M14 23V7.5a3.5 3.5 0 0 1 7 0V19l1.2-.9a3.3 3.3 0 0 1 4.6.5l.7-.4a3.3 3.3 0 0 1 4.5 1.1l.4-.2a3.2 3.2 0 0 1 4.6 2.9V31c0 8-5 14-12.500 14S13 41.500 9.500 35.500L4.200 27a3.300 3.300 0 0 1 5.300-3.900z" fill="#fff" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/><path d="M21 19v7M27 19.500V26M32.500 21v5.500" fill="none" stroke="currentColor" stroke-width="2.400" stroke-linecap="round"/></svg></i>';

// ----- the screen -----
export let votesOpen = false;
let openAt = 0;
export function setVotesOpen(v) { votesOpen = !!v; resetFlip(); if (votesOpen) { openAt = performance.now(); warm?.(['votePlaytest', 'voteCast']); } }   // (its two calls woken as the vote opens, so a Playtest's check or a vote never meets a cold start: net/connect.js warm)
function cand(v, kind, t, side, tip) {
  const open = v.phase === 'open', mine = v.ballot[kind] === t, done = v.done && v.done[kind], won = !!done && done.win === t, lost = !!done && !won;
  const name = esc(INFO[t] ? INFO[t].name : t);
  // (the tick is always in the box, unseen unless picked: a vote then changes no element, so the redraw keeps the page's own elements, ui/render.js KEEP_BOARDS, and its scroll)
  const TICK = '<svg viewBox="0 0 24 24"><path d="M4 13l5 5L20 6" fill="none" stroke="currentColor" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  // (never disabled while a vote is on its way: the tick can be moved at once, net/votes.js castVote)
  const voteClass = mine ? 'on' : v.ballot[kind] ? 'vtother' : 'y';
  const voteBtn = `<button class="pn ${voteClass} vtgo" data-act="vote" data-kind="${kind}" data-t="${t}" role="radio" aria-label="Vote for ${name}" aria-checked="${mine}"><i class="vtbox" aria-hidden="true">${TICK}</i><b>${mine ? VOTE_WORDS.mine : VOTE_WORDS.vote}</b></button>`;
  // The card flips to the game overview, luck-to-skill meter and Playtest, while Vote stays below.
  const front = `<span class="lufin"><div class="lusm">${preview(t)}</div><b class="vtname">${name}</b><i class="vtflip" aria-hidden="true">${FLIP}</i>${won ? `<i class="vtwin" aria-hidden="true"><span>${kind === 'leave' ? VOTE_WORDS.outWin : VOTE_WORDS.win}</span></i>` : ''}</span>`;
  return `<li class="vtc ${side}${mine ? ' mine' : ''}${won ? ' won' : ''}${lost ? ' lost' : ''}"><div class="vtcard">${voteCard(t, front)}${open ? cardPlaytest(t, 'vote-try', '', true) : ''}${tip && open ? TIP : ''}</div>${open ? `<span class="vtacts">${voteBtn}</span>` : ''}</li>`;
}
const FLIP = '<svg viewBox="0 0 24 24"><path d="M5 9a8 8 0 0 1 14-2M19 15a8 8 0 0 1-14 2" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><path d="M19.5 2.5V7.5h-5M4.5 21.5V16.5h5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
function ballot(v, kind, k, tip) {
  const pr = v.plan[kind], a = count(v, kind, pr.a), b = count(v, kind, pr.b), all = a + b, pa = all ? Math.round(100 * a / all) : 50, pb = 100 - pa;
  const done = v.done && v.done[kind], nm = t => esc(INFO[t] ? INFO[t].name : t);
  // The bar says which game is which (Jared): each end's game named over it beside a chip of its colour, with its percent.
  const tug = `<div class="vttug${all ? '' : ' none'}" role="img" aria-label="${all ? `${nm(pr.a)} ${pa}%, ${nm(pr.b)} ${pb}%` : VOTE_WORDS.none}"><span class="vtnums" aria-hidden="true"><span class="a"><i></i><em>${nm(pr.a)}</em>${all ? `<b>${pa}%</b>` : ''}</span><span class="b">${all ? `<b>${pb}%</b>` : ''}<em>${nm(pr.b)}</em><i></i></span></span>
      <span class="vtbar"><i class="a" style="flex-grow:${all ? Math.max(a, all * 0.04) : 1}"></i><i class="b" style="flex-grow:${all ? Math.max(b, all * 0.04) : 1}"></i>${all ? '' : `<span class="z">${VOTE_WORDS.none}</span>`}</span></div>`;
  const head = done ? `${kind === 'add' ? VOTE_WORDS.coming : VOTE_WORDS.leaving}: ${nm(done.win)}` : VOTE_WORDS[kind];
  return `<section class="vtballot ${kind}" style="--k:${k}"><h2 class="vtq"><i class="vtkind">${kind === 'add' ? VOTE_WORDS.in : VOTE_WORDS.out}</i><span>${head}</span></h2>
    <ul class="vtl">${cand(v, kind, pr.a, 'a', tip)}${cand(v, kind, pr.b, 'b')}</ul>${tug}</section>`;
}
export function renderVotes(screen) {
  if (screen !== 'menu') votesOpen = false;                             // (shut once the menu is left)
  if (!votesOpen) return '';
  const m = voteMenu(), v = m && m.v;
  if (!v) { votesOpen = false; return ''; }                             // (premium hidden again, or the result gone live: nothing to show)
  const open = v.phase === 'open';
  const when = open ? `<b class="vtleft">${leftWords(v.times.close - serverNow())}</b><span>${closeWords(v).replace(/^Voting c/, '<i class="vtlong">Voting </i><u>c</u>')}</span>` : `<b class="vtleft">${VOTE_WORDS.results}</b><span>${liveWords(v)}</span>`;
  return `<div class="lupage vtpage cc loud" role="dialog" aria-modal="true" aria-label="${VOTE_WORDS.title}"${fxAttr(Math.round(openAt))}><div class="luback" aria-hidden="true">${rays()}</div>
    <div class="luhead"><div class="vtintro"><h1 class="lutitle ccpunch"><span>Weekly</span> <span>vote</span></h1>
      <p class="vteligibility">${VOTE_WORDS.eligibility.replace('Pro', `<span aria-hidden="true">${PRO_TAG}</span><span class="sr">Pro</span>`)}</p></div>
      <button class="pn y gdone" data-act="votes"><b>Done</b></button></div>
    <div class="lubody" data-keep-scroll="votes">
      <p class="vtwhen">${when}</p>
      ${KINDS.filter(k => v.plan[k]).map((k, i) => ballot(v, k, i, !i && voteTipOn())).join('')}
      ${vote.msg ? `<p class="vtmsg" role="status">${esc(vote.msg)}</p>` : ''}
    </div></div>`;
}
