// Hippo Gobble: its names, its "?" explainer, its icon, its release default and its settings.

export const info = { name: 'Hippo Gobble', hint: 'Steer your hippo to eat the balls of your colour. Keep away from the other colour. First to eat all of theirs wins' };
export const release = 'admin';   // the default (the admin's dashboard can change it): Admin only on every platform
export const minVersion = '1.44.0';   // the oldest client version that has this game (core/client.js)
export const turnSecs = 60;   // an online turn's time in this game (core/timer.js turnSecs): 60 seconds, against the match's 30
export const category = 'skill';   // the game's kind, shown in its "?" explainer: 'luck', 'skill' or 'brain'
export const placeholder = false;   // never on a new state's placeholder board (games/index.js PLACE_TYPES): the seeded deals stay as they were
export const superChaos = false;   // (a timed round after Go: Classic only)
export const realTime = true;   // its move plays back in real time (a round): never sped up past the replay's own speed (core/timer.js moveRate)
export const explainer = { name: 'Hippo Gobble', play: 'A turn is one round of up to {secs} seconds. Drag or tap and your hippo swims to your finger. Touch a ball of your colour to eat it: eaten balls stay eaten. {penaltyText}', win: 'First to eat all {balls} balls of their colour.{evenText}' };
export const explainVars = v => ({
  penaltyText: v.penalty === 'spit' ? 'Bite a ball of the other colour and your hippo spits one of yours back out.' : v.penalty === 'stun' ? 'Bite a ball of the other colour and your hippo is stunned for a moment.' : 'Bite a ball of the other colour and your round ends there.',
  evenText: v.even === 'on' && v.boards !== 'shared' ? ' If the first player gets there with a round more played, the other player has one round to answer: clear theirs too and it is a draw.' : '',
});
export const icon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M5.500 9.500a6.500 5.500 0 0 1 13 0c2 1 3 2.800 3 5a5.500 5.500 0 0 1-5.500 5.500h-8A5.500 5.500 0 0 1 2.500 14.500c0-2.200 1-4 3-5z"/><circle cx="6.200" cy="5.800" r="1.600"/><circle cx="17.800" cy="5.800" r="1.600"/><circle cx="9.300" cy="10" r=".7" fill="currentColor"/><circle cx="14.700" cy="10" r=".7" fill="currentColor"/><path d="M9.500 15.200h.01M14.500 15.200h.01"/></svg>';
// Its settings (the admin's Games page; core/tune.js). Board: the balls each player must eat, the other colour's
// balls in a pond (race) and whether it is a pond each or one shared pond. Rules: what a wrong bite costs, the stun,
// equal turns, and the sizes and speeds. Timing: a round's length. Computer: its hand by level (rules.js hippoAi): how
// often it looks again, how far off it aims, and how often it notices a ball of the other colour coming.
// Defaults by tests/sim/hippo.sim.js.
export const AI_LEVELS = { miss: false };
export const TUNE = [
  { k: 'balls', label: 'Balls of your colour to eat', def: 16, min: 3, max: 24, step: 1, group: 'Board' },
  { k: 'hazards', label: 'Balls of the other colour in your pond (a pond each)', def: 12, min: 0, max: 16, step: 1, group: 'Board' },
  { k: 'boards', label: 'Ponds: a pond each (race) or one shared (the other colour is what the other player has left)', def: 'race', opts: ['race', 'shared'], group: 'Board' },
  { k: 'penalty', label: 'Biting the other colour: ends the round, spits one of yours back, or stuns', def: 'end', opts: ['end', 'spit', 'stun'], group: 'Rules' },
  { k: 'stun', label: 'Stun after a wrong bite (ms; spit and stun)', def: 900, min: 0, max: 3000, step: 50, group: 'Rules' },
  { k: 'even', label: 'Equal turns (a pond each: the other player answers; both clear: a draw)', def: 'off', opts: ['off', 'on'], group: 'Rules' },
  { k: 'speed', label: 'Ball speed (units a second; the pond is 100 wide)', def: 24, min: 6, max: 80, step: 1, group: 'Rules' },
  { k: 'hippo', label: 'Hippo speed (units a second)', def: 28, min: 10, max: 120, step: 1, group: 'Rules' },
  { k: 'mouth', label: 'Mouth size (radius, units)', def: 4.5, min: 3, max: 14, step: 0.5, group: 'Rules' },
  { k: 'secs', label: 'Round length (s)', def: 30, min: 5, max: 45, step: 1, group: 'Timing' },
  { k: 'aiReact', label: 'Looks again every (ms)', def: 380, min: 50, max: 1500, step: 10, group: 'Computer: Normal' },
  { k: 'aiErr', label: 'Aim error (units)', def: 8, min: 0, max: 30, step: 0.5, group: 'Computer: Normal' },
  { k: 'aiCare', label: 'Notices the other colour coming (%)', def: 75, min: 0, max: 100, step: 1, group: 'Computer: Normal' },
  { k: 'aiReactHard', label: 'Looks again every (ms)', def: 260, min: 50, max: 1500, step: 10, group: 'Computer: Hard' },
  { k: 'aiErrHard', label: 'Aim error (units)', def: 5, min: 0, max: 30, step: 0.5, group: 'Computer: Hard' },
  { k: 'aiCareHard', label: 'Notices the other colour coming (%)', def: 88, min: 0, max: 100, step: 1, group: 'Computer: Hard' },
  { k: 'aiReactEasy', label: 'Looks again every (ms)', def: 520, min: 50, max: 1500, step: 10, group: 'Computer: Easy' },
  { k: 'aiErrEasy', label: 'Aim error (units)', def: 11, min: 0, max: 30, step: 0.5, group: 'Computer: Easy' },
  { k: 'aiCareEasy', label: 'Notices the other colour coming (%)', def: 60, min: 0, max: 100, step: 1, group: 'Computer: Easy' },
];
// Its Game lineup card's back (ui/lineup.js; the admin's Lineup card overrides them, config/lineup/hippo): what it is and how to win, where it sits from luck (1) to skill (5), and race (each their own) or shared (head-to-head).
export const lineupBlurb = 'Steer your hippo round the pond and gobble every ball of your colour. One bite of the other colour ends your round.';
export const luckSkill = 4;
export const format = 'race';
