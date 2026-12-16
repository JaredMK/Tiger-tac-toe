// The leaderboard (December 2026, Jared's choices): pure rules shared by the page and the server.
//   All time: the Elo rating (skill/{uid}, start 1000, K 32: functions/serverRules.js skillUpdate), moved by every finished
//   online game between two players with accounts (live, daily, random, friends; never the computer, a bot, Same phone or
//   Super Chaos). A player is listed once they have LB_MIN rated games and only while their last one is under LB_IDLE_MS
//   old (the rating is kept; one game brings them back).
//   This week: wins against people this week, the week a New York ISO week (Monday 00:00 to Sunday 24:00 New York time).
//   The admin may limit the games a week between the same two players that count (admin/config/lb/cap, Settings'
//   Leaderboard card; lbPair/{week}/{pair} counts them); none set, or 0, counts every game (Jared, 2026-12-15).
//   Rows: lbAll/{uid} { name, elo, n, at }, lbWeek/{week}/{uid} { name, w, l, d } (public to the signed in);
//   lbMine/{uid} { wk, w, l, d, n, at, elo } (the owner's; the server's copy, so a player who hides and shows again keeps it).
//   A player can hide from both boards (Settings: prefs/{uid}/lb false, functions/index.js lbShow).
export const LB_MIN = 1;                          // rated games before the All time board lists a player (Jared, December 2026: one game is enough; was 5)
export const LB_IDLE_MS = 30 * 86400000;          // no rated game for this long: off the All time board (rating kept)
export const LB_CAP = 0;                          // the default limit on games a week between the same two players: 0 = none
export const LB_CAP_MAX = 50;
// The limit as set (admin/config/lb/cap): a whole number 1 to LB_CAP_MAX, else no limit (0).
export function lbCapOf(v) { return Number.isInteger(v) && v >= 1 && v <= LB_CAP_MAX ? v : LB_CAP; }
export const LB_TOP = 50;                         // rows shown on each board

const NY = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' });
const pad = n => String(n).padStart(2, '0');
function nyDate(t) {
  const o = {};
  for (const x of NY.formatToParts(new Date(t))) if (x.type !== 'literal') o[x.type] = Number(x.value);
  return { y: o.year, m: o.month, d: o.day };
}
// The week a moment falls in, as 'YYYY-Www' (the ISO week of its New York day; the same key as the admin's stats).
export function lbWeek(t) {
  const { y, m, d } = nyDate(t);
  const th = new Date(Date.UTC(y, m - 1, d));
  th.setUTCDate(th.getUTCDate() + 4 - (th.getUTCDay() || 7));
  const y0 = new Date(Date.UTC(th.getUTCFullYear(), 0, 1));
  return `${th.getUTCFullYear()}-W${pad(Math.ceil(((th - y0) / 86400000 + 1) / 7))}`;
}
// Days until the week turns over (midnight starting Monday, New York), for "resets in 3 days": 1 on a Sunday, 7 on a Monday.
export function lbDaysLeft(t) {
  const { y, m, d } = nyDate(t);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();   // 0 Sunday … 6 Saturday
  return dow === 1 ? 7 : (8 - dow) % 7;
}
// The week's days (Monday to Sunday, New York) as "12/14 – 12/20", for This week's caption.
export function lbWeekRange(t) {
  const { y, m, d } = nyDate(t);
  const day = new Date(Date.UTC(y, m - 1, d)), back = (day.getUTCDay() + 6) % 7;
  const mon = new Date(day - back * 86400000), sun = new Date(mon.getTime() + 6 * 86400000);
  const md = x => `${x.getUTCMonth() + 1}/${x.getUTCDate()}`;
  return `${md(mon)} – ${md(sun)}`;
}
// The two players' key for the weekly cap (order-free).
export const lbPairKey = (a, b) => (a < b ? `${a}_${b}` : `${b}_${a}`);
// A player's own tally after one counted game (res 'win' | 'loss' | 'draw'): a new week starts it at 0-0-0.
export function lbMineAfter(mine, res, elo, t) {
  const m = mine && typeof mine === 'object' ? mine : {};
  const wk = lbWeek(t), same = m.wk === wk;
  return {
    wk, w: (same ? m.w || 0 : 0) + (res === 'win' ? 1 : 0), l: (same ? m.l || 0 : 0) + (res === 'loss' ? 1 : 0), d: (same ? m.d || 0 : 0) + (res === 'draw' ? 1 : 0),
    n: (m.n || 0) + 1, at: t, elo,
  };
}
// The public rows a tally gives (null: not listed). `shown`: the player has not hidden from the boards.
// This week's win rate, whole percent of the games played (draws count as played); null with none.
export function lbPct(r) {
  const n = (r.w || 0) + (r.l || 0) + (r.d || 0);
  return n ? Math.round(100 * (r.w || 0) / n) : null;
}
export function lbRows(name, mine, shown, t) {
  if (!shown || !mine || !name) return { all: null, week: null };
  return {
    all: mine.n >= LB_MIN ? { name, elo: mine.elo, n: mine.n, at: mine.at } : null,
    week: mine.wk === lbWeek(t) ? { name, w: mine.w || 0, l: mine.l || 0, d: mine.d || 0 } : null,
  };
}
// Ranked rows from what was read ({ uid: row }): All time by rating, the idle and the too-new left out; This week by wins,
// then fewer losses. Equal figures share a rank. Each row gains uid and rank.
export function lbRank(rows, kind, t) {
  let list = Object.entries(rows || {}).filter(([, r]) => r && typeof r.name === 'string').map(([uid, r]) => Object.assign({ uid }, r));
  if (kind === 'all') {
    list = list.filter(r => Number.isFinite(r.elo) && (r.n || 0) >= LB_MIN && t - (r.at || 0) < LB_IDLE_MS);
    list.sort((a, b) => b.elo - a.elo || (b.n || 0) - (a.n || 0) || (a.name < b.name ? -1 : 1));
    list.forEach((r, i) => { r.rank = i && list[i - 1].elo === r.elo ? list[i - 1].rank : i + 1; });
  } else {
    list = list.filter(r => (r.w || 0) + (r.l || 0) + (r.d || 0) > 0);
    list.sort((a, b) => (b.w || 0) - (a.w || 0) || (a.l || 0) - (b.l || 0) || (a.name < b.name ? -1 : 1));
    list.forEach((r, i) => { const p = list[i - 1]; r.rank = i && (p.w || 0) === (r.w || 0) && (p.l || 0) === (r.l || 0) ? p.rank : i + 1; });
  }
  return list;
}
