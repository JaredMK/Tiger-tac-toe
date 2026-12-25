// Bump: its names, its "?" explainer, its icon and its release default.

export const info = { name: 'Bump',         hint: 'Spin 1, 2 or 3. Land on your opponent to send them home' };
export const release = 'released';   // the default (the admin's dashboard can change it)
export const minVersion = '1.14.0';   // (1.14.0: the first version with its rules as they are now, December 2026 audit; was 1.0.0); the oldest client version that has this game (core/client.js: Find Match and friend rooms deal it only when both players' clients do)
export const category = 'luck';   // the game's kind, shown in its "?" explainer: 'luck', 'skill' or 'brain'
export const superChaos = true;   // Super Chaos: dealt in simultaneous rounds
export const explainer = { name: 'Bump', play: 'Spin and move 1, 2 or 3 spaces. Land on your opponent to send them back home.', win: 'Reach the finish first.' };
export const scExplainer = { name: 'Bump', play: 'Spin and move 1, 2 or 3 spaces. Land on your opponent to send them back home. If players land on the same space together they both go home.', win: 'Reach the finish first.' };   // in Super Chaos
// Its settings (the admin's Mini-game Settings; core/tune.js): dealt into each square (pos).
export const TUNE = [
  { k: 'start', label: 'Both pieces start on (space, 0: Home)', def: 0, min: 0, max: 4, step: 1, group: 'Board' },
];
export const icon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="7" cy="15" r="4.2"/><circle cx="17" cy="15" r="4.2" fill="currentColor"/><path d="M12 3.5v3.2M7.6 5.2l1.8 2.4M16.4 5.2l-1.8 2.4"/></svg>';
// Its Game lineup card's back (ui/lineup.js; the admin's Lineup card overrides them, config/lineup/bump): what it is and how to win, where it sits from luck (1) to skill (5), and race (each their own) or shared (head-to-head).
export const lineupBlurb = 'Spin and move 1, 2 or 3 spaces. Land on your opponent to send them home. Reach the finish first.';
export const luckSkill = 2;
export const format = 'shared';
// The computer's levels (core/tune.js levelTune): no mistakes to make, its one move (bump has no choice), so only the thinking time.
export const AI_LEVELS = { miss: false };
