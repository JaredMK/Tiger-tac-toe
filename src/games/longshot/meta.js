// Long Shot: its names, its "?" explainer, its icon, its release default and its settings (December 2026).
export const info = { name: 'Long Shot', hint: 'Fire your gnome down the course. Bombs and trampolines send it farther, spikes stop it' };
export const release = 'admin';   // the default (the admin's dashboard can change it)
export const minVersion = '1.69.0';   // the oldest client version that has this game (core/client.js)
export const category = 'skill';   // the game's kind, shown in its "?" explainer: 'luck', 'skill' or 'brain'
export const placeholder = false;   // never on a new state's placeholder board (games/index.js PLACE_TYPES): the seeded deals stay as they were
export const explainer = { name: 'Long Shot', play: 'Drag on the field to aim your cannon. The farther you drag, the more power. Tap Fire to launch your gnome. Powder kegs, sky bombs, rockets and trampolines send it farther. Spikes stop it. Your next shot starts where your gnome stopped.', win: 'Be the first to get your gnome past the finish line, {len} m away.' };
// The icon: a cannon on its wheel, a gnome on its way.
export const icon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 15.500l9-6 2.500 3.500-9 6z"/><circle cx="6.500" cy="18.500" r="2.500"/><path d="M17 7.500l1.500-1"/><circle cx="20.500" cy="4.500" r="1.500"/><path d="M2.500 21.500h19"/></svg>';
// Its settings (the admin's Games page; core/tune.js): read with lsCfg(mini). The course's length (kept on the square
// as it is dealt), how many of each thing stand on it, the cannon's full-power speed and the pull on a gnome, what a
// bounce and a slide keep, the kick of a keg and of a sky bomb, a rocket's ride, and the computer's aim: its error on
// the angle (degrees) and on the power (points), a normal spread each, by level.
// Tuned by tests/sim/longshot.sim.js (see its header for the numbers).
export const TUNE = [
  { k: 'len', label: 'Course length (m)', def: 800, min: 200, max: 1500, step: 50, group: 'Board' },
  { k: 'spikes', label: 'Spike patches on the course', def: 13, min: 0, max: 30, step: 1, group: 'Board' },
  { k: 'tramps', label: 'Trampolines on the course', def: 5, min: 0, max: 30, step: 1, group: 'Board' },
  { k: 'kegs', label: 'Powder kegs on the course', def: 5, min: 0, max: 30, step: 1, group: 'Board' },
  { k: 'bombs', label: 'Sky bombs over the course', def: 8, min: 0, max: 30, step: 1, group: 'Board' },
  { k: 'rockets', label: 'Rockets over the course', def: 3, min: 0, max: 30, step: 1, group: 'Board' },
  { k: 'even', label: 'Equal turns: the other player gets one launch to answer', def: 'on', opts: ['off', 'on'], group: 'Rules' },
  { k: 'speed', label: 'A full-power shot\'s speed', def: 50, min: 40, max: 90, step: 1, group: 'Rules' },
  { k: 'gravity', label: 'Gravity', def: 45, min: 30, max: 100, step: 1, group: 'Rules' },
  { k: 'bounce', label: 'A bounce keeps this much height (%)', def: 45, min: 0, max: 80, step: 5, group: 'Rules' },
  { k: 'grip', label: 'A bounce keeps this much forward speed (%)', def: 65, min: 30, max: 100, step: 5, group: 'Rules' },
  { k: 'slide', label: 'How fast a slide slows down', def: 45, min: 10, max: 120, step: 5, group: 'Rules' },
  { k: 'kegKick', label: 'Powder keg: how hard it blasts', def: 20, min: 5, max: 60, step: 1, group: 'Rules' },
  { k: 'bombKick', label: 'Sky bomb: how hard it kicks', def: 16, min: 5, max: 60, step: 1, group: 'Rules' },
  { k: 'tramp', label: 'Trampoline: the least it throws a gnome up', def: 22, min: 10, max: 48, step: 1, group: 'Rules' },
  { k: 'rocketSecs', label: 'Rocket: how long the ride lasts (tenths of a second)', def: 4, min: 2, max: 20, step: 1, group: 'Rules' },
  { k: 'aiAng', label: 'Angle error (degrees)', def: 4, min: 0, max: 30, step: 0.25, group: 'Computer: Normal' },
  { k: 'aiPow', label: 'Power error', def: 6, min: 0, max: 40, step: 0.25, group: 'Computer: Normal' },
  { k: 'aiAngHard', label: 'Angle error (degrees)', def: 2.5, min: 0, max: 30, step: 0.25, group: 'Computer: Hard' },
  { k: 'aiPowHard', label: 'Power error', def: 3.5, min: 0, max: 40, step: 0.25, group: 'Computer: Hard' },
  { k: 'aiAngEasy', label: 'Angle error (degrees)', def: 9, min: 0, max: 30, step: 0.25, group: 'Computer: Easy' },
  { k: 'aiPowEasy', label: 'Power error', def: 13, min: 0, max: 40, step: 0.25, group: 'Computer: Easy' },
];
export const AI_LEVELS = { miss: false };   // (its levels differ by their aim alone: no extra mistake rate)
// Its Game lineup card's back (ui/lineup.js): what it is and how to win, where it sits from luck (1) to skill (5), and race (each their own) or shared (head-to-head).
export const lineupBlurb = 'Fire your gnome from a cannon. Hit bombs and trampolines, dodge spikes. First past the finish line wins.';
export const luckSkill = 3;
export const format = 'shared';
