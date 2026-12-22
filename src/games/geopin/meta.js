// Drop a Pin: its names, its "?" explainer, its icon, its release default and its settings.
export const info = { name: 'Drop a Pin', hint: 'Look at the photo and drop a pin on the map where it was taken' };
export const release = 'admin';   // the default (the admin's dashboard can change it): Admin only on every platform
export const minVersion = '1.56.0';   // the oldest client version that has this game (core/client.js)
export const category = 'brain';   // the game's kind, shown in its "?" explainer: 'luck', 'skill' or 'brain'
export const placeholder = false;   // never on a new state's placeholder board (games/index.js PLACE_TYPES): the seeded deals stay as they were
export const superChaos = false;   // (one map, a pin a turn: Classic only)
export const explainer = { name: 'Drop a Pin', play: 'Look at the street photo and drop a pin on the map where you think it was taken. Tap the photo to see it bigger, pinch the map to zoom.{playText}', win: '{winText}' };
const num = v => Number(v).toLocaleString('en-US');
export const explainVars = v => (v.mode === 'points'
  ? { playText: ' You get a new photo every turn. The closer your pin, the more points, up to ' + num(v.maxPts) + '.', winText: `Be the first to ${num(v.target)} points.` }
  : { playText: ` Each guess tells you how far off it was, and everyone's pins stay on the map.${v.guesses ? ` You have ${v.guesses} ${Number(v.guesses) === 1 ? 'guess' : 'guesses'}.` : ''}`, winText: `Land within ${num(v.radius)} miles of the place.` });
export const icon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 16.500C8.500 12.300 7 10 7 7.500a5 5 0 0 1 10 0c0 2.500-1.500 4.800-5 9z"/><circle cx="12" cy="7.500" r="1.500" fill="currentColor"/><path d="M6.500 14.500C4.300 15.200 3 16.300 3 17.500 3 19.700 7 21.500 12 21.500s9-1.800 9-4c0-1.200-1.300-2.300-3.500-3"/></svg>';
export const AI_LEVELS = { miss: false };   // (its levels are its eye and how it reads the miles: aiOff, aiRead; aiFar in points mode)
// Its settings (the admin's Games page; core/tune.js): a square is dealt with them.
export const TUNE = [
  { k: 'mode', label: 'How a square is won: radius (land close enough) or points (score by distance)', def: 'radius', opts: ['radius', 'points'], group: 'Rules' },
  { k: 'radius', label: 'Radius: miles from the place that win', def: 500, min: 50, max: 3000, step: 50, group: 'Rules' },
  { k: 'guesses', label: 'Radius: guesses each (0: no limit)', def: 5, min: 0, max: 12, step: 1, group: 'Rules' },
  { k: 'target', label: 'Points: points to win', def: 2000, min: 200, max: 10000, step: 100, group: 'Rules' },
  { k: 'maxPts', label: 'Points: the most one guess can score', def: 1000, min: 100, max: 5000, step: 100, group: 'Rules' },
  { k: 'half', label: 'Points: miles off that halve the points', def: 1200, min: 100, max: 5000, step: 50, group: 'Rules' },
  { k: 'aiOffEasy', label: 'Radius: miles off from the photo alone (typical)', def: 4500, min: 50, max: 8000, step: 50, group: 'Computer: Easy' },
  { k: 'aiReadEasy', label: 'Radius: how badly it judges the miles it is told (%)', def: 90, min: 0, max: 100, step: 1, group: 'Computer: Easy' },
  { k: 'aiFarEasy', label: 'Points: miles off (typical)', def: 2100, min: 50, max: 8000, step: 50, group: 'Computer: Easy' },
  { k: 'aiOff', label: 'Radius: miles off from the photo alone (typical)', def: 3000, min: 50, max: 8000, step: 50, group: 'Computer: Normal' },
  { k: 'aiRead', label: 'Radius: how badly it judges the miles it is told (%)', def: 48, min: 0, max: 100, step: 1, group: 'Computer: Normal' },
  { k: 'aiFar', label: 'Points: miles off (typical)', def: 1700, min: 50, max: 8000, step: 50, group: 'Computer: Normal' },
  { k: 'aiOffHard', label: 'Radius: miles off from the photo alone (typical)', def: 1500, min: 50, max: 8000, step: 50, group: 'Computer: Hard' },
  { k: 'aiReadHard', label: 'Radius: how badly it judges the miles it is told (%)', def: 22, min: 0, max: 100, step: 1, group: 'Computer: Hard' },
  { k: 'aiFarHard', label: 'Points: miles off (typical)', def: 1400, min: 50, max: 8000, step: 50, group: 'Computer: Hard' },
];
// Its Game lineup card's back (ui/lineup.js; the admin's Lineup card overrides them, config/lineup/geopin).
export const lineupBlurb = 'A street photo from somewhere on Earth. Drop a pin on the map and land close enough to win.';
export const luckSkill = 4;
export const format = 'shared';
