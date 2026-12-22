// Bird Song: its names, its "?" explainer, its icon, its release default and its settings (games/shared/eye.js has the ones
// every judge-by-eye game shares).
import { eyeTune, eyeVars } from '../shared/eye.js';

export const info = { name: 'Bird Song', hint: 'Find the note halfway between. First to 10 points wins' };
export const release = 'admin';   // the default (the admin's dashboard can change it)
export const minVersion = '1.55.0';   // the oldest client version that has this game (core/client.js)
export const category = 'skill';   // the game's kind, shown in its "?" explainer: 'luck', 'skill' or 'brain'
export const placeholder = false;   // never on a new state's placeholder board (games/index.js PLACE_TYPES): the seeded deals stay as they were
export const turnSecs = 60;   // an online turn's time in this game (core/timer.js turnSecs): time to look and to settle on a guess
export const explainer = { name: 'Bird Song', play: 'Two birds sing, one low and one high. Slide the third bird’s note to exactly halfway between them. With no sound, tap the eye: each note becomes a shade, and you look for the shade halfway between. The closer you are, the more points: within {b1}% of the gap scores {p1}, within {b2}% of the gap {p2}, within {b3}% of the gap {p3}.', win: 'First to {goal} points.{evenText}' };
export const explainVars = eyeVars;
export const icon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 13c0-5 4-8 8-8 3 0 5 2 5 4l3 1-3 1.500c0 5-3 7.500-7 7.500-3 0-6-2-6-6zM10 19v3M13 8.500h.01M8 13c1 2 4 2 5 0"/></svg>';
export const TUNE = eyeTune({ unit: '% of the gap', b: [4, 10, 22], max: 50, step: 1, err: [15, 10, 6.5] });
export const AI_LEVELS = { miss: false };   // no mistake settings: its levels differ by how far off their guesses are
// Its Game lineup card's back (ui/lineup.js; the admin's Lineup card overrides them, config/lineup/birdsong).
export const lineupBlurb = 'Two birds sing. Slide a third bird to the note halfway between. Works with the sound off too. Closest scores most.';
export const luckSkill = 5;
export const format = 'race';
