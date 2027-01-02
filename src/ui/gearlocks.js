// Locked accessories (28 December 2026, Jared: a challenge on every piece, and hard ones): a member wears a piece once its
// challenge here is done. What a player had on when this arrived is theirs for good (gearKeep/{uid}, written once by
// scripts/backfill-gearkeep.js), and a piece worn is never locked for its wearer.
// Every challenge is counted from the stats an account already keeps (net/statscache.js fetchOwnStats, as Game Center's
// achievements are), all of them numbers that only grow: games played before count, and a piece earned stays earned.
// Held on the phone alone: the rules take any piece from a member (a look is only a look). Pure.
import { viewMinis, viewRec, viewSides, games } from './pstats.js';
import { LINE_NAMES, readStats } from '../core/playerstats.js';
import { GAMES } from '../games/index.js';
import { GEAR_ITEMS } from './gear.js';

const ps = d => readStats(d.user && d.user.ps);
const rec = (d, view) => viewRec(d.user, d.local, view);
const s = (n, one, many) => (n === 1 ? one : many.replace('#', n));
const minis = d => viewMinis(d.user, d.local, 'all');
const opps = d => (d.oppsAll || []).filter(Boolean);
const won = (d, ...at) => at.reduce((t, i) => t + ps(d).h[i].w, 0);        // squares won at these positions of the board
const keys = o => Object.keys(o && typeof o === 'object' ? o : {}).length;
const JARHEAD = ['jarhead', 'alien'];                                       // (Jared's two accounts)
// The kinds of challenge: its words for a goal of n (and its third part), and how many the player has. None names a
// mini-game: one can be voted out of the lineup (28 December 2026, Jared); `kind` counts every luck, skill or brain one.
const KINDS = {
  play: [n => `Finish ${n} matches`, d => games(rec(d, 'all'))],
  win: [n => `Win ${n.toLocaleString('en-US')} matches`, d => rec(d, 'all').wins],
  people: [n => `Win ${n} matches against people`, d => rec(d, 'online').wins],
  random: [n => `Play ${n} games against random opponents`, d => (Number(d.user && d.user.rnd) || 0) + games(d.user)],   // (as Stranger Danger: ui/achievements.js)
  rivals: [n => `Beat ${n} different players`, d => opps(d).filter(o => o.wins).length],
  revenge: [n => `Beat ${n} players who have beaten you`, d => opps(d).filter(o => o.wins && o.losses).length],
  rival: [n => `Beat the same player ${n} times`, d => Math.max(0, ...opps(d).map(o => Number(o.wins) || 0))],
  invite: [n => s(n, 'Invite a friend who joins your game', 'Invite # friends who join your games'), d => keys(d.user && d.user.inv)],          // (users/{uid}/inv: functions/index.js autoStart)
  vote: [n => s(n, 'Vote in a weekly vote', 'Vote in # different weekly votes'), d => keys(d.user && d.user.voted)],                             // (users/{uid}/voted/{week}: functions/index.js voteCast)
  opponents: [n => `Play against ${n} different players`, d => opps(d).filter(games).length],
  rowPeople: [n => `Win ${n} matches in a row against people`, d => readStats(d.user && d.user.pso).sb],
  draws: [n => s(n, 'Finish a match in a draw', 'Finish # matches in a draw'), d => rec(d, 'all').draws],
  row: [n => `Win ${n} matches in a row`, d => ps(d).sb],
  asO: [n => `Win ${n} matches as O`, d => viewSides(d.user, d.local, 'all').O.wins],
  both: [n => `Win ${n} matches as X and ${n} as O`, d => { const v = viewSides(d.user, d.local, 'all'); return Math.min(v.X.wins, v.O.wins); }],
  minis: [n => `Win ${n} different mini-games`, d => minis(d).filter(m => m.won).length],
  master: [n => `Win ${n} different mini-games 10 times each`, d => minis(d).filter(m => m.won >= 10).length],
  squares: [n => `Win ${n} mini-games`, d => minis(d).reduce((t, m) => t + m.won, 0)],
  kind: [(n, k) => `Win ${n} ${k} mini-games`, (d, k) => minis(d).reduce((t, m) => t + (GAMES[m.t].meta.category === k ? m.won : 0), 0)],
  same: [n => `Win the same mini-game ${n} times`, d => Math.max(0, ...minis(d).map(m => m.won))],
  lines: [n => (n === 8 ? 'Win on all 8 lines of the board' : `Win on ${n} different lines of the board`), d => ps(d).ln.filter(Boolean).length],
  diag: [n => `Win on a diagonal ${n} times`, d => ps(d).ln[6] + ps(d).ln[7]],
  across: [(n, k) => `Win ${n} matches with the ${LINE_NAMES[k].toLowerCase()}`, (d, k) => ps(d).ln[k]],
  threes: [n => `Win ${n} matches with three in a row`, d => ps(d).lw],
  center: [n => `Win the center square ${n} times`, d => won(d, 4)],
  corners: [n => `Win ${n} corner squares`, d => won(d, 0, 2, 6, 8)],
  edges: [n => `Win ${n} side squares (not corners)`, d => won(d, 1, 3, 5, 7)],
  starts: [n => (n === 9 ? 'Make your first move on each of the 9 squares' : `Make your first move on ${n} different squares`), d => ps(d).o.filter(Boolean).length],
  sweep: [n => `Win every square on the board ${n} times`, d => Math.min(...ps(d).h.map(q => q.w))],
  shutout: [n => `Win ${n} matches where your opponent gets no squares`, d => ps(d).so],
  shutPeople: [n => `Win ${n} matches against people who get no squares`, d => readStats(d.user && d.user.pso).so],
  comeback: [n => `Win ${n} times after your opponent reaches match point first`, d => ps(d).cb],
  // (the three below: shiny colors. Crowned by the server as each New York day and week ends: functions/index.js crown)
  topDay: [n => s(n, 'Be #1 on the All time leaderboard at the end of a day', 'Be #1 on the All time leaderboard at the end of # days'), d => keys(d.user && d.user.top && d.user.top.day)],
  topWeek: [n => s(n, 'Finish a week #1 on the This week leaderboard', 'Finish # weeks #1 on the This week leaderboard'), d => keys(d.user && d.user.top && d.user.top.week)],
  jarhead: [() => 'Beat Jarhead, who made this game', d => opps(d).filter(o => o.wins && JARHEAD.includes(String(o.name).toLowerCase())).length],
  point: [n => `Reach match point first and win, ${n} times`, d => ps(d).mp.w],
};
// Each piece's kind, goal and, for `kind`, which (`across`: the line, core/playerstats.js LINES).
// (Jared's own: wizard, chef, fedora, snapback, pompadour, bucket, glasses, shades; rounds and aviators as he swapped them.
// The rest: as few alike as can be, fitted to the piece: 28 December 2026, Jared found the first ones repetitive.)
export const GEAR_CHALLENGES = {
  tophat: ['shutout', 10], cowboy: ['invite', 3], beanie: ['center', 50], wizard: ['win', 100], chef: ['minis', 20],
  fedora: ['comeback', 5], flatcap: ['vote', 2], snapback: ['lines', 8], pompadour: ['row', 5], bucket: ['asO', 100],
  glasses: ['play', 100], shades: ['rivals', 10], monocle: ['kind', 50, 'brain'], stars: ['shutout', 5], goggles: ['starts', 9],
  aviators: ['asO', 50], rounds: ['random', 25], browline: ['opponents', 15], visor: ['across', 10, 0], slims: ['sweep', 10],
  scarf: ['across', 10, 4], bowtie: ['vote', 1], necktie: ['vote', 5], bandana: ['rival', 10], chain: ['win', 200],
  collar: ['rowPeople', 5], headphones: ['master', 5], bolo: ['draws', 3], turtleneck: ['shutPeople', 3],
  mitts: ['same', 50], boxing: ['people', 50], gloves: ['kind', 100, 'luck'], poms: ['invite', 1], foam: ['row', 7],
  fingerless: ['edges', 100], driving: ['threes', 75], drumsticks: ['point', 25], mic: ['revenge', 5], horns: ['squares', 500],
  boots: ['across', 10, 2], sneakers: ['play', 200], skates: ['diag', 20], flippers: ['corners', 100], slippers: ['draws', 1],
  hightops: ['kind', 50, 'skill'], western: ['comeback', 10], biker: ['row', 10], twotone: ['both', 50], platforms: ['invite', 5],
};
// The colors (January 2027, Jared; ui/colors.js): each one plain and shiny ('blue*'), red everyone's from the start. Hard
// ones, the shiny ones harder still and out of the ordinary.
export const COLOR_CHALLENGES = {
  'red*': ['win', 1000],
  yellow: ['asO', 250], 'yellow*': ['topDay', 1],
  blue: ['rivals', 25], 'blue*': ['topWeek', 1],
  green: ['people', 250], 'green*': ['rowPeople', 20],
  purple: ['comeback', 25], 'purple*': ['shutPeople', 100],
  pink: ['master', 15], 'pink*': ['jarhead', 1],
};
const challengeOf = id => GEAR_CHALLENGES[id] || COLOR_CHALLENGES[id];
export const challengeText = id => { const c = challengeOf(id); return c ? KINDS[c[0]][0](c[1], c[2]) : ''; };
// How far along (never past the goal); null while the stats are not in.
export function challengeCount(id, d) {
  const c = challengeOf(id);
  if (!c || !d || !d.user) return null;
  return Math.min(c[1], Math.max(0, Math.floor(KINDS[c[0]][1](d, c[2])) || 0));
}

// What still stands between this player and a piece ({ text, n, goal }), null when it is theirs to wear: on already
// (`look`), kept for good (`keep`, { id: true }), or earned.
export function lockOn(id, look, d, keep) {
  const it = GEAR_ITEMS[id];
  if (!it || (look && look[it.spot] === id) || (keep && keep[id] === true)) return null;
  const n = challengeCount(id, d), goal = GEAR_CHALLENGES[id][1];
  return n !== null && n >= goal ? null : { text: challengeText(id), n, goal };
}
// The same for a color ('blue', 'blue*'): `on` the one in use, theirs already.
export function colorLock(id, on, d) {
  const c = COLOR_CHALLENGES[id];
  if (!c || id === on) return null;
  const n = challengeCount(id, d);
  return n !== null && n >= c[1] ? null : { text: challengeText(id), n, goal: c[1] };
}
