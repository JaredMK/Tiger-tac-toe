// Water Works: its names, its "?" explainer, its icon, its release default and its settings.

export const info = { name: 'Water Works', hint: 'One tap, one pipe grid. Lay pipes to bring the water to your garden first' };
export const release = 'admin';   // the default (the admin's dashboard can change it)
export const minVersion = '1.66.0';   // the oldest client version that has this game (core/client.js)
export const category = 'brain';   // the game's kind, shown in its "?" explainer: 'luck', 'skill' or 'brain'
export const placeholder = false;   // never on a new state's placeholder board (games/index.js PLACE_TYPES): the seeded deals stay as they were
export const superChaos = false;   // one shared grid, a pipe a turn: Classic only
export const explainer = { name: 'Water Works', play: 'You share one tap and one grid. Each turn you get a pipe: turn it and lay it on an empty spot, or in place of any dry pipe. Pipes with water in them can\'t be changed.', win: 'Bring the water to your own garden first. Careful: water their garden and they win. If no garden can be reached any more, it\'s a draw.' };
export const icon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v5M8 3.500h8"/><path d="M12 7v4H5v6"/><path d="M12 11h7v6"/><path d="M3 20.500c1.300-2 2.700-2 4 0M17 20.500c1.300-2 2.700-2 4 0"/></svg>';
// Its settings (the admin's Games page; core/tune.js). The computer's mistakes (levelTune): any lay of the pipe.
export const AI_LEVELS = { miss: { easy: 50, normal: 12, hard: 0 }, think: { normal: 200, hard: 350 } };
export const TUNE = [
  { k: 'width', label: 'Grid width (cells; odd, the tap over the middle)', def: 5, opts: [3, 5, 7], group: 'Board' },
  { k: 'height', label: 'Grid height (cells)', def: 3, min: 2, max: 5, step: 1, group: 'Board' },
  { k: 'straights', label: 'Straight pipes (% of the pipes handed out)', def: 30, min: 0, max: 100, step: 5, group: 'Rules' },
  { k: 'bends', label: 'Bends (% of the pipes handed out; the rest are three-ways)', def: 40, min: 0, max: 100, step: 5, group: 'Rules' },
  { k: 'mode', label: 'Laying: every pipe must join the water and stays for good (join), or anywhere, dry pipes can be changed (free)', def: 'join', opts: ['join', 'free'], group: 'Rules' },
  { k: 'swap', label: 'Changing a dry pipe: once a spot (the new pipe is bolted down) or any number of times', def: 'any', opts: ['once', 'any'], group: 'Rules' },
  { k: 'cap', label: 'Pipes laid by both together before the square is a draw', def: 24, min: 8, max: 60, step: 1, group: 'Rules' },
];
// Its Game lineup card's back (ui/lineup.js; the admin's Lineup card overrides them, config/lineup/pipes).
export const lineupBlurb = 'One tap, one grid of pipes. Lay and swap pipes to bring the water to your garden first.';
export const luckSkill = 4;
export const format = 'shared';
