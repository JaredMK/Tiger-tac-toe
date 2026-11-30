// Paintball: its names, its "?" explainer, its icon, its release default and its settings.

export const info = { name: 'Paintball', hint: 'Shoot the wall they are hiding behind. First to 2 hits wins' };
export const release = 'admin';   // the default (the admin's dashboard can change it): Admin only on every platform
export const minVersion = '1.39.0';   // the oldest client version that has this game (core/client.js)
export const category = 'luck';   // the game's kind, shown in its "?" explainer: 'luck', 'skill' or 'brain'
export const placeholder = false;   // never on a new state's placeholder board (games/index.js PLACE_TYPES): the seeded deals stay as they were
export const superChaos = false;   // (a shot a turn at a shared field: Classic only)
export const explainer = { name: 'Paintball', play: 'The other player hides behind one of {walls} walls. Tap a wall to shoot it: a hit if they are behind it.{hideText}', win: 'First to {hits} hits.' };
// The explainer's words for where they hide (the square's own mode: two on one phone always play random).
export const explainVars = v => ({ hideText: v.hiding === 'pick' ? ' Before you shoot, pick the wall you hide behind for their next shot.' : ' They move to a new wall at random before every shot.' });
export const icon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="12" width="5" height="8" rx="1"/><rect x="9.500" y="12" width="5" height="8" rx="1"/><rect x="16" y="12" width="5" height="8" rx="1"/><path d="M12 3.500l1.200 2.400 2.600-.700-.700 2.600 2.400 1.200-2.900.600-1.300 2.200-1.300-2.200-2.900-.600 2.400-1.200-.700-2.600 2.600.700z" fill="currentColor" fill-opacity=".35"/></svg>';
// Its settings (the admin's Games page; core/tune.js): where they hide, the walls, the hits that take the square.
// The computer (ai.js): a wall at random at every level (no wall is a better shot), so no mistake setting.
export const AI_LEVELS = { miss: false };
export const TUNE = [
  { k: 'hiding', label: 'Hiding mode (random: a new wall at random every shot; pick: each player picks their wall for the other\'s next shot, hidden)', def: 'random', opts: ['random', 'pick'], group: 'Rules' },
  { k: 'walls', label: 'Walls each', def: 3, min: 2, max: 5, step: 1, group: 'Board' },
  { k: 'hits', label: 'Hits to take the square', def: 2, min: 1, max: 5, step: 1, group: 'Rules' },
];
// Its Game lineup card's back (ui/lineup.js; the admin's Lineup card overrides them, config/lineup/paintball): what it is and how to win, where it sits from luck (1) to skill (5), and race (each their own) or shared (head-to-head).
export const lineupBlurb = 'Shoot the wall the other player hides behind. Mostly luck: a one-in-three guess a shot.';
export const luckSkill = 1;
export const format = 'shared';
