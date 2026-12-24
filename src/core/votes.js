// Weekly votes (December 2026, premium, Jared's rules): pure rules shared by the page and the server.
//   Each week (a New York ISO week, the leaderboard's key: lbWeek) the admin plans two votes, each between two games he
//   picks: which game comes IN (two not released) and which game LEAVES (two released). Everyone sees both candidates
//   and the live count; only premium members playtest the incoming candidates and vote (one ballot each a vote, changed
//   freely until the close). The vote closes on the close day and hour (Sunday 12 PM New York by default) and the
//   winners take effect at the go-live moment (Monday 12 PM New York, the first such moment after the close); both
//   are the admin's (config/votes). A level count (none cast included) is settled by a coin the server tosses.
//   Nodes: config/votes { close: { d, h }, live: { d, h } } (d 0 Sunday … 6 Saturday, h 0-23; admin write),
//   votes/{wk} { add: { a, b }, leave: { a, b } } (the plan; admin write, public read), voteTally/{wk}/{add|leave}/{type}
//   (counts; the server's), voteBallot/{wk}/{uid} { add, leave } (the owner's and the admin's to read, the server's to write),
//   voteDone/{wk} { add: { win, tie, a, b }, leave: …, at, live } (the result, then when it went live; the server's).
import { lbWeek } from './leaderboard.js';

export const VOTE_KINDS = ['add', 'leave'];
export const VOTE_SCHED = { close: { d: 0, h: 12 }, live: { d: 1, h: 12 } };
const dh = (v, def) => (v && Number.isInteger(v.d) && v.d >= 0 && v.d <= 6 && Number.isInteger(v.h) && v.h >= 0 && v.h <= 23 ? { d: v.d, h: v.h } : def);
export const voteSched = v => ({ close: dh(v && v.close, VOTE_SCHED.close), live: dh(v && v.live, VOTE_SCHED.live) });

// New York wall time to a moment, and back.
const NYH = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
function nyParts(t) { const o = {}; for (const x of NYH.formatToParts(new Date(t))) if (x.type !== 'literal') o[x.type] = Number(x.value); return o; }
const nyOff = t => { const o = nyParts(t); return Date.UTC(o.year, o.month - 1, o.day, o.hour % 24, o.minute) - Math.floor(t / 60000) * 60000; };
export function nyAt(y, m, d, h) {
  const g = Date.UTC(y, m - 1, d, h);
  let t = g - nyOff(g);
  const o2 = nyOff(t);
  if (g - o2 !== t) t = g - o2;
  return t;
}
const addDays = (c, k) => { const x = new Date(Date.UTC(c.y, c.m - 1, c.d + k)); return { y: x.getUTCFullYear(), m: x.getUTCMonth() + 1, d: x.getUTCDate() }; };
// A week's Monday (its New York date), from its key 'YYYY-Www'.
export function weekMonday(wk) {
  const m = /^(\d{4})-W(\d{2})$/.exec(String(wk || ''));
  if (!m) return null;
  const y = Number(m[1]), w = Number(m[2]), jan4 = new Date(Date.UTC(y, 0, 4)), back = (jan4.getUTCDay() + 6) % 7;
  return addDays({ y, m: 1, d: 4 - back }, (w - 1) * 7);
}
export const weekOk = wk => !!weekMonday(wk) && lbWeek(nyAt(...Object.values(weekMonday(wk)), 12)) === wk;
// The week n weeks from wk (n may be negative).
export function weekAdd(wk, n) { const c = addDays(weekMonday(wk), 7 * n); return lbWeek(nyAt(c.y, c.m, c.d, 12)); }
// A week's moments: voting opens Monday 00:00 New York, closes on the close day and hour of that week (Monday first),
// goes live at the first live day and hour after the close.
export function voteTimes(wk, sched) {
  const s = voteSched(sched), mon = weekMonday(wk);
  if (!mon) return null;
  const at = (k, h) => { const c = addDays(mon, k); return nyAt(c.y, c.m, c.d, h); };
  const ck = (s.close.d + 6) % 7, close = at(ck, s.close.h);
  let lk = (s.live.d + 6) % 7;
  while (at(lk, s.live.h) <= close) lk += 7;
  return { open: at(0, 0), close, live: at(lk, s.live.h) };
}
// Where a week's vote stands at t: 'soon' (not open yet), 'open', 'closed' (the result known, not live yet), 'live'.
export function votePhase(wk, sched, t) {
  const v = voteTimes(wk, sched);
  if (!v) return null;
  return t < v.open ? 'soon' : t < v.close ? 'open' : t < v.live ? 'closed' : 'live';
}
// A plan as stored, held to its shape: each vote two different game ids (unknown ids are the caller's to drop).
const pairOf = p => (p && typeof p === 'object' && typeof p.a === 'string' && typeof p.b === 'string' && p.a && p.b && p.a !== p.b ? { a: p.a, b: p.b } : null);
export function votePlan(v) {
  if (!v || typeof v !== 'object') return null;
  const add = pairOf(v.add), leave = pairOf(v.leave);
  return add || leave ? { add, leave } : null;
}
// The winner of one vote from its tally ({ type: n }); level counts: the coin (rnd() < .5 the first) decides.
export function voteWinner(pair, tally, rnd) {
  const n = k => Math.max(0, Number(tally && tally[k]) || 0), a = n(pair.a), b = n(pair.b);
  if (a !== b) return { win: a > b ? pair.a : pair.b, tie: false, a, b };
  return { win: (rnd ? rnd() : 0) < 0.5 ? pair.a : pair.b, tie: true, a, b };
}
// The weeks the page shows in the lineup at t: last week's (its result until it is live) and this week's.
export const voteWeeks = t => { const wk = lbWeek(t); return [weekAdd(wk, -1), wk]; };
// The votes' words for when (this phone's view; New York's times): "Sunday 12 PM".
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const dayHour = v => `${DAYS[v.d]} ${v.h % 12 || 12} ${v.h < 12 ? 'AM' : 'PM'}`;
export const VOTE_DAYS = DAYS;
