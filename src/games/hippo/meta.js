// Hippo Gobble: its names, its "?" explainer, its icon, its release default and its settings.

export const info = { name: 'Hippo Gobble', hint: 'Tap and your hippo lunges straight ahead and eats what is right in front. Eat the food with your mark, not the other one. First to eat enough of theirs wins' };
export const release = 'admin';   // the default (the admin's dashboard can change it): Admin only on every platform
export const minVersion = '1.71.0';   // (1.71.0: the food to win a setting of its own, so an older app would end a round elsewhere; 1.63.0 before) the oldest client version that has this game (core/client.js)
export const turnSecs = 60;   // an online turn's time in this game (core/timer.js turnSecs): 60 seconds, against the match's 30
export const category = 'skill';   // the game's kind, shown in its "?" explainer: 'luck', 'skill' or 'brain'
export const placeholder = false;   // never on a new state's placeholder board (games/index.js PLACE_TYPES): the seeded deals stay as they were
export const superChaos = false;   // (a timed round after Go: Classic only)
export const realTime = true;   // its move plays back in real time (a round): never sped up past the replay's own speed (core/timer.js moveRate)
export const explainer = { name: 'Hippo Gobble', play: 'A turn is one round of {secs} seconds. Tap anywhere, at the right moment: your hippo lunges straight ahead and bites everything right in front of it. Food with your mark is eaten, and stays eaten. {penaltyText}', win: 'First to eat {winText} with their mark.{evenText}' };
export const explainVars = v => ({
  winText: Number(v.goal) > 0 && Number(v.goal) < Number(v.balls) ? `${v.goal} of the ${v.balls} pieces` : `all ${v.balls} pieces`,
  penaltyText: v.gift === 'on' ? `Bite food with the other mark and it counts for the other player${Number(v.penalty) > 0 ? `, and ${Number(v.penalty) === 1 ? 'one of yours goes' : v.penalty + ' of yours go'} back in the pond` : ''}.`
    : Number(v.penalty) > 0 ? `Bite food with the other mark and ${Number(v.penalty) === 1 ? 'one of yours goes' : v.penalty + ' of yours go'} back in the pond. Your round goes on.` : 'Food with the other mark is spat back out.',
  evenText: v.even === 'on' && v.boards !== 'shared' ? ' If the first player gets there with a round more played, the other player has one round to answer: if they get there too, it ends in a draw.' : '',
});
export const icon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M5.500 9.500a6.500 5.500 0 0 1 13 0c2 1 3 2.800 3 5a5.500 5.500 0 0 1-5.500 5.500h-8A5.500 5.500 0 0 1 2.500 14.500c0-2.200 1-4 3-5z"/><circle cx="6.200" cy="5.800" r="1.600"/><circle cx="17.800" cy="5.800" r="1.600"/><circle cx="9.300" cy="10" r=".7" fill="currentColor"/><circle cx="14.700" cy="10" r=".7" fill="currentColor"/><path d="M9.500 15.200h.01M14.500 15.200h.01"/></svg>';
// Its settings (the admin's Games page; core/tune.js). Board: the pieces of their own each player has in the pond, the other mark's
// pieces in a pond (race) and whether it is a pond each or one shared pond. Rules: how many of their own win (0: all of them), what biting the other mark costs
// (pieces put back) and whether it counts for the other player, equal turns, the food's speed, and the lunge: how far the head shoots
// out and how wide a lane in front of it is eaten (always straight ahead: a tap only says when). Timing: the lunge's time out, the wait before the
// next lunge, a round's length. Computer: its hand by level (rules.js hippoAi): how often it looks, how far off its
// timing is, and how often it notices the other mark in the bite. Defaults by tests/sim/hippo.sim.js.
export const AI_LEVELS = { miss: false };
export const TUNE = [
  { k: 'balls', label: 'Pieces with your mark in the pond', def: 12, min: 3, max: 60, step: 1, group: 'Board' },
  { k: 'hazards', label: 'Pieces with the other mark in your pond (a pond each)', def: 6, min: 0, max: 40, step: 1, group: 'Board' },
  { k: 'boards', label: 'Ponds: a pond each (race) or one shared (the other mark is what the other player has left)', def: 'race', opts: ['race', 'shared'], group: 'Board' },
  { k: 'goal', label: 'Pieces to win (0: all of yours in the pond; more than that counts as all)', def: 0, min: 0, max: 60, step: 1, group: 'Rules' },
  { k: 'penalty', label: 'Biting the other mark: your eaten pieces put back in the pond, each (0: none; the round goes on)', def: 1, min: 0, max: 3, step: 1, group: 'Rules' },
  { k: 'gift', label: 'Biting the other mark counts as a piece eaten for the other player (the last one they need gives them the square; the pieces put back are the setting above)', def: 'off', opts: ['off', 'on'], group: 'Rules' },
  { k: 'even', label: 'Equal turns (a pond each: the other player answers; both get there: a draw)', def: 'off', opts: ['off', 'on'], group: 'Rules' },
  { k: 'speed', label: 'Food speed (units a second; the pond is 100 wide)', def: 24, min: 6, max: 80, step: 1, group: 'Rules' },
  { k: 'reach', label: 'Lunge reach (units from the hippo\'s neck to its mouth at full stretch; the pond is 95 deep)', def: 52, min: 25, max: 90, step: 1, group: 'Rules' },
  { k: 'bite', label: 'Bite width: the lane right in front that is eaten (units across)', def: 24, min: 6, max: 50, step: 1, group: 'Rules' },
  { k: 'lunge', label: 'Lunge time, tap to bite (ms)', def: 130, min: 30, max: 500, step: 10, group: 'Timing' },
  { k: 'cooldown', label: 'Lunge cooldown: tap to the next lunge (ms)', def: 600, min: 200, max: 3000, step: 50, group: 'Timing' },
  { k: 'secs', label: 'Round timer (s)', def: 8, min: 3, max: 45, step: 1, group: 'Timing' },
  { k: 'aiReact', label: 'Looks every (ms)', def: 260, min: 20, max: 1500, step: 10, group: 'Computer: Normal' },
  { k: 'aiErr', label: 'Timing error (ms)', def: 90, min: 0, max: 600, step: 5, group: 'Computer: Normal' },
  { k: 'aiCare', label: 'Notices the other mark in the bite (%)', def: 75, min: 0, max: 100, step: 1, group: 'Computer: Normal' },
  { k: 'aiReactHard', label: 'Looks every (ms)', def: 100, min: 20, max: 1500, step: 10, group: 'Computer: Hard' },
  { k: 'aiErrHard', label: 'Timing error (ms)', def: 30, min: 0, max: 600, step: 5, group: 'Computer: Hard' },
  { k: 'aiCareHard', label: 'Notices the other mark in the bite (%)', def: 97, min: 0, max: 100, step: 1, group: 'Computer: Hard' },
  { k: 'aiReactEasy', label: 'Looks every (ms)', def: 500, min: 20, max: 1500, step: 10, group: 'Computer: Easy' },
  { k: 'aiErrEasy', label: 'Timing error (ms)', def: 220, min: 0, max: 600, step: 5, group: 'Computer: Easy' },
  { k: 'aiCareEasy', label: 'Notices the other mark in the bite (%)', def: 40, min: 0, max: 100, step: 1, group: 'Computer: Easy' },
];
// Its Game lineup card's back (ui/lineup.js; the admin's Lineup card overrides them, config/lineup/hippo): what it is and how to win, where it sits from luck (1) to skill (5), and race (each their own) or shared (head-to-head).
export const lineupBlurb = 'Time your tap: your hippo lunges and eats what is right in front. Eat your own food. Bite theirs and one comes back.';
export const luckSkill = 4;
export const format = 'race';
