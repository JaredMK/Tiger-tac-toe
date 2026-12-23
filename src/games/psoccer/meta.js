// Pool Soccer: its names, its "?" explainer, its icon, its release default and its settings.

export const info = { name: 'Pool Soccer', hint: 'Pull back one of your discs and let go to flick it. Knock the ball into the other goal' };
export const release = 'admin';   // the default (the admin's dashboard can change it): Admin only on every platform
export const minVersion = '1.58.0';   // the oldest client version that has this game (core/client.js)
export const category = 'skill';   // the game's kind, shown in its "?" explainer: 'luck', 'skill' or 'brain'
export const placeholder = false;   // never on a new state's placeholder board (games/index.js PLACE_TYPES): the seeded deals stay as they were
export const superChaos = false;   // (one shared pitch, a flick a turn: Classic only)
export const explainer = { name: 'Pool Soccer', play: 'Each turn, flick one of your discs: pull back on it like a slingshot and let go. Discs bounce off each other, the ball and the walls. Knock the ball into the other player\'s goal. Careful: an own goal counts for them. Both goals are shut for each player\'s first flick.', win: '{goalText}' };
export const explainVars = v => ({ goalText: Number(v.goals) > 1 ? `First to ${Number(v.goals)} goals.` : 'Score a goal.' });
// The icon: a ball between two discs, a goal at the top.
export const icon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2.500"/><path d="M8.500 3v2.500h7V3"/><circle cx="12" cy="11.500" r="1.800" fill="currentColor"/><circle cx="8" cy="17" r="2.300"/><circle cx="16.500" cy="16" r="2.300"/></svg>';
// The computer's levels (core/tune.js levelTune): its mistakes are its own aim errors below, so only the thinking time.
export const AI_LEVELS = { miss: false };
// Its settings (the admin's Games page; core/tune.js): read with psCfg(mini). The pitch is 100 wide and 140 long.
// Tuned by tests/sim/psoccer.sim.js (see its header for the numbers).
export const TUNE = [
  { k: 'goals', label: 'Goals to win', def: 1, min: 1, max: 5, step: 1, group: 'Rules' },
  { k: 'maxTurns', label: 'Turns each from a kick-off with no goal before the square ends (level: a draw)', def: 12, min: 3, max: 40, step: 1, group: 'Rules' },
  { k: 'pieces', label: 'Discs per side', def: 5, opts: [3, 4, 5], group: 'Board' },
  { k: 'pieceR', label: 'Disc size (radius; the pitch is 100 wide)', def: 5.5, min: 4, max: 7, step: 0.25, group: 'Board' },
  { k: 'ballR', label: 'Ball size (radius)', def: 3.5, min: 2.5, max: 5, step: 0.25, group: 'Board' },
  { k: 'goalW', label: 'Goal width', def: 36, min: 18, max: 50, step: 1, group: 'Board' },
  { k: 'friction', label: 'Friction (%: more stops everything sooner)', def: 100, min: 40, max: 250, step: 5, group: 'Board' },
  { k: 'power', label: 'Max power (%: a full flick\'s speed)', def: 100, min: 50, max: 160, step: 5, group: 'Board' },
  { k: 'aiAng', label: 'Aim error (degrees)', def: 3, min: 0, max: 20, step: 0.25, group: 'Computer: Normal' },
  { k: 'aiPow', label: 'Power error (points of 100)', def: 8, min: 0, max: 40, step: 1, group: 'Computer: Normal' },
  { k: 'aiAngHard', label: 'Aim error (degrees)', def: 1.5, min: 0, max: 20, step: 0.25, group: 'Computer: Hard' },
  { k: 'aiPowHard', label: 'Power error (points of 100)', def: 4, min: 0, max: 40, step: 1, group: 'Computer: Hard' },
  { k: 'aiAngEasy', label: 'Aim error (degrees)', def: 4.25, min: 0, max: 20, step: 0.25, group: 'Computer: Easy' },
  { k: 'aiPowEasy', label: 'Power error (points of 100)', def: 12, min: 0, max: 40, step: 1, group: 'Computer: Easy' },
];
// Its Game lineup card's back (ui/lineup.js; the admin's Lineup card overrides them, config/lineup/psoccer): what it is and how to win, where it sits from luck (1) to skill (5), and race (each their own) or shared (head-to-head).
export const lineupBlurb = 'Flick your discs like a slingshot to knock the ball past the keeper. First goal takes it.';
export const luckSkill = 4;
export const format = 'shared';
