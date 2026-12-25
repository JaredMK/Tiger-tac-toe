// Paintball: its names, its "?" explainer, its icon, its release default and its settings.

export const info = { name: 'Paintball', hint: 'Shoot the cover they are hiding behind. First to 2 hits wins' };
export const release = 'admin';   // the default (the admin's dashboard can change it): Admin only on every platform
export const minVersion = '1.44.0';   // the oldest client version that has this game (core/client.js): the December 2026 rework (covers that fall, v 2)
export const category = 'luck';   // the game's kind, shown in its "?" explainer: 'luck', 'skill' or 'brain'
export const placeholder = false;   // never on a new state's placeholder board (games/index.js PLACE_TYPES): the seeded deals stay as they were
export const superChaos = false;   // (a shot a turn at a shared field: Classic only)
export const explainer = { name: 'Paintball', play: 'You each hide behind one of your {walls} covers. Tap one of theirs to shoot it: a hit if they are behind it.{knockText}{hideText}', win: 'First to {hits} hits.' };
// The explainer's words for a miss, a hit player's covers and where they hide (the square's own mode: two on one phone always play random).
export const explainVars = v => ({
  knockText: v.knock === 'off' ? '' : ` A miss knocks that cover down${v.rebuild === 'off' ? '.' : ': get hit and yours all come back.'}`,
  hideText: v.hiding === 'random' ? ' You both move to a new cover at random before every shot.' : ' First tap one of your own covers to duck behind for their next shot.',
});
export const icon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="12" width="5" height="8" rx="1"/><rect x="9.500" y="12" width="5" height="8" rx="1"/><rect x="16" y="12" width="5" height="8" rx="1"/><path d="M12 3.500l1.200 2.400 2.600-.700-.700 2.600 2.400 1.200-2.900.600-1.300 2.200-1.300-2.200-2.900-.600 2.400-1.200-.700-2.600 2.600.700z" fill="currentColor" fill-opacity=".35"/></svg>';
// Its settings (the admin's Games page; core/tune.js): where they hide, the covers, the hits that take the square,
// whether a miss knocks the cover down and whether a hit player's covers come back.
// The computer (ai.js): a standing cover at random at every level (no cover is a better shot), so no mistake setting.
export const AI_LEVELS = { miss: false };
export const TUNE = [
  { k: 'hiding', label: 'Hiding mode (pick: each player picks their cover for the other\'s next shot, hidden; random: a new cover at random every shot)', def: 'pick', opts: ['pick', 'random'], group: 'Rules' },
  { k: 'walls', label: 'Covers each', def: 4, min: 2, max: 5, step: 1, group: 'Board' },
  { k: 'hits', label: 'Hits to take the square', def: 2, min: 1, max: 5, step: 1, group: 'Rules' },
  { k: 'knock', label: 'A miss knocks the cover down', def: 'on', opts: ['on', 'off'], group: 'Rules' },
  { k: 'rebuild', label: 'A hit player\'s covers are rebuilt', def: 'on', opts: ['on', 'off'], group: 'Rules' },
];
// Its Game lineup card's back (ui/lineup.js; the admin's Lineup card overrides them, config/lineup/paintball): what it is and how to win, where it sits from luck (1) to skill (5), and race (each their own) or shared (head-to-head).
export const lineupBlurb = 'Shoot the cover the other player hides behind. Every miss knocks one down, so the next shot is easier.';
export const luckSkill = 1;
export const format = 'shared';
