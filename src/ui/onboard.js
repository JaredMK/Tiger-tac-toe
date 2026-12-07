// The guided first match (December 2026, docs/fun-review.md CL-29 to CL-33), kept on the device (KEY + '.onboard'):
// - a first visit (December 2026: no first match started on this phone and nobody ever logged in on it) lands on the
//   main menu with one big Play button alone ("First time? Play here": ui/screens/menu.js) and a small Log in link for
//   a returning player: no Play Human, Active Games, How to Play or Settings yet. Play goes straight onto the starter
//   board (STARTER: nine quick, familiar games), the player X and moving first, the computer on Easy, a square glowing
//   to tap. Logging in, finishing that match or quitting it (firstOver: marked as the match starts, so however it is
//   left the menu after it is the full one) ends the first visit for good;
// - each game's "?" card opens by itself the first time this phone opens that game on its own turn (seenOnce, from
//   ui/input.js zoom), then never again (every mode but Practice and the admin's Test play);
// - three coach bubbles in the board's foot, in the starter match only (coachLine): "tap a square" until a square is
//   opened, then nothing until the first claim, then "three in a row wins" until the next square is opened, then silence.
import { KEY } from './config.js';

const OB_KEY = KEY + '.onboard';
export const STARTER = ['ttt', 'c4', 'coins', 'hilo', 'rps', 'hangman', 'pig', 'snakes', 'bs'];   // the starter board (a fixed list: released, quick, familiar)
const ob = (() => { try { const v = JSON.parse(localStorage.getItem(OB_KEY) || 'null'); if (v && typeof v === 'object') return { done: !!v.done, began: !!v.began, seen: v.seen && typeof v.seen === 'object' ? v.seen : {}, n: Number(v.n) || 0, speed: !!v.speed, last: v.last || null, quiet: !!v.quiet }; } catch (e) { /* none kept */ } return { done: false, began: false, seen: {}, n: 0, speed: false, last: null, quiet: false }; })();
// (quiet: the browser checks and smokes set it, ONBOARD_QUIET below: no first visit, no tips, no offers)
export const ONBOARD_QUIET = JSON.stringify({ done: true, quiet: true, n: 9, speed: true });
const save = () => { try { localStorage.setItem(OB_KEY, JSON.stringify(ob)); } catch (e) { /* no storage: the tips come back next visit */ } };
export const obState = ob;
// A first visit: no first match started or finished here, nobody logged in here, and the account (when one is in) has
// no match on its record.
export function firstVisit(profile) {
  if (ob.done || ob.began) return false;
  const p = profile || {}, n = r => (r ? (r.wins || 0) + (r.losses || 0) + (r.draws || 0) : 0);
  return n(p) + n(p.friend) === 0;
}
// The first visit is over (the first match started: finished or quit, the menu after it is the full one; an account
// logged in on this phone: net/accounts.js): the normal menu from now on. Not a match finished (matchesDone).
export function firstOver() { if (!ob.began) { ob.began = true; save(); } }
// The first match finished (any result): the normal menu from now on. Counted matches (ob.n) also tell how many this
// phone has finished (the first few keep the computer on Easy after a shut-out: ui/screens/win.js).
export function matchDone(key) {
  if (ob.last === key) return;
  ob.last = key; ob.done = true; ob.n += 1; save();
}
export const matchesDone = () => ob.n;
// The "?" card shown once a game: true the first time (and marks it).
// (November 2026: a tester saw Rock Paper Scissors' card on three visits of one match. Its own key besides the onboarding
// record, read every time, and this visit's own memory, so a failed write, a stale copy or another tab never brings it back.)
const RULES_KEY = KEY + '.rules', shown = new Set();
const rulesSeen = () => { try { const v = JSON.parse(localStorage.getItem(RULES_KEY) || '{}'); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; } };
export function seenOnce(t) {
  if (!t || ob.quiet || ob.seen[t] || shown.has(t) || rulesSeen()[t]) { if (t) shown.add(t); return false; }
  shown.add(t); ob.seen[t] = 1; save();
  try { const v = rulesSeen(); v[t] = 1; localStorage.setItem(RULES_KEY, JSON.stringify(v)); } catch (e) { /* no storage: this visit's memory holds it */ }
  return true;
}
// The Speed offer (CL-2): once, after the first match.
export const speedOffered = () => ob.speed;
export function markSpeedOffered() { ob.speed = true; save(); }

// The coach (state.guided = { step }): 0 "tap a square" (until one is opened), 1 waiting for the first claim, 2 "three in a
// row wins" (from the first claim until the next square is opened), 3 silence.
export function coachOpen(state) {
  const g = state.guided;
  if (!g) return;
  if (g.step === 0) g.step = 1;
  else if (g.step === 2) g.step = 3;
}
// The square the first match points at (December 2026): an easy game, picked once (Four in a Row, else Sea Battle, else
// tic-tac-toe, else the first open square); it glows until a square is opened (step 0).
export const COACH_PICK = ['c4', 'bs', 'ttt'];
export function coachSquare(state) {
  const g = state.guided;
  if (!g || g.step !== 0 || state.winner) return null;
  if (!(Number.isInteger(g.sq) && state.squares[g.sq] && !state.squares[g.sq].owner)) {
    let i = -1;
    for (const t of COACH_PICK) { i = state.squares.findIndex(q => !q.owner && q.mini && q.mini.type === t); if (i >= 0) break; }
    if (i < 0) i = state.squares.findIndex(q => !q.owner);
    g.sq = i >= 0 ? i : null;
  }
  return g.sq;
}
export function coachLine(state, me) {
  const g = state.guided;
  if (!g || state.winner || state.screen !== 'board') return '';
  if (g.step === 1 && state.squares.some(q => q.owner)) g.step = 2;
  if (g.step === 0 && state.turn === me) return '<b>Every square is a mini-game.</b> Tap the glowing one to play.';
  if (g.step === 2) {
    const mine = state.squares.some(q => q.owner === me);
    return mine ? '<b>That square is yours!</b> Claim three in a row to win the match.' : '<b>Square claimed!</b> Three in a row wins the match.';
  }
  return '';
}
