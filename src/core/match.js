// Setting up a match: the setup screen's choices, names and sides, the nine squares, a new match.
import { anyMove, newMini } from './minis.js';
import { needRng, randInt } from './random.js';
import { newTimer, timerSpec } from './timer.js';
import { other, PRACTICE_SQ } from './util.js';
import { levelOf } from './aiw.js';
import { PHYSICS, PHYS_TYPES, physicsReady } from '../games/shared/physics.js';
import { markCoins } from '../games/coins/rules.js';
import { triviaDeal, triviaReady } from '../games/trivia/rules.js';
import { PLACE_TYPES, NO_SAME_PHONE, SC_ONLY, TYPES } from '../games/index.js';

export const NAME_MAX = 12;
export function pickType(games, rng) { return games[randInt(rng, games.length)]; }
// How a square is dealt in this match (core/minis.js newMini opts): two people on one phone never play a race (core/race.js).
export const dealOpts = state => ({ shared: !!(state && state.setup && state.setup.vs === 'same' && !state.online), skip: (state && !state.online && state.skip) || undefined });   // (skip: the words dealt lately, core/recentwords.js)
export function newSquare(games, rng, opts) { return { owner: null, mini: newMini(pickType(games, rng), rng, opts) }; }
// The nine starting squares: nine different games when the match has nine or more to deal from (fewer:
// each square any of them, as ever).
// recent (November 2026, the rotation): the games this player was dealt lately, most recent first (ui/rotation.js); the
// nine come first from the games not among them, at random, then from the least recent of them, so a player with
// 18 games to deal from meets them all before the same nine come round again. None given: nine at random, as ever.
// A fixed board (the offline demo, scripts/build-demo.js: src/demo/main.js): the games in their squares, 0 to 8, the same
// every match, and a square that resets deals the same game again (a new one of it). Never set anywhere else: the page and
// the server deal at random as ever.
let FIXED = null;
export function setFixedBoard(layout) { FIXED = Array.isArray(layout) && layout.length === 9 && new Set(layout).size === 9 ? layout.slice() : null; }
export const fixedBoard = () => FIXED;
export function dealNine(games, rng, opts, recent) {
  if (FIXED && FIXED.every(t => games.includes(t))) return FIXED.map(t => ({ owner: null, mini: newMini(t, rng, opts) }));
  if (games.length < 9) return Array.from({ length: 9 }, () => newSquare(games, rng, opts));
  if (!Array.isArray(recent) || !recent.length) {               // (as ever: the seeded deals of the tests stay as they were)
    const bag = games.slice();
    return Array.from({ length: 9 }, () => ({ owner: null, mini: newMini(bag.splice(randInt(rng, bag.length), 1)[0], rng, opts) }));
  }
  const rank = new Map((Array.isArray(recent) ? recent : []).map((t, k) => [t, k]));
  const fresh = games.filter(t => !rank.has(t)), seen = games.filter(t => rank.has(t)).sort((a, b) => rank.get(b) - rank.get(a));
  const pick = [];
  while (pick.length < 9 && fresh.length) pick.push(fresh.splice(randInt(rng, fresh.length), 1)[0]);
  while (pick.length < 9 && seen.length) pick.push(seen.splice(randInt(rng, Math.min(seen.length, 3)), 1)[0]);   // (the rest from the least recent, a little at random among the three least recent left)
  for (let k = pick.length - 1; k > 0; k--) { const j = randInt(rng, k + 1); [pick[k], pick[j]] = [pick[j], pick[k]]; }   // (their places on the board at random)
  return pick.map(t => ({ owner: null, mini: newMini(t, rng, opts) }));
}
// A reset square's new game, from the match's list (pool): first one not yet used this match (dealt at
// the start, played, or on the board now), then one not on the board now (the open squares and the one
// resetting), then one not on the other open squares, then any.
export function pickReset(state, pool, rng, at) {
  if (FIXED && pool.includes(FIXED[at])) return FIXED[at];                       // (the demo's fixed board: the square's own game again)
  const sqs = state.squares || [], old = sqs[at] && sqs[at].mini ? sqs[at].mini.type : null;
  const open = new Set(sqs.filter((q, k) => k !== at && q && !q.owner && q.mini).map(q => q.mini.type));
  const used = new Set((state.sqlog || []).map(e => e.t).concat(sqs.filter(q => q && q.mini).map(q => q.mini.type)));
  const tiers = [pool.filter(t => !used.has(t)), pool.filter(t => !open.has(t) && t !== old), pool.filter(t => !open.has(t)), pool];
  return pickType(tiers.find(x => x.length), rng);
}
export const CPU_NAME = 'Computer';
export function defaultSetup() {
  const games = {};
  for (const t of TYPES) games[t] = true;
  return { names: { X: 'X', O: 'O' }, games, mode: 'two', human: 'X', timer: 0, players: { X: 'human', O: 'human' } };   // players: who plays each side locally   // mode: 'two' players, 'cpu' or 'online'; human: the side a person plays; timer: seconds per online turn, 0 = no limit
}
// The side(s) the computer plays in a local match: 'X', 'O', 'XO' (it plays both and a person watches) or null.
export function cpuSide(setup) {
  if (!setup || setup.mode === 'online') return null;
  if (setup.players) return ['X', 'O'].filter(p => setup.players[p] === 'cpu').join('') || null;
  return setup.mode === 'cpu' ? other(setup.human === 'O' ? 'O' : 'X') : null;   // a setup from before the Human/Computer slots
}
// Older setups said "vs Computer, you play X"; now each side is a Human or Computer slot.
export function normSetup(setup) {
  if (!setup.players || typeof setup.players !== 'object') {
    const cpu = setup.mode === 'cpu' ? other(setup.human === 'O' ? 'O' : 'X') : null;
    setup.players = { X: cpu === 'X' ? 'cpu' : 'human', O: cpu === 'O' ? 'cpu' : 'human' };
  }
  for (const p of ['X', 'O']) if (setup.players[p] !== 'cpu') setup.players[p] = 'human';
  if (setup.mode === 'cpu') setup.mode = 'two';
  return setup;
}
// Keep the computer's default name in step with the mode and side: the computer's side is called
// "Computer" unless someone typed a name for it, and a side that stops being the computer drops it.
export function syncNames(setup) {
  const cpu = cpuSide(setup) || '';
  for (const p of ['X', 'O']) {
    const n = String(setup.names[p] || '').trim();
    if (cpu.includes(p)) { if (!n || n === p) setup.names[p] = CPU_NAME; }
    else if (n === CPU_NAME) setup.names[p] = p;
  }
}
// Play Local: player 1 is always a person, who picks X, O or Random; player 2 is a person or the
// computer and takes the other side, at a level (Easy, Normal or Hard). Kept as setup.local { pick, p2, n1, n2, level }; an older setup (a
// Human or Computer on each side) is read into it, with the computer, if any, as player 2.
export function normLocal(setup) {
  let L = setup.local;
  if (!L || typeof L !== 'object') {
    const pl = setup.players || {}, nm = setup.names || {};
    const s1 = pl.X === 'cpu' && pl.O !== 'cpu' ? 'O' : 'X', s2 = other(s1);
    const keep = (n, p) => { n = String(n || '').trim(); return n === p || n === CPU_NAME ? '' : n.slice(0, NAME_MAX); };
    L = { pick: s1, p2: pl[s2] === 'cpu' ? 'cpu' : 'human', n1: keep(nm[s1], s1), n2: keep(nm[s2], s2) };
  }
  setup.local = {
    pick: ['X', 'O', 'random'].includes(L.pick) ? L.pick : 'X', p2: L.p2 === 'cpu' ? 'cpu' : 'human',
    n1: String(L.n1 || '').slice(0, NAME_MAX), n2: String(L.n2 || '').slice(0, NAME_MAX), level: levelOf(L.level),
  };
  return setup.local;
}
// Seat the two players for the next local match (Random is drawn again every time): the sides, who
// plays them and their names (a blank name is the side's letter; the computer's is Computer).
export function seatLocal(setup, rng) {
  const L = normLocal(setup);
  const s1 = L.pick === 'random' ? (randInt(needRng(rng), 2) ? 'O' : 'X') : L.pick, s2 = other(s1);
  setup.mode = 'two'; setup.human = s1;
  setup.players = { X: 'human', O: 'human' }; setup.players[s2] = L.p2;
  setup.names = { X: 'X', O: 'O' };
  setup.names[s1] = L.n1.trim() || s1;
  setup.names[s2] = L.n2.trim() || (L.p2 === 'cpu' ? CPU_NAME : s2);
  setup.level = L.level;
  return s1;
}
// Play Computer: its own setup (setup.vsCpu { pick, level }): the player's side X, O or Random (Random by default, drawn
// at every start), the computer's level (Normal by default); the mini-games are the setup's checklist (setup.games).
export function normCpu(setup) {
  const v = setup.vsCpu && typeof setup.vsCpu === 'object' ? setup.vsCpu : {};
  setup.vsCpu = { pick: ['X', 'O', 'random'].includes(v.pick) ? v.pick : 'random', level: levelOf(v.level) };
  return setup.vsCpu;
}
// Start Play Computer's match: the player (named, or "You") against the computer. The Same phone setup's choices
// (setup.local) stay as they were; state.quick marks the match, so its rematch is another (Random drawn again).
// Returns the player's side, or null (no game could be dealt).
export function startCpu(state, rng, name) {
  rng = needRng(rng);
  const s = state.setup, v = normCpu(s), human = v.pick === 'random' ? (randInt(rng, 2) ? 'O' : 'X') : v.pick, cpu = other(human);
  s.mode = 'two'; s.human = human; s.players = { X: 'human', O: 'human' }; s.players[cpu] = 'cpu';
  s.names = { X: 'X', O: 'O' }; s.names[human] = String(name || '').trim().slice(0, NAME_MAX) || 'You'; s.names[cpu] = CPU_NAME;
  s.level = v.level;
  const ok = startMatch(state, rng);
  state.quick = ok;
  return ok ? human : null;
}
// Practice (How to Play's Practice button, ui/explainer.js): a Play Computer match of one mini-game alone, every square that
// game, the player always X and moving first (December 2026) and the computer on Easy. state.practice = { type } marks it: never tracked or
// recorded (net/tracking.js), never resumed, its own end screen and a Back to How to Play in place of Menu. The setup's
// own choices (its checklist, side and level) are left as they were for the next Play Computer. Returns the player's side,
// or null (not a game that can be dealt now).
export function startPractice(state, rng, type, name, level) {   // (level: the computer's; Easy for How to Play's Practice, Hard for the admin's Test play, ui/sandbox.js)
  if (!TYPES.includes(type) || SC_ONLY.includes(type) || !dealable(type)) return null;
  const s = state.setup, keep = { games: s.games, vsCpu: s.vsCpu, vs: s.vs };
  s.games = { [type]: true }; s.vsCpu = { pick: 'X', level: level || 'easy' };   // (the player is always X and moves first: startMatch gives X the first turn)
  s.vs = 'cpu';                                                  // (against the computer, whatever setup was last open: a Same phone setup once barred the games with hidden hands, so Dominoes' Practice did nothing)
  const human = startCpu(state, rng, name);
  Object.assign(s, keep);
  state.practice = human ? { type } : null;
  if (human) {
    state.screen = 'mini'; state.zoom = PRACTICE_SQ;
    if (type === 'treasure') state.turn = state.squares[PRACTICE_SQ].mini.next;
  }       // (it opens inside the square and never leaves it: the computer's moves play in place)
  state.stats = null;                                           // (no stats report was begun for it: net/tracking.js trackStart is never called)
  return human;
}
export function enabledGames(setup) { return TYPES.filter(t => setup && setup.games && setup.games[t]); }
export function playerName(state, p) { return (state.setup && state.setup.names && state.setup.names[p]) || p; }
// The whole app state. It opens on the setup screen; startMatch turns it into a match.
export function newState(rng) {
  rng = needRng(rng);
  return {
    v: 4,
    screen: 'menu',           // 'menu' | 'setup' | 'board' | 'mini' | 'win'
    setup: defaultSetup(),    // player names and the mini-games allowed; kept from match to match
    games: TYPES.slice(),     // the mini-games the current match draws from (squares and resets)
    turn: 'X',
    cpu: null,                // the side(s) the computer plays in this match: 'X', 'O', 'XO', or null for two people
    cpuLevel: null,           // ...and how well: 'easy', 'normal' or 'hard' (core/aiw.js)
    endPick: null,            // the match-end message picked for this match (so it does not change on screen)
    online: null,             // { role: 'host' | 'guest', code, me, name, joined } while playing over the network
    quick: false,             // a Play Computer match (startCpu): its rematch is another (Random drawn again)
    timer: newTimer(0),       // the online turn clock: limit in seconds (0 = none), deadline, timeouts per player
    spot: null,               // { square, by, label }: the square the other player is about to play in, shown before the zoom
    squares: dealNine(PLACE_TYPES.filter(t => !SC_ONLY.includes(t)), rng),   // (a placeholder until a match is dealt: games/index.js PLACE_TYPES)
    zoom: null,               // index of the mini-game being viewed
    flash: null,              // the move just made: its result, while the animation and toast play
    done: null,               // the move just made, kept on show until the player heads back to the board (that is when the turn passes)
    stamp: null,              // square whose owner's mark stamps in on the board (just claimed)
    drawStamp: null,          // square just drawn and reset: its Draw stamp and shuffle into the new game on the board (drawId keys it)
    lock: null,               // square the current player must keep playing (Hangman bonus guess, Risky Rolls turn)
    draft: '',                // letters typed so far (Five Letters)
    pick: null,               // first card chosen (Find the Pair)
    pickSq: null,             // ...and the square it belongs to
    sel: [],                  // coins chosen so far (Coin flip)
    confirm: null,            // 'new' while the "abandon this match?" card is up
    notice: null,             // short message over the Five Letters keyboard ("Not a word")
    winner: null, winLine: null, winReason: null, counts: null,
    lastSquare: null, lastBy: null, prev: null, moves: 0,
    sqlog: [],                // every mini-game that ended this match: { t: type, end: 'won' | 'draw', w: winner, X, O: turns each side spent in it }
  };
}
// Start a match from the setup screen: tidy the names, draw nine squares from the ticked games.
// Returns false (and changes nothing) when no mini-game is ticked.
// A game that can be dealt right now (sc: in a Super Chaos match; a Super Chaos only game never in another): Trivia only once its questions are in (trivia.json: the page
// fetches it, the server has it as a file); without them a Trivia square could never be played.
export const dealable = (t, sc) => (!sc && SC_ONLY.includes(t) ? false : t === 'trivia' ? triviaReady() : PHYS_TYPES.includes(t) || t === 'pinball' ? physicsReady() && !!PHYSICS.lib.PIN : t === 'castle' ? physicsReady() && !!PHYSICS.lib.Matter : true);   // (Castle Smash: its shots are worked out on Matter.js too)
export function startMatch(state, rng, only) {   // only: the games this kind of match may deal (Super Chaos's)
  rng = needRng(rng);
  const same = state.setup.vs === 'same' && state.setup.mode !== 'online';   // two people on one phone: a game with hidden hands is never dealt (meta.js samePhone false)
  const games = enabledGames(state.setup).filter(t => dealable(t, !!only)).filter(t => !only || only.includes(t)).filter(t => !(same && NO_SAME_PHONE.includes(t)));
  if (!games.length) return false;
  syncNames(state.setup);
  for (const p of ['X', 'O']) {
    const n = String(state.setup.names[p] || '').trim().slice(0, NAME_MAX);
    state.setup.names[p] = n || p;
  }
  state.games = games;
  normSetup(state.setup);
  state.cpu = cpuSide(state.setup);
  state.cpuLevel = state.cpu ? levelOf(state.setup.level) : null;
  state.endPick = null;                                       // the match-end message is picked afresh
  state.timer = newTimer(state.setup.mode === 'online' ? timerSpec(state.setup.timer) : 0);   // (a code, 't30' or 'm5+2'; an older room's number of seconds too)
  state.spot = null;
  state.squares = dealNine(games, rng, dealOpts(state), state.online ? null : state.recent);   // (a local match: the games this phone was dealt lately last, ui/rotation.js)
  for (const sq of state.squares) if (sq.mini.type === 'trivia') triviaDeal(state, sq, rng);   // a question each, no two squares alike
  state.screen = 'board'; state.turn = 'X';
  state.zoom = null; state.flash = null; state.done = null; state.stamp = null; state.drawStamp = null; state.lock = null;
  state.draft = ''; state.pick = null; state.pickSq = null; state.sel = []; state.confirm = null; state.notice = null;
  state.winner = null; state.winLine = null; state.winReason = null; state.counts = null;
  state.lastSquare = null; state.lastBy = null; state.prev = null; state.moves = 0; state.sqlog = [];
  // A local rematch reuses this object. Its first pick, elapsed times, match point and result belong to this deal alone.
  state.mp = null; state.mpn = null; state.picks = 0; state.at0 = null; state.lastAt = null;
  state.resigned = null; delete state.quitBy; state.stats = null;
  state.lockBy = null; state.stampId = null; state.drawId = null; state.boomSq = null; state.stamps = null;
  state.sc = null;                                            // (a Super Chaos match: core/chaos.js, startChaos)
  state.quick = false;                                        // (Play Computer's match: startCpu marks it after)
  state.practice = null;                                      // (a practice match: startPractice marks it after)
  state.starter = false; state.guided = null; state.speedAsk = false;
  state.series = { a: 0, b: 0, n: 0, last: null };             // (a best-of-3 starts with every match from the menus; a rematch carries the one still running: ui/series.js)                 // (the guided first match's starter board and its coach: ui/onboard.js, marked after)
  // A custom board consisting entirely of random first pickers can have no move for X.
  if (!anyMove(state, 'X') && anyMove(state, 'O')) state.turn = 'O';
  markCoins(state, state.turn, rng);
  return true;
}
// A started match in one call. setup may carry names and games (a map, or an array of the ticked types).
export function newMatch(rng, setup) {
  const st = newState(rng);
  if (setup && setup.names) Object.assign(st.setup.names, setup.names);
  if (setup && setup.mode) st.setup.mode = setup.mode;
  if (setup && setup.vs) st.setup.vs = setup.vs;                 // (how the match is played: 'cpu', 'same'; a shared phone deals no race square, core/race.js)
  if (setup && setup.human) st.setup.human = setup.human;
  if (setup && setup.players) st.setup.players = Object.assign({}, setup.players);
  else if (setup && setup.mode === 'cpu') st.setup.players = null;   // the older "vs Computer" form: normSetup reads it
  normSetup(st.setup);
  if (setup && setup.timer != null) st.setup.timer = setup.timer;
  if (setup && setup.level) st.setup.level = setup.level;
  if (setup && Array.isArray(setup.games)) for (const t of TYPES) st.setup.games[t] = setup.games.includes(t);
  else if (setup && setup.games) Object.assign(st.setup.games, setup.games);
  startMatch(st, rng);
  return st;
}
