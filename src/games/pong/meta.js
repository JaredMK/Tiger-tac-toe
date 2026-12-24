// Cup Pong: its names, its "?" explainer, its icon and its release default.
import { AGAIN_TUNE } from '../../core/tune.js';

export const info = { name: 'Cup Pong',     hint: 'Flick to throw. Sink all three cups' };
export const release = 'admin';   // the default (the admin's dashboard can change it)
export const minVersion = '1.8.0';   // (1.8.0: the first version with its rules as they are now, December 2026 audit; was 1.0.0); the oldest client version that has this game (core/client.js: Find Match and friend rooms deal it only when both players' clients do)
export const category = 'skill';   // the game's kind, shown in its "?" explainer: 'luck', 'skill' or 'brain'
export const superChaos = true;   // Super Chaos: dealt in simultaneous rounds
export const explainer = { name: 'Cup Pong', play: 'Flick up to throw. A faster flick goes further.{goAgain}', win: 'Sink all 3 of your cups.' };
export const icon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"><path d="M4 3h7l-1 10H5z"/><path d="M13 3h7l-1 10h-5z"/><path d="M8.5 13h7l-1 8h-5z"/><circle cx="12" cy="20.5" r="1.4" fill="currentColor" stroke="none"/></svg>';
// Its settings (the admin's Mini-game Settings; core/tune.js): the throw's scatter and the rim, the flick's feel (how
// fast a flick throws near and far, the angle's gain: rules.js pongFlick), and the computer's aim.
// {goAgain} in the explainer: the text below while "Go again on success" is on (AGAIN_TUNE), the other while off (ui/explainer.js fillTune).
export const goAgainText = { on: ' Sink one? Throw again.', off: '' };
export const TUNE = [
  AGAIN_TUNE,
  { k: 'spread', label: 'Throw scatter (table lengths; 0 = lands where flicked)', def: 0, min: 0, max: 0.15, step: 0.002, group: 'Rules' },
  { k: 'rimIn', label: 'Rim that drops in (% of its width, from the cup)', def: 25, min: 0, max: 100, step: 1, group: 'Rules' },
  { k: 'flickMin', label: 'Flick speed for a short throw (px/ms)', def: 0.4, min: 0.1, max: 1.5, step: 0.05, group: 'Rules' },
  { k: 'flickMax', label: 'Flick speed for the longest throw (px/ms)', def: 1.7, min: 0.6, max: 4, step: 0.05, group: 'Rules' },
  { k: 'angleGain', label: 'Flick angle gain', def: 1, min: 0.5, max: 2, step: 0.05, group: 'Rules' },
  { k: 'aiLooseEasy', label: "Easy: aim and power error (% of Normal's; it throws at any cup)", def: 150, min: 10, max: 1500, step: 10, group: 'Computer: Easy' },
  { k: 'aiAim', label: "Normal: aim error (it throws at any cup)", def: 0.11, min: 0, max: 0.3, step: 0.001, group: 'Computer: Normal' },
  { k: 'aiPower', label: "Normal: power error", def: 0.13, min: 0, max: 0.3, step: 0.001, group: 'Computer: Normal' },
  { k: 'aiLooseHard', label: "Hard: aim and power error (% of Normal's; it aims where a throw is likeliest to sink one)", def: 70, min: 0, max: 200, step: 5, group: 'Computer: Hard' },
];
// Its Game lineup card's back (ui/lineup.js; the admin's Lineup card overrides them, config/lineup/pong): what it is and how to win, where it sits from luck (1) to skill (5), and race (each their own) or shared (head-to-head).
export const lineupBlurb = 'Flick to throw the ball into the cups. Sink all three of your cups first.';
export const luckSkill = 4;
export const format = 'race';
