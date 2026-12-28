// Gumball Guess: the screen, the miniature, the move's words and sounds.
// One drawing (an SVG, 220 by 196): the machine on the left (a glass globe with every gumball left in it, each at its
// own spot, gumSpots; a cap, a red body with the coin slot, the crank and the chute, a foot with a tray) and the kid on
// the right, their shirt in the color of whoever is guessing. Under it the reserved result line and the color chips:
// a chip a color of the mix, its gumball (each color has its own shape on it, so no color is told by hue alone), how
// many are left and, on the strip at its foot, the points a right guess of it scores now (rules.js gumWorth); a tap on
// a chip is the guess. The tallies are points: a gauge and a number to the goal.
// A guess plays from the move's flash alone (rules.js GUMT, mirrored by the stylesheet's [gumball] block through the
// --coin, --crank ... variables on the game): the quarter drops into the slot, the crank turns once while the pile
// shakes, the drawn gumball sinks out of the globe and those above it settle a place down, it rolls out of the chute
// into the tray; right: the kid hops with both arms up, chews, blows a bubble in the gumball's color that pops;
// wrong: a shrug. The chips' counts and points and the guesser's score change as the gumball lands in the tray.
// The miniature: the machine with the gumballs left in its globe, beside each player's points as a bar.
import { GUMT, GUM_COLORS, gumCfg, gumLeft, gumWorth } from './rules.js';
import { NT, mv } from '../../ui/app.js';
import { lateAt } from '../../ui/progress.js';
import { thumbArt } from '../../ui/thumbs.js';
import { barRows, ptsTally } from '../../ui/tok.js';

export const ownLine = true;
const f1 = v => Number(v.toFixed(1));
const ptsText = n => `${n} point${n === 1 ? '' : 's'}`, scored = l => (l.pts == null ? 1 : l.pts);   // (a guess from before points: 1)
const NAME = c => GUM_COLORS[c][0].toUpperCase() + GUM_COLORS[c].slice(1);
// The globe: its middle and the radius a gumball's edge may reach, in the drawing's units.
export const GLOBE = { cx: 78, cy: 58, r: 52, in: 49 };
// Where n gumballs lie in the globe (centres about the globe's middle, and their radius): rows from the bottom up, each
// as wide as the glass lets it be, run to and fro so that a place and the next always touch; the radius the largest
// that fits them all under the globe's upper third.
const SPOTS = new Map();
export function gumSpots(n) {
  if (SPOTS.has(n)) return SPOTS.get(n);
  let out = null;
  for (let rb = 14; rb >= 4 && !out; rb -= 0.25) {
    const lim = GLOBE.in - rb, pts = [];
    for (let i = 0, y = Math.min(lim - 1, 46 - rb); y >= -GLOBE.in * 0.5 && pts.length < n; i++, y -= rb * 1.76) {   // (the lowest row sits on the collar, 46 under the middle)
      const hw = Math.sqrt(Math.max(0, lim * lim - y * y)), cnt = Math.floor(hw / rb) + 1, odd = i % 2;
      const row = Array.from({ length: cnt }, (_, j) => [(j - (cnt - 1) / 2) * 2 * rb, y]);
      (odd ? row.reverse() : row).forEach(p => pts.push(p));
    }
    if (pts.length >= n) out = { r: rb, at: pts.slice(0, n).map((p, i) => [f1(p[0] + Math.sin(i * 12.9898) * 0.5), f1(p[1] + Math.cos(i * 4.137) * 0.4)]) };
  }
  out = out || { r: 4, at: Array.from({ length: n }, () => [0, 0]) };
  SPOTS.set(n, out); return out;
}
// Each color's own shape, drawn on its gumball (about a gumball of radius 1).
const SHAPE = [
  '<path d="M0 .52C-.75 .02 -.62 -.5 -.3 -.5 -.1 -.5 0 -.34 0 -.26 0 -.34 .1 -.5 .3 -.5 .62 -.5 .75 .02 0 .52z"/>',                                  // pink: a heart
  '<path d="M0 -.6L.17 -.2 .6 -.17 .27 .1 .37 .52 0 .29 -.37 .52 -.27 .1 -.6 -.17 -.17 -.2z"/>',                                                    // blue: a star
  '<path d="M0 -.52L.52 .4H-.52z"/>',                                                                                                               // green: a triangle
  '<rect x="-.4" y="-.4" width=".8" height=".8" rx=".08"/>',                                                                                        // purple: a square
  '<circle r=".3" fill="none" stroke-width=".22"/>',                                                                                                // white: a ring
];
// A gumball of radius r about 0,0: its color, its shape, a glint.
export const gumBall = (c, r, cls) => `<g class="gumb gc${c}${cls ? ' ' + cls : ''}"><circle class="gumbc" r="${f1(r)}"/><g class="gumsh" transform="scale(${f1(r)})">${SHAPE[c]}</g><path class="gumgl" d="M${f1(-r * 0.62)} ${f1(-r * 0.2)}a${f1(r * 0.66)} ${f1(r * 0.66)} 0 0 1 ${f1(r * 0.42)} ${f1(-r * 0.42)}"/></g>`;
const at = (x, y, inner) => `<g transform="translate(${x} ${y})">${inner}</g>`;
// The kid (about their feet's middle at 0,0 ... the head at y 100 in the drawing): legs, shirt, arms on their
// shoulders, head, hair, eyes, the two mouths (a smile; a flat one for the shrug) and the bubble at the mouth.
function kid(s) {
  const mood = s ? (s.hit ? ' hit' : ' miss') : '', arm = side => at(side * 15, 127, `<g class="gumarm ${side < 0 ? 'l' : 'r'}"><rect class="gumshirt" x="-4.5" y="-3" width="9" height="25" rx="4.5"/><circle class="gumskin" cy="24" r="5"/></g>`);
  const burst = Array.from({ length: 8 }, (_, i) => { const a = i * Math.PI / 4, c = Math.cos(a), d = Math.sin(a); return `<path d="M${f1(c * 13)} ${f1(d * 13)}L${f1(c * 20)} ${f1(d * 20)}"/>`; }).join('');
  return `<g class="gumkid${mood}"><ellipse class="gumshadow" cx="0" cy="188" rx="24" ry="4.500"/><g class="gumhop">` +
    '<rect class="gumleg" x="-11" y="156" width="9" height="26" rx="3"/><rect class="gumleg" x="2" y="156" width="9" height="26" rx="3"/><path class="gumshoe" d="M-14 187q0 -7 7 -7h5v7zM1 187v-7h5q7 0 7 7z"/>' +
    `${arm(-1)}${arm(1)}<path class="gumshirt" d="M-16 124q16 -9 32 0l3 37h-38z"/>` +
    '<circle class="gumskin" cx="-19" cy="101" r="4"/><circle class="gumskin" cx="19" cy="101" r="4"/><circle class="gumskin gumhead" cx="0" cy="99" r="20"/>' +
    '<path class="gumhair" d="M-20 97q-2 -25 20 -25q22 0 20 25q-5 -11 -14 -12q-4 5 -12 3q-9 -1 -14 9z"/>' +
    '<circle class="gumeye" cx="-7.500" cy="99" r="2.300"/><circle class="gumeye" cx="7.500" cy="99" r="2.300"/><path class="gumbrow" d="M-11 92.500q3.500 -2.500 7 0M4 92.500q3.500 -2.500 7 0"/>' +
    `${at(0, 108, '<g class="gummouth"><path class="gumsmile" d="M-6.500 0q6.500 7 13 0z"/><path class="gumflat" d="M-5 2.500q5 -2.500 10 0"/></g>')}` +
    (s && s.hit ? at(0, 115, `<g class="gumbub">${gumBall(s.out, 12).replace(/<g class="gumsh".*?<\/g>/, '')}</g><g class="gumburst">${burst}</g>`) : '') +
    '</g></g>';
}
// The drawing: the machine with its gumballs, the quarter, the gumball in the tray, the kid.
function scene(mini, s, by) {
  const cap = Math.max(gumCfg(mini).n, mini.balls.length + 1, s ? s.n : 0), sp = gumSpots(cap), r = sp.r, pt = i => sp.at[Math.min(i, sp.at.length - 1)];
  const lone = s && s.refill;                                      // (the last gumball came out: it leaves alone, then the new fill pours in)
  const ball = (c, i) => {
    const [x, y] = pt(i);
    if (lone) return at(x, y, `<g class="gumpour" style="--i:${i}">${gumBall(c, r)}</g>`);
    if (s && i >= s.k) { const [px, py] = pt(i + 1); return at(x, y, `<g class="gumdrop" style="--dx:${f1(px - x)}px;--dy:${f1(py - y)}px">${gumBall(c, r)}</g>`); }
    return at(x, y, gumBall(c, r));
  };
  const gone = s ? (() => { const [x, y] = pt(lone ? 0 : s.k); return at(x, y, `<g class="gumtake" style="--dx:${f1(-x)}px;--dy:${f1(GLOBE.in - r - y)}px">${gumBall(s.out, r)}</g>`); })() : '';
  const last = s || mini.last, tray = last ? at(127, 168, `<g class="gumroll">${gumBall(last.out, 8)}</g>`) : '';
  const G = GLOBE;
  return `<svg class="gumsvg${s ? ' play' : ''} pc-${by}" viewBox="0 0 220 196" role="img" aria-label="A gumball machine with ${mini.balls.length} gumballs">` +
    '<ellipse class="gumshadow" cx="80" cy="189" rx="64" ry="5"/>' +
    `<circle class="gumglass" cx="${G.cx}" cy="${G.cy}" r="${G.r}"/>${at(G.cx, G.cy, `<g class="gumpile">${gone}${mini.balls.map(ball).join('')}</g>`)}` +
    `<circle class="gumrim" cx="${G.cx}" cy="${G.cy}" r="${G.r}"/><path class="gumshine" d="M40 44a40 40 0 0 1 22 -24M36 60a42 42 0 0 1 1 -8"/>` +
    '<circle class="gumred" cx="78" cy="4.500" r="3.500"/><path class="gumred" d="M58 13q20 -13 40 0v4h-40z"/>' +
    '<path class="gumred" d="M42 112h72l8 66h-88z"/><path class="gumlit" d="M49 120l-5 50"/><rect class="gumdark" x="34" y="103" width="88" height="14" rx="6"/>' +
    `${tray}<path class="gumchute" d="M60 152h36v22h-36z"/><path class="gumflap" d="M64 156h28v14h-28z"/>` +
    '<path class="gumdark" d="M30 176h104q8 0 8 -9v-3h5v12q0 12 -12 12h-105q-8 0 -8 -6t8 -6z"/>' +
    '<rect class="gummetal" x="48" y="122" width="18" height="24" rx="3.500"/><rect class="gumslot" x="55.500" y="127" width="3.400" height="14" rx="1.700"/>' +
    `${at(96, 135, '<circle class="gummetal" r="11.500"/><g class="gumcrank"><rect class="gumhandle" x="-3.500" y="-14" width="7" height="28" rx="3.500"/><circle class="gumhub" r="3.600"/></g>')}` +
    `${at(57.2, 134, '<g class="gumcoin"><circle class="gumq" r="7.500"/><circle class="gumq2" r="4.600"/></g>')}` +
    `${at(176, 0, kid(s))}</svg>`;
}
export function screen(sq, f, d, mini, view, locked, a, anim, won, wk, fresh, turn, g) {
  const s = a && a.gum ? a.gum : null, o = { view, locked, turn }, c = gumCfg(mini), by = s ? s.by : turn;
  const rest = !s && (view || d) && mini.last ? mini.last : null, l = s || rest, left = gumLeft(mini);
  const tally = p => ptsTally(p, o, c.goal, mini.got[p], s && s.by === p && s.hit ? s.from : null, GUMT.tray);
  const worth = gumWorth(mini), worth0 = s && !s.refill ? gumWorth({ ...mini, balls: [...mini.balls, s.out] }) : worth;   // (what each was worth as the guess was made)
  const words = !l ? '' : l.hit ? `${NAME(l.out)}! ${ptsText(scored(l))}!` : `${NAME(l.out)}. Not ${GUM_COLORS[l.guess]}`;
  const line = s ? `<p ${lateAt('gumline ' + (l.hit ? 'ok' : 'no'), GUMT.tray)} role="status">${words}</p>` : `<p class="gumline${l ? (l.hit ? ' ok' : ' no') : ''}">${words}</p>`;
  const chip = col => {
    const n = left[col], was = s && !s.refill && s.out === col ? n + 1 : n, picked = l && !l.refill && l.guess === col;
    const num = was !== n ? `<b class="cnt" data-from="${was}" data-delay="${GUMT.out}" data-ms="200">${n}</b>` : `<b>${n}</b>`;
    const w = worth[col], w0 = worth0[col], pts = w !== w0 ? `<b class="cnt" data-from="${w0}" data-delay="${GUMT.out}" data-ms="200">${w}</b>` : `<b>${w}</b>`;
    return `<button class="gumchip gc${col}${picked ? ' pick' : ''}${n ? '' : ' none'}" data-act="move" ${mv(col)}${locked || view || !n ? ' disabled' : ''} aria-label="${NAME(col)}: ${n} left, worth ${ptsText(w)}"><svg viewBox="-12 -12 24 24" aria-hidden="true">${gumBall(col, 10)}</svg><span class="gumn">${num}</span><span class="gumw">${pts} ${w === 1 ? 'pt' : 'pts'}</span></button>`;
  };
  const chips = `<div ${s && s.refill ? lateAt('gumchips pc-' + by, GUMT.tray) : `class="gumchips pc-${by}"`}${s && s.refill ? ` style="--n:${mini.pal.length};--t:${GUMT.tray}ms"` : ` style="--n:${mini.pal.length}"`}>${mini.pal.map(chip).join('')}</div>`;
  const vars = `--coin:${GUMT.coin}ms;--crank:${GUMT.crank}ms;--turn:${GUMT.out - GUMT.crank}ms;--out:${GUMT.out}ms;--rolls:${GUMT.tray - GUMT.out}ms;--tray:${GUMT.tray}ms;--cheer:${GUMT.cheer}ms;--chew:${GUMT.chew}ms;--blow:${GUMT.blow}ms;--pop:${GUMT.pop}ms;--shrug:${GUMT.shrug}ms;--fill:${GUMT.fill}ms`;
  return `<div class="g-gum pc-${by}" style="${vars}"><div class="ctals">${tally('X')}${tally('O')}</div><div class="gumscene">${scene(mini, s, by)}</div>${line}${chips}</div>`;
}
// The miniature: the machine (its globe with the gumballs left as dots in their colors, the red body) beside each
// player's points as a bar.
export function miniature(mini, final) {
  const c = gumCfg(mini), sp = gumSpots(Math.max(c.n, mini.balls.length)), k = 0.42;
  const dots = mini.balls.map((col, i) => `<circle class="gc${col} gumbc" cx="${f1(30 + sp.at[i][0] * k)}" cy="${f1(25 + sp.at[i][1] * k)}" r="${f1(sp.r * k)}"/>`).join('');
  const art = `<svg class="tgum" viewBox="0 0 60 70" aria-hidden="true"><circle class="gumglass" cx="30" cy="25" r="22"/>${dots}<circle class="gumrim" cx="30" cy="25" r="22"/><path class="gumred" d="M22 6q8 -5 16 0v2h-16z"/><path class="gumred" d="M16 49h28l3 15h-34z"/><rect class="gumdark" x="12" y="45" width="36" height="6" rx="3"/><rect class="gumchute" x="24" y="54" width="12" height="6" rx="1.500"/><rect class="gumdark" x="8" y="63" width="44" height="5" rx="2.500"/></svg>`;
  return thumbArt(art, barRows(mini.got, c.goal), 'tgumw', `Gumball Guess: ${mini.balls.length} gumballs left; X ${mini.got.X}, O ${mini.got.O} of ${c.goal} points`);
}
export function moveText(f, who) { const s = f.gum; if (!s) return `${who} guessed`; return s.hit ? `${who} guessed ${GUM_COLORS[s.guess]}: right, ${ptsText(scored(s))}` : `${who} guessed ${GUM_COLORS[s.guess]}: it was ${GUM_COLORS[s.out]}`; }
// The quarter's clink into the slot, the crank's ratchet, the gumball rolling down the chute and its knock in the
// tray; right: a cheer, the chewing, the bubble swelling and its pop; wrong: a low shrug of a note.
export function sounds(f, add, won, mini, last) {
  const s = f.gum; if (!s) return;
  add('gumCoin', Math.max(0, GUMT.coin - 90)); add('gumCrank', GUMT.crank); add('gumRoll', GUMT.out); add('gumKnock', GUMT.tray - 40);
  if (s.hit) { const t = GUMT.tray; add('gumCheer', t + 40); add('gumChew', t + GUMT.cheer); add('gumBlow', t + GUMT.cheer + GUMT.chew); add('gumPop', t + GUMT.cheer + GUMT.chew + GUMT.blow); }
  else add('gumShrug', GUMT.tray + 60);
}
