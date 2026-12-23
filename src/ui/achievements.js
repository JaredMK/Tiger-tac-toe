// The Game Center achievements (December 2026): what each is worth and how far a player's stats have got them. Pure.
// Counted from the numbers the account already keeps (net/statscache.js fetchOwnStats), so games played before the
// achievements existed count too. Every win counts, against the computer as well (Jared's choice).
//
// `id` is permanent: App Store Connect never lets one be changed or reused. `title`, `todo` (before it is earned),
// `done` (after) and `points` are what is typed there (docs/game-center.md, held to this file by its test);
// 1,000 points is Apple's most for one game, 100 for one achievement.
import { viewMinis, viewRec, viewSides, games } from './pstats.js';
import { readStats } from '../core/playerstats.js';

export const ACH_PREFIX = 'tictacchaos.';
const wins = (d, view) => viewRec(d.user, d.local, view).wins;
const ps = d => readStats(d.user && d.user.ps);
export const ACHIEVEMENTS = [
  { id: 'first_win', points: 10, goal: 1, title: 'First Win', todo: 'Win a match.', done: 'You won a match.', of: d => wins(d, 'all') },
  // (rnd: matches started with a random opponent, functions/index.js makeGame; Find Match's finished ones from before it)
  { id: 'stranger_danger', points: 10, goal: 1, title: 'Stranger Danger', todo: 'Start a game with a random opponent.', done: 'You started a game with a random opponent.', of: d => (Number(d.user && d.user.rnd) || 0) + games(d.user) },
  { id: 'on_a_roll', points: 25, goal: 3, title: 'On a Roll', todo: 'Win 3 matches in a row.', done: 'You won 3 matches in a row.', of: d => ps(d).sb },
  { id: 'unstoppable', points: 50, goal: 5, title: 'Unstoppable', todo: 'Win 5 matches in a row.', done: 'You won 5 matches in a row.', of: d => ps(d).sb },
  { id: 'untouchable', points: 100, goal: 10, title: 'Untouchable', todo: 'Win 10 matches in a row.', done: 'You won 10 matches in a row.', of: d => ps(d).sb },
  { id: 'shutout', points: 50, goal: 1, title: 'Shutout', todo: 'Win without your opponent getting a square.', done: 'You won without your opponent getting a square.', of: d => ps(d).so },
  { id: 'comeback', points: 50, goal: 1, title: 'Comeback', todo: 'Win after your opponent reached match point first.', done: 'You won after your opponent reached match point first.', of: d => ps(d).cb },
  { id: 'x_factor', points: 50, goal: 10, title: 'X Factor', todo: 'Win 10 matches as X.', done: 'You won 10 matches as X.', of: d => viewSides(d.user, d.local, 'all').X.wins },
  { id: 'o_yeah', points: 50, goal: 10, title: 'O Yeah', todo: 'Win 10 matches as O.', done: 'You won 10 matches as O.', of: d => viewSides(d.user, d.local, 'all').O.wins },
  { id: 'every_which_way', points: 75, goal: 8, title: 'Every Which Way', todo: 'Win on all 8 lines of the board.', done: 'You won on all 8 lines of the board.', of: d => ps(d).ln.filter(Boolean).length },
  { id: 'jack_of_all_games', points: 75, goal: 25, title: 'Jack of All Games', todo: 'Win a square in 25 different mini-games.', done: 'You won a square in 25 different mini-games.', of: d => viewMinis(d.user, d.local, 'all').filter(m => m.won).length },
  { id: 'human_touch', points: 50, goal: 10, title: 'Human Touch', todo: 'Win 10 matches against people.', done: 'You won 10 matches against people.', of: d => wins(d, 'online') },
  { id: 'rivals', points: 50, goal: 5, title: 'Rivals', todo: 'Beat 5 different people.', done: 'You beat 5 different people.', of: d => (d.oppsAll || []).filter(o => o && o.wins).length },
  { id: 'regular', points: 50, goal: 100, title: 'Regular', todo: 'Finish 100 matches.', done: 'You finished 100 matches.', of: d => games(viewRec(d.user, d.local, 'all')) },
  { id: 'chaos_champion', points: 75, goal: 50, title: 'Chaos Champion', todo: 'Win 50 matches.', done: 'You won 50 matches.', of: d => wins(d, 'all') },
];
// How far along each is, as Game Center takes it: { 'tictacchaos.first_win': 100, … }, whole percents, the untouched ones left out.
export function achievementProgress(d) {
  const out = {};
  if (!d || !d.user) return out;
  for (const a of ACHIEVEMENTS) {
    const n = Math.min(a.goal, Math.max(0, a.of(d) || 0)), pct = Math.floor(100 * n / a.goal);
    if (pct) out[ACH_PREFIX + a.id] = pct;
  }
  return out;
}
