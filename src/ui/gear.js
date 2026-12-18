// Accessories (premium, December 2026; the second pass the same month, Jared's ask): a few finished pieces a premium
// player's X or O wears: a top hat, a cowboy hat, a beanie, glasses, shades, a scarf, a bow tie, mittens, boots,
// sneakers. Each has its one look (no colour choice) and its spot (head, face, neck, hands, feet); a look is one piece a spot at most (or none
// there: December 2026, Jared), so up to GEAR_MAX five, stored by spot ({ head: 'tophat', neck: 'scarf' }), so two hats cannot even be written down.
// Pure drawing and data: no page, no network. GEAR holds what each side wears right now (net/gear.js syncGear sets it
// before each draw from the match's players); art.js toonG draws it on every character of that side. Colours keep
// clear of red and yellow, which are the players' own.
// Drawn on the characters' 100 x 100 grid (a hat rises above it: the character's svg does not clip) with inline
// styles (so the share card's self-contained SVG and a canvas's raster get it too, and the page's .pc rules never
// repaint it).

export const GEAR_SPOTS = ['head', 'face', 'neck', 'hands', 'feet'];
export const GEAR_MAX = GEAR_SPOTS.length;          // one piece from each spot (December 2026, Jared: back from "pick two")
export const SPOT_NAMES = { head: 'Hat', face: 'Glasses', neck: 'Neck', hands: 'Hands', feet: 'Shoes' };
const INK = '#161210';
const st = (fill, w = 2.6) => `style="fill:${fill};stroke:${INK};stroke-width:${w};stroke-linejoin:round;stroke-linecap:round"`;
const ln = (col, w = 2.2) => `style="fill:none;stroke:${col};stroke-width:${w};stroke-linecap:round;stroke-linejoin:round"`;
const at = (x, y, r = 0, s = 1, body, sx = 1) => `<g transform="translate(${x} ${y}) rotate(${r}) scale(${s * sx} ${s})">${body}</g>`;

// ---- head ----
const TOPHAT = `<path ${st('#33313c')} d="M-12 -2 L-13.5 -27 Q0 -31.5 13.5 -27 L12 -2 Z"/>`
  + `<path ${st('#8a5cc9', 2.2)} d="M-12.3 -10.5 Q0 -7.5 12.3 -10.5 L12 -2.5 L-12 -2.5 Z"/>`
  + `<path ${ln('#77748a', 2.6)} d="M-7.5 -24 L-7 -15"/>`
  + `<path ${st('#33313c')} d="M-22 -3.5 Q-22 2.5 -16 3 Q0 5.5 16 3 Q22 2.5 22 -3.5 Q0 -0.5 -22 -3.5 Z"/>`;
const COWBOY = `<path ${st('#c58a4d')} d="M-14 3 Q-18 -19 -10 -24 Q-4 -27 0 -20.5 Q4 -27 10 -24 Q18 -19 14 3 Z"/>`
  + `<path ${ln('#e3b27c', 2.4)} d="M-9.5 -19 Q-11.5 -15 -11 -11"/>`
  + `<path ${st('#5d3a1c', 2.2)} d="M-14.8 -7.5 Q0 -3 14.8 -7.5 L14.2 1 Q0 5 -14.2 1 Z"/>`
  + `<path ${st('#eef3f6', 1.5)} d="M0 -8.6 l1.9 3.6 4 .6 -2.9 2.8 .7 4 -3.7 -1.9 -3.7 1.9 .7 -4 -2.9 -2.8 4 -.6 Z"/>`
  + `<path ${st('#c58a4d')} d="M-31 -10 Q-23 4.5 -10 4 Q0 3 10 4 Q23 4.5 31 -10 Q29.5 9.5 0 10.5 Q-29.5 9.5 -31 -10 Z"/>`
  + `<path ${ln('#e3b27c', 2.2)} d="M-23 4.6 Q-12 7.6 0 7.2"/>`;
const BEANIE = `<circle ${st('#fff')} cx="0" cy="-24" r="6"/>`
  + `<path ${st('#3b7dd8')} d="M-17 -2 Q-19 -23 0 -23.5 Q19 -23 17 -2 Z"/>`
  + `<path ${ln('#9cc0f0', 2.4)} d="M-9 -18.5 Q-11 -14 -11 -9 M0 -20 V-9 M9 -18.5 Q11 -14 11 -9"/>`
  + `<rect ${st('#cfe1f8')} x="-19.5" y="-6.5" width="39" height="10" rx="5"/>`
  + `<path ${ln('#3b7dd8', 2)} d="M-11 -4 v5 M-3.7 -4 v5 M3.7 -4 v5 M11 -4 v5"/>`;
const HEAD = { X: [50, 26.5, -7, 1.06], O: [50, 11.5, -7, 1.18] };
const head = (body, dyX = 0) => p => { const [x, y, r, k] = HEAD[p]; return at(x, y + (p === 'X' ? dyX : 0), r, k, body); };

// ---- face ----
const EYE = { X: [44, 8], O: [46, 7] };
function glasses(p) {
  const [y, mx] = EYE[p], dx = mx + 2.6, cy = y + .5, rx = 9, ry = 11.2, C = '#38b6c8';
  const lens = (s, col, w, fill) => `<ellipse style="fill:${fill};stroke:${col};stroke-width:${w}" cx="${50 + s * dx}" cy="${cy}" rx="${rx}" ry="${ry}"/>`;
  const arms = (col, w) => `<path ${ln(col, w)} d="M${50 - dx - rx} ${cy - 3} l-6.5 -3 M${50 + dx + rx} ${cy - 3} l6.5 -3"/>`;
  return arms(INK, 6.6) + lens(-1, INK, 6.8, 'none') + lens(1, INK, 6.8, 'none') + arms(C, 3.2) + lens(-1, C, 3.4, 'rgba(200,235,255,.16)') + lens(1, C, 3.4, 'rgba(200,235,255,.16)')
    + `<path ${ln('#fff', 2)} d="M${50 - dx - 5} ${cy - 5.5} l3 -2.5 M${50 + dx - 5} ${cy - 5.5} l3 -2.5"/>`;
}
function shades(p) {
  const [y, mx] = EYE[p], w = mx + 13, t = y - 10;
  const lens = s => `<path ${st('#23212a', 2.8)} d="M${50 + s * 1.8} ${t} H${50 + s * w} Q${50 + s * (w + 1)} ${t + 21} ${50 + s * (w / 2 + 2)} ${t + 22} Q${50 + s * 1} ${t + 21} ${50 + s * 1.8} ${t} Z"/>`;
  const shine = s => `<path ${ln('#8f9bd6', 2.6)} d="M${50 + s * (w / 2 + 1) - 5} ${t + 13} l7 -8"/><path ${ln('#8f9bd6', 2)} d="M${50 + s * (w / 2 + 1) + 1} ${t + 14} l4 -4.5"/>`;
  return `<path ${ln(INK, 4.6)} d="M${50 - w - 5} ${t - 1} L${50 - w} ${t + 1.5} H${50 + w} L${50 + w + 5} ${t - 1}"/>` + lens(-1) + lens(1) + shine(-1) + shine(1);
}

// ---- neck ----
function scarf(p) {
  const G = '#35a567', L = '#bfe8cd';
  const [x0, x1, y, sag, tx] = p === 'X' ? [19, 81, 67, 5, 66] : [12.5, 87.5, 68.5, 8, 68];
  const h = 10.5, my = y + sag;
  const band = `M${x0} ${y} Q50 ${y + 2 * sag} ${x1} ${y} L${x1 - 1.5} ${y + h} Q50 ${y + h + 2 * sag} ${x0 + 1.5} ${y + h} Z`;
  const ty = my + h * .55;
  const tail = `<path ${st(G)} d="M${tx - 5} ${ty} L${tx - 8} ${ty + 19} L${tx + 3.5} ${ty + 21} L${tx + 6} ${ty} Z"/>`
    + `<path ${ln(L, 2.4)} d="M${tx - 6.4} ${ty + 12} L${tx + 4.5} ${ty + 14}"/>`
    + `<path ${ln(INK, 2)} d="M${tx - 4.5} ${ty + 20} v3.5 M${tx - .8} ${ty + 20.6} v3.5 M${tx + 2.4} ${ty + 21} v3.5"/>`;
  const stripes = [0.14, 0.3, 0.46, 0.86].map(f => { const x = x0 + (x1 - x0) * f, yy = y + 4 * sag * f * (1 - f) * 2 / 2; return `M${x + 1.5} ${yy + 2.6} L${x - 1.5} ${yy + h - 2.4}`; }).join(' ');
  return tail + `<path ${st(G)} d="${band}"/><path ${ln(L, 2.6)} d="${stripes}"/>`
    + `<rect ${st(G)} x="${tx - 7}" y="${ty - 8}" width="14" height="13" rx="4.5" transform="rotate(-6 ${tx} ${ty})"/>`;
}
function bowtie(p) {
  const [cx, cy, s] = p === 'X' ? [50, 75, 1] : [50, 80.5, 1.05];
  const wing = k => `<path ${st('#8a5cc9')} d="M${k * 2} 0 L${k * 17} -9.5 Q${k * 20} 0 ${k * 17} 9.5 Z"/><circle cx="${k * 12.5}" cy="-2.8" r="1.7" fill="#fff"/><circle cx="${k * 11}" cy="3.4" r="1.7" fill="#fff"/><circle cx="${k * 16}" cy="1.2" r="1.4" fill="#fff"/>`;
  return at(cx, cy, 0, s, wing(-1) + wing(1) + `<rect ${st('#6b3fb0')} x="-4.8" y="-5.5" width="9.6" height="11" rx="3.4"/>`);
}

// ---- hands ----
const MITT = `<ellipse ${st('#2f9a94')} cx="13.5" cy="1" rx="5.2" ry="8" transform="rotate(28 13.5 1)"/>`
  + `<path ${st('#2f9a94')} d="M-13 7 V-3 A13 13.5 0 0 1 13 -3 V7 Z"/>`
  + `<path ${ln('#9bd9d3', 2.4)} d="M-6.5 -8.5 Q-3 -12.5 2 -12.5"/>`
  + `<rect ${st('#f2f7f6')} x="-14.5" y="5" width="29" height="8.5" rx="3.6"/>`
  + `<path ${ln('#2f9a94', 1.8)} d="M-7.5 7.2 v4 M-2.5 7.2 v4 M2.5 7.2 v4 M7.5 7.2 v4"/>`;
function mitts(p) {
  return p === 'X' ? at(20.5, 18.5, -43, 1, MITT) + at(79.5, 18.5, 43, 1, MITT, -1)
    : at(6, 55, -68, .86, MITT) + at(94, 55, 68, .86, MITT, -1);
}

// ---- feet ---- (a shoe drawn toe to the right about its ankle; the left one mirrored, toes out)
const BOOT = `<path ${st('#8a5a33')} d="M-8.5 -13 H3 V-4 Q14 -4 14.5 3 V6 H-8.5 Z"/>`
  + `<rect ${st('#f1e6cf', 2.2)} x="-10" y="-15.5" width="14.5" height="5.6" rx="2.6"/>`
  + `<path ${ln('#d9a878', 2)} d="M-1 -6.5 h4 M0 -2.6 h5.5"/>`
  + `<path ${ln('#b98656', 2.2)} d="M-5.2 -7 V1.5"/>`
  + `<rect ${st('#3a2a20', 2.2)} x="-10" y="5" width="26" height="4.6" rx="2"/>`;
const SNEAKER = `<path ${st('#fbfbf7')} d="M-9 -8.5 Q-9 -11 -6 -11 H-1 Q3 -3.5 12 -2.5 Q16 -1.5 16 4 V5.5 H-9 Z"/>`
  + `<path ${st('#3b7dd8', 2)} d="M9 -3 Q16 -2 16 4 V5.5 H7.5 Q7 0 9 -3 Z"/>`
  + `<path ${ln('#3b7dd8', 2.6)} d="M-4.5 4 L0.5 -5 M0.5 4 L4.5 -3.2"/>`
  + `<rect ${st('#8a5cc9', 2)} x="-9.8" y="-12.6" width="9.5" height="4.4" rx="2"/>`
  + `<rect ${st('#dfe7ee', 2.2)} x="-10.5" y="4.6" width="28" height="4.6" rx="2.2"/>`;
const FEET = { X: [[22, 80], [78, 80], .92], O: [[31, 89.5], [69, 89.5], .92] };
// The X wears its shoes as it wears its mittens (December 2026, Jared): each leg's tip goes into the shoe: a shaft
// along the leg (turned 43 degrees, the leg's own lean) and a flat foot under it, toes out. Drawn for the right leg
// about the leg's tip; the left mirrored.
const LEAN = 43;
const xShoe = (shaft, foot) => `<g transform="rotate(${-LEAN})">${shaft}</g>${foot}`;
const XBOOT = xShoe(`<path ${st('#8a5a33')} d="M-14 -13 H14 V8 H-14 Z"/><path ${ln('#b98656', 2.2)} d="M-7.5 -6 V4"/>`
    + `<rect ${st('#f1e6cf', 2.2)} x="-16" y="-17.5" width="32" height="7.5" rx="3.4"/>`,
  `<path ${st('#8a5a33')} d="M-12.5 13 V4 Q-9 -7 4 -6.5 Q19 -5 21.5 7 V13 Z"/>`
    + `<path ${ln('#d9a878', 2)} d="M6 -1.5 h5 M8.5 2.6 h6"/>`
    + `<rect ${st('#3a2a20', 2.2)} x="-14" y="11.5" width="37.5" height="5.4" rx="2.4"/>`);
const XSNEAKER = xShoe(`<path ${st('#fbfbf7')} d="M-14 -4 H14 V8 H-14 Z"/>`
    + `<rect ${st('#8a5cc9', 2.2)} x="-15.5" y="-8.5" width="31" height="6.6" rx="3"/>`,
  `<path ${st('#fbfbf7')} d="M-12.5 13 V4 Q-9 -6 3 -5.5 Q9 -1 17 0 Q22 2 22 8 V13 Z"/>`
    + `<path ${st('#3b7dd8', 2)} d="M14 -.6 Q22 1 22 8 V13 H12.5 Q11.5 5 14 -.6 Z"/>`
    + `<path ${ln('#3b7dd8', 2.6)} d="M-4.5 10 L1.5 -1 M2 10 L7 1"/>`
    + `<rect ${st('#dfe7ee', 2.2)} x="-14" y="11.5" width="38" height="5.2" rx="2.4"/>`);
const feet = (body, xbody) => p => { const [l, r, k] = FEET[p], b = p === 'X' ? xbody : body; return at(l[0], l[1], 0, k, b, -1) + at(r[0], r[1], 0, k, b); };

// The catalogue, in the picker's order: each piece's name, its spot and its drawing for a side.
export const GEAR_ITEMS = {
  tophat: { name: 'Top hat', spot: 'head', draw: head(TOPHAT) },
  cowboy: { name: 'Cowboy hat', spot: 'head', draw: head(COWBOY, -3.5) },
  beanie: { name: 'Beanie', spot: 'head', draw: head(BEANIE) },
  glasses: { name: 'Glasses', spot: 'face', draw: glasses },
  shades: { name: 'Shades', spot: 'face', draw: shades },
  scarf: { name: 'Scarf', spot: 'neck', draw: scarf },
  bowtie: { name: 'Bow tie', spot: 'neck', draw: bowtie },
  mitts: { name: 'Mittens', spot: 'hands', draw: mitts },
  boots: { name: 'Boots', spot: 'feet', draw: feet(BOOT, XBOOT) },
  sneakers: { name: 'Sneakers', spot: 'feet', draw: feet(SNEAKER, XSNEAKER) },
};
export const gearIds = spot => Object.keys(GEAR_ITEMS).filter(i => GEAR_ITEMS[i].spot === spot);

// A stored look ({ head: 'tophat', ... }) held to its shape: known spots, each a piece of that spot, GEAR_MAX at most
// (the first by spot), nothing else. null: wears nothing.
export function gearOf(v) {
  if (!v || typeof v !== 'object') return null;
  const g = {};
  for (const s of GEAR_SPOTS) {
    const it = typeof v[s] === 'string' && Object.hasOwn(GEAR_ITEMS, v[s]) ? GEAR_ITEMS[v[s]] : null;
    if (it && it.spot === s && Object.keys(g).length < GEAR_MAX) g[s] = v[s];
  }
  return Object.keys(g).length ? g : null;
}
// The look after a tap on piece `id`: worn, it comes off; else it goes on, in place of any other piece of its spot.
// null: no such piece.
export function gearTap(look, id) {
  const it = GEAR_ITEMS[id], g = { ...(gearOf(look) || {}) };
  if (!it) return null;
  if (g[it.spot] === id) delete g[it.spot];
  else g[it.spot] = id;
  return g;
}
// The look after None is picked for a spot. null: no such spot.
export function gearClear(look, spot) {
  if (!GEAR_SPOTS.includes(spot)) return null;
  const g = { ...(gearOf(look) || {}) };
  delete g[spot];
  return g;
}

export const GEAR = { X: null, O: null };
export function setGear(X, O) { GEAR.X = gearOf(X); GEAR.O = gearOf(O); }

const ORDER = ['feet', 'hands', 'neck', 'face', 'head'];       // drawn in this order (the hat over the rest)
// The accessories of look `g` for side `p`, as SVG on the character's grid ('' for none).
export function gearSvg(p, g) {
  const look = gearOf(g);
  if (!look) return '';
  return `<g class="gear">${ORDER.filter(s => look[s]).map(s => GEAR_ITEMS[look[s]].draw(p)).join('')}</g>`;
}

// For a canvas (Barrel Launch): the side's accessories as an image on GEAR_BOX (the grid with room round it for a hat
// and mittens: draw it at x, y, w, h of the box), cached by look; null while none is worn or the image is loading.
export const GEAR_BOX = [-32, -32, 164, 164];
const IMGS = new Map();
export function gearImage(p, g = GEAR[p]) {
  const svg = gearSvg(p, g);
  if (!svg || typeof Image === 'undefined') return null;
  const key = p + svg;
  let img = IMGS.get(key);
  if (!img) {
    img = new Image();
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${GEAR_BOX.join(' ')}" width="328" height="328">${svg}</svg>`);
    IMGS.set(key, img);
  }
  return img.complete && img.naturalWidth ? img : null;
}
