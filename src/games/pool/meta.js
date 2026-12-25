// Pool: its names, its "?" explainer, its icon and its release default.
import { AGAIN_TUNE } from '../../core/tune.js';

export const info = { name: 'Pool',         hint: 'Sink all your balls (three each). The black ball loses' };
export const release = 'admin';   // the default (the admin's dashboard can change it)
export const minVersion = '1.16.0';   // (1.16.0: the first version with its rules as they are now, December 2026 audit; was 1.13.0); (1.13.0: the balls meet as true circles, physics-sim.js POOL: an older client's own play of a shot would not be the server's) the oldest client version that has this game (core/client.js: Find Match and friend rooms deal it only when both players' clients do)
export const category = 'skill';   // the game's kind, shown in its "?" explainer: 'luck', 'skill' or 'brain'
export const explainer = { name: 'Pool', play: 'Drag the cue to aim. Then drag the power bar up or down and let go to shoot. Slide it back to the bottom to cancel.{goAgain} Sink the white and a ball comes back for you: one of your sunk balls, or a new one if none is sunk.', win: 'Sink all your balls on the table first. Sink the black ball and you lose. If both last balls go in on the same shot, it\'s a draw.' };
// Its settings (the admin's Mini-game Settings; core/tune.js): dealt into each square; the shots' simulation reads them (physics.js: physOpt).
// {goAgain} in the explainer: the text below while "Go again on success" is on (AGAIN_TUNE), the other while off (ui/explainer.js fillTune).
export const goAgainText = { on: ' Sink your own ball to go again.', off: '' };
export const TUNE = [
  AGAIN_TUNE,
  { k: 'vMax', label: 'Full-power speed (units/s)', def: 300, min: 150, max: 360, step: 10, group: 'Rules' },
  { k: 'aiAimEasy', label: 'Easy: aim error (thousandths of a radian)', def: 45, min: 0, max: 150, step: 1, group: 'Computer: Easy' },
  { k: 'aiPowEasy', label: 'Easy: power error (%)', def: 6, min: 0, max: 20, step: 0.5, group: 'Computer: Easy' },
  { k: 'aiAim', label: 'Normal: aim error (thousandths of a radian)', def: 20, min: 0, max: 150, step: 1, group: 'Computer: Normal' },
  { k: 'aiPow', label: 'Normal: power error (%)', def: 2.5, min: 0, max: 20, step: 0.5, group: 'Computer: Normal' },
  { k: 'aiAimHard', label: 'Hard: aim error (thousandths of a radian)', def: 5, min: 0, max: 150, step: 1, group: 'Computer: Hard' },
  { k: 'aiPowHard', label: 'Hard: power error (%)', def: 1, min: 0, max: 20, step: 0.5, group: 'Computer: Hard' },
];
export const icon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="9" cy="15" r="4"/><circle cx="16.5" cy="8" r="3.5"/><path d="M3 21l3.5-3.5"/><circle cx="9" cy="15" r="1" fill="currentColor" stroke="none"/></svg>';
export const realTime = true;   // its move plays back in real time (a run, a recording, a timed round): never sped up past the replay's own speed (core/timer.js moveRate)
// Its Game lineup card's back (ui/lineup.js; the admin's Lineup card overrides them, config/lineup/pool): what it is and how to win, where it sits from luck (1) to skill (5), and race (each their own) or shared (head-to-head).
export const lineupBlurb = 'Aim the cue, set the power and shoot. Sink all your balls first, and never the black.';
export const luckSkill = 4;
export const format = 'shared';
