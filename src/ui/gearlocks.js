// Locked accessories (27 December 2026, Jared: a piece nobody wears yet is won by playing): every piece has a challenge
// here, and only the pieces in config/gearLocks ({ wizard: true, … }) ask for theirs; the rest are any member's to wear.
// The list is each environment's own and written by the server alone (functions/index.js gearLock), which counts who
// wears what in production first and never locks a piece somebody has on; a piece worn here anyway stays wearable.
// Every challenge is counted from the stats an account already keeps (net/statscache.js fetchOwnStats, as Game Center's
// achievements are), all of them numbers that only grow: games played before count, and a piece earned stays earned.
// Held on the phone alone: the rules take any piece from a member (a look is only a look). Pure but for the kept copy.
import { viewMinis, viewRec, viewSides, games } from './pstats.js';
import { readStats } from '../core/playerstats.js';
import { KEY } from './config.js';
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
export const GEAR_CHALLENGES = {
  tophat: ['win', 25], cowboy: ['random', 1], beanie: ['play', 10], wizard: ['lines', 8], chef: ['minis', 10],
  fedora: ['comeback', 1], flatcap: ['play', 25], snapback: ['win', 10], pompadour: ['row', 3], bucket: ['asO', 5],
  glasses: ['play', 5], shades: ['people', 5], monocle: ['shutout', 1], stars: ['row', 5], goggles: ['minis', 15],
  aviators: ['random', 5], rounds: ['asO', 10], browline: ['minis', 12], visor: ['comeback', 3], slims: ['rivals', 3],
  scarf: ['win', 3], bowtie: ['asX', 5], necktie: ['play', 50], bandana: ['random', 3], chain: ['win', 50],
  collar: ['asX', 10], headphones: ['lines', 5], bolo: ['rivals', 2], turtleneck: ['shutout', 3],
  mitts: ['play', 3], boxing: ['people', 10], gloves: ['minis', 5], poms: ['win', 5], foam: ['row', 4],
  fingerless: ['comeback', 2], driving: ['random', 2], drumsticks: ['lines', 3], mic: ['rivals', 5], horns: ['squares', 100],
  boots: ['people', 3], sneakers: ['play', 15], skates: ['squares', 50], flippers: ['shutout', 2], slippers: ['play', 20],
  hightops: ['win', 15], western: ['random', 10], biker: ['row', 7], twotone: ['asX', 20], platforms: ['play', 100],
};
export const challengeText = id => { const c = GEAR_CHALLENGES[id]; return c ? KINDS[c[0]][0](c[1]) : ''; };
// How far along (never past the goal); null while the stats are not in.
export function challengeCount(id, d) {
  const c = GEAR_CHALLENGES[id];
  if (!c || !d || !d.user) return null;
  return Math.min(c[1], Math.max(0, Math.floor(KINDS[c[0]][1](d)) || 0));
}

// The locks as the server has them, the last read kept on the device.
const LOCK_KEY = KEY + '.gearLocks';
const clean = v => Object.fromEntries(Object.keys(v && typeof v === 'object' ? v : {}).filter(id => v[id] === true && GEAR_CHALLENGES[id]).map(id => [id, true]));
export let gearLocks = (() => { try { return clean(JSON.parse(localStorage.getItem(LOCK_KEY) || 'null')); } catch (e) { return {}; } })();
export function setGearLocks(v) {   // true: something changed
  const next = clean(v), was = JSON.stringify(gearLocks);
  if (JSON.stringify(next) === was) return false;
  gearLocks = next;
  try { localStorage.setItem(LOCK_KEY, JSON.stringify(next)); } catch (e) { /* this visit only */ }
  return true;
}
// What still stands between this player and a piece ({ text, n, goal }), null when it is theirs to wear: not locked, on
// already (`look`), or earned.
export function lockOn(id, look, d) {
  const it = GEAR_ITEMS[id];
  if (!it || !gearLocks[id] || (look && look[it.spot] === id)) return null;
  const n = challengeCount(id, d), goal = GEAR_CHALLENGES[id][1];
  return n !== null && n >= goal ? null : { text: challengeText(id), n, goal };
}
