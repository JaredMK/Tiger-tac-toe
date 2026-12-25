// Balloon Launch: its names, its "?" explainer, its icon, its release default and its settings.

export const info = { name: 'Balloon Launch', hint: 'Pump it up, then let it fly. If it bursts, you get no points' };
export const release = 'admin';   // the default (the admin's dashboard can change it)
export const minVersion = '1.66.0';   // the oldest client version that has this game (core/client.js)
export const category = 'luck';   // the game's kind, shown in its "?" explainer: 'luck', 'skill' or 'brain'
export const placeholder = false;   // never on a new state's placeholder board (games/index.js PLACE_TYPES): the seeded deals stay as they were
export const explainer = { name: 'Balloon Launch', play: 'Pump the balloon as often as you dare, then let it go. More air flies higher and scores more, but any pump could burst it, and then you get nothing.{maxText}', win: 'First to {target} points.' };
// {maxText}: how many pumps a balloon holds.
export const explainVars = v => ({ maxText: v.maxPumps > 0 && v.maxPumps < 10 ? ` A balloon holds ${v.maxPumps} pumps.` : '' });
export const icon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3c3.6 0 6 2.600 6 6 0 3.700-3 6.500-6 6.500S6 12.700 6 9c0-3.400 2.400-6 6-6z"/><path d="M10.800 15.500 12 17.500l1.200-2M12 17.500c-1.500 1.500 1.500 2.500 0 4"/></svg>';
export const AI_LEVELS = { miss: false };   // no mistake settings: its levels differ by when they let go
// Its settings (the admin's Games page; core/tune.js): the target, how a balloon's burst chance grows, what its air is
// worth, how much it holds, and when the computer lets go.
export const TUNE = [
  { k: 'target', label: 'Points to take the square', def: 20, min: 5, max: 60, step: 1, group: 'Rules' },
  { k: 'safe', label: 'Pumps that can never burst a new balloon', def: 1, min: 0, max: 4, step: 1, group: 'Rules' },
  { k: 'pop0', label: 'Burst chance of the first risky pump (%)', def: 8, min: 1, max: 50, step: 1, group: 'Rules' },
  { k: 'popStep', label: 'Burst chance added by each pump after it (%)', def: 8, min: 0, max: 30, step: 1, group: 'Rules' },
  { k: 'popCap', label: 'Highest burst chance of a pump (%)', def: 90, min: 20, max: 100, step: 5, group: 'Rules' },
  { k: 'maxPumps', label: 'Most pumps a balloon holds', def: 10, min: 3, max: 12, step: 1, group: 'Rules' },
  { k: 'every', label: 'Pumps before each pump lifts it one point more (2: 1, 1, 2, 2, 3, 3…)', def: 2, min: 1, max: 5, step: 1, group: 'Rules' },
  { k: 'aiGo', label: 'Normal: lets go once the balloon has this many pumps', def: 4, min: 1, max: 12, step: 1, group: 'Computer: Normal' },
  { k: 'aiGoEasy', label: 'Easy: lets go once the balloon has this many pumps (it never chases a lead)', def: 3, min: 1, max: 12, step: 1, group: 'Computer: Easy' },
];
// Its Game lineup card's back (ui/lineup.js; the admin's Lineup card overrides them, config/lineup/balloon): what it is and how to win, where it sits from luck (1) to skill (5), and race (each their own) or shared (head-to-head).
export const lineupBlurb = 'Pump your balloon as big as you dare, then let it fly for points. Pump once too often and it bursts.';
export const luckSkill = 2;
export const format = 'race';
