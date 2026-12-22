// Safety Net: its names, its "?" explainer, its icon, its release default and its settings (games/shared/eye.js has the ones
// every judge-by-eye game shares).
import { eyeTune, eyeVars } from '../shared/eye.js';

export const info = { name: 'Safety Net', hint: 'Guess the landing, set the net. First to 10 points wins' };
export const release = 'admin';   // the default (the admin's dashboard can change it)
export const minVersion = '1.58.0';   // the oldest client version that has this game (core/client.js)
export const category = 'skill';   // the game's kind, shown in its "?" explainer: 'luck', 'skill' or 'brain'
export const placeholder = false;   // never on a new state's placeholder board (games/index.js PLACE_TYPES): the seeded deals stay as they were
export const turnSecs = 60;   // an online turn's time in this game (core/timer.js turnSecs): time to look and to settle on a guess
export const explainer = { name: 'Safety Net', play: 'A daredevil is fired from a cannon and disappears into a cloud. Tap Fire, watch the start, then drag the net to where the daredevil will come down. The closer the net, the more points: within {b1}% of the width scores {p1}, within {b2}% of the width {p2}, within {b3}% of the width {p3}.', win: 'First to {goal} points.{evenText}' };
export const explainVars = eyeVars;
export const icon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 19l6-9 4 3-4 6zM14 5h.01M18 8h.01M20 12h.01"/><path d="M13 20h9M14.500 20l1-3h5l1 3"/></svg>';
export const TUNE = eyeTune({ unit: '% of the scene', b: [2, 4.5, 9], max: 40, err: [6.8, 4.5, 3], more: [
  { k: 'seen', label: 'How much of the flight is on show (%)', def: 44, min: 25, max: 80, step: 1, group: 'Timing' },
] });
export const AI_LEVELS = { miss: false };   // no mistake settings: its levels differ by how far off their guesses are
// Its Game lineup card's back (ui/lineup.js; the admin's Lineup card overrides them, config/lineup/safetynet).
export const lineupBlurb = 'Fired from a cannon, lost in a cloud. Put the net where the daredevil will land. Closest scores most.';
export const luckSkill = 4;
export const format = 'race';
