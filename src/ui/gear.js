// Accessories (premium, December 2026; the second pass the same month, Jared's ask): finished pieces a premium
// player's X or O wears, five in each of five spots (December 2026, Jared: five unique options a class): hats (top hat,
// cowboy, beanie, wizard, chef), glasses (glasses, shades, monocle, star specs, goggles), neck (scarf, bow tie,
// necktie, bandana, medal), hands (mittens, boxing gloves, toon gloves, pom-poms, foam fingers), shoes (boots,
// sneakers, roller skates, flippers, bunny slippers), and five cooler ones a spot after them (December 2026, Jared: "a
// little baby-ish"; generic styles, nobody's likeness): hats (fedora, flat cap, snapback, pompadour, bucket hat), glasses
// (aviators, round shades, browline glasses, visor shades, slim shades), neck (chain, leather collar, headphones, bolo
// tie, turtleneck), hands (fingerless gloves, driving gloves, drumsticks, microphone, rock hands), shoes (high-tops,
// cowboy boots, biker boots, two-tone shoes, platform boots): ten a spot, fifty in all. Each has its one look (no colour choice) and its spot (head, face, neck, hands, feet); a look is one piece a spot at most (or none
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
const STAR = 'M0 -5.2 l1.9 3.6 4 .6 -2.9 2.8 .7 4 -3.7 -1.9 -3.7 1.9 .7 -4 -2.9 -2.8 4 -.6 Z';
const WIZARD = `<path ${st('#4b3a9c')} d="M-14.5 -1 Q-11 -22 -4 -35 Q1 -43 11 -38.5 Q5.5 -36 5 -30 Q11 -15 14.5 -1 Z"/>`
  + `<path ${ln('#8f7fe0', 2.4)} d="M-8.5 -14 Q-6.5 -23 -3 -30"/>`
  + `<g transform="translate(2.5 -19) scale(.82)"><path ${st('#eef3f6', 1.6)} d="${STAR}"/></g>`
  + `<circle cx="-5" cy="-9.5" r="1.5" fill="#eef3f6"/><circle cx="8" cy="-12" r="1.2" fill="#eef3f6"/><circle cx="1" cy="-29" r="1.2" fill="#eef3f6"/>`
  + `<path ${st('#38b6c8', 2.2)} d="M-15 -8 Q0 -4.5 15 -8 L14.5 -1.5 L-14.5 -1.5 Z"/>`
  + `<path ${st('#4b3a9c')} d="M-26 -3.5 Q-26 3 -19 3.5 Q0 6.5 19 3.5 Q26 3 26 -3.5 Q0 0 -26 -3.5 Z"/>`;
const CHEF = `<path ${st('#fbfbf7')} d="M-14 -10 Q-25 -12 -22.5 -22 Q-20.5 -30.5 -11 -29 Q-6 -37.5 3.5 -33.5 Q13 -37 17.5 -28.5 Q26 -24 21.5 -14.5 Q19 -10 14 -10 Z"/>`
  + `<path ${ln('#c3cfda', 2.2)} d="M-13 -24 Q-10 -20 -10.5 -15 M3 -28.5 Q1 -22 2 -15.5 M15 -23.5 Q12.5 -19.5 13 -15"/>`
  + `<rect ${st('#fbfbf7')} x="-15" y="-12.5" width="30" height="15" rx="2.6"/>`
  + `<path ${ln('#c3cfda', 2)} d="M-8 -8.5 v7.5 M0 -8.5 v7.5 M8 -8.5 v7.5"/>`;
// The cooler hats (December 2026, Jared: "a little baby-ish; think Brooklyn cool"): fedora, flat cap, snapback,
// pompadour, bucket hat. Styles only: generic pieces, nobody's likeness or mark.
const FEDORA = `<path ${st('#4a4756')} d="M-13 -1 Q-16 -17 -9.5 -21.5 Q-3.5 -24.5 0 -19.5 Q3.5 -24.5 9.5 -21.5 Q16 -17 13 -1 Z"/>`
  + `<path ${ln('#8b879c', 2.4)} d="M-9 -18 Q-10.8 -14.5 -10.6 -11.5"/>`
  + `<path ${st('#38b6c8', 1.8)} d="M10.5 -6.5 Q18.5 -13 16.5 -21.5 Q10.5 -16 10.5 -6.5 Z"/>`
  + `<path ${st('#1f1d26', 2.2)} d="M-13.7 -9 Q0 -5.5 13.7 -9 L13.2 -1.5 L-13.2 -1.5 Z"/>`
  + `<path ${st('#4a4756')} d="M-26 -4.5 Q-27 2.5 -18 3.5 Q0 7 18 3.5 Q27 2.5 26 -4.5 Q0 .5 -26 -4.5 Z"/>`;
const FLATCAP = `<path ${st('#4b5563')} d="M-18 -1.5 Q0 2.5 18 -1.5 Q20.5 6.5 0 9 Q-20.5 6.5 -18 -1.5 Z"/>`
  + `<path ${st('#7b8494')} d="M-20 1 Q-24 -13 -9 -17 Q6 -20 17 -13.5 Q24 -8.5 20 1 Q0 -3.5 -20 1 Z"/>`
  + `<path ${ln('#a9b1be', 2.2)} d="M-11.5 -15 Q-13.5 -9 -12.5 -3 M-1 -17.6 Q-2.5 -10 -1.5 -3 M10 -16 Q12 -10 11 -2.6"/>`
  + `<path ${ln('#5b6474', 2)} d="M-19 -6.5 Q0 -11 20.5 -6"/>`
  + `<circle ${st('#4b5563', 2)} cx="-1" cy="-18" r="2.4"/>`;
const SNAPBACK = `<path ${st('#8a5cc9')} d="M12 -6 Q28 -9.5 35 -3.5 Q36 .5 33 2 Q22 2.5 12 2.5 Z"/>`
  + `<path ${ln('#c4a8ee', 2)} d="M17 -4 Q26 -6 32 -2.6"/>`
  + `<path ${st('#23212a')} d="M-17 2.5 Q-19.5 -20 0 -20.5 Q19.5 -20 17 2.5 Z"/>`
  + `<path ${ln('#5a566c', 2.2)} d="M-9.5 -17 Q-12 -9 -12 0 M9.5 -17 Q12 -9 12 0"/>`
  + `<rect ${st('#fbfbf7', 2)} x="-6.5" y="-12.5" width="13" height="10" rx="2"/>`
  + `<g transform="translate(0 -7.3) scale(.72)"><path ${st('#8a5cc9', 1.6)} d="${STAR}"/></g>`
  + `<circle ${st('#8a5cc9', 2)} cx="0" cy="-21" r="2.5"/>`;
const POMPADOUR = `<path ${st('#2b2430')} d="M-20 5 Q-24 -8 -14 -14.5 Q-5 -19.5 4 -17.5 Q11 -27.5 23 -20.5 Q30 -13 22.5 -4.5 Q23 1 19.5 5 Q9 -2.5 0 -1.5 Q-10 -2.5 -20 5 Z"/>`
  + `<path ${ln('#7a6f8c', 2.4)} d="M-14 -8.5 Q-6 -14 3 -12.5 M8 -17 Q14 -23 21 -17.5"/>`
  + `<path ${ln('#7a6f8c', 2)} d="M-16 -2 Q-10 -6.5 -3 -6.5 M10 -11 Q16 -14 20.5 -10"/>`;
const BUCKET = `<path ${st('#6d7f4f')} d="M-13 -3 Q-14 -18.5 0 -19 Q14 -18.5 13 -3 Z"/>`
  + `<path ${ln('#a7b78a', 2.2)} d="M-8 -15 Q-9.6 -11.5 -9.5 -8"/>`
  + `<rect ${st('#fbfbf7', 1.8)} x="2.5" y="-13" width="7" height="5" rx="1"/>`
  + `<path ${st('#6d7f4f')} d="M-14 -5.5 Q-21 -1 -25 6 Q0 12.5 25 6 Q21 -1 14 -5.5 Q0 -2 -14 -5.5 Z"/>`
  + `<path style="fill:none;stroke:#a7b78a;stroke-width:1.8;stroke-linecap:round;stroke-dasharray:2.6 3" d="M-18.5 3 Q0 8 18.5 3 M-16 -.5 Q0 3.5 16 -.5"/>`;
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

function monocle(p) {
  const [y, mx] = EYE[p], cx = 50 + mx + 2.6, cy = y + .5, C = '#cfd8e2';
  return `<path ${ln(INK, 4.4)} d="M${cx + 8.5} ${cy + 6} q9 9 4 26"/><path ${ln(C, 1.8)} d="M${cx + 8.5} ${cy + 6} q9 9 4 26"/>`
    + `<ellipse style="fill:none;stroke:${INK};stroke-width:7.4" cx="${cx}" cy="${cy}" rx="10" ry="12"/>`
    + `<ellipse style="fill:rgba(200,235,255,.22);stroke:${C};stroke-width:3.6" cx="${cx}" cy="${cy}" rx="10" ry="12"/>`
    + `<path ${ln('#fff', 2)} d="M${cx - 5.5} ${cy - 5.5} l3.4 -3"/>`
    + `<circle ${st(C, 2)} cx="${cx + 12.6}" cy="${cy + 32.5}" r="2.6"/>`;
}
function starPts(cx, cy, R, r, rot = -90) {
  return Array.from({ length: 10 }, (_, i) => { const a = (rot + i * 36) * Math.PI / 180, k = i % 2 ? r : R; return `${(cx + k * Math.cos(a)).toFixed(1)} ${(cy + k * Math.sin(a)).toFixed(1)}`; }).join(' L');
}
function starglasses(p) {
  const [y, mx] = EYE[p], dx = mx + 6.4, cy = y + 1.5, C = '#e05fa8';
  const one = s => `<path ${st(C, 2.8)} d="M${starPts(50 + s * dx, cy, 18, 10.4)} Z"/><path ${st('#3a2740', 1.8)} d="M${starPts(50 + s * dx, cy + .3, 8.8, 5.2)} Z"/>`
    + `<path ${ln('#f7c6e2', 2)} d="M${50 + s * dx - 3.4} ${cy + 1.6} l4.4 -4.8"/>`;
  return `<path ${ln(INK, 4.6)} d="M${50 - dx - 15} ${cy - 4} l-5 -2.5 M${50 + dx + 15} ${cy - 4} l5 -2.5"/>` + one(-1) + one(1);
}
function goggles(p) {
  const [y, mx] = EYE[p], w = mx + 14.5, t = y - 11.5, h = 24;
  return `<path ${ln(INK, 9)} d="M${50 - w - 8} ${t + 9} H${50 + w + 8}"/><path ${ln('#8a5cc9', 5)} d="M${50 - w - 8} ${t + 9} H${50 + w + 8}"/>`
    + `<rect ${st('#f2f7f6', 2.8)} x="${50 - w}" y="${t}" width="${2 * w}" height="${h}" rx="10"/>`
    + `<path ${st('#4aa9e0', 2.2)} d="M${50 - w + 4} ${t + 10} Q${50 - w + 4} ${t + 4} ${50 - w + 10} ${t + 4} H${50 + w - 10} Q${50 + w - 4} ${t + 4} ${50 + w - 4} ${t + 10} Q${50 + w - 4} ${t + h - 4} ${50 + w - 12} ${t + h - 4} Q50 ${t + h - 9} ${50 - w + 12} ${t + h - 4} Q${50 - w + 4} ${t + h - 4} ${50 - w + 4} ${t + 10} Z"/>`
    + `<path ${ln('#d6f0ff', 2.6)} d="M${50 - w + 10} ${t + 14} l7 -7 M${50 - w + 17} ${t + 14.5} l4.5 -4.5 M${50 + 6} ${t + 14} l7 -7"/>`;
}

// The cooler eyewear: aviators, round tinted shades, browline frames, a wrap visor, slim oval shades.
function aviators(p) {
  const [y, mx] = EYE[p], dx = mx + 4.6, t = y - 9.5, S = '#cfd8e2';
  const d = s => { const c = 50 + s * dx; return `M${c - s * 9.6} ${t + 1} Q${c} ${t - 2} ${c + s * 10.4} ${t + .5} Q${c + s * 12} ${t + 13} ${c + s * 2} ${t + 21.5} Q${c - s * 9} ${t + 17} ${c - s * 9.6} ${t + 1} Z`; };
  const lens = s => `<path style="fill:none;stroke:${INK};stroke-width:6.4;stroke-linejoin:round" d="${d(s)}"/><path style="fill:#3d5a66;stroke:${S};stroke-width:2.6;stroke-linejoin:round" d="${d(s)}"/>`
    + `<path ${ln('#9fc4cf', 2.2)} d="M${50 + s * dx - 4} ${t + 11} l6 -6.5"/>`;
  const bar = (col, w) => `<path ${ln(col, w)} d="M${50 - dx + 8} ${t + 1.5} H${50 + dx - 8} M${50 - dx + 9} ${t + 6} Q50 ${t + 3.5} ${50 + dx - 9} ${t + 6} M${50 - dx - 10} ${t + 2} l-6 -3 M${50 + dx + 10} ${t + 2} l6 -3"/>`;
  return bar(INK, 5.2) + lens(-1) + lens(1) + bar(S, 2);
}
function rounds(p) {
  const [y, mx] = EYE[p], dx = mx + 3.4, cy = y + 1, r = 9.4, S = '#cfd8e2';
  const lens = s => `<circle style="fill:none;stroke:${INK};stroke-width:6" cx="${50 + s * dx}" cy="${cy}" r="${r}"/><circle style="fill:#7a4fc0;stroke:${S};stroke-width:2.4" cx="${50 + s * dx}" cy="${cy}" r="${r}"/>`
    + `<path ${ln('#c4a8ee', 2.2)} d="M${50 + s * dx - 4.5} ${cy + 1.5} l5 -5.5"/>`;
  const wire = (col, w) => `<path ${ln(col, w)} d="M${50 - dx + r} ${cy - 2} Q50 ${cy - 6} ${50 + dx - r} ${cy - 2} M${50 - dx - r} ${cy - 2} l-7 -3.5 M${50 + dx + r} ${cy - 2} l7 -3.5"/>`;
  return wire(INK, 5) + lens(-1) + lens(1) + wire(S, 1.8);
}
function browline(p) {
  const [y, mx] = EYE[p], dx = mx + 3.2, t = y - 13, w = 10.2, h = 24;
  const lens = s => { const c = 50 + s * dx; return `<path style="fill:rgba(200,235,255,.2);stroke:${INK};stroke-width:2.6;stroke-linejoin:round" d="M${c - w} ${t + 3} H${c + w} V${t + h - 8} Q${c + w} ${t + h} ${c} ${t + h} Q${c - w} ${t + h} ${c - w} ${t + h - 8} Z"/>`
    + `<path ${st('#23212a', 2.4)} d="M${c - w - 1.5} ${t} H${c + w + 1.5} L${c + w + 1} ${t + 6.5} Q${c} ${t + 4} ${c - w - 1} ${t + 6.5} Z"/>`
    + `<circle cx="${c + s * (w - 2)}" cy="${t + 3}" r="1.2" fill="#cfd8e2"/>`; };
  return `<path ${ln(INK, 4.8)} d="M${50 - dx + w} ${t + 3} H${50 + dx - w} M${50 - dx - w - 1} ${t + 2.5} l-6 -2.5 M${50 + dx + w + 1} ${t + 2.5} l6 -2.5"/>` + lens(-1) + lens(1);
}
function visor(p) {
  const [y, mx] = EYE[p], w = mx + 16.5, t = y - 8.5;
  const d = `M${50 - w} ${t + 1} Q50 ${t - 4} ${50 + w} ${t + 1} L${50 + w - 1.5} ${t + 11} Q${50 + 12} ${t + 19} 50 ${t + 12.5} Q${50 - 12} ${t + 19} ${50 - w + 1.5} ${t + 11} Z`;
  return `<path ${ln(INK, 4.6)} d="M${50 - w} ${t + 3} l-5.5 -3 M${50 + w} ${t + 3} l5.5 -3"/>`
    + `<path ${st('#2a2740', 2.8)} d="${d}"/>`
    + `<path ${ln('#38b6c8', 2.6)} d="M${50 - w + 5} ${t + 5.5} Q50 ${t + 1} ${50 + w - 5} ${t + 5.5}"/>`
    + `<path ${ln('#8a5cc9', 2.2)} d="M${50 - w + 6} ${t + 9.5} Q${50 - 10} ${t + 13.5} ${50 - 3} ${t + 9}"/>`;
}
function slims(p) {
  const [y, mx] = EYE[p], dx = mx + 3.6, cy = y + 6.5, S = '#cfd8e2';
  const lens = s => `<ellipse style="fill:none;stroke:${INK};stroke-width:5.6" cx="${50 + s * dx}" cy="${cy}" rx="10" ry="5.6"/><ellipse style="fill:#23212a;stroke:${S};stroke-width:2.2" cx="${50 + s * dx}" cy="${cy}" rx="10" ry="5.6"/>`
    + `<path ${ln('#8f9bd6', 2)} d="M${50 + s * dx - 5} ${cy + 1.5} l5.5 -3.5"/>`;
  const wire = (col, w) => `<path ${ln(col, w)} d="M${50 - dx + 10} ${cy - 1} Q50 ${cy - 4} ${50 + dx - 10} ${cy - 1} M${50 - dx - 10} ${cy - 1} l-7 -4.5 M${50 + dx + 10} ${cy - 1} l7 -4.5"/>`;
  return wire(INK, 4.8) + lens(-1) + lens(1) + wire(S, 1.8);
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

function necktie(p) {
  const [cx, cy] = p === 'X' ? [50, 70.5] : [50, 76];
  const col = k => `<path ${st('#fbfbf7', 2.2)} d="M${k * 1.5} -1 L${k * 13} -6.5 L${k * 10.5} 4.5 Z"/>`;
  return at(cx, cy, 0, 1, `<path ${st('#3b7dd8')} d="M-3.4 3 L-7 16.5 L0 24.5 L7 16.5 L3.4 3 Z"/>`
    + `<path ${ln('#b9d3f5', 2.4)} d="M-4.6 9 L4 5.4 M-6 15.5 L5.6 10.6 M-2.6 21 L6 17"/>`
    + col(-1) + col(1)
    + `<path ${st('#2a5cae')} d="M-4.8 -3.4 H4.8 L3.4 4 H-3.4 Z"/>`);
}
function bandana(p) {
  const B = '#33508f';
  const [x0, x1, y, sag] = p === 'X' ? [19, 81, 66, 5] : [12.5, 87.5, 67.5, 8];
  const tip = y + sag + 25;
  const dots = [[38, y + 12], [50, y + 9 + sag], [62, y + 12], [44, y + 19 + sag * .5], [56, y + 19 + sag * .5], [50, tip - 7]].map(([a, b]) => `<circle cx="${a}" cy="${b}" r="1.7" fill="#fff"/>`).join('');
  return `<path ${st(B)} d="M${x1 - 3} ${y + 2} l9.5 -6 l.5 7.5 Z M${x1 - 3} ${y + 4} l10 5 l-6 4 Z"/>`
    + `<path ${st(B)} d="M${x0} ${y} Q50 ${y + 2 * sag} ${x1} ${y} L${x1 - 1} ${y + 6.5} Q62 ${y + 14} 50 ${tip} Q38 ${y + 14} ${x0 + 1} ${y + 6.5} Z"/>`
    + `<path ${ln('#8ea5d8', 2.2)} d="M${x0 + 3} ${y + 5.5} Q50 ${y + 2 * sag + 6} ${x1 - 3} ${y + 5.5}"/>` + dots;
}
function medal(p) {
  const [y, w] = p === 'X' ? [61, 13] : [62, 17];
  const my = y + 25, S = '#cfd8e2';
  const strap = k => `<path ${st('#3b7dd8', 2.4)} d="M${50 + k * w} ${y} L${50 + k * (w - 7.5)} ${y - 1} L${50 - k * 1} ${my - 9} L${50 + k * 5} ${my - 6} Z"/>`
    + `<path ${ln('#fbfbf7', 2.2)} d="M${50 + k * (w - 3.8)} ${y + .5} L${50 + k * 2.4} ${my - 8.5}"/>`;
  return strap(-1) + strap(1) + `<circle ${st(S)} cx="50" cy="${my}" r="9"/><circle ${ln('#8d99a8', 1.6)} cx="50" cy="${my}" r="6.2"/>`
    + `<g transform="translate(50 ${my + .4}) scale(.8)"><path ${st('#8a5cc9', 1.6)} d="${STAR}"/></g>`;
}

// The cooler neckwear: a chain with a # tag, a leather jacket's collar, headphones round the neck, a bolo tie, a turtleneck.
function chain(p) {
  const [y, w, d] = p === 'X' ? [64.5, 16, 17] : [62, 20, 21], S = '#cfd8e2', by = y + d;
  const u = `M${50 - w} ${y} Q50 ${y + 2 * d} ${50 + w} ${y}`;
  return `<path ${ln(INK, 7.4)} d="${u}"/><path style="fill:none;stroke:${S};stroke-width:4;stroke-linecap:round;stroke-dasharray:3.4 2.4" d="${u}"/>`
    + `<rect ${st(S, 2.4)} x="43" y="${by - 2}" width="14" height="14" rx="3"/>`
    + `<path ${ln(INK, 1.8)} d="M47.6 ${by + 1} v8 M52.4 ${by + 1} v8 M45.8 ${by + 3} h8.4 M45.8 ${by + 7} h8.4"/>`;
}
function collar(p) {
  const [cx, cy, k] = p === 'X' ? [50, 73, 1] : [50, 73.5, 1.12];
  const wing = s => `<path ${st('#23212a')} d="M${s * 1.5} 7 L${s * 17} -9 L${s * 24} 3.5 L${s * 12.5} 17 Z"/>`
    + `<path ${ln('#77748a', 2.2)} d="M${s * 16.5} -5 L${s * 21} 3"/>`
    + `<path ${ln('#55526a', 2)} d="M${s * 6} 6.5 L${s * 13.5} 13"/>`
    + `<circle ${st('#cfd8e2', 1.6)} cx="${s * 17.6}" cy="5.2" r="2"/>`;
  return at(cx, cy, 0, k, `<path ${st('#fbfbf7', 2.2)} d="M-7 3 Q0 11 7 3 L4 14 H-4 Z"/>` + wing(-1) + wing(1)
    + `<path ${ln(INK, 4.4)} d="M0 13 V21"/><path style="fill:none;stroke:#cfd8e2;stroke-width:2;stroke-dasharray:1.6 1.4" d="M0 13 V21"/>`);
}
function headphones(p) {
  const [y, w, d] = p === 'X' ? [70, 21, 9] : [72, 27, 11];
  const u = `M${50 - w} ${y} Q50 ${y + 2 * d} ${50 + w} ${y}`;
  const cup = s => `<rect ${st('#33313c')} x="${50 + s * w - 6.5}" y="${y - 9}" width="13" height="19" rx="5.5"/>`
    + `<circle ${st('#38b6c8', 2)} cx="${50 + s * w}" cy="${y + .5}" r="3.4"/>`
    + `<path ${ln('#77748a', 2)} d="M${50 + s * w - 3} ${y - 6} h6"/>`;
  return `<path ${ln(INK, 8)} d="${u}"/><path ${ln('#55526a', 4.6)} d="${u}"/>` + cup(-1) + cup(1);
}
function bolo(p) {
  const [cx, cy] = p === 'X' ? [50, 68] : [50, 73.5], S = '#cfd8e2';
  const cord = (col, w) => `<path ${ln(col, w)} d="M-10 -5.5 L0 3 L10 -5.5 M-1.6 8 L-5 23 M1.6 8 L5 23"/>`;
  return at(cx, cy, 0, 1, cord(INK, 5) + cord('#4a4756', 2.2)
    + `<path ${ln(INK, 5.4)} d="M-5 23 l-1 4.6 M5 23 l1 4.6"/><path ${ln(S, 2.6)} d="M-5 23 l-1 4.6 M5 23 l1 4.6"/>`
    + `<ellipse ${st(S, 2.4)} cx="0" cy="4.5" rx="6.4" ry="7.4"/><ellipse ${st('#38b6c8', 1.8)} cx="0" cy="4.5" rx="3.4" ry="4.4"/>`
    + `<path ${ln('#d6f4f8', 1.4)} d="M-1.4 2.6 l1.6 -1.4"/>`);
}
function turtleneck(p) {
  const B = '#23212a';
  const [x0, x1, y, sag] = p === 'X' ? [19, 81, 67, 5] : [12.5, 87.5, 66.5, 8], h = 14;
  const band = `M${x0} ${y} Q50 ${y + 2 * sag} ${x1} ${y} L${x1 - 1.5} ${y + h} Q50 ${y + h + 2 * sag} ${x0 + 1.5} ${y + h} Z`;
  const ribs = [.1, .22, .34, .46, .58, .7, .82, .92].map(f => { const x = x0 + (x1 - x0) * f, yy = y + 4 * sag * f * (1 - f); return `M${x.toFixed(1)} ${(yy + 8.2).toFixed(1)} v${h - 10.4}`; }).join(' ');
  return `<path ${st(B)} d="${band}"/><path ${ln('#77748a', 2)} d="M${x0 + 2} ${y + 6} Q50 ${y + 6 + 2 * sag} ${x1 - 2} ${y + 6}"/><path ${ln('#55526a', 1.8)} d="${ribs}"/>`;
}

// ---- hands ----
const MITT = `<ellipse ${st('#2f9a94')} cx="13.5" cy="1" rx="5.2" ry="8" transform="rotate(28 13.5 1)"/>`
  + `<path ${st('#2f9a94')} d="M-13 7 V-3 A13 13.5 0 0 1 13 -3 V7 Z"/>`
  + `<path ${ln('#9bd9d3', 2.4)} d="M-6.5 -8.5 Q-3 -12.5 2 -12.5"/>`
  + `<rect ${st('#f2f7f6')} x="-14.5" y="5" width="29" height="8.5" rx="3.6"/>`
  + `<path ${ln('#2f9a94', 1.8)} d="M-7.5 7.2 v4 M-2.5 7.2 v4 M2.5 7.2 v4 M7.5 7.2 v4"/>`;
// A pair of hands: drawn for the left one about its wrist, fingers up (out, once turned); the right mirrored.
const hands = (body, kX = 1, kO = .86, mirroredBody = body) => p => (p === 'X' ? at(20.5, 18.5, -43, kX, body) + at(79.5, 18.5, 43, kX, mirroredBody, -1)
  : at(6, 55, -68, kO, body) + at(94, 55, 68, kO, mirroredBody, -1));
const mitts = hands(MITT);
const BOXING = `<ellipse ${st('#8a5cc9')} cx="13.5" cy="-1" rx="6" ry="8.6" transform="rotate(24 13.5 -1)"/>`
  + `<path ${st('#8a5cc9')} d="M-14 4 V-5 Q-15 -19 0 -19.5 Q15 -19 14 -5 V4 Z"/>`
  + `<path ${ln('#c4a8ee', 2.6)} d="M-8 -12 Q-4.5 -16 1 -16"/><path ${ln('#5f3aa0', 2)} d="M-13 -2.5 H10"/>`
  + `<rect ${st('#33313c')} x="-13.5" y="3" width="27" height="11" rx="3"/>`
  + `<path ${ln('#fbfbf7', 2)} d="M-5 5.6 l4 5.6 M-1 5.6 l-4 5.6 M3 5.6 l4 5.6 M7 5.6 l-4 5.6"/>`;
const GLOVE = `<ellipse ${st('#fbfbf7')} cx="14" cy="1" rx="4.6" ry="8" transform="rotate(34 14 1)"/>`
  + `<path ${st('#fbfbf7')} d="M-12.5 6 V-8 Q-12.5 -15.5 -8.2 -15.5 Q-4.2 -15.5 -4.2 -10.5 V-13 Q-4.2 -19 0 -19 Q4.2 -19 4.2 -13 V-10.5 Q4.2 -15.5 8.2 -15.5 Q12.5 -15.5 12.5 -8 V6 Z"/>`
  + `<path ${ln(INK, 2)} d="M-4.2 -10.5 V-6 M4.2 -10.5 V-6 M-4.5 -1 v5 M0 -1.6 v5.6 M4.5 -1 v5"/>`
  + `<rect ${st('#fbfbf7')} x="-14.5" y="5" width="29" height="8.5" rx="4.2"/>`
  + `<circle ${st('#38b6c8', 1.8)} cx="0" cy="9.2" r="2.3"/>`;
const POM = (() => {
  const burst = (R, r, n, rot) => 'M' + Array.from({ length: 2 * n }, (_, i) => { const a = (rot + i * 180 / n) * Math.PI / 180, k = i % 2 ? r : R; return `${(k * Math.cos(a)).toFixed(1)} ${(-5 + k * Math.sin(a)).toFixed(1)}`; }).join(' L') + ' Z';
  return `<path ${st('#38b6c8')} d="${burst(19, 12.5, 10, -90)}"/><path ${st('#fbfbf7', 2)} d="${burst(12.5, 7, 9, -70)}"/>`
    + `<path ${st('#8a5cc9', 1.8)} d="${burst(6.5, 3.2, 7, -90)}"/>`;
})();
// A foam hand: a wide flat palm with a "1" on it and the pointing finger up its thumb side (never up the middle).
const FOAM = `<ellipse ${st('#3b7dd8')} cx="15.5" cy="0" rx="5" ry="8" transform="rotate(38 15.5 0)"/>`
  + `<path ${st('#3b7dd8')} d="M-14.5 8 V-11 Q-14.5 -16 -9.5 -16 H2 V-29 Q2 -34.5 7.75 -34.5 Q13.5 -34.5 13.5 -29 V8 Z"/>`
  + `<path ${ln('#9cc0f0', 2.2)} d="M5.6 -30 V-19"/>`;
const FOAM_ONE = `<path ${ln('#fbfbf7', 3)} d="M-8.5 -7.5 L-4.5 -11 V2.5 M-9 2.5 H0"/>`;
// The opposite glove is mirrored, but its printed 1 must still read forwards.
// Reflect the print about its palm centre (-4.5), cancelling that glove's reflection.
const foam = hands(FOAM + FOAM_ONE, .9, .8, FOAM + `<g transform="translate(-9 0) scale(-1 1)">${FOAM_ONE}</g>`);

// The cooler hands: fingerless gloves, driving gloves, drumsticks, a microphone, rock hands.
const FINGERS = 'M-12.5 6 V-8 Q-12.5 -15.5 -8.2 -15.5 Q-4.2 -15.5 -4.2 -10.5 V-13 Q-4.2 -19 0 -19 Q4.2 -19 4.2 -13 V-10.5 Q4.2 -15.5 8.2 -15.5 Q12.5 -15.5 12.5 -8 V6 Z';
const FINGERLESS = `<ellipse ${st('#fbfbf7')} cx="14" cy="1" rx="4.6" ry="8" transform="rotate(34 14 1)"/>`
  + `<path ${st('#fbfbf7')} d="${FINGERS}"/>`
  + `<path ${ln(INK, 2)} d="M-4.2 -12.5 V-8 M4.2 -12.5 V-8"/>`
  + `<path ${st('#23212a')} d="M13 4.5 Q17.5 3 17 -1.5 L11.5 -4 Z"/>`
  + `<path ${st('#23212a')} d="M-12.5 6 V-7.5 Q-8.3 -10 -4.2 -7.5 Q0 -10.5 4.2 -7.5 Q8.3 -10 12.5 -7.5 V6 Z"/>`
  + `<ellipse ${st('#55526a', 1.6)} cx="-6.5" cy="-2.6" rx="2" ry="1.5"/><ellipse ${st('#55526a', 1.6)} cx="0" cy="-3.2" rx="2" ry="1.5"/><ellipse ${st('#55526a', 1.6)} cx="6.5" cy="-2.6" rx="2" ry="1.5"/>`
  + `<rect ${st('#23212a')} x="-14.5" y="5" width="29" height="8.5" rx="2.6"/>`
  + `<circle ${st('#cfd8e2', 1.6)} cx="-7" cy="9.2" r="1.9"/><circle ${st('#cfd8e2', 1.6)} cx="0" cy="9.2" r="1.9"/><circle ${st('#cfd8e2', 1.6)} cx="7" cy="9.2" r="1.9"/>`;
const DRIVING = `<ellipse ${st('#b97f45')} cx="14" cy="1" rx="4.6" ry="8" transform="rotate(34 14 1)"/>`
  + `<path ${st('#b97f45')} d="${FINGERS}"/>`
  + `<path ${ln('#6f4526', 2)} d="M-4.2 -10.5 V-6.5 M4.2 -10.5 V-6.5"/>`
  + `<path ${st('#3a2a20', 1.8)} d="M-6 1.5 Q0 -4 6 1.5 Q0 4.5 -6 1.5 Z"/>`
  + `<circle cx="-8.2" cy="-10" r="1.2" fill="#3a2a20"/><circle cx="0" cy="-13.5" r="1.2" fill="#3a2a20"/><circle cx="8.2" cy="-10" r="1.2" fill="#3a2a20"/>`
  + `<rect ${st('#8a5a33')} x="-14.5" y="5" width="29" height="8.5" rx="3.4"/>`
  + `<circle ${st('#cfd8e2', 1.6)} cx="8" cy="9.2" r="2.1"/>`;
const fist = (fill, hi, cuff, stud) => `<path ${st(fill)} d="M-13 7 V-3.5 Q-13 -12.5 -6.5 -12.5 Q-3.2 -12.5 -3.2 -10.5 Q-3.2 -13.5 0 -13.5 Q3.2 -13.5 3.2 -10.5 Q3.2 -12.5 6.5 -12.5 Q13 -12.5 13 -3.5 V7 Z"/>`
  + `<path ${ln(hi, 2)} d="M-6.6 -9.5 V-6 M0 -10.5 V-6.5 M6.6 -9.5 V-6"/>`
  + `<ellipse ${st(fill)} cx="3" cy="-1" rx="9.6" ry="4.4" transform="rotate(-8 3 -1)"/>`
  + `<rect ${st(cuff)} x="-14.5" y="5" width="29" height="8.5" rx="3"/>${stud}`;
const STUDS = [-8, 0, 8].map(x => `<path ${st('#cfd8e2', 1.4)} d="M${x} 6.6 l2.6 2.6 l-2.6 2.6 l-2.6 -2.6 Z"/>`).join('');
const DRUM = `<path ${ln(INK, 7)} d="M-7 14 L7.5 -33"/><path ${ln('#d9a878', 3.6)} d="M-7 14 L7.5 -33"/><circle ${st('#d9a878', 2)} cx="7.9" cy="-34.4" r="2.9"/>`
  + fist('#33313c', '#77748a', '#23212a', STUDS);
const MIC = `<path ${ln(INK, 9)} d="M0 13 V-16"/><path ${ln('#4a4756', 5.4)} d="M0 13 V-16"/>`
  + `<circle ${st('#cfd8e2')} cx="0" cy="-24" r="9"/>`
  + `<path ${ln('#8d99a8', 1.6)} d="M-7.6 -27 H7.6 M-8.6 -23 H8.6 M-7 -19 H7 M-3.4 -32 V-16 M3.4 -32 V-16"/>`
  + `<rect ${st('#38b6c8', 2)} x="-5" y="-17" width="10" height="4" rx="1.6"/>`
  + fist('#fbfbf7', INK, '#fbfbf7', `<circle ${st('#8a5cc9', 1.8)} cx="0" cy="9.2" r="2.3"/>`);
const HORNS = `<path ${st('#fbfbf7')} d="M-12.5 6 V-19 Q-12.5 -24 -8.4 -24 Q-4.3 -24 -4.3 -19 V-9.5 Q-4.3 -12.5 0 -12.5 Q4.3 -12.5 4.3 -9.5 V-19 Q4.3 -24 8.4 -24 Q12.5 -24 12.5 -19 V6 Z"/>`
  + `<path ${ln(INK, 2)} d="M0 -12 V-7"/>`
  + `<ellipse ${st('#fbfbf7')} cx="1" cy="-3" rx="8.4" ry="4" transform="rotate(-8 1 -3)"/>`
  + `<rect ${st('#23212a')} x="-14.5" y="5" width="29" height="8.5" rx="2.6"/>${STUDS}`;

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
  `<path ${st('#8a5a33')} d="M-12.5 13 V4 Q-9 -6 3 -5.5 Q10 -2.5 16 -2.5 Q23.5 -2 23.5 6 V13 Z"/>`
    + `<path ${st('#6f4526', 2)} d="M15 -2.5 Q23.5 -2 23.5 6 V13 H13 Q12 4 15 -2.5 Z"/>`
    + `<path ${ln('#d9a878', 2)} d="M-3 -1 h6 M-1.5 3.4 h7"/>`
    + `<rect ${st('#3a2a20', 2.2)} x="-14" y="11.5" width="39.5" height="5.4" rx="2.4"/>`);
const XSNEAKER = xShoe(`<path ${st('#fbfbf7')} d="M-14 -4 H14 V8 H-14 Z"/>`
    + `<rect ${st('#8a5cc9', 2.2)} x="-15.5" y="-8.5" width="31" height="6.6" rx="3"/>`,
  `<path ${st('#fbfbf7')} d="M-12.5 13 V4 Q-9 -6 3 -5.5 Q9 -1 17 0 Q22 2 22 8 V13 Z"/>`
    + `<path ${st('#3b7dd8', 2)} d="M14 -.6 Q22 1 22 8 V13 H12.5 Q11.5 5 14 -.6 Z"/>`
    + `<path ${ln('#3b7dd8', 2.6)} d="M-4.5 10 L1.5 -1 M2 10 L7 1"/>`
    + `<rect ${st('#dfe7ee', 2.2)} x="-14" y="11.5" width="38" height="5.2" rx="2.4"/>`);
const SKATE = `<path ${st('#fbfbf7')} d="M-8.5 -13 H3 V-4 Q14 -4 14.5 2 V4.6 H-8.5 Z"/>`
  + `<rect ${st('#8a5cc9', 2.2)} x="-10" y="-15.5" width="14.5" height="5.6" rx="2.6"/>`
  + `<path ${ln('#8a5cc9', 2)} d="M-1.5 -6.8 h4.2 M-.5 -3 h5.6"/>`
  + `<rect ${st('#33313c', 2)} x="-10.5" y="3.6" width="26.5" height="3.4" rx="1.4"/>`
  + `<circle ${st('#38b6c8', 2.2)} cx="-4.6" cy="9.6" r="3.7"/><circle ${st('#38b6c8', 2.2)} cx="10.6" cy="9.6" r="3.7"/>`
  + `<circle cx="-4.6" cy="9.6" r="1.1" fill="#fff"/><circle cx="10.6" cy="9.6" r="1.1" fill="#fff"/>`;
const XSKATE = xShoe(`<path ${st('#fbfbf7')} d="M-14 -13 H14 V8 H-14 Z"/><path ${ln('#8a5cc9', 2)} d="M-5 -6 h8 M-5 -1.5 h8"/>`
    + `<rect ${st('#8a5cc9', 2.2)} x="-16" y="-17.5" width="32" height="7.5" rx="3.4"/>`,
  `<path ${st('#fbfbf7')} d="M-12.5 11.5 V4 Q-9 -6 3 -5.5 Q10 -2.5 16 -2.5 Q23.5 -2 23.5 6 V11.5 Z"/>`
    + `<path ${st('#8a5cc9', 2)} d="M15 -2.5 Q23.5 -2 23.5 6 V11.5 H13 Q12 4 15 -2.5 Z"/>`
    + `<path ${ln('#8a5cc9', 2)} d="M-3 -1 h6 M-1.5 3.4 h7"/>`
    + `<rect ${st('#33313c', 2)} x="-14" y="10.5" width="39.5" height="4" rx="1.8"/>`
    + `<circle ${st('#38b6c8', 2.2)} cx="-6.5" cy="18.6" r="4.6"/><circle ${st('#38b6c8', 2.2)} cx="18" cy="18.6" r="4.6"/>`
    + `<circle cx="-6.5" cy="18.6" r="1.3" fill="#fff"/><circle cx="18" cy="18.6" r="1.3" fill="#fff"/>`);
const FLIPPER = `<path ${st('#38b6c8')} d="M-8.5 -8 Q-8.5 -11 -5 -11 H1 Q3.5 -4 9 -3 L25 -6.5 Q30.5 1.5 25 9.5 L-8.5 8 Z"/>`
  + `<path ${ln('#bfeaf2', 2.2)} d="M10 .5 L24 -1.5 M10 4.6 L25 5.6"/>`
  + `<rect ${st('#1f7f90', 2)} x="-9.8" y="-12.6" width="11" height="4.6" rx="2"/>`;
const XFLIPPER = xShoe(`<path ${st('#38b6c8')} d="M-14 -5 H14 V8 H-14 Z"/><rect ${st('#1f7f90', 2.2)} x="-15.5" y="-9.5" width="31" height="6.6" rx="3"/>`,
  `<path ${st('#38b6c8')} d="M-12.5 15 V4 Q-9 -6.5 4 -6 L27 -9 Q34 4 27 17.5 Z"/>`
    + `<path ${ln('#bfeaf2', 2.4)} d="M9 0 L26 -2.5 M9 5.5 L28 5 M9 11 L26 12.5"/>`);
const BUNNY = (x, y, k = 1) => `<g transform="translate(${x} ${y}) scale(${k})"><ellipse ${st('#f3a9d3', 2)} cx="-2.4" cy="-8" rx="2.7" ry="6.6" transform="rotate(-14 -2.4 -8)"/>`
  + `<ellipse ${st('#f3a9d3', 2)} cx="3.4" cy="-7" rx="2.7" ry="6.6" transform="rotate(22 3.4 -7)"/></g>`;
const SLIPPER = BUNNY(9.5, -4.5, .9)
  + `<path ${st('#f3a9d3')} d="M-9 6 V-2 Q-8.5 -9.5 0 -9 Q14 -8.5 16.5 1 V6 Z"/>`
  + `<circle cx="10.5" cy="-1.6" r="1.4" fill="${INK}"/><path ${ln(INK, 1.6)} d="M14.2 .8 l1.8 1.2"/>`
  + `<ellipse ${st('#fbfbf7', 2.2)} cx="-3.6" cy="-8.6" rx="6.6" ry="3.4"/>`
  + `<rect ${st('#fbe3f1', 2.2)} x="-10.5" y="4.8" width="28.5" height="4.6" rx="2.2"/>`;
const XSLIPPER = xShoe(`<path ${st('#f3a9d3')} d="M-14 -2 H14 V8 H-14 Z"/><rect ${st('#fbfbf7', 2.2)} x="-16.5" y="-8" width="33" height="8.4" rx="4.2"/>`,
  BUNNY(15.5, -1.5, 1.25)
    + `<path ${st('#f3a9d3')} d="M-12.5 13 V4 Q-9 -6 3 -5.5 Q10 -2.5 16 -2.5 Q23.5 -2 23.5 6 V13 Z"/>`
    + `<circle cx="15.5" cy="3" r="1.8" fill="${INK}"/><path ${ln(INK, 1.8)} d="M20.4 6.2 l2.2 1.4"/>`
    + `<rect ${st('#fbe3f1', 2.2)} x="-14" y="11.5" width="39.5" height="5.4" rx="2.4"/>`);
// The cooler shoes: high-tops, cowboy boots with spurs, biker boots, two-tone shoes, platform boots.
const XFOOT = 'M-12.5 13 V4 Q-9 -6 3 -5.5 Q10 -2.5 16 -2.5 Q23.5 -2 23.5 6 V13 Z', XTOE = 'M15 -2.5 Q23.5 -2 23.5 6 V13 H13 Q12 4 15 -2.5 Z';
const HIGHTOP = `<path ${st('#23212a')} d="M-8.5 -13 H3 V-4 Q14 -4 14.5 3 V5.5 H-8.5 Z"/>`
  + `<path ${st('#fbfbf7', 2)} d="M9 -3.4 Q14.5 -3 14.5 3 V5.5 H7.6 Q7 0 9 -3.4 Z"/>`
  + `<path ${ln('#fbfbf7', 1.8)} d="M-.5 -9.6 h3.6 M-.5 -6.4 h4 M0 -3.2 h5"/>`
  + `<circle ${st('#fbfbf7', 1.6)} cx="-4.6" cy="-7" r="2.5"/>`
  + `<rect ${st('#fbfbf7', 2.2)} x="-10.5" y="4.6" width="27" height="4.8" rx="2.2"/><path ${ln('#8a5cc9', 1.6)} d="M-8 7 H14"/>`;
const XHIGHTOP = xShoe(`<path ${st('#23212a')} d="M-14 -13 H14 V8 H-14 Z"/><path ${ln('#77748a', 2)} d="M-14 -9 H14"/>`
    + `<circle ${st('#fbfbf7', 1.8)} cx="-5" cy="-1.5" r="4"/>`,
  `<path ${st('#23212a')} d="${XFOOT}"/><path ${st('#fbfbf7', 2)} d="${XTOE}"/>`
    + `<path ${ln('#fbfbf7', 2)} d="M-3 -1.5 h6 M-1.5 2.6 h7 M0 6.6 h8"/>`
    + `<rect ${st('#fbfbf7', 2.2)} x="-14" y="11.5" width="39.5" height="5.6" rx="2.4"/><path ${ln('#8a5cc9', 1.8)} d="M-11 14.3 H22.5"/>`);
const SPUR = (x, y, k = 1) => `<g transform="translate(${x} ${y}) scale(${k})"><path ${ln(INK, 4.4)} d="M0 0 h-5"/><path ${ln('#cfd8e2', 2)} d="M0 0 h-5"/><path ${st('#cfd8e2', 1.4)} d="M-7.5 -3.4 l1 2.2 2.4 .2 -1.8 1.6 .6 2.4 -2.2 -1.2 -2.2 1.2 .6 -2.4 -1.8 -1.6 2.4 -.2 Z"/></g>`;
const WESTERN = SPUR(-8, 2.5)
  + `<path ${st('#c58a4d')} d="M-8.5 -15 Q-2.6 -11.5 3.2 -15 V-4.5 Q11 -4 18.5 4 L17.5 6 H-8.5 Z"/>`
  + `<path ${st('#5d3a1c', 2)} d="M9.5 -3.2 Q14 -1 18.5 4 L17.5 6 H8.5 Q8 1 9.5 -3.2 Z"/>`
  + `<path ${ln('#fbfbf7', 1.6)} d="M-5.5 -8.5 Q-2.6 -3.5 .6 -8.5 M-5.5 -4 Q-2.6 1 .6 -4"/>`
  + `<path ${st('#3a2a20', 2)} d="M-9.6 5 H18.6 L17.4 7.6 H-2.4 V9.8 H-9.6 Z"/>`;
const XWESTERN = xShoe(`<path ${st('#c58a4d')} d="M-14 -15.5 Q-7 -11 0 -15.5 Q7 -11 14 -15.5 V8 H-14 Z"/>`
    + `<path ${ln('#fbfbf7', 2)} d="M-8 -6 Q0 3 8 -6 M-8 -1 Q0 8 8 -1"/>`,
  SPUR(-12, 7, 1.3)
    + `<path ${st('#c58a4d')} d="M-12.5 13 V4 Q-9 -6 3 -5.5 Q14 -3 28 9.5 L26.5 13 Z"/>`
    + `<path ${st('#5d3a1c', 2)} d="M15.5 .4 Q22 4.4 28 9.5 L26.5 13 H14 Q13 6 15.5 .4 Z"/>`
    + `<path ${st('#3a2a20', 2.2)} d="M-14 11.5 H28 L26.4 15 H-3.5 V18.4 H-14 Z"/>`);
const BIKER = `<path ${st('#23212a')} d="M-8.5 -13 H3 V-4 Q14 -4 14.5 3 V5 H-8.5 Z"/>`
  + `<path ${ln('#77748a', 2)} d="M8 -1.5 Q11.5 -1 12.5 1.5"/>`
  + `<rect ${st('#55526a', 1.8)} x="-10" y="-11.6" width="14.5" height="3.4" rx="1.2"/><rect ${st('#55526a', 1.8)} x="-10" y="-5.6" width="14.5" height="3.4" rx="1.2"/>`
  + `<rect ${st('#cfd8e2', 1.4)} x="-1.4" y="-12.4" width="4.4" height="5" rx=".8"/><rect ${st('#cfd8e2', 1.4)} x="-1.4" y="-6.4" width="4.4" height="5" rx=".8"/>`
  + `<rect ${st('#4a4756', 2.2)} x="-10.5" y="4.2" width="27" height="5.6" rx="1.6"/>`
  + `<path ${ln(INK, 1.6)} d="M-5 7 v2.8 M0 7 v2.8 M5 7 v2.8 M10 7 v2.8"/>`;
const XBIKER = xShoe(`<path ${st('#23212a')} d="M-14 -13 H14 V8 H-14 Z"/>`
    + `<rect ${st('#55526a', 2)} x="-15.5" y="-10.5" width="31" height="4.6" rx="1.6"/><rect ${st('#55526a', 2)} x="-15.5" y="-1.5" width="31" height="4.6" rx="1.6"/>`
    + `<rect ${st('#cfd8e2', 1.6)} x="-3" y="-11.6" width="6" height="6.8" rx="1"/><rect ${st('#cfd8e2', 1.6)} x="-3" y="-2.6" width="6" height="6.8" rx="1"/>`,
  `<path ${st('#23212a')} d="${XFOOT}"/><path ${ln('#77748a', 2.2)} d="M13 0 Q19 .5 20.5 5"/>`
    + `<rect ${st('#4a4756', 2.2)} x="-14" y="11" width="39.5" height="7" rx="2"/>`
    + `<path ${ln(INK, 1.8)} d="M-7 14.5 v3.5 M0 14.5 v3.5 M7 14.5 v3.5 M14 14.5 v3.5 M20 14.5 v3.5"/>`);
const TWOTONE = `<path ${st('#fbfbf7')} d="M-9 -7.5 Q-9 -10.5 -6 -10.5 H-1 Q3 -3.5 12 -2.5 Q17 -1.5 17 4 V5.5 H-9 Z"/>`
  + `<path ${st('#23212a', 2)} d="M9.5 -3 Q17 -2 17 4 V5.5 H8 Q7.4 0 9.5 -3 Z"/>`
  + `<path ${st('#23212a', 2)} d="M-9 -7.5 Q-9 -10.5 -6 -10.5 H-4.4 Q-3.2 -2 -4.4 5.5 H-9 Z"/>`
  + `<circle cx="5.6" cy="-.6" r=".9" fill="${INK}"/><circle cx="5.4" cy="2.4" r=".9" fill="${INK}"/>`
  + `<path ${ln(INK, 1.6)} d="M-1.4 -6.4 l3.4 2.4 M-2 -3.6 l3.2 2.2"/>`
  + `<path ${st('#23212a', 2)} d="M-10 4.8 H18.2 V7.4 H-3 V9.4 H-10 Z"/>`;
const XTWOTONE = xShoe(`<path ${st('#33313c')} d="M-14 -5 H14 V8 H-14 Z"/><path ${ln('#77748a', 1.8)} d="M-14 -1 H14 M-14 3 H14"/>`
    + `<rect ${st('#33313c', 2.2)} x="-15.5" y="-9.5" width="31" height="6.2" rx="2.6"/>`,
  `<path ${st('#fbfbf7')} d="M-12.5 13 V4 Q-9 -6 3 -5.5 Q9 -1 17 0 Q23.5 2 23.5 8 V13 Z"/>`
    + `<path ${st('#23212a', 2)} d="M14 -.6 Q23.5 1 23.5 8 V13 H12.5 Q11.5 5 14 -.6 Z"/>`
    + `<path ${st('#23212a', 2)} d="M-12.5 13 V4 Q-11 -1.5 -7 -3.8 Q-5 4 -6.5 13 Z"/>`
    + `<circle cx="9.4" cy="3" r="1.2" fill="${INK}"/><circle cx="9" cy="7.4" r="1.2" fill="${INK}"/>`
    + `<path ${ln(INK, 1.8)} d="M-1.5 -1.5 l5 3.4 M-2.5 2.6 l4.6 3.2"/>`
    + `<path ${st('#23212a', 2.2)} d="M-14 11.5 H25.5 V15 H-3.5 V18 H-14 Z"/>`);
const PLATFORM = `<path ${st('#8a5cc9')} d="M-8.5 -17 H3 V-8.5 Q14 -8.5 14.5 -2 V.5 H-8.5 Z"/>`
  + `<path ${ln('#c4a8ee', 2)} d="M-5.6 -13 V-3"/>`
  + `<g transform="translate(-.6 -7.6) scale(.62)"><path ${st('#fbfbf7', 1.8)} d="${STAR}"/></g>`
  + `<rect ${st('#33313c', 2)} x="-10" y="-19.4" width="14.5" height="4.6" rx="2"/>`
  + `<rect ${st('#cfd8e2', 2.2)} x="-10.5" y="-.4" width="27" height="10" rx="2.4"/>`
  + `<path ${ln('#8d99a8', 1.8)} d="M-8 3 H14 M-8 6.4 H14"/>`;
const XPLATFORM = xShoe(`<path ${st('#8a5cc9')} d="M-14 -13 H14 V8 H-14 Z"/><path ${ln('#c4a8ee', 2.2)} d="M-8 -7 V4"/>`
    + `<g transform="translate(2 -2) scale(1.05)"><path ${st('#fbfbf7', 1.6)} d="${STAR}"/></g>`
    + `<rect ${st('#33313c', 2.2)} x="-16" y="-17.5" width="32" height="6.4" rx="2.8"/>`,
  `<path ${st('#8a5cc9')} d="M-12.5 10 V4 Q-9 -6 3 -5.5 Q10 -2.5 16 -2.5 Q23.5 -2 23.5 5 V10 Z"/>`
    + `<path ${ln('#c4a8ee', 2.2)} d="M13 .4 Q19 .6 20.5 4.4"/>`
    + `<rect ${st('#cfd8e2', 2.2)} x="-14" y="8.6" width="39.5" height="12" rx="2.8"/>`
    + `<path ${ln('#8d99a8', 2)} d="M-11 12.6 H22.5 M-11 16.6 H22.5"/>`);
const feet = (body, xbody) => p => { const [l, r, k] = FEET[p], b = p === 'X' ? xbody : body; return at(l[0], l[1], 0, k, b, -1) + at(r[0], r[1], 0, k, b); };

// The catalogue, in the picker's order: each piece's name, its spot and its drawing for a side.
export const GEAR_ITEMS = {
  tophat: { name: 'Top hat', spot: 'head', draw: head(TOPHAT) },
  cowboy: { name: 'Cowboy hat', spot: 'head', draw: head(COWBOY, -3.5) },
  beanie: { name: 'Beanie', spot: 'head', draw: head(BEANIE) },
  wizard: { name: 'Wizard hat', spot: 'head', draw: head(WIZARD) },
  chef: { name: 'Chef hat', spot: 'head', draw: head(CHEF, -1) },
  glasses: { name: 'Glasses', spot: 'face', draw: glasses },
  shades: { name: 'Shades', spot: 'face', draw: shades },
  monocle: { name: 'Monocle', spot: 'face', draw: monocle },
  stars: { name: 'Star specs', spot: 'face', draw: starglasses },
  goggles: { name: 'Goggles', spot: 'face', draw: goggles },
  scarf: { name: 'Scarf', spot: 'neck', draw: scarf },
  bowtie: { name: 'Bow tie', spot: 'neck', draw: bowtie },
  necktie: { name: 'Necktie', spot: 'neck', draw: necktie },
  bandana: { name: 'Bandana', spot: 'neck', draw: bandana },
  medal: { name: 'Medal', spot: 'neck', draw: medal },
  mitts: { name: 'Mittens', spot: 'hands', draw: mitts },
  boxing: { name: 'Boxing gloves', spot: 'hands', draw: hands(BOXING) },
  gloves: { name: 'Toon gloves', spot: 'hands', draw: hands(GLOVE) },
  poms: { name: 'Pom-poms', spot: 'hands', draw: hands(POM, 1.12, .98) },
  foam: { name: 'Foam fingers', spot: 'hands', draw: foam },
  boots: { name: 'Boots', spot: 'feet', draw: feet(BOOT, XBOOT) },
  sneakers: { name: 'Sneakers', spot: 'feet', draw: feet(SNEAKER, XSNEAKER) },
  skates: { name: 'Roller skates', spot: 'feet', draw: feet(SKATE, XSKATE) },
  flippers: { name: 'Flippers', spot: 'feet', draw: feet(FLIPPER, XFLIPPER) },
  slippers: { name: 'Bunny slippers', spot: 'feet', draw: feet(SLIPPER, XSLIPPER) },
  fedora: { name: 'Fedora', spot: 'head', draw: head(FEDORA) },
  flatcap: { name: 'Flat cap', spot: 'head', draw: head(FLATCAP, 1) },
  snapback: { name: 'Snapback', spot: 'head', draw: head(SNAPBACK) },
  pompadour: { name: 'Pompadour', spot: 'head', draw: head(POMPADOUR, 1) },
  bucket: { name: 'Bucket hat', spot: 'head', draw: head(BUCKET) },
  aviators: { name: 'Aviators', spot: 'face', draw: aviators },
  rounds: { name: 'Round shades', spot: 'face', draw: rounds },
  browline: { name: 'Browline glasses', spot: 'face', draw: browline },
  visor: { name: 'Visor shades', spot: 'face', draw: visor },
  slims: { name: 'Slim shades', spot: 'face', draw: slims },
  chain: { name: 'Chain', spot: 'neck', draw: chain },
  collar: { name: 'Leather collar', spot: 'neck', draw: collar },
  headphones: { name: 'Headphones', spot: 'neck', draw: headphones },
  bolo: { name: 'Bolo tie', spot: 'neck', draw: bolo },
  turtleneck: { name: 'Turtleneck', spot: 'neck', draw: turtleneck },
  fingerless: { name: 'Fingerless gloves', spot: 'hands', draw: hands(FINGERLESS) },
  driving: { name: 'Driving gloves', spot: 'hands', draw: hands(DRIVING) },
  drumsticks: { name: 'Drumsticks', spot: 'hands', draw: hands(DRUM, .95, .82) },
  mic: { name: 'Microphone', spot: 'hands', draw: hands(fist('#fbfbf7', INK, '#fbfbf7', `<circle ${st('#8a5cc9', 1.8)} cx="0" cy="9.2" r="2.3"/>`), .95, .82, MIC) },
  horns: { name: 'Rock hands', spot: 'hands', draw: hands(HORNS, .95, .82) },
  hightops: { name: 'High-tops', spot: 'feet', draw: feet(HIGHTOP, XHIGHTOP) },
  western: { name: 'Cowboy boots', spot: 'feet', draw: feet(WESTERN, XWESTERN) },
  biker: { name: 'Biker boots', spot: 'feet', draw: feet(BIKER, XBIKER) },
  twotone: { name: 'Two-tone shoes', spot: 'feet', draw: feet(TWOTONE, XTWOTONE) },
  platforms: { name: 'Platform boots', spot: 'feet', draw: feet(PLATFORM, XPLATFORM) },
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

// The room each piece paints on each character, [left, top, right, bottom] on the 100 x 100 grid, its strokes included
// (measured from its drawing: tests/flows/gear-fit.test.mjs measures them again and fails if one is out of date).
export const GEAR_BOUNDS = {
  tophat: { X: [25, -6, 75, 34], O: [22, -25, 77, 19] },
  cowboy: { X: [14, -6, 83, 36], O: [10, -21, 87, 26] },
  beanie: { X: [27, -7, 72, 34], O: [25, -26, 75, 20] },
  wizard: { X: [20, -18, 79, 35], O: [17, -38, 82, 20] },
  chef: { X: [22, -14, 74, 32], O: [18, -32, 76, 18] },
  glasses: { X: [20, 29, 80, 60], O: [21, 31, 79, 62] },
  shades: { X: [21, 30, 79, 58], O: [22, 32, 78, 60] },
  monocle: { X: [46, 28, 78, 81], O: [45, 30, 77, 83] },
  stars: { X: [13, 26, 87, 62], O: [14, 28, 86, 64] },
  goggles: { X: [15, 31, 85, 58], O: [16, 33, 84, 60] },
  scarf: { X: [17, 65, 83, 104], O: [11, 67, 89, 108] },
  bowtie: { X: [30, 64, 70, 86], O: [29, 69, 71, 92] },
  necktie: { X: [35, 62, 65, 97], O: [35, 68, 65, 102] },
  bandana: { X: [17, 60, 90, 98], O: [11, 62, 96, 102] },
  medal: { X: [35, 58, 65, 97], O: [31, 59, 69, 98] },
  mitts: { X: [3, 0, 97, 39], O: [-10, 37, 110, 72] },
  boxing: { X: [0, -2, 100, 38], O: [-12, 36, 112, 71] },
  gloves: { X: [1, -1, 99, 38], O: [-11, 36, 111, 71] },
  poms: { X: [-6, -9, 106, 38], O: [-18, 33, 118, 74] },
  foam: { X: [1, -12, 99, 34], O: [-19, 34, 119, 70] },
  boots: { X: [-3, 58, 103, 97], O: [15, 74, 85, 100] },
  sneakers: { X: [-2, 64, 102, 97], O: [13, 77, 87, 99] },
  skates: { X: [-3, 58, 103, 103], O: [15, 74, 85, 103] },
  flippers: { X: [-8, 64, 108, 98], O: [4, 77, 96, 100] },
  slippers: { X: [-3, 60, 103, 97], O: [13, 72, 87, 100] },
  fedora: { X: [20, 0, 79, 35], O: [17, -18, 82, 20] },
  flatcap: { X: [26, 5, 74, 39], O: [23, -14, 76, 24] },
  snapback: { X: [29, 0, 89, 33], O: [27, -18, 93, 19] },
  pompadour: { X: [25, -1, 78, 37], O: [23, -20, 81, 22] },
  bucket: { X: [23, 5, 79, 39], O: [20, -13, 82, 25] },
  aviators: { X: [18, 30, 82, 60], O: [19, 32, 81, 62] },
  rounds: { X: [19, 32, 81, 58], O: [20, 34, 80, 60] },
  browline: { X: [19, 28, 81, 57], O: [20, 30, 80, 59] },
  visor: { X: [17, 32, 83, 53], O: [18, 34, 82, 55] },
  slims: { X: [19, 42, 81, 59], O: [20, 44, 80, 61] },
  chain: { X: [30, 60, 70, 95], O: [26, 58, 74, 97] },
  collar: { X: [24, 62, 76, 97], O: [21, 61, 79, 100] },
  headphones: { X: [21, 59, 79, 83], O: [15, 61, 85, 87] },
  bolo: { X: [37, 60, 63, 99], O: [37, 65, 63, 104] },
  turtleneck: { X: [17, 65, 83, 88], O: [11, 65, 89, 90] },
  fingerless: { X: [1, -1, 99, 39], O: [-11, 36, 111, 72] },
  driving: { X: [1, -1, 99, 39], O: [-11, 36, 111, 72] },
  drumsticks: { X: [0, -15, 100, 38], O: [-21, 35, 121, 71] },
  mic: { X: [4, -8, 105, 38], O: [-8, 39, 121, 71] },
  horns: { X: [-4, -6, 104, 38], O: [-17, 38, 117, 71] },
  hightops: { X: [-3, 61, 103, 97], O: [14, 76, 86, 100] },
  western: { X: [-5, 59, 105, 98], O: [12, 74, 88, 100] },
  biker: { X: [-3, 61, 103, 98], O: [14, 76, 86, 100] },
  twotone: { X: [-3, 63, 103, 98], O: [13, 78, 87, 100] },
  platforms: { X: [-3, 58, 103, 100], O: [14, 70, 86, 100] },
};
// The viewBox that holds a character and everything it wears: the plain grid while nothing reaches past it, else a square
// just big enough, moved no more than it must. For a drawing that has to stay inside its frame (a claimed square, the
// final boards, the share card); everywhere else the accessories may reach past the character's box.
export function fitBox(p, g = GEAR[p]) {
  const on = Object.values(gearOf(g) || {}).map(id => GEAR_BOUNDS[id] && GEAR_BOUNDS[id][p]).filter(Boolean);
  const [l, t, r, b] = on.reduce((a, c) => [Math.min(a[0], c[0]), Math.min(a[1], c[1]), Math.max(a[2], c[2]), Math.max(a[3], c[3])], p === 'X' ? [9, 7, 91, 93] : [5, 5, 95, 95]);
  const size = Math.max(100, r - l, b - t), from = (lo, hi) => Math.min(lo, Math.max(hi - size, 50 - size / 2));
  return [from(l, r), from(t, b), size, size];
}
