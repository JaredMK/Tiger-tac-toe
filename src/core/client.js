// The client: which version of the game a phone runs, and on what (the web page, the iOS app). Every server call and
// device event carries it ({ v, p }: net/connect.js call, net/tracking.js). Shared with the server: a match deals only
// the mini-games both players' clients have (a game's meta.js minVersion) and that are on for both their platforms
// (the admin's per-platform release switch, releases/platform/{p}/{type} false), and a client older than the admin's
// minimum for its platform (config/clients { web, ios }) is told to update instead of playing; one older than the
// minimum for playing people (config/online { web, ios }) keeps the computer and starts no new match with a person.
import { GAMES } from '../games/index.js';

// This code's version. The web page is always the latest (it is served from this commit); the app carries the version
// it was built with, so bump this (major.minor.patch) whenever a change needs a newer client: a new mini-game (its
// meta.js minVersion is then this), or a change to a game's moves or records an older client could not play.
export const CLIENT_VERSION = '1.77.0';   // (1.77.0: Long Shot's faster flight; 1.76.0: Shut the Box can be won with tiles still open; 1.75.0: Top Cup's cups stay where they are put; 1.74.0: Gumball Guess's points by color count; 1.73.0: History Line's 900 events; 1.72.0: Chase Around's passed card; 1.71.0: Palette Duel; 1.70.0: Long Shot's bouncier course and two-tap launch; 1.69.0: Long Shot; 1.68.0: Drop a Pin's new photo every guess; 1.67.0: Bunch Pop, Triple Up; 1.66.0: Roll Four, Thin Ice, Tippy Plank, King of the Ring, Water Works, Knockout, Balloon Launch, Tall Order, Echo's bet, Shelves' wheel; 1.65.0: Letter Hive's 204 letter sets; 1.64.0: ABC Tac Toe; 1.63.0: Hippo Gobble's bites that count for the other player; 1.62.0: Marble Toss's roll from any edge; 1.61.0: Fruit Merge first to 25 points; 1.60.0: Top Cup and Stack Trail; 1.59.0: Hippo Gobble's straight lunge; 1.58.0: ten judge-by-eye games; 1.57.0: Pizza Chef; 1.56.0: Drop a Pin; 1.55.0: Squad Up and Beam Down; 1.54.0: Chase Around; 1.53.0: typed chat in online matches; 1.52.0: small Blocks excludes solid 2x2 offers; 1.51.0: Treasure Keys follows the match turn; 1.50.0: Block Drop two-row attacks and Hold; 1.49.0: Block Drop junk-row battle and Mystery Face questions; 1.48.0: Minus One vs computer and 6x6 Blocks; 1.47.0: Red Light Green Light, Minus One and Treasure Keys; 1.46.0: Five Letters last-guess lockout and draw; 1.45.0: Stop Watch and Page Turner; 1.44.0: Coin Flip Race, Blocks, Color Wars, and Paintball reworked: covers that fall, v 2; 1.43.0: Play Human: daily codes and Daily Random, a code game starting as the friend joins; 1.42.0: daily games, a day a move (core/timer.js 'd1'), and the list of them; 1.40.0: Block Drop's seven four-cell pieces, Marble Toss's roll (a marble drops into the first hole it passes slowly enough), Rhythm Tap's tracks; 1.39.0: Reversi, Paintball, History Line, Road Hop; 1.38.0: Mole Bonk, and Brick Break's target-brick race; 1.37.0: Hibachi Chef; 1.36.0: Hot Potato, the bomb that ticks after every board turn; 1.35.0: Door Drop without memory aids; 1.34.0: Maze Runner's energy per turn; 1.33.0: Door Drop's fixed door links and Barrel Launch's wider spacing; 1.32.0: Barrel Launch and Door Drop; Maze Runner's win, Puzzle Build's flat edges; 1.31.0: Road Race's crash keeps the lap's progress, the next attempt setting off where the car left the road; with it this batch's other rule changes: Letter Hive's new letters every turn at Go!, Mancala Race's sweep, Puzzle Build's options, Treasure Hunt's hint difficulty, Castle Smash's camera intro, Glass Bridge's finish on the far bank; 1.30.0: six new games: Split It, Gem Swap, Castle Smash, Tank Duel, Puzzle Build, Letter Hive; Road Race's circuit and steering wheel; 1.29.0: Dice Combo's sorted dice, Fruit Reels' 3x3 window, Glass Bridge's fall back to the start, Bin Shot and Mahjong reworked; 1.28.0: Number Shuffle in place of Number Target; 1.27.0: Maze Runner's bigger, harder mazes and its one-runner mode; 1.26.0: Key Drop; 1.25.0: the 12 more games: Heads or Tails, Point Roll, Marble Toss, Shuffleboard, Bin Shot, Darts Cricket, Fruit Slice, Rhythm Tap, Road Race, Block Drop, Number Target, Trail Race; 1.24.0: the 13 new games: Pig, Glass Bridge, Slot Machine, Home Run Derby, Maze Runner, Shape Split, Mystery Face, Mahjong, Peg Jump Race, Twist Five, Mancala Race, Wall Race, Target Practice; 1.23.0: Backgammon Lite v 4, hits on every point, the last too; 1.22.0: Shell Game; 1.21.0: Word Tiles' 11x11 board; 1.20.0: the December 2026 iOS build, the app brought in line with the web: every game's minVersion audited against its rules; 1.19.0: Backgammon Lite's bar: a hit piece waits off the board and comes back in first; 1.18.0: Coin Pusher's faster machine, settle-based end, still between turns, instant win; 1.17.0: Coin Pusher's one shared machine, each coin its owner's; 1.16.0: Thirty-One's rework: one deck of 32 and one pile for both, private hands; 1.15.0: Mini Golf's terrain, Bowling's three sweeps, Rock Paper Scissors without the deck, Coin Pusher's longer settle, Sniff's 8-way distance; 1.14.0: Bullseye's two-tap aim again, a move { x, y } where 1.13.0's was the flick; 1.13.0: the physics and skill polish: Pinball's new table and flippers, and any of Bowling, Bullseye, Pool whose moves changed; 1.12.0: Backgammon Lite's turn sent whole, { steps }; 1.11.0: Rummy Lite and Word Tiles shared, their hands on the per-side channel; 1.10.0: Poker Hands, Thirty-One, Rummy Lite, Claw Machine, Hook-a-Duck, Coin Pusher, Word Tiles; 1.9.0: Rock Paper Scissors, Backgammon Lite's new start, home zone and doubles; 1.8.0: Snake's bombs, growth and food counts, and every skill game's attempt time limit; 1.7.0: Seating's new rules and records; 1.3.0, November 2026: Apple Pick; 1.4.0: Risky Spins deals two wheels, which an older client's view could not draw; 1.5.0: the November 2026 batch of new games; 1.6.0: Muncher's new maze, spooks and move shape)
export const PLATFORMS = ['web', 'ios'];
// A client that says nothing (a page from before versions) is the web page at the first version.
export const BASE_CLIENT = Object.freeze({ v: '1.0.0', p: 'web' });

const VER = /^\d{1,4}(\.\d{1,4}){0,2}$/;
export const versionOk = v => typeof v === 'string' && VER.test(v);
// -1, 0 or 1: a before, the same as, or after b (missing parts are 0: '1.2' is '1.2.0').
export function cmpVersion(a, b) {
  const pa = String(a).split('.').map(Number), pb = String(b).split('.').map(Number);
  for (let i = 0; i < 3; i++) { const x = pa[i] || 0, y = pb[i] || 0; if (x !== y) return x < y ? -1 : 1; }
  return 0;
}
// A client as reported, checked: an unknown platform is the web, a version that is not one is the first.
export function normClient(c) {
  const o = c && typeof c === 'object' ? c : {};
  return { v: versionOk(o.v) ? o.v : BASE_CLIENT.v, p: PLATFORMS.includes(o.p) ? o.p : BASE_CLIENT.p };
}
export const minVersionOf = t => (GAMES[t] && versionOk(GAMES[t].meta.minVersion) ? GAMES[t].meta.minVersion : BASE_CLIENT.v);
export const clientHas = (client, t) => cmpVersion(normClient(client).v, minVersionOf(t)) >= 0;
// The mini-games of a match (its squares' and its list's, which a reset deals from) this client lacks: unknown to it
// altogether, or newer than it (meta.js minVersion). Never for a match dealt for this client (makeGame deals only what both
// clients have), but a client can be older than it was (the app reinstalled older, an old page from a cache) and resume
// a match dealt for the newer one: the page then shows the stale screen instead of the match (ui/screens/stale.js).
export function lackedTypes(client, st) {
  const types = new Set();
  for (const q of (st && Array.isArray(st.squares) ? st.squares : [])) if (q && q.mini && typeof q.mini.type === 'string') types.add(q.mini.type);
  for (const t of (st && Array.isArray(st.games) ? st.games : [])) if (typeof t === 'string') types.add(t);
  return [...types].filter(t => !GAMES[t] || !clientHas(client, t));
}
// The admin's per-platform switch: a game the admin has turned off for a platform (only ever off: a game is on for a
// platform while it is released at all and its switch there is not false).
export function platformOff(t, releases, p) {
  const pl = releases && releases.platform && typeof releases.platform === 'object' ? releases.platform[p] : null;
  return !!(pl && typeof pl === 'object' && pl[t] === false);
}
// The games of `types` every one of these clients may be dealt (a bot is no client: leave it out).
export function clientTypes(types, clients, releases) {
  const cs = (clients || []).map(normClient);
  return types.filter(t => cs.every(c => clientHas(c, t) && !platformOff(t, releases, c.p)));
}
// The admin's minimum version per platform (config/clients), checked: { web, ios }, each a version or null (none).
export function normMins(raw) {
  const o = raw && typeof raw === 'object' ? raw : {}, out = {};
  for (const p of PLATFORMS) out[p] = versionOk(o[p]) ? o[p] : null;
  return out;
}
// Too old to play: below the admin's minimum for its platform.
export function needsUpdate(client, mins) {
  const c = normClient(client), m = normMins(mins)[c.p];
  return !!m && cmpVersion(c.v, m) < 0;
}
