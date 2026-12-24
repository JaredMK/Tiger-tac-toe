// Roll Four: its names, its "?" explainer, its icon, its release default and its settings.

export const info = { name: 'Roll Four', hint: 'Roll two dice, cover a matching number, bump theirs off. Four in a row wins' };
export const release = 'admin';   // the default (the admin's dashboard can change it)
export const minVersion = '1.66.0';   // the oldest client version that has this game (core/client.js)
export const category = 'luck';   // the game's kind, shown in its "?" explainer: 'luck', 'skill' or 'brain'
export const placeholder = false;   // never on a new state's placeholder board (games/index.js PLACE_TYPES): the seeded deals stay as they were
export const superChaos = false;   // one shared board, a roll a turn: Classic only
export const explainer = { name: 'Roll Four', play: 'Roll the dice. Put a piece on a number for each die, or one piece on their total.{bumpText} A die that matches nothing is lost.', win: 'Get {line} of your pieces in a row. If nobody can any more, it\'s a draw.' };
export const explainVars = v => ({ bumpText: !v || v.bump !== 'off' ? ' You can land on their piece and bump it off. A piece that bumped one is safe for good.' : '' });
export const icon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="11" height="11" rx="2.500"/><circle cx="6.500" cy="6.500" r="1" fill="currentColor"/><circle cx="10.500" cy="10.500" r="1" fill="currentColor"/><circle cx="6" cy="19" r="1.700" fill="currentColor"/><circle cx="11" cy="19" r="1.700" fill="currentColor"/><circle cx="16" cy="19" r="1.700" fill="currentColor"/><circle cx="21" cy="19" r="1.700" fill="currentColor"/></svg>';
// Its settings (the admin's Games page; core/tune.js). The computer's mistakes (levelTune): any matching cell.
export const AI_LEVELS = { miss: { easy: 55, normal: 10, hard: 0 }, think: { normal: 150, hard: 250 } };
export const TUNE = [
  { k: 'size', label: 'Board size (numbers a side)', def: 5, opts: [4, 5], group: 'Board' },
  { k: 'line', label: 'Pieces in a row to win (never more than the board\'s side)', def: 4, min: 3, max: 5, step: 1, group: 'Rules' },
  { k: 'bump', label: 'Landing on the other player\'s piece bumps it off', def: 'on', opts: ['off', 'on'], group: 'Rules' },
];
// Its Game lineup card's back (ui/lineup.js; the admin's Lineup card overrides them, config/lineup/rollfour).
export const lineupBlurb = 'Roll two dice and cover the numbers they show. Bump their pieces off. Four in a row wins.';
export const luckSkill = 2;
export const format = 'shared';
