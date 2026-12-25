// Squad Up: its names, its "?" explainer, its icon, its release default and its settings.
export const info = { name: 'Squad Up', hint: 'Send bigger and bigger squads to hold the most forts' };
export const release = 'admin';   // the default (the admin's dashboard can change it): Admin only on every platform
export const minVersion = '1.55.0';   // the oldest client version that has this game (core/client.js)
export const category = 'brain';   // the game's kind, shown in its "?" explainer: 'luck', 'skill' or 'brain'
export const placeholder = false;   // never on a new state's placeholder board (games/index.js PLACE_TYPES): the seeded deals stay as they were
export const superChaos = false;   // (one field, a squad a turn: Classic only)
export const explainer = { name: 'Squad Up', play: 'Send your squad to a free camp. Its soldiers count at every fort the camp has a path to. Squads grow for both players: one squad of 1, two of 2, three of 3, four of 4. Whoever has the most soldiers at a fort holds it, and it locks once nobody can win it back.', win: 'Lock more than half of the forts, or hold the most once all {total} camps are taken. Tied on forts? More soldiers wins.' };
export const icon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20.500V9.500h3v2h3v-2h4v2h3v-2h3v11z"/><path d="M10 20.500v-3.500a2 2 0 0 1 4 0v3.500"/><path d="M12 9.500V3l5 1.800-5 1.800"/></svg>';
// The computer's levels (core/tune.js levelTune): a careless camp now and then.
export const AI_LEVELS = { miss: { easy: 45, normal: 18 } };
// Its settings (the admin's Games page; core/tune.js): a square is dealt with them.
export const TUNE = [
  { k: 'total', label: 'Camps (squads in a square, both players together)', def: 10, opts: [10, 12, 14, 16], group: 'Rules' },
];
// Its Game lineup card's back (ui/lineup.js; the admin's Lineup card overrides them, config/lineup/squads).
export const lineupBlurb = 'Send squads to camps that guard several forts at once. Every squad is bigger than the last. Hold the most forts.';
export const luckSkill = 5;
export const format = 'shared';
