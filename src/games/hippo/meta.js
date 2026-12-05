// Hippo Gobble: its names, its "?" explainer, its icon, its release default and its settings.

export const info = { name: 'Hippo Gobble', hint: 'Tap and your hippo lunges for a big bite. Eat the food with your mark, not the other one. First to eat all of theirs wins' };
export const release = 'admin';   // the default (the admin's dashboard can change it): Admin only on every platform
export const minVersion = '1.44.0';   // the oldest client version that has this game (core/client.js)
export const turnSecs = 60;   // an online turn's time in this game (core/timer.js turnSecs): 60 seconds, against the match's 30
export const category = 'skill';   // the game's kind, shown in its "?" explainer: 'luck', 'skill' or 'brain'
export const placeholder = false;   // never on a new state's placeholder board (games/index.js PLACE_TYPES): the seeded deals stay as they were
export const superChaos = false;   // (a timed round after Go: Classic only)
export const realTime = true;   // its move plays back in real time (a round): never sped up past the replay's own speed (core/timer.js moveRate)
export const explainer = { name: 'Hippo Gobble', play: 'A turn is one round of {secs} seconds. Your hippo stays at your side of the pond. Tap and it lunges out and takes a big bite{aimText}. Food with your mark caught in the bite is eaten, and stays eaten. {penaltyText}', win: 'First to eat all {balls} pieces with their mark.{evenText}' };
export const explainVars = v => ({
  aimText: Number(v.aim) > 0 ? ' towards where you tapped' : '',
  penaltyText: Number(v.penalty) > 0 ? `Bite food with the other mark and ${Number(v.penalty) === 1 ? 'one of yours goes' : v.penalty + ' of yours go'} back in the pond. Your round goes on.` : 'Food with the other mark is spat back out.',
  evenText: v.even === 'on' && v.boards !== 'shared' ? ' If the first player gets there with a round more played, the other player has one round to answer: clear theirs too and it is a draw.' : '',
});
export const icon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M5.500 9.500a6.500 5.500 0 0 1 13 0c2 1 3 2.800 3 5a5.500 5.500 0 0 1-5.500 5.500h-8A5.500 5.500 0 0 1 2.500 14.500c0-2.200 1-4 3-5z"/><circle cx="6.200" cy="5.800" r="1.600"/><circle cx="17.800" cy="5.800" r="1.600"/><circle cx="9.300" cy="10" r=".7" fill="currentColor"/><circle cx="14.700" cy="10" r=".7" fill="currentColor"/><path d="M9.500 15.200h.01M14.500 15.200h.01"/></svg>';
// Its settings (the admin's Games page; core/tune.js). Board: the pieces each player must eat, the other mark's
// pieces in a pond (race) and whether it is a pond each or one shared pond. Rules: what biting the other mark costs
// (pieces put back; it never ends the round), equal turns, the food's speed, and the lunge: how far the head shoots
// out, how wide the bite is, how far to the sides a tap can aim it. Timing: the lunge's time out, the wait before the
// next lunge, a round's length. Computer: its hand by level (rules.js hippoAi): how often it looks, how far off its
// timing is, and how often it notices the other mark in the bite. Defaults by tests/sim/hippo.sim.js.
export const AI_LEVELS = { miss: false };
export const TUNE = [
  { k: 'balls', label: 'Pieces with your mark to eat', def: 12, min: 3, max: 24, step: 1, group: 'Board' },
  { k: 'hazards', label: 'Pieces with the other mark in your pond (a pond each)', def: 12, min: 0, max: 16, step: 1, group: 'Board' },
  { k: 'boards', label: 'Ponds: a pond each (race) or one shared (the other mark is what the other player has left)', def: 'race', opts: ['race', 'shared'], group: 'Board' },
  { k: 'penalty', label: 'Biting the other mark: your eaten pieces put back in the pond, each (0: none; the round goes on)', def: 1, min: 0, max: 3, step: 1, group: 'Rules' },
  { k: 'even', label: 'Equal turns (a pond each: the other player answers; both clear: a draw)', def: 'off', opts: ['off', 'on'], group: 'Rules' },
  { k: 'speed', label: 'Food speed (units a second; the pond is 100 wide)', def: 24, min: 6, max: 80, step: 1, group: 'Rules' },
  { k: 'reach', label: 'Lunge reach (units from the hippo\'s neck to the bite; the pond is 95 deep)', def: 52, min: 25, max: 90, step: 1, group: 'Rules' },
  { k: 'bite', label: 'Bite width (units across)', def: 28, min: 6, max: 50, step: 1, group: 'Rules' },
  { k: 'aim', label: 'Aim: how far to either side a tap can send the bite (units; 0: straight ahead only)', def: 34, min: 0, max: 60, step: 1, group: 'Rules' },
  { k: 'lunge', label: 'Lunge time, tap to bite (ms)', def: 130, min: 30, max: 500, step: 10, group: 'Timing' },
  { k: 'cooldown', label: 'Lunge cooldown: tap to the next lunge (ms)', def: 900, min: 200, max: 3000, step: 50, group: 'Timing' },
  { k: 'secs', label: 'Round timer (s)', def: 8, min: 3, max: 45, step: 1, group: 'Timing' },
  { k: 'aiReact', label: 'Looks every (ms)', def: 260, min: 20, max: 1500, step: 10, group: 'Computer: Normal' },
  { k: 'aiErr', label: 'Timing error (ms)', def: 90, min: 0, max: 600, step: 5, group: 'Computer: Normal' },
  { k: 'aiCare', label: 'Notices the other mark in the bite (%)', def: 75, min: 0, max: 100, step: 1, group: 'Computer: Normal' },
  { k: 'aiReactHard', label: 'Looks every (ms)', def: 100, min: 20, max: 1500, step: 10, group: 'Computer: Hard' },
  { k: 'aiErrHard', label: 'Timing error (ms)', def: 30, min: 0, max: 600, step: 5, group: 'Computer: Hard' },
  { k: 'aiCareHard', label: 'Notices the other mark in the bite (%)', def: 97, min: 0, max: 100, step: 1, group: 'Computer: Hard' },
  { k: 'aiReactEasy', label: 'Looks every (ms)', def: 420, min: 20, max: 1500, step: 10, group: 'Computer: Easy' },
  { k: 'aiErrEasy', label: 'Timing error (ms)', def: 150, min: 0, max: 600, step: 5, group: 'Computer: Easy' },
  { k: 'aiCareEasy', label: 'Notices the other mark in the bite (%)', def: 55, min: 0, max: 100, step: 1, group: 'Computer: Easy' },
];
// Its Game lineup card's back (ui/lineup.js; the admin's Lineup card overrides them, config/lineup/hippo): what it is and how to win, where it sits from luck (1) to skill (5), and race (each their own) or shared (head-to-head).
export const lineupBlurb = 'Tap and your hippo lunges for a big bite. Gobble all the food with your mark; bite the other and one comes back.';
export const luckSkill = 4;
export const format = 'race';
