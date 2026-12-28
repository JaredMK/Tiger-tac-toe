// Chase Around: its names, its "?" explainer, its icon, its release default and its settings.
import { CHASE_CARDS } from './cards.js';

export const info = { name: 'Chase Around', hint: 'Play one of your two cards, pass the other on, and catch the other player around the track' };
export const release = 'admin';   // the default (the admin's dashboard can change it): Admin only on every platform
export const minVersion = '1.72.0';   // (1.72.0: the card you do not play is passed to the other player; 1.66.0: one deck of cards for both, a card played used up; 1.65.0 the second table on 14 spaces; 1.54.0 the first) the oldest client version that has this game (core/client.js)
export const category = 'brain';   // the game's kind, shown in its "?" explainer: 'luck', 'skill' or 'brain'
export const placeholder = false;   // never on a new state's placeholder board (games/index.js PLACE_TYPES): the seeded deals stay as they were
export const superChaos = false;   // (one track, a card a turn: Classic only)
export const explainer = { name: 'Chase Around', play: 'You are chasing each other around one track. {passText} The three numbers on a card are how far you run the 1st, 2nd and 3rd time you play that card. A minus number moves you backwards.', win: 'Land on or pass the other player.{trapText} Run backwards into them and you lose.' };
export const explainVars = v => ({ passText: v.pass === 'off' ? 'On your turn, draw two cards from the deck and play one: it is used up, the other goes back.' : 'On your turn you get two cards: the one the other player passed you and one you draw. Play one. The other is passed to them for their turn.', trapText: v.trapWins === 'off' ? '' : ' Or play Trap 3 times.' });
export const icon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4.200 9.500A8.300 8.300 0 0 1 19 7.600"/><path d="M19.800 14.500A8.300 8.300 0 0 1 5 16.400"/><path d="M19.600 3.600v4.300h-4.300M4.400 20.400v-4.300h4.300"/><circle cx="12" cy="12" r="1.900" fill="currentColor"/></svg>';
// The computer's levels (core/tune.js levelTune): Hard never slips; Normal plays the other card about one time in four, Easy two in three.
export const AI_LEVELS = { miss: { easy: 70, normal: 28 } };   // (28 with the passed card, 35 before: what to pass is a second thing to get right)
const TH = ['1st', '2nd', '3rd'];
// Its settings (the admin's Games page; core/tune.js): a square is dealt with them.
export const TUNE = [
  { k: 'spaces', label: 'Spaces on the track (the players start on opposite sides)', def: 14, opts: [8, 10, 12, 14, 16, 18, 20, 22, 24], group: 'Board' },
  ...CHASE_CARDS.map(c => ({ k: c.id + 'Odds', label: `${c.name}: how many are in the deck (0: none)`, def: c.odds, min: 0, max: 9, step: 1, group: 'Board' })),
  { k: 'pass', label: 'The card you do not play is passed to the other player (off: it goes back in the deck)', def: 'on', opts: ['on', 'off'], group: 'Rules' },
  { k: 'twins', label: 'The two cards drawn can be the same', def: 'off', opts: ['off', 'on'], group: 'Rules' },
  { k: 'trapWins', label: 'Trap wins the square the 3rd time it is played', def: 'on', opts: ['on', 'off'], group: 'Rules' },
  ...CHASE_CARDS.flatMap(c => c.vals.map((v, i) => ({ k: c.id + (i + 1), label: `${c.name}: spaces the ${TH[i]} time${c.id === 'trap' && i === 2 ? ' (while it does not win)' : ''}`, def: v, min: -9, max: 12, step: 1, group: 'Rules' }))),
];
// Its Game lineup card's back (ui/lineup.js; the admin's Lineup card overrides them, config/lineup/chase).
export const lineupBlurb = 'Chase each other around one track. Play one of your two cards and pass the other on. First to catch the other wins.';
export const luckSkill = 3;
export const format = 'shared';
