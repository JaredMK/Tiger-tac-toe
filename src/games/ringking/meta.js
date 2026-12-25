// King of the Ring: its names, its "?" explainer, its icon, its release default and its settings.

export const info = { name: 'King of the Ring', hint: 'Slide stones up the ice. Get two of yours in the ring at once' };
export const release = 'admin';   // the default (the admin's dashboard can change it)
export const minVersion = '1.66.0';   // the oldest client version that has this game (core/client.js)
export const category = 'skill';   // the game's kind, shown in its "?" explainer: 'luck', 'skill' or 'brain'
export const placeholder = false;   // never on a new state's placeholder board (games/index.js PLACE_TYPES): the seeded deals stay as they were
export const superChaos = false;   // one shared sheet, a throw a turn: Classic only
export const explainer = { name: 'King of the Ring', play: 'Each turn, slide one stone up the ice. {throwText} Stones stay where they stop, and you can knock theirs out of the ring, or off the ice. A stone that stops short of the line is taken away.', win: 'Have {goal} of your stones inside the ring at once. Careful: knock {goal} of theirs in and they win.' };
export const icon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="9" r="7"/><circle cx="12" cy="9" r="2.800"/><circle cx="12" cy="20.500" r="2" fill="currentColor"/><path d="M12 18v-1.500"/></svg>';
// The computer's levels (core/tune.js levelTune): its mistakes are its own aim errors below, so only the thinking time.
export const AI_LEVELS = { miss: false };
export const explainVars = v => ({ throwText: v.controls === 'pull' ? 'Press near the bottom, pull back like a slingshot and let go.' : 'Three taps: the first stops the stone where it will start, the second sets the aim, the third the power.' });
export const TUNE = [
  { k: 'goal', label: 'Stones in the ring at once to win', def: 2, min: 2, max: 4, step: 1, group: 'Rules' },
  { k: 'stones', label: 'Stones each on the ice at most (the furthest out is lifted for the next)', def: 5, min: 3, max: 8, step: 1, group: 'Rules' },
  { k: 'maxTurns', label: 'Throws each before the square ends on the count (level: a draw)', def: 12, min: 4, max: 30, step: 1, group: 'Rules' },
  { k: 'controls', label: 'How a stone is thrown (taps: three taps stop the place, the aim and the power; pull: pull back and let go)', def: 'taps', opts: ['taps', 'pull'], group: 'Rules' },
  { k: 'spotMs', label: 'Place sweep: there and back (ms)', def: 1700, min: 600, max: 4000, step: 50, group: 'Timing' },
  { k: 'aimMs', label: 'Aim sweep: there and back (ms)', def: 1900, min: 600, max: 4000, step: 50, group: 'Timing' },
  { k: 'powMs', label: 'Power sweep: there and back (ms)', def: 1500, min: 600, max: 4000, step: 50, group: 'Timing' },
  { k: 'ringR', label: 'Ring size (radius; the ice is 100 wide)', def: 18, min: 14, max: 30, step: 1, group: 'Board' },
  { k: 'stoneR', label: 'Stone size (radius)', def: 5.5, min: 4, max: 7, step: 0.25, group: 'Board' },
  { k: 'friction', label: 'Friction (%: more stops stones sooner)', def: 100, min: 50, max: 200, step: 5, group: 'Board' },
  { k: 'power', label: 'Max power (%: a full throw\'s speed)', def: 100, min: 60, max: 140, step: 5, group: 'Board' },
  { k: 'aiAng', label: 'Aim error (degrees)', def: 2.5, min: 0, max: 15, step: 0.25, group: 'Computer: Normal' },
  { k: 'aiPow', label: 'Power error (points of 100)', def: 5, min: 0, max: 30, step: 0.5, group: 'Computer: Normal' },
  { k: 'aiAngHard', label: 'Aim error (degrees)', def: 2, min: 0, max: 15, step: 0.25, group: 'Computer: Hard' },
  { k: 'aiPowHard', label: 'Power error (points of 100)', def: 4, min: 0, max: 30, step: 0.5, group: 'Computer: Hard' },
  { k: 'aiAngEasy', label: 'Aim error (degrees)', def: 3.5, min: 0, max: 15, step: 0.25, group: 'Computer: Easy' },
  { k: 'aiPowEasy', label: 'Power error (points of 100)', def: 7, min: 0, max: 30, step: 0.5, group: 'Computer: Easy' },
];
// Its Game lineup card's back (ui/lineup.js; the admin's Lineup card overrides them, config/lineup/ringking).
export const lineupBlurb = 'Slide stones up shared ice and knock theirs away. Two of yours in the ring at once wins.';
export const luckSkill = 4;
export const format = 'shared';
