'use strict';
// Release switches set by a request rather than on the dashboard (releases/{type}): each set below is applied
// once (its mark in meta/releases), after the deploy, so the dashboard's later taps are never undone. The
// deploy workflow runs it; it prints only what it set.
//
//   node scripts/set-releases.js        (GOOGLE_APPLICATION_CREDENTIALS: a service-account key)
const path = require('node:path');
const admin = require(path.join(__dirname, '..', 'functions', 'node_modules', 'firebase-admin'));

const PROJECT = process.env.TTC_PROJECT || 'tic-tac-chaos';
const LAUNCH = ['bullseye', 'bump', 'candy', 'coins', 'wordle', 'ttt', 'c4', 'bs', 'hangman', 'hilo', 'pig', 'rl', 'plinko', 'snakes', 'rps', 'war', 'claw', 'mastermind'];
const ALL = ['balloon', 'palette', 'longshot', 'bunch', 'ttt', 'rollfour', 'tripleup', 'thinice', 'plank', 'ringking', 'pipes', 'knockout', 'c4', 'bs', 'wordle', 'hangman', 'hex', 'hilo', 'snakes', 'memory', 'candy', 'bump', 'coins', 'pig', 'hunt', 'mastermind', 'bj', 'bus', 'rl', 'bullseye', 'echo', 'plinko', 'pong', 'trivia', 'oddone', 'dash', 'lane', 'golf', 'pool', 'bowling', 'craps', 'takeover', 'flood', 'seating', 'districts', 'shelves', 'roads', 'flap', 'chopper', 'patterns', 'wheels', 'apple', 'dominoes', 'scratch', 'bingo', 'war', 'shut', 'combo', 'bglite', 'scc', 'rps', 'poker', 't31', 'rummy', 'claw', 'duck', 'pusher', 'wtiles', 'snake', 'swarm', 'bricks', 'muncher', 'sniff', 'headcount', 'flash', 'snapshot', 'shell', 'skyhop', 'scoop', 'pinball', 'piggy', 'bridge', 'reels', 'homer', 'maze', 'split', 'faces', 'mahjong', 'pegs', 'twist', 'mancala', 'walls', 'target', 'heads', 'proll', 'marble', 'shuffle', 'toss', 'cricket', 'slice', 'rhythm', 'rally', 'blocks', 'numbers', 'trail', 'keydrop', 'pint', 'gems', 'castle', 'tanks', 'jigsaw', 'hive', 'barrel', 'doors', 'hot-potato', 'hibachi-chef', 'moles', 'reversi', 'paintball', 'timeline', 'roadhop', 'coinrace', 'colorwars', 'blox', 'gumball', 'mtiles', 'paintmix', 'fmerge', 'hippo', 'shark', 'psoccer', 'mpaint', 'frenzy', 'stopwatch', 'pageturn', 'redlight', 'minusone', 'treasure', 'chase', 'pizza', 'geopin', 'squads', 'beams', 'safetynet', 'crocbite', 'fullhouse', 'tippytray', 'rampup', 'lumberjack', 'leftover', 'patiojob', 'marchband', 'birdsong', 'strail', 'abctac', 'tallorder', 'topcup', 'clash', 'dice', 'hexapawn'];
const SETS = [
  { id: 'rel1', set: { craps: true, wheels: true, flap: false, chopper: false } },   // Craps and Risky Spins released; Flap and Chopper admin only
  { id: 'rel2', set: { superchaos: false } },   // Super Chaos off (Classic only; core/config.js SUPER_CHAOS_ENABLED keeps it off for the admin too)
  { id: 'rel3', set: { shelves: false, hex: false } },   // Shelves admin only (a tie is a draw now, and its first mover wins nearly every other square); Hex admin only (5x5 with the swap rule, the first mover still over 60%)
  { id: 'rel4', set: lineup() },   // the launch lineup (December 2026): these 18 released on the web and iOS, every other mini-game admin only
  { id: 'rel5', set: { wheels: false } },   // Risky Spins admin only at launch (out of the lineup; rel4 had released it where it already ran: staging)
  { id: 'districtsRetired1', set: { districts: false, 'depri/districts': true } },   // Districts retired (Jared, December 2026: Squad Up and Beam Down replace it): Deprioritized, dealt to nobody
  { id: 'allStagingGames1', env: 'staging', project: 'tic-tac-chaos-staging', set: stagingAllGames() },   // Jared's staging-only request; applied once so later admin edits stay put
  { id: 'stagingMatchesProd1', env: 'staging', project: 'tic-tac-chaos-staging', set: stagingAsProduction(), also: notOutOfLineup() },   // every game's status on staging as production has it (26 December 2026, Jared: staging only)
];
// The launch lineup: LAUNCH released (and any iOS-off switch of theirs cleared), every other game (TYPES and the retired ones)
// admin only. tests/server/release-lineup.test.js holds ALL to the registry.
function lineup() {
  const out = {};
  for (const t of ALL) out[t] = LAUNCH.includes(t);
  for (const t of LAUNCH) out[`platform/ios/${t}`] = null;
  return out;
}
function stagingAllGames() {
  const out = { soon: null, leaving: null, retire: null, depri: null };
  const retired = ['dice', 'hexapawn'];
  for (const t of ALL) {
    if (retired.includes(t)) continue;
    out[t] = true;
    out[`platform/web/${t}`] = null;
    out[`platform/ios/${t}`] = null;
  }
  return out;
}
// Production's statuses as read on 26 December 2026: these 18 In lineup, Districts Deprioritized, every other game Testing.
function stagingAsProduction() {
  const live = ['apple', 'bingo', 'bs', 'bullseye', 'c4', 'candy', 'castle', 'coins', 'gems', 'hangman', 'hilo', 'hunt', 'pig', 'plinko', 'snakes', 'split', 'takeover', 'wordle'];
  const out = { soon: null, leaving: null, retire: null, ready: null, platform: null, depri: { districts: true } };
  for (const t of ALL) out[t] = live.includes(t);
  return out;
}
// outLineup/{t} 0 in the same update as the un-release: the server's outLineupSync then leaves the game Testing instead of
// stamping it Out of lineup (as the admin page's own Testing button does).
function notOutOfLineup() { return Object.fromEntries(ALL.map(t => [`outLineup/${t}`, 0])); }
async function verifyStagingAllGames(db, set) {
  const releases = (await db.ref('releases').get()).val() || {};
  const types = Object.keys(set).filter(t => !t.includes('/') && set[t] === true);
  const bad = types.filter(t => releases[t] !== true || ['web', 'ios'].some(p => releases.platform?.[p]?.[t] === false));
  const flags = ['soon', 'leaving', 'retire', 'depri', 'ready'].filter(k => releases[k] != null);
  if (bad.length || flags.length) throw new Error(`Staging release verification failed: games ${bad.join(', ') || 'none'}, uncleared flags ${flags.join(', ') || 'none'}.`);
  console.log(`Verified ${types.length} registered games released on web and iOS in ${PROJECT}; cleared Coming soon, Leaving soon, removal schedules, deprioritized flags and platform-off switches.`);
}
// Game settings set by a request (config/tune/{type}/{key}, the admin's Mini-game Settings): each set once, like the releases.
const TUNE_SETS = [
  { id: 'tune1', type: 'bowling', set: { target: 35 } },   // Bowling's pins to win: 35 (the game reads it: bowlTarget)
  { id: 't31v2', type: 't31', set: { target: 30 } },       // Thirty-One's rework (one deck of 32, three suits dealt): 30 to win; a target saved for the old 52-card game (26) would end a square in two turns
  { id: 'pongExact1', type: 'pong', set: { spread: 0, aiAim: 0.11, aiPower: 0.13, aiLooseHard: 70, aiLooseEasy: 150 } },   // Cup Pong: the ball lands where it was flicked (December 2026); the computer's hand retuned for it
  { id: 'roadhopSwipe1', type: 'roadhop', set: { controls: 'swipe' } },   // Road Hop: tap to hop forward, swipe sideways or back (December 2026, Jared)
  { id: 'paintmixPerfect1', type: 'paintmix', set: { target: 12, ptsPerfect: 5 } },   // Paint Mix: 5 points for a perfect 100% match, first to 12 (26 December 2026, Jared)
];
// Database values set by a request, each once (its mark in meta/config): the value, or a function giving it at that moment.
const CONFIG_SETS = [
  { id: 'verify1', path: 'config/verify/since', value: () => Date.now() },   // (email verification's old cutoff: read by nothing since verification was removed, December 2026)
  { id: 'wheels2', path: 'config/wheels', value: { target: 30, lowSkulls: 2, midSkulls: 4, highSkulls: 5, lowLo: 1, lowHi: 4, midLo: 4, midHi: 7, highLo: 6, tensMin: 1, tensMax: 1, gap: 0.4, evSpread: 10 } },   // Risky Spins balanced (November 2026): the whole of config/wheels set to the new defaults (meta.js WHEEL_DEFAULTS), the three wheels' turns within 10%; squares dealt before keep their wheels
  { id: 'wheels3', path: 'config/wheels', value: { target: 30, lowSkulls: 2, highSkulls: 5, lowLo: 1, lowHi: 4, highLo: 6, tensMin: 1, tensMax: 1, gap: 0.4, evSpread: 10 } },   // Risky Spins deals two wheels, low and high (November 2026): the whole of config/wheels set to the defaults (meta.js WHEEL_DEFAULTS: the same numbers as wheels2, without the medium wheel's midSkulls, midLo and midHi); squares dealt with three wheels play on with them
  { id: 'stagingOpen1', path: 'config/staging/mode', value: 'open', env: 'staging' },
  { id: 'premiumSandbox1', path: 'features/premium', value: false, env: 'staging' },
  { id: 'normalSharp0', path: 'config/ai/normalSharp', value: 0, env: 'staging' },   // Normal plays each game's own Normal tactics (the owner's choice, November 2026; production takes it with a release's copy of config/ai or the code's default)
  { id: 'findMatch1', path: 'features/findMatch', value: true, env: 'staging' },   // Find Match on on staging (the soft launch: a computer offered after about 20 s alone; the admin's switch can still turn it off)   // staging open to anyone with the link (the admin's Staging access switch; Allowlist puts the gate back)
  { id: 'findAdmin1', path: 'features/findMatchAdmin', value: true },   // Find Match the admin's alone (the launch lineup, December 2026): the server refuses anyone else (functions/index.js findMatch); the page shows it to the admin only (net/matchmaking.js findVisible)
  { id: 'textChat1', path: 'features/textChat', value: true, env: 'staging' },   // typed chat in online matches, on for testing on staging (December 2026); production stays emoji only until the admin switches it on
  { id: 'foundingPremium1', path: 'admin/config/premium/early', value: true, env: 'staging' },   // founding members: every account made before Jan 1, 2027 has Premium for life (Jared, December 2026); production's switch is turned on with its release
  { id: 'findOpen1', path: 'features/findMatchAdmin', value: false, env: 'staging' },   // Play Human's Random, Live and Daily, open to every player on staging (December 2026, the owner's choice); production keeps findAdmin1 until asked
  { id: 'findOpen2', path: 'features/findMatchAdmin', value: false, env: 'production' },   // Find opponent open to every player on production too (December 2026, the owner's "turn it on"); applied by the next release
  { id: 'fmergeKinds3', path: 'config/tune/fmerge/kinds', value: 3, env: 'staging' },   // Fruit Merge hands out 3 kinds again (Jared, December 2026: staging had 1 saved, which gave the first mover 18%); production has nothing saved, so it plays the code's 3
  // The owner's devices (December 2026: devmeta/, functions/statsRules.js metaFor), by the short device ID the admin saw: left out of every stat by default.
  { id: 'own1', path: 'devmeta/0200d915', value: () => ({ nick: "Jared's computer", ex: true, why: 'set', at: Date.now() }) },
  { id: 'own2', path: 'devmeta/70fa84f0', value: () => ({ nick: "Jared's phone", ex: true, why: 'set', at: Date.now() }) },
  { id: 'own3', path: 'devmeta/e35cefb7', value: () => ({ nick: "Jared's work phone", ex: true, why: 'set', at: Date.now() }) },
  { id: 'own4', path: 'devmeta/3c55bc1987e7b19109e7', value: () => ({ nick: 'Deploy check (automated)', ex: true, why: 'set', at: Date.now() }) },   // scripts/smoke-browser.js SMOKE_DEV: the browser the deploys check the live site with
];
const ENV = process.env.TARGET || (PROJECT === 'tic-tac-chaos' ? 'production' : 'staging');   // (a set with env: that environment alone)
(async () => {
  admin.initializeApp({ projectId: PROJECT, databaseURL: `https://${PROJECT}-default-rtdb.firebaseio.com` });
  const db = admin.database();
  for (const { id, set, env, project, also } of SETS) {
    if (env && env !== ENV) continue;
    if (project && project !== PROJECT) continue;
    const mark = `meta/releases/${id}`;
    if ((await db.ref(mark).get()).val()) { console.log(`Release set ${id}: applied already.`); continue; }
    await db.ref().update(Object.assign(Object.fromEntries(Object.entries(set).map(([t, on]) => [`releases/${t}`, on])), also, { [mark]: { at: Date.now() } }));
    if (id === 'allStagingGames1') await verifyStagingAllGames(db, set);
    console.log(`Release set ${id}: ${Object.entries(set).map(([t, on]) => `${t} ${on === null ? 'cleared' : on ? 'released' : 'admin only'}`).join(', ')}.`);
  }
  for (const { id, type, set } of TUNE_SETS) {
    const mark = `meta/tune/${id}`;
    if ((await db.ref(mark).get()).val()) { console.log(`Settings set ${id}: applied already.`); continue; }
    await db.ref().update(Object.assign(Object.fromEntries(Object.entries(set).map(([k, v]) => [`config/tune/${type}/${k}`, v])), { [mark]: { at: Date.now() } }));
    console.log(`Settings set ${id}: ${type} ${Object.entries(set).map(([k, v]) => `${k} ${v}`).join(', ')}.`);
  }
  for (const { id, path: at, value, env } of CONFIG_SETS) {
    if (env && env !== ENV) continue;
    const mark = `meta/config/${id}`;
    if ((await db.ref(mark).get()).val()) { console.log(`Config set ${id}: applied already.`); continue; }
    const v = typeof value === 'function' ? value() : value;
    await db.ref().update({ [at]: v, [mark]: { at: Date.now() } });
    console.log(`Config set ${id}: ${at} = ${JSON.stringify(v)}.`);
  }
  await admin.app().delete();
})().catch(e => { console.log('::error::' + e.message); process.exit(1); });
