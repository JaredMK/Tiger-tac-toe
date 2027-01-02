// A player's own color (January 2027, Jared): you are the same color in every match, X or O, and so is everyone else.
// Everyone starts red; Premium members unlock more by hard challenges (ui/gearlocks.js), each color once plain and once
// shiny (harder still). Two players of one color: the opponent is drawn yellow on your screen (red if you are yellow),
// so each phone always shows its own player in the color they know as theirs.
// Pure data and drawing: no page, no network. net/colors.js says who has which; paint() turns two picks into what X and
// O look like. A stored pick is 'blue' or 'blue*' (shiny).
export const COLORS = {
  // c the color, soft its pale tint, t what reads on it, d the shade that reads on paper
  red: { name: 'Red', c: '#e5432a', soft: '#f9c7b6', t: '#ffffff', d: '#e5432a' },
  yellow: { name: 'Yellow', c: '#f6c21b', soft: '#fbe39a', t: '#161210', d: '#b8860b' },
  blue: { name: 'Blue', c: '#2f62d9', soft: '#bccdf6', t: '#ffffff', d: '#2f62d9' },
  green: { name: 'Green', c: '#2fa84f', soft: '#bfe6c6', t: '#ffffff', d: '#1f8a3c' },
  purple: { name: 'Purple', c: '#8a45cf', soft: '#dcc5f2', t: '#ffffff', d: '#8a45cf' },
  pink: { name: 'Pink', c: '#ff7fbf', soft: '#ffd6ea', t: '#161210', d: '#d23c86' },
};
export const COLOR_IDS = Object.keys(COLORS);
export const START = 'red', CLASH = 'yellow';
// A stored pick held to its shape: { id, shiny }, red for anything else.
export function colorOf(v) {
  const s = typeof v === 'string' ? v : '', shiny = s.endsWith('*'), id = shiny ? s.slice(0, -1) : s;
  return Object.hasOwn(COLORS, id) ? { id, shiny } : { id: START, shiny: false };
}
export const colorKey = (id, shiny) => id + (shiny ? '*' : '');
// What the two sides look like on the phone of the player on side `me`: theirs as picked, the opponent's as picked
// unless it is the same color, then yellow (red for a yellow player), plain.
export function paint(me, mine, theirs) {
  const a = colorOf(mine); let b = colorOf(theirs);
  if (b.id === a.id) b = { id: a.id === CLASH ? START : CLASH, shiny: false };
  return me === 'O' ? { X: b, O: a } : { X: a, O: b };
}
export const PLAIN = { X: { id: 'red', shiny: false }, O: { id: 'yellow', shiny: false } };   // nobody's in particular: the menus, Same phone

// ---- shiny: light bands, glitter and sparkles over a character's body (its 100 x 100 grid) ----
// Inline styles, so the share card's and a canvas's picture have it too; only the sparkles move (styles.css .shsp).
const at01 = k => { const x = Math.sin(k * 91.7 + 13.3) * 43758.5453; return x - Math.floor(x); };
const SP = (x, y, r, k) => `<path class="shsp s${k}" style="fill:#fff;stroke:#161210;stroke-width:1.4;stroke-linejoin:round;paint-order:stroke" d="M${x} ${y - r} Q${x + r * .16} ${y - r * .16} ${x + r} ${y} Q${x + r * .16} ${y + r * .16} ${x} ${y + r} Q${x - r * .16} ${y + r * .16} ${x - r} ${y} Q${x - r * .16} ${y - r * .16} ${x} ${y - r} Z"/>`;
const done = {};
export function shineSvg(p, id) {
  const key = p + id;
  if (done[key]) return done[key];
  const { c, soft } = COLORS[id], mix = (a, b, w) => `color-mix(in srgb, ${a} ${w}%, ${b})`;
  // a point along the body (t 0-1), d off its middle line
  const along = (t, d) => {
    if (p === 'O') { const a = t * 2 * Math.PI; return [50 + (32 + d) * Math.cos(a), 50 + (32 + d) * Math.sin(a)]; }
    const leg = t < .5 ? 0 : 1, u = (t * 2) % 1, q = Math.SQRT1_2;
    return leg ? [78 - 56 * u + d * q, 20 + 60 * u + d * q] : [22 + 56 * u + d * q, 20 + 60 * u - d * q];
  };
  const body = (st) => (p === 'O' ? `<circle cx="50" cy="50" r="32" style="fill:none;${st}"/>` : `<path d="M22 20 L78 80 M78 20 L22 80" style="fill:none;stroke-linecap:round;${st}"/>`);
  const len = p === 'O' ? 201 : 82, n = p === 'O' ? 8 : 4, step = len / n;
  const bands = body(`stroke:${mix(c, '#000', 72)};stroke-width:15`) + body(`stroke:${c};stroke-width:11`)
    + body(`stroke:${mix(soft, c, 78)};stroke-width:11;stroke-linecap:butt;stroke-dasharray:${(step * .34).toFixed(2)} ${(step * .66).toFixed(2)};stroke-dashoffset:${(-step * .2).toFixed(2)}`)
    + body(`stroke:#fff;stroke-width:11;stroke-linecap:butt;stroke-dasharray:${(step * .1).toFixed(2)} ${(step * .9).toFixed(2)};stroke-dashoffset:${(-step * .62).toFixed(2)}`);
  let dots = '';
  for (let k = 0; k < 46; k++) {
    const [x, y] = along((k + at01(k)) / 46, (at01(k + 99) - .5) * 11), r = .8 + at01(k + 7) * 1.1;
    dots += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}" style="fill:${k % 3 ? '#fff' : mix(c, '#000', 62)}"/>`;
  }
  const sp = p === 'O' ? [[22, 30, 10], [80, 68, 9], [72, 20, 6.5], [28, 79, 6]] : [[24, 23, 10], [77, 76, 9], [75, 20, 6.5], [25, 80, 6]];
  return (done[key] = bands + dots + sp.map(([x, y, r], k) => SP(x, y, r, k)).join(''));
}
