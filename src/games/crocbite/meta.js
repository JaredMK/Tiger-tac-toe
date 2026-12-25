// Croc Bite: its names, its "?" explainer, its icon, its release default and its settings (games/shared/eye.js has the ones
// every judge-by-eye game shares).
import { eyeTune, eyeVars } from '../shared/eye.js';

export const info = { name: 'Croc Bite', hint: 'Guess how wide the jaws opened. First to 10 points wins' };
export const release = 'admin';   // the default (the admin's dashboard can change it)
export const minVersion = '1.58.0';   // the oldest client version that has this game (core/client.js)
export const category = 'skill';   // the game's kind, shown in its "?" explainer: 'luck', 'skill' or 'brain'
export const placeholder = false;   // never on a new state's placeholder board (games/index.js PLACE_TYPES): the seeded deals stay as they were
export const turnSecs = 60;   // an online turn's time in this game (core/timer.js turnSecs): time to look and to settle on a guess
export const explainer = { name: 'Croc Bite', play: 'A croc opens its jaws for a moment, then snaps them shut. Guess how many degrees wide they were. The closer you are, the more points: exactly right scores {pExact}, within {bNear}° {pNear}, within {b1}° {p1}, within {b2}° {p2}, within {b3}° {p3}.', win: 'First to {goal} points.{evenText}' };
export const explainVars = eyeVars;
export const icon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 14L20 6v4L9 14l11 3v3L3 16z"/><path d="M12 10l1 2.500M16 8l.8 2.500M13 15l.500-1.500"/></svg>';
export const TUNE = eyeTune({ unit: 'degrees', b: [3, 8, 17], max: 60, step: 1, err: [12, 8, 5.2], top: { exact: 10, near: 1, pts: 7 }, more: [
  { k: 'look', label: 'How long the jaws are open (ms)', def: 900, min: 200, max: 4000, step: 100, group: 'Timing' },
] });
export const AI_LEVELS = { miss: false };   // no mistake settings: its levels differ by how far off their guesses are
// Its Game lineup card's back (ui/lineup.js; the admin's Lineup card overrides them, config/lineup/crocbite).
export const lineupBlurb = 'A croc opens wide for a moment. Guess the angle of its bite in degrees. Closest scores most.';
export const luckSkill = 4;
export const format = 'race';
