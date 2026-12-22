// Full House: its names, its "?" explainer, its icon, its release default and its settings (games/shared/eye.js has the ones
// every judge-by-eye game shares).
import { eyeTune, eyeVars } from '../shared/eye.js';

export const info = { name: 'Full House', hint: 'Guess how many are in the crowd. First to 10 points wins' };
export const release = 'admin';   // the default (the admin's dashboard can change it)
export const minVersion = '1.58.0';   // the oldest client version that has this game (core/client.js)
export const category = 'skill';   // the game's kind, shown in its "?" explainer: 'luck', 'skill' or 'brain'
export const placeholder = false;   // never on a new state's placeholder board (games/index.js PLACE_TYPES): the seeded deals stay as they were
export const turnSecs = 60;   // an online turn's time in this game (core/timer.js turnSecs): time to look and to settle on a guess
export const explainer = { name: 'Full House', play: 'The curtain opens on a theater for {lookSecs}. Guess how many people are in the seats. The closer you are, the more points: within {b1}% scores {p1}, within {b2}% {p2}, within {b3}% {p3}.', win: 'First to {goal} points.{evenText}' };
export const explainVars = v => ({ ...eyeVars(v), lookSecs: `${Math.round((Number(v.look) || 2000) / 100) / 10} seconds`.replace(/^1 seconds/, '1 second') });
export const icon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="7" cy="8" r="2.500"/><circle cx="17" cy="8" r="2.500"/><circle cx="12" cy="15" r="2.500"/><path d="M3 14c1-3 7-3 8 0M13 14c1-3 7-3 8 0M8 21c1-3 7-3 8 0"/></svg>';
export const TUNE = eyeTune({ unit: '% of the crowd', b: [4, 11, 24], max: 80, step: 1, err: [16.5, 11, 7.2], more: [
  { k: 'nMin', label: 'Smallest crowd', def: 14, min: 3, max: 100, step: 1, group: 'Board' },
  { k: 'nMax', label: 'Largest crowd', def: 72, min: 3, max: 100, step: 1, group: 'Board' },
  { k: 'look', label: 'How long the curtain is open (ms)', def: 2000, min: 300, max: 6000, step: 100, group: 'Timing' },
] });
export const AI_LEVELS = { miss: false };   // no mistake settings: its levels differ by how far off their guesses are
// Its Game lineup card's back (ui/lineup.js; the admin's Lineup card overrides them, config/lineup/fullhouse).
export const lineupBlurb = 'The curtain opens on a packed theater for two seconds. How many people did you see? Closest scores most.';
export const luckSkill = 4;
export const format = 'race';
