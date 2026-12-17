// Accessories (premium, December 2026): a hat, glasses, a scarf and mittens a premium player's X or O wears, one of a
// few colours each, at most one per slot. Pure drawing and data: no page, no network. GEAR holds what each side wears
// right now (net/gear.js syncGear sets it before each draw from the match's players); art.js toonG draws it on every
// character of that side. Colours keep clear of red and yellow, which are the players' own.
// Drawn on the characters' 100 x 100 grid with inline styles (so the share card's self-contained SVG and a canvas's
// raster get it too, and the page's .pc rules never repaint it).

export const GEAR_SLOTS = ['hat', 'glasses', 'scarf', 'mitts'];
export const GEAR_NAMES = { hat: 'Hat', glasses: 'Glasses', scarf: 'Scarf', mitts: 'Mittens' };
export const GEAR_COLS = { blue: '#3b7dd8', green: '#38a05c', purple: '#8a5cc9', charcoal: '#3d3b44' };
export const GEAR_COL_NAMES = { blue: 'Blue', green: 'Green', purple: 'Purple', charcoal: 'Charcoal' };
const INK = '#161210';

// A stored look ({ hat: 'blue', ... }) held to its shape: known slots, known colours, nothing else. null: wears nothing.
export function gearOf(v) {
  if (!v || typeof v !== 'object') return null;
  const g = {};
  for (const s of GEAR_SLOTS) if (typeof v[s] === 'string' && GEAR_COLS[v[s]]) g[s] = v[s];
  return Object.keys(g).length ? g : null;
}

// What each side wears now (null: nothing). Set by net/gear.js; read by art.js toonG.
export const GEAR = { X: null, O: null };
export function setGear(X, O) { GEAR.X = gearOf(X); GEAR.O = gearOf(O); }

const st = (fill, w = 2.5) => `style="fill:${fill};stroke:${INK};stroke-width:${w};stroke-linejoin:round;stroke-linecap:round"`;
const LIGHT = { '#3b7dd8': '#a3c3ef', '#38a05c': '#9fd3b0', '#8a5cc9': '#c8b2e6', '#3d3b44': '#9e9da4' };
const light = c => LIGHT[c] || '#fff';

function hat(p, c) {
  const [x0, x1, by, ty] = p === 'X' ? [33, 67, 34, 12] : [32, 68, 22, 3];
  const mx = (x0 + x1) / 2;
  return `<path ${st(c)} d="M${x0} ${by} C${x0} ${ty} ${x1} ${ty} ${x1} ${by} Z"/>`
    + `<rect ${st(light(c))} x="${x0 - 2}" y="${by - 5}" width="${x1 - x0 + 4}" height="7" rx="3.5"/>`
    + `<circle ${st('#fff')} cx="${mx}" cy="${ty + 3}" r="4.5"/>`;
}
function glasses(p, c) {
  const [y, mx] = p === 'X' ? [44, 8] : [46, 7];
  const lens = sx => `<ellipse style="fill:#fff;fill-opacity:.18;stroke:${c};stroke-width:3" cx="${50 + sx * mx}" cy="${y}" rx="8" ry="10"/>`;
  return `<g>${lens(-1)}${lens(1)}<path style="fill:none;stroke:${c};stroke-width:2.5;stroke-linecap:round" d="M${50 - mx - 8} ${y - 2} l-5 -2 M${50 + mx + 8} ${y - 2} l5 -2"/></g>`;
}
function scarf(p, c) {
  const [x0, x1, y] = p === 'X' ? [27, 73, 68] : [24, 76, 72];
  const h = 8, tx = x1 - 12;
  return `<path ${st(c)} d="M${tx} ${y + h - 1} l-2 ${p === 'X' ? 18 : 17} h8 l2 ${p === 'X' ? -18 : -17} Z"/>`
    + `<rect ${st(c)} x="${x0}" y="${y}" width="${x1 - x0}" height="${h}" rx="4"/>`
    + `<path style="fill:none;stroke:${light(c)};stroke-width:2.2;stroke-linecap:round" d="M${x0 + 10} ${y + 2} v4 M${x0 + 18} ${y + 2} v4 M${x1 - 20} ${y + 2} v4"/>`;
}
function mitt(cx, cy, c, flip) {
  const s = flip ? -1 : 1;
  return `<g transform="translate(${cx} ${cy}) scale(${s} 1)"><ellipse ${st(c)} cx="6.5" cy="1" rx="3" ry="4" transform="rotate(30 6.5 1)"/>`
    + `<path ${st(c)} d="M-6 8 V-2 A6 6 0 0 1 6 -2 V8 Z"/><rect ${st(light(c), 2)} x="-7" y="6" width="14" height="5" rx="2"/></g>`;
}
function mitts(p, c) {
  return p === 'X' ? mitt(20, 17, c, true) + mitt(80, 17, c, false) : mitt(14, 56, c, true) + mitt(86, 56, c, false);
}
const DRAW = { scarf, hat, glasses, mitts };       // drawn in this order (the scarf under the rest)

// The accessories of look `g` for side `p`, as SVG on the character's grid ('' for none).
export function gearSvg(p, g) {
  const look = gearOf(g);
  if (!look) return '';
  return `<g class="gear">${Object.keys(DRAW).filter(s => look[s]).map(s => DRAW[s](p, GEAR_COLS[look[s]])).join('')}</g>`;
}

// For a canvas (Barrel Launch): the side's accessories as an image on a 120 x 120 box (the grid from -10), cached by
// look; null while none is worn or the image is still loading.
const IMGS = new Map();
export function gearImage(p, g = GEAR[p]) {
  const svg = gearSvg(p, g);
  if (!svg || typeof Image === 'undefined') return null;
  const key = p + svg;
  let img = IMGS.get(key);
  if (!img) {
    img = new Image();
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-10 -10 120 120" width="240" height="240">${svg}</svg>`);
    IMGS.set(key, img);
  }
  return img.complete && img.naturalWidth ? img : null;
}
