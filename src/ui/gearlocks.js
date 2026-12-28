// Locked accessories (28 December 2026, Jared: a challenge on every piece, and hard ones): a member wears a piece once its
// challenge here is done. What a player had on when this arrived is theirs for good (gearKeep/{uid}, written once by
// scripts/backfill-gearkeep.js), and a piece worn is never locked for its wearer.
// Every challenge is counted from the stats an account already keeps (net/statscache.js fetchOwnStats, as Game Center's
// achievements are), all of them numbers that only grow: games played before count, and a piece earned stays earned.
// Held on the phone alone: the rules take any piece from a member (a look is only a look). Pure.
import { viewMinis, viewRec, viewSides, games } from './pstats.js';
import { readStats } from '../core/playerstats.js';
import { GEAR_ITEMS } from './gear.js';

const ps = d => readStats(d.user && d.user.ps);
const rec = (d, view) => viewRec(d.user, d.local, view);
const s = (n, one, many) => (n === 1 ? one : many.replace('#', n));
// The kinds of challenge: its words for a goal of n, and how many the player has.
const KINDS = {
  play: [n => s(n, 'Finish a match', 'Finish # matches'), d => games(rec(d, 'all'))],
  win: [n => s(n, 'Win a match', 'Win # matches'), d => rec(d, 'all').wins],
  people: [n => s(n, 'Win a match against a person', 'Win # matches against people'), d => rec(d, 'online').wins],
  random: [n => s(n, 'Play a game against a random opponent', 'Play # games against random opponents'), d => (Number(d.user && d.user.rnd) || 0) + games(d.user)],   // (as Stranger Danger: ui/achievements.js)
  rivals: [n => s(n, 'Beat another player', 'Beat # different players'), d => (d.oppsAll || []).filter(o => o && o.wins).length],
  row: [n => `Win ${n} matches in a row`, d => ps(d).sb],
  asX: [n => `Win ${n} matches as X`, d => viewSides(d.user, d.local, 'all').X.wins],
  asO: [n => `Win ${n} matches as O`, d => viewSides(d.user, d.local, 'all').O.wins],
  minis: [n => `Win ${n} different mini-games`, d => viewMinis(d.user, d.local, 'all').filter(m => m.won).length],
  squares: [n => `Win ${n} mini-games`, d => viewMinis(d.user, d.local, 'all').reduce((t, m) => t + m.won, 0)],
  lines: [n => (n === 8 ? 'Win on all 8 lines of the board' : `Win on ${n} different lines of the board`), d => ps(d).ln.filter(Boolean).length],
  shutout: [n => s(n, 'Win a match without your opponent getting a square', 'Win # matches without your opponent getting a square'), d => ps(d).so],
  comeback: [n => s(n, 'Win after your opponent reaches match point first', 'Win # times after your opponent reaches match point first'), d => ps(d).cb],
};
// (Jared's own: wizard, chef, fedora, snapback, pompadour, bucket, glasses, shades; the rest set to match them)
export const GEAR_CHALLENGES = {
  tophat: ['win', 50], cowboy: ['random', 10], beanie: ['play', 50], wizard: ['win', 100], chef: ['minis', 20],
  fedora: ['comeback', 5], flatcap: ['people', 25], snapback: ['lines', 8], pompadour: ['row', 5], bucket: ['asO', 100],
  glasses: ['play', 100], shades: ['rivals', 10], monocle: ['shutout', 5], stars: ['row', 7], goggles: ['squares', 250],
  aviators: ['asO', 50], rounds: ['random', 25], browline: ['minis', 15], visor: ['comeback', 10], slims: ['rivals', 5],
  scarf: ['win', 25], bowtie: ['asX', 25], necktie: ['play', 200], bandana: ['random', 15], chain: ['win', 200],
  collar: ['asX', 100], headphones: ['lines', 6], bolo: ['rivals', 3], turtleneck: ['shutout', 10],
  mitts: ['play', 25], boxing: ['people', 50], gloves: ['minis', 10], poms: ['win', 20], foam: ['row', 6],
  fingerless: ['comeback', 3], driving: ['random', 5], drumsticks: ['lines', 5], mic: ['rivals', 15], horns: ['squares', 500],
  boots: ['people', 10], sneakers: ['play', 75], skates: ['squares', 100], flippers: ['shutout', 3], slippers: ['asO', 25],
  hightops: ['win', 75], western: ['random', 50], biker: ['row', 10], twotone: ['asX', 50], platforms: ['play', 300],
};
export const challengeText = id => { const c = GEAR_CHALLENGES[id]; return c ? KINDS[c[0]][0](c[1]) : ''; };
// How far along (never past the goal); null while the stats are not in.
export function challengeCount(id, d) {
  const c = GEAR_CHALLENGES[id];
  if (!c || !d || !d.user) return null;
  return Math.min(c[1], Math.max(0, Math.floor(KINDS[c[0]][1](d)) || 0));
}

// What still stands between this player and a piece ({ text, n, goal }), null when it is theirs to wear: on already
// (`look`), kept for good (`keep`, { id: true }), or earned.
export function lockOn(id, look, d, keep) {
  const it = GEAR_ITEMS[id];
  if (!it || (look && look[it.spot] === id) || (keep && keep[id] === true)) return null;
  const n = challengeCount(id, d), goal = GEAR_CHALLENGES[id][1];
  return n !== null && n >= goal ? null : { text: challengeText(id), n, goal };
}
