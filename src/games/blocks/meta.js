// Block Drop: its names, its "?" explainer, its icon, its release default and its settings.

export const info = { name: 'Block Drop', hint: 'Drop pieces to fill rows. A full row clears. Send junk rows to push the other stack over the top' };
export const release = 'admin';   // the default (the admin's dashboard can change it)
export const minVersion = '1.50.0';   // (1.50.0: Hold and double junk; earlier squares retain their original rules) the oldest client version that has this game (core/client.js)
export const category = 'brain';   // the game's kind, shown in its "?" explainer: 'luck', 'skill' or 'brain'
export const placeholder = false;   // never on a new state's placeholder board (games/index.js PLACE_TYPES): the seeded deals stay as they were
export const explainer = { name: 'Block Drop', play: 'You drop {battlePieces} pieces per turn. Tap a column, rotate if needed, then drop. Every full row disappears and sends two junk rows with {gapText} in each to the other board. Hold saves the current piece or swaps it with your saved piece, once per drop, and it never uses up a piece.', win: 'Push the other player above the top of their board. If your own piece can\'t fit, you lose the square.' };
const legacyExplainer = { name: 'Block Drop', play: 'You get {pieces} pieces per turn. Tap a column to line the piece up, turn it if you like, then drop it. A full row clears and counts. If a piece does not fit, your board is cleared and you lose a row.{junkText}', win: 'First to clear {lines} rows.{evenText}' };
const firstBattleExplainer = { ...explainer, play: 'You drop {battlePieces} pieces per turn. Tap a column, rotate if needed, then drop. Every full row disappears and sends one junk row with a gap to the other board.' };
export const explainerFor = mini => mini && mini.v === 3 ? firstBattleExplainer : mini && !(mini.v >= 3) ? legacyExplainer : null;
export const explainVars = v => ({ gapText: Math.min(v.battleGaps, v.battleCols - 1) > 1 ? `${Math.min(v.battleGaps, v.battleCols - 1)} gaps` : 'a gap', evenText: v.even !== 'off' ? ' If the first player gets there first, the other player gets their turn to answer: whoever used fewer pieces wins.' : '', junkText: v.junk === 'on' ? ' Clear two rows or more with one piece and the other player gets junk rows.' : '' });
export const icon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 3h6v6H9zM3 15h6v6H3zM9 15h6v6H9zM15 15h6v6h-6z"/><path d="M12 10.500v2.500"/></svg>';
// Battle uses its own pieces-per-turn setting. Saved old squares retain the legacy line-race settings.
export const AI_LEVELS = { think: { normal: 150, hard: 300 } };
export const TUNE = [
  { k: 'battlePieces', label: 'Pieces per battle turn', def: 3, min: 1, max: 6, step: 1, group: 'Rules' },
  { k: 'battleGaps', label: 'Gaps in each junk row', def: 3, min: 1, max: 6, step: 1, group: 'Rules' },
  { k: 'pieces', label: 'Pieces a turn (old line-race squares)', def: 3, min: 1, max: 6, step: 1, group: 'Legacy squares' },
  { k: 'lines', label: 'Rows to take an old square', def: 4, min: 1, max: 10, step: 1, group: 'Legacy squares' },
  { k: 'battleCols', label: 'Battle board width', def: 7, min: 4, max: 8, step: 1, group: 'Board' },
  { k: 'cols', label: 'Board width (old line-race squares)', def: 6, min: 4, max: 8, step: 1, group: 'Legacy squares' },
  { k: 'battleRows', label: 'Battle board height', def: 16, min: 8, max: 20, step: 1, group: 'Board' },
  { k: 'rows', label: 'Board height (old line-race squares)', def: 8, min: 5, max: 10, step: 1, group: 'Legacy squares' },
  { k: 'even', label: 'Equal turns (the other player answers; fewer pieces wins)', def: 'on', opts: ['on', 'off'], group: 'Legacy squares' },
  { k: 'junk', label: 'Junk rows sent to the other player', def: 'off', opts: ['off', 'on'], group: 'Legacy squares' },
  // The computer's levels (ai.js): how far it thinks ahead, how loosely it judges, how wide it picks.
  { k: 'aiLookEasy', label: 'How many pieces it thinks ahead (1 or 2)', def: 1, min: 1, max: 2, step: 1, group: 'Computer: Easy' },
  { k: 'aiLookNormal', label: 'How many pieces it thinks ahead (1 or 2)', def: 1, min: 1, max: 2, step: 1, group: 'Computer: Normal' },
  { k: 'aiLookHard', label: 'How many pieces it thinks ahead (1 or 2)', def: 2, min: 1, max: 2, step: 1, group: 'Computer: Hard' },
  { k: 'aiLooseEasy', label: 'How loosely it judges a place (0 exactly)', def: 0, min: 0, max: 20, step: 0.5, group: 'Computer: Easy' },
  { k: 'aiLooseNormal', label: 'How loosely it judges a place (0 exactly)', def: 3, min: 0, max: 20, step: 0.5, group: 'Computer: Normal' },
  { k: 'aiLooseHard', label: 'How loosely it judges a place (0 exactly)', def: 0, min: 0, max: 20, step: 0.5, group: 'Computer: Hard' },
  { k: 'aiShareEasy', label: 'Picks at random among its best places (% of them; 0 the best)', def: 9, min: 0, max: 100, step: 1, group: 'Computer: Easy' },
  { k: 'aiShareNormal', label: 'Picks at random among its best places (% of them; 0 the best)', def: 0, min: 0, max: 100, step: 1, group: 'Computer: Normal' },
  { k: 'aiShareHard', label: 'Picks at random among its best places (% of them; 0 the best)', def: 0, min: 0, max: 100, step: 1, group: 'Computer: Hard' },
];
// Its Game lineup card's back (ui/lineup.js; the admin's Lineup card overrides them, config/lineup/blocks): what it is and how to win, where it sits from luck (1) to skill (5), and race (each their own) or shared (head-to-head).
export const lineupBlurb = 'Clear rows to send junk to the other stack. Push their blocks above the top to win.';
export const luckSkill = 4;
export const format = 'race';
