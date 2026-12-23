// Shark Snack: its names, its "?" explainer, its icon, its release default and its settings.

export const info = { name: 'Shark Snack', hint: 'Steer your shark to eat the little fish of your colour. Keep away from the other colour. First to eat all of theirs wins' };
export const release = 'admin';   // the default (the admin's dashboard can change it): Admin only on every platform
export const minVersion = '1.44.0';   // the oldest client version that has this game (core/client.js)
export const turnSecs = 60;   // an online turn's time in this game (core/timer.js turnSecs): 60 seconds, against the match's 30
export const category = 'skill';   // the game's kind, shown in its "?" explainer: 'luck', 'skill' or 'brain'
export const placeholder = false;   // never on a new state's placeholder board (games/index.js PLACE_TYPES): the seeded deals stay as they were
export const superChaos = false;   // (a timed round after Go: Classic only)
export const realTime = true;   // its move plays back in real time (a round): never sped up past the replay's own speed (core/timer.js moveRate)
export const explainer = { name: 'Shark Snack', play: 'A turn is one round of {secs} seconds. Drag or tap and your shark swims to your finger. Touch a fish of your colour to eat it: eaten fish stay eaten. {penaltyText}', win: 'First to eat all {balls} fish of their colour.{evenText}' };
export const explainVars = v => ({
  penaltyText: Number(v.penalty) > 0 ? `Bite a fish of the other colour and your shark coughs ${Number(v.penalty) === 1 ? 'one of yours' : v.penalty + ' of yours'} back out. Your round goes on.` : 'Bite a fish of the other colour and your shark is stunned for a moment. Your round goes on.',
  evenText: v.even === 'on' && v.boards !== 'shared' ? ' If the first player gets there with a round more played, the other player has one round to answer: clear theirs too and it is a draw.' : '',
});
export const icon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M2.500 13c3-4.500 8-6 12.500-5 2.800.6 5 2.200 6.500 4.500-1.500 2.800-4 4.500-7 5-4.500.8-9-.8-12-4.500z"/><path d="M10 8.200l2.500-4.700 2.300 4.600"/><path d="M2.500 13l-1-3.500M2.500 13l-1 3.500"/><path d="M14.500 14.500l1.300-1.500 1.300 1.500 1.300-1.500 1.300 1.300"/><circle cx="16.500" cy="10.600" r=".8" fill="currentColor"/></svg>';
// Its settings (the admin's Games page; core/tune.js). Board: the fish each player must eat, the other colour's
// fish in a sea (race) and whether it is a sea each or one shared sea. Rules: what a wrong bite costs (fish coughed
// back, the stun; it never ends the round), equal turns, and the sizes and speeds. Timing: a round's length.
// Computer: its hand by level (rules.js sharkAi): how often it looks again, how far off it aims, and how often it
// notices a fish of the other colour coming. Defaults by tests/sim/shark.sim.js.
export const AI_LEVELS = { miss: false };
export const TUNE = [
  { k: 'balls', label: 'Fish of your colour to eat', def: 16, min: 3, max: 24, step: 1, group: 'Board' },
  { k: 'hazards', label: 'Fish of the other colour in your sea (a sea each)', def: 12, min: 0, max: 16, step: 1, group: 'Board' },
  { k: 'boards', label: 'Seas: a sea each (race) or one shared (the other colour is what the other player has left)', def: 'race', opts: ['race', 'shared'], group: 'Board' },
  { k: 'penalty', label: 'Biting the other colour: your eaten fish coughed back out (0: none; the round goes on)', def: 1, min: 0, max: 3, step: 1, group: 'Rules' },
  { k: 'stun', label: 'Stun after a wrong bite (ms)', def: 600, min: 0, max: 3000, step: 50, group: 'Rules' },
  { k: 'even', label: 'Equal turns (a sea each: the other player answers; both clear: a draw)', def: 'off', opts: ['off', 'on'], group: 'Rules' },
  { k: 'speed', label: 'Fish speed (units a second; the sea is 100 wide)', def: 24, min: 6, max: 80, step: 1, group: 'Rules' },
  { k: 'shark', label: 'Shark speed (units a second)', def: 28, min: 10, max: 120, step: 1, group: 'Rules' },
  { k: 'mouth', label: 'Mouth size (radius, units)', def: 4.5, min: 3, max: 14, step: 0.5, group: 'Rules' },
  { k: 'secs', label: 'Round length (s)', def: 8, min: 3, max: 45, step: 1, group: 'Timing' },
  { k: 'aiReact', label: 'Looks again every (ms)', def: 380, min: 50, max: 1500, step: 10, group: 'Computer: Normal' },
  { k: 'aiErr', label: 'Aim error (units)', def: 8, min: 0, max: 30, step: 0.5, group: 'Computer: Normal' },
  { k: 'aiCare', label: 'Notices the other colour coming (%)', def: 75, min: 0, max: 100, step: 1, group: 'Computer: Normal' },
  { k: 'aiReactHard', label: 'Looks again every (ms)', def: 200, min: 50, max: 1500, step: 10, group: 'Computer: Hard' },
  { k: 'aiErrHard', label: 'Aim error (units)', def: 3.5, min: 0, max: 30, step: 0.5, group: 'Computer: Hard' },
  { k: 'aiCareHard', label: 'Notices the other colour coming (%)', def: 94, min: 0, max: 100, step: 1, group: 'Computer: Hard' },
  { k: 'aiReactEasy', label: 'Looks again every (ms)', def: 620, min: 50, max: 1500, step: 10, group: 'Computer: Easy' },
  { k: 'aiErrEasy', label: 'Aim error (units)', def: 13, min: 0, max: 30, step: 0.5, group: 'Computer: Easy' },
  { k: 'aiCareEasy', label: 'Notices the other colour coming (%)', def: 50, min: 0, max: 100, step: 1, group: 'Computer: Easy' },
];
// Its Game lineup card's back (ui/lineup.js; the admin's Lineup card overrides them, config/lineup/shark): what it is and how to win, where it sits from luck (1) to skill (5), and race (each their own) or shared (head-to-head).
export const lineupBlurb = 'Steer your shark and snap up every little fish of your colour. Bite the other colour and one of yours swims free.';
export const luckSkill = 4;
export const format = 'race';
