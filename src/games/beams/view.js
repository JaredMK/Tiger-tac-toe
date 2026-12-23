// Beam Down: the screen, the miniature, the move's words and sounds, and the inputs.
//
// A patch of night sky with force fields (rings) that overlap, landing pads inside them (a light on a pad for each ring
// it is inside) and a station on every ring's edge with its two counts. Between the tallies stands the wheel, with the
// numbers it has now and a bulb on its rim for every spin still to come. A tap on a pad is the move: a saucer flies in over it
// while the wheel spins, then beams down as many aliens as the wheel says, one after another; the stations' counts turn
// over, and a ring nobody can win back closes in its owner's colour. All of it plays from the move's flash at rules.js
// beamTimes.
import { BMT, beamLeft, beamTally, beamTimes, beamWheel } from './rules.js';
import { troopNeed, troopResult, troopsDown } from '../shared/troops.js';
import { N, isYou, mv } from '../../ui/app.js';
import { tune } from '../../core/tune.js';
import { arcTally, lateAt } from '../../ui/progress.js';
import { spinTicks } from '../../ui/spin.js';
import { pipRows, thumbArt } from '../../ui/thumbs.js';

export const ownLine = true;

// The wheel's turn (degrees) for a move: from rest (its 1 at the pointer) to its number, four times round first (once
// for a wheel with a 1 alone).
export const beamSpin = l => (l.w === 1 ? { from: 0, end: 360 } : { from: -180 / l.w, end: 1800 - 360 * (l.n - 1 + l.stop) / l.w });
// Where each ring's station stands: the place on its edge furthest from the pads, the other rings' edges and the other
// stations, inside the field.
const SPOTS = new Map(), HW = 9, HH = 4.2;
export function beamStations(mini) {
  const key = JSON.stringify([mini.o, mini.c.map(c => [c.x, c.y])]);
  if (SPOTS.has(key)) return SPOTS.get(key);
  const out = [], gap = (x, y, X, Y) => Math.hypot(Math.max(0, Math.abs(X - x) - HW), Math.max(0, Math.abs(Y - y) - HH));
  mini.o.forEach(([a, b, r], g) => {
    let best = null;
    for (let k = 0; k < 90; k++) {
      const x = a + r * Math.cos(k * Math.PI / 45), y = b + r * Math.sin(k * Math.PI / 45);
      if (x < HW + 1 || x > 99 - HW || y < HH + 1 || y > 109 - HH) continue;
      const pads = Math.min(...mini.c.map(c => gap(x, y, c.x, c.y))) - 5.4, st = Math.min(99, ...out.map(q => Math.max(Math.abs(q[0] - x) - 2 * HW, Math.abs(q[1] - y) - 2 * HH)));
      const lines = Math.min(...mini.o.map(([c, d, s], h) => (h === g ? 99 : Math.abs(Math.hypot(x - c, y - d) - s))));
      const m = Math.min(pads * 2, 4) + Math.min(st * 2, 4) + Math.min(lines / 3, 3);
      if (!best || m > best.m) best = { m, x, y };
    }
    out.push([Math.round(best.x * 10) / 10, Math.round(best.y * 10) / 10]);
  });
  if (SPOTS.size > 40) SPOTS.clear();
  SPOTS.set(key, out);
  return out;
}
// An alien of p's: X's square with two crossed feelers, O's round with one big eye and one feeler (told apart without colour).
const ALIEN = {
  X: '<path class="bmfeel" d="M-3 -8.6L-1 -5M3 -8.6L1 -5"/><circle class="bmtip" cx="-3" cy="-8.6" r=".9"/><circle class="bmtip" cx="3" cy="-8.6" r=".9"/><path class="bmskin" d="M-5.6 4.8V-2.4A3 3 0 0 1 -2.6 -5.4H2.6A3 3 0 0 1 5.6 -2.4V4.8L3.7 3.4L1.9 4.8L0 3.4L-1.9 4.8L-3.7 3.4Z"/>',
  O: '<path class="bmfeel" d="M0 -8.8V-5"/><circle class="bmtip" cy="-8.8" r="1.1"/><circle class="bmskin" r="6"/>',
};
const EYES = { X: '<circle class="bmeye" cx="-2.2" cy="-3" r="1.5"/><circle class="bmeye" cx="2.2" cy="-3" r="1.5"/><circle class="bmpup" cx="-2.2" cy="-2.9" r=".65"/><circle class="bmpup" cx="2.2" cy="-2.9" r=".65"/>', O: '<circle class="bmeye" cy="-2.7" r="2.3"/><circle class="bmpup" cy="-2.6" r="1"/>' };
const numY = p => (p === 'X' ? 3.7 : 4.9);
const swap = (was, now, t) => (t == null || was === now ? now : `<g class="tu" style="--u:${t}ms">${was}</g><g class="tf" style="--f:${t}ms">${now}</g>`);
const lead = ([x, o]) => (x > o ? 'X' : o > x ? 'O' : '');
const hov = c => ({ x: Math.max(9, Math.min(91, c.x)), y: c.y - 16 });   // where the saucer hangs over a pad

function rings(mini, now, l, T, winner, note) {
  return mini.o.map(([x, y, r], g) => {
    const n = now[g], w = l ? l.was[g] : n, h = T && T.hit.find(q => q.g === g), shut = T && T.locks.includes(g), L = lead(n), won = winner && L === winner && (note !== 'locked' || n[2]);
    const disc = (p, k) => `<circle class="bmring ${p}${k ? ' lock' : ''}" cx="${x}" cy="${y}" r="${r}"/>`;
    const st = shut ? swap(swap(disc(lead(w), 0), disc(L, 0), h ? h.t : null), disc(L, 1), T.lockAt) : swap(disc(lead(w), w[2]), disc(L, n[2]), h ? h.t : null);
    return st + (won ? `<circle class="bmwon" cx="${x}" cy="${y}" r="${r}" style="--t:${T.end}ms"/>` : '');
  }).join('');
}
function stations(mini, now, l, T) {
  const at = beamStations(mini);
  return mini.o.map((_, g) => {
    const n = now[g], w = l ? l.was[g] : n, h = T && T.hit.find(q => q.g === g), t = h ? h.t : null, shut = T && T.locks.includes(g);
    const num = (p, v) => `<g class="bmn ${p}${v ? '' : ' nil'}"><path d="${p === 'X' ? `M0 -${HH}H-${HW - 3}L-${HW} 0L-${HW - 3} ${HH}H0Z` : `M0 -${HH}H${HW - 3}L${HW} 0L${HW - 3} ${HH}H0Z`}"/><text x="${p === 'X' ? -3.7 : 3.7}" y="2.3">${v}</text></g>`;
    return `<g transform="translate(${at[g][0]} ${at[g][1]})" role="img" aria-label="Ring ${g + 1}: X ${n[0]}, O ${n[1]}${n[2] ? `, locked by ${lead(n)}` : ''}">${swap(num('X', w[0]), num('X', n[0]), t)}${swap(num('O', w[1]), num('O', n[1]), t)}`
      + (n[2] ? `<g class="bmlock${shut ? ' in' : ''}"${shut ? ` style="--t:${T.lockAt}ms"` : ''}><path d="M-1.6 -7V-8.6A1.6 1.6 0 0 1 1.6 -8.6V-7"/><rect x="-2.5" y="-7.4" width="5" height="3.9" rx=".8"/></g>` : '') + '</g>';
  }).join('');
}
function pads(mini, l, T, open) {
  return mini.c.map((c, k) => {
    const w = mini.own[k], fresh = l && l.at === k, n = mini.num[k], m = c.r.length, can = w === '.' && open;
    const lights = Array.from({ length: m }, (_, i) => `<circle class="bmlt" cx="${((i - (m - 1) / 2) * 2.9).toFixed(2)}" cy="0" r="1"/>`).join('');
    const pad = `<circle class="bmpsh" cx=".6" cy=".9" r="5"/><circle class="bmpad" r="5"/>${w === '.' || fresh ? lights : ''}`;
    let who = '';
    if (w !== '.') {
      const land = i => T.beam + BMT.beam + BMT.land + BMT.drop * i;
      const num = !fresh ? `<text class="bmnum" y="${numY(w)}">${n}</text>` : Array.from({ length: n }, (_, i) => `<g${i ? ` class="tf" style="--f:${land(i)}ms"` : ''}><text class="bmnum${i < n - 1 ? ' tu' : ''}"${i < n - 1 ? ` style="--u:${land(i + 1)}ms"` : ''} y="${numY(w)}">${i + 1}</text></g>`).join('');
      who = `<g class="bmalien ${w}${fresh ? ' in' : ''}${mini.last && mini.last.at === k ? ' last' : ''}"${fresh ? ` style="--t:${land(0) - 90}ms"` : ''}>${ALIEN[w]}${EYES[w]}${num}</g>`;
      if (fresh) who = Array.from({ length: n }, (_, i) => `<g class="bmfall ${w}" style="--dy:${hov(c).y - c.y + 4}px;--t:${land(i) - BMT.land}ms"><g transform="scale(.62)">${ALIEN[w]}${EYES[w]}</g></g>`).join('') + who;
    }
    const at = `transform="translate(${c.x} ${c.y})"`, name = `Pad ${k + 1}, inside ${m} ring${m > 1 ? 's' : ''}`;
    return can ? `<g ${at} class="bmspot open" data-act="move" ${mv(k)} role="button" tabindex="0" aria-label="${name}"><circle class="bmtap" r="7"/>${pad}</g>` : `<g ${at} class="bmspot" role="img" aria-label="${name}${w === '.' ? '' : `: ${n} of ${w}`}">${pad}${who}</g>`;
  }).join('');
}
function saucer(mini, l, T) {
  if (!l) return '';
  const c = mini.c[l.at], h = hov(c), side = c.x < 50 ? -1 : 1;
  return `<path class="bmbeam ${l.by}" style="--t:${T.beam}ms;--u:${T.down}ms" d="M${h.x - 3} ${h.y + 2}L${c.x - 6.5} ${c.y + 3}H${c.x + 6.5}L${h.x + 3} ${h.y + 2}Z"/>`
    + `<g transform="translate(${h.x} ${h.y})"><g class="bmship ${l.by}" style="--sx:${side * 70}px;--u:${T.down}ms"><g class="bmbob"><path class="bmdome" d="M-4 -1.5A4 4.2 0 0 1 4 -1.5Z"/><ellipse class="bmhull" cy=".4" rx="8.6" ry="2.9"/><circle class="bmbulb" cx="-4.6" cy=".7" r=".9"/><circle class="bmbulb" cy="1.4" r=".9"/><circle class="bmbulb" cx="4.6" cy=".7" r=".9"/></g></g></g>`;
}
// The wheel: `w` numbers, each an even share, under a pointer in the mover's colour; a bulb on its rim for each spin of the
// square, lit until it is used.
function wheel(mini, l, T, turn, over, held) {   // `held`: the spin just played, its number kept under the pointer while the result is on show
  const c = tune(mini), q = l || held, k = q ? q.k : Math.min(troopsDown(mini.own), mini.total - 1), w = q ? q.w : beamWheel(c, k), p = q ? q.by : turn, used = over ? mini.total : held && !l ? k + 1 : k;
  const pt = (r, a) => `${(r * Math.sin(a * Math.PI / 180)).toFixed(2)} ${(-r * Math.cos(a * Math.PI / 180)).toFixed(2)}`, R = 38, s = q ? beamSpin(q) : null, step = 360 / w;
  const seg = Array.from({ length: w }, (_, i) => (w === 1 ? `<circle class="bmseg s0" r="${R}"/><text y="7" class="one">1</text>`
    : `<path class="bmseg s${i % 8}" d="M0 0L${pt(R, i * step)}A${R} ${R} 0 0 1 ${pt(R, (i + 1) * step)}Z"/><g transform="rotate(${((i + 0.5) * step).toFixed(2)})"><text y="${w > 6 ? -20 : w > 2 ? -17 : -13}">${i + 1}</text></g>`)).join('');
  const bulbs = Array.from({ length: mini.total }, (_, i) => { const a = 18 + 324 * i / Math.max(1, mini.total - 1); return `<circle class="bmwb${i < used ? ' off' : ''}" cx="${pt(43.5, a).split(' ')[0]}" cy="${pt(43.5, a).split(' ')[1]}" r="2.7"/>`; }).join('');
  return `<svg class="bmwheel${over ? ' over' : ''}" viewBox="-50 -53 100 103" role="img" aria-label="The wheel: ${w === 1 ? 'only a 1' : `1 to ${w}`}. ${mini.total - used} spin${mini.total - used === 1 ? '' : 's'} left"><circle class="bmwsh" cx="1.5" cy="2.5" r="47"/><circle class="bmrim" r="47"/>${bulbs}`
    + `<g class="bmturn"${l ? ` style="--from:${s.from}deg;--end:${s.end.toFixed(1)}deg;--ms:${T.stop}ms"` : ` style="--from:${s ? s.end.toFixed(1) : w === 1 ? 0 : -180 / w}deg"`}>${seg}<circle class="bmhub" r="5"/></g><path class="bmptr ${p}" d="M-6.5 -51.5H6.5L0 -33Z"/></svg>`;
}
const took = l => l.now.filter((n, i) => lead(n) === l.by && lead(l.was[i]) !== l.by).length;   // (the rings this move took the lead in)
function words(l, T, a) {
  const men = l.n === 1 ? '1 alien' : `${l.n} aliens`, held = p => l.now.filter(n => lead(n) === p).length;
  if (a.note === 'tie') return `Level: ${held('X')} ring${held('X') === 1 ? '' : 's'} each`;
  if (a.note === 'more') return `Level on rings. ${N(a.winner || a.by)} ${isYou(a.winner || a.by) ? 'have' : 'has'} more aliens!`;
  if (a.note === 'most') { const p = a.winner || a.by; return `${N(p)} ${isYou(p) ? 'hold' : 'holds'} ${held(p)} rings!`; }
  return T.locks.length ? (T.locks.length > 1 ? `${T.locks.length} rings locked!` : 'Ring locked!') : took(l) ? `${men} landed · ${took(l) > 1 ? took(l) + ' rings' : 'a ring'} taken!` : `${men} landed!`;
}
const STARS = [[6, 5, 1], [94, 12, 0.7], [50, 4, 0.7], [3, 40, 0.7], [97, 53, 1], [5, 74, 0.7], [95, 96, 0.8], [8, 104, 1], [50, 107, 0.7], [73, 3, 0.6], [24, 101, 0.6]].map(([x, y, r]) => `<circle class="bmstar" cx="${x}" cy="${y}" r="${r}"/>`).join('');
export function screen(sq, f, d, mini, view, locked, a, anim, won, wk, fresh, turn) {
  const l = a && a.bm ? a.bm : null, T = l ? beamTimes(l) : null, now = l ? l.now : beamTally(mini).map(q => [q.X, q.O, q.lock ? 1 : 0]), need = troopNeed(mini.o.length);
  const over = !l && !!troopResult(beamTally(mini), beamLeft(mini)).note, open = !locked && !view && !l && !over, winner = l && a.winner ? a.winner : null;
  const big = p => {
    const cnt = s => s.filter(n => n[2] && lead(n) === p).length, n = cnt(now), was = l ? cnt(l.was) : n;
    return `<b class="dbig" aria-label="${n} ring${n === 1 ? '' : 's'} locked of ${need} to win">${n !== was ? `<span class="tu" style="--u:${T.lockAt}ms">${was}</span><span class="tf" style="--f:${T.lockAt}ms">${n}</span>` : `<span>${n}</span>`}<small>/${need}</small></b>`;
  };
  return `<div class="g-arc g-bmd${l ? ' play' : ''}" style="--land:${BMT.land}ms;--lk:${BMT.lock}ms"><div class="bmtop">${arcTally('X', { view, turn }, big('X'))}${wheel(mini, l, T, turn, over, d && mini.last)}${arcTally('O', { view, turn }, big('O'))}</div>`
    + `<div class="bmbox"><svg class="bmmap t${turn}${open ? ' go' : ''}" viewBox="-3 -13 106 126" role="group" aria-label="The rings"><rect class="bmsksh" x="-.5" y="-9.5" width="103" height="122" rx="6"/><rect class="bmsky" x="-2" y="-12" width="103" height="122" rx="6"/>${STARS}`
    + `${rings(mini, now, l, T, winner, a && a.note)}${stations(mini, now, l, T)}${pads(mini, l, T, open)}${saucer(mini, l, T)}</svg></div>`
    + (l ? `<p ${lateAt('trline' + (T.locks.length || winner ? ' ok' : ''), T.locks.length ? T.lockAt : winner || a.note ? T.end : T.down)} role="status">${words(l, T, a)}</p>` : '<p class="trline"></p>') + '</div>';
}
// The miniature: the rings in their leader's colour (a heavy edge once locked) with the pads taken, beside each
// player's locked rings as pips.
export function miniature(mini) {
  const t = beamTally(mini), need = troopNeed(mini.o.length), locks = { X: t.filter(a => a.lock === 'X').length, O: t.filter(a => a.lock === 'O').length };
  const art = `<svg class="tbmd" viewBox="0 0 100 110" aria-hidden="true"><rect class="tbmsky" x="1.5" y="1.5" width="97" height="107" rx="9"/>${mini.o.map(([x, y, r], g) => `<circle class="tbmr ${t[g].lead || ''}${t[g].lock ? ' lock' : ''}" cx="${x}" cy="${y}" r="${r}"/>`).join('')}`
    + mini.c.map((c, k) => (mini.own[k] === '.' ? `<circle class="tbmp" cx="${c.x}" cy="${c.y}" r="2.6"/>` : mini.own[k] === 'X' ? `<rect class="tbmp X" x="${c.x - 5}" y="${c.y - 5}" width="10" height="10" rx="2"/>` : `<circle class="tbmp O" cx="${c.x}" cy="${c.y}" r="5.8"/>`)).join('') + '</svg>';
  return thumbArt(art, pipRows(locks, need), 'tdistw tbmdw', `Beam Down: X has locked ${locks.X} of ${need} rings, O ${locks.O}`);
}
export function moveText(f, who) { return f && f.bm ? `${who} beamed down ${f.bm.n}` : `${who} spun the wheel`; }
// The saucer's hum as it flies in, the wheel's ticks as its numbers pass and its stop, the beam, a plop an alien, a blip a ring
// as its count turns over, and a ring closing.
export function sounds(f, add) {
  if (!f.bm) return;
  const l = f.bm, T = beamTimes(l), s = beamSpin(l);
  add('bmHover', 0);
  if (l.w > 1) for (const t of spinTicks(s.from, s.end, 360 / Math.max(6, 2 * l.w), T.stop, 60)) add('bmTick', t);
  add('bmStop', T.stop, 1 + (l.n - 1) * 0.12);
  add('bmBeam', T.beam);
  for (let i = 0; i < l.n; i++) add('bmPlop', T.beam + BMT.beam + BMT.land + BMT.drop * i, 1 + i * 0.1);
  T.hit.forEach((h, i) => add('bmBlip', h.t, 1 + i * 0.12));
  if (T.locks.length) add('bmShield', T.lockAt);
}
