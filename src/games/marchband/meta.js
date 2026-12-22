// Marching Band: its names, its "?" explainer, its icon, its release default and its settings (games/shared/eye.js has the ones
// every judge-by-eye game shares).
import { eyeTune, eyeVars } from '../shared/eye.js';

export const info = { name: 'Marching Band', hint: 'Keep the beat when the drummer stops. First to 10 points wins' };
export const release = 'admin';   // the default (the admin's dashboard can change it)
export const minVersion = '1.58.0';   // the oldest client version that has this game (core/client.js)
export const category = 'skill';   // the game's kind, shown in its "?" explainer: 'luck', 'skill' or 'brain'
export const placeholder = false;   // never on a new state's placeholder board (games/index.js PLACE_TYPES): the seeded deals stay as they were
export const realTime = true;   // its move is a run of taps in real time (core/timer.js moveRate)
export const turnSecs = 60;   // an online turn's time in this game (core/timer.js turnSecs): time to look and to settle on a guess
export const explainer = { name: 'Marching Band', play: 'The drummer gives {lead} beats, then drops the sticks. Keep the same beat going: tap {taps} times. The closer your speed is to the drummer’s, the more points: within {b1}% scores {p1}, within {b2}% {p2}, within {b3}% {p3}.', win: 'First to {goal} points.{evenText}' };
export const explainVars = eyeVars;
export const icon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="12" cy="11" rx="8" ry="3"/><path d="M4 11v7c0 4 16 4 16 0v-7M4 14l5 6 6-6 5 6M6 3l5 6M18 3l-5 6"/></svg>';
export const TUNE = eyeTune({ unit: '% of the beat', b: [1, 2.5, 5.5], max: 30, err: [3.8, 2.5, 1.6], more: [
  { k: 'bpmMin', label: 'Slowest beat (a minute)', def: 80, min: 40, max: 200, step: 1, group: 'Board' },
  { k: 'bpmMax', label: 'Fastest beat (a minute)', def: 150, min: 40, max: 200, step: 1, group: 'Board' },
  { k: 'lead', label: 'Beats the drummer gives', def: 6, min: 3, max: 12, step: 1, group: 'Timing' },
  { k: 'taps', label: 'Taps to make', def: 8, min: 4, max: 16, step: 1, group: 'Timing' },
] });
export const AI_LEVELS = { miss: false };   // no mistake settings: its levels differ by how far off their guesses are
// Its Game lineup card's back (ui/lineup.js; the admin's Lineup card overrides them, config/lineup/marchband).
export const lineupBlurb = 'The drummer drops the sticks. Tap on to keep the band in step at the same beat. Closest scores most.';
export const luckSkill = 5;
export const format = 'race';
