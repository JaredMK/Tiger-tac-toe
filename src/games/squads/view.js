// Squad Up: the screen, the miniature, the move's words and sounds, and the inputs.
//
// A play mat with toy block forts on it, tents (the free camps) between them and a dirt path from each tent to every
// fort its soldiers would count at. Over the mat the marching order: every squad of the square by its size, the one
// going out now in the mover's colour. A tap on a tent is the move: the squad marches in from the mover's side a
// soldier at a time and the tent gives way to its base, runners go down its paths, then each fort's counts turn over (X's soldiers
// on the left tower, O's on the right; the pennant is the leader's), and a fort nobody can win back drops its gate and
// takes its owner's colour. All of it plays from the move's flash at rules.js squadTimes.
import { SQT, squadFuture, squadSize, squadTally, squadTimes } from './rules.js';
import { troopNeed, troopResult, troopsDown } from '../shared/troops.js';
import { N, isYou, mv } from '../../ui/app.js';
import { arcTally, lateAt } from '../../ui/progress.js';
import { pipRows, thumbArt } from '../../ui/thumbs.js';

export const ownLine = true;

// Where each soldier of a squad of n stands on its base (the camp's middle 0,0).
const RANKS = { 1: [1], 2: [2], 3: [1, 2], 4: [2, 2], 5: [2, 3], 6: [3, 3] };
export function squadPlaces(n) {
  const rows = RANKS[Math.min(6, n)], out = [];
  rows.forEach((m, r) => { for (let i = 0; i < m; i++) out.push([(i - (m - 1) / 2) * (rows.length === 1 ? 4.7 : m > 2 ? 3.5 : 4), rows.length === 1 ? (n === 1 ? 4 : 3) : r ? 4.7 : 0.1]); });
  return out;
}
const TALL = { 1: 1.7, 2: 1.28 };   // (a small squad's soldiers stand bigger: the base is filled either way)
// A toy soldier, his feet at 0,0: a coat with a belt, a face and a helmet with a brim.
const MAN = '<path class="sqbody" d="M-1.55 0V-1.5A1.2 1.2 0 0 1 -.4 -2.6H.4A1.2 1.2 0 0 1 1.55 -1.5V0Z"/><path class="sqbelt" d="M-1.5 -.95H1.5"/><circle class="sqface" cy="-3.1" r="1.05"/><path class="sqhelm" d="M-1.75 -3.2A1.75 1.75 0 0 1 1.75 -3.2Z"/>';
const BASE = { X: '<rect class="sqbase" x="-5.9" y="-5.7" width="11.8" height="11.6" rx="1.4"/>', O: '<circle class="sqbase" r="6.4"/>' };   // (X's base is square, O's round: told apart without their colours)
const TENT = '<path class="sqsh" d="M-5.2 4.8H5.6L.6 -3.6Z"/><path class="sqtent" d="M-5.4 3.8L0 -4.6L5.4 3.8Z"/><path class="sqdoor" d="M-1.7 3.8L0 -1.4L1.7 3.8Z"/>';
const WALL = 'M-11.4 7V-6.6H-9.2V-4.8H-7.8V-6.6H-5.4V-4.8H-3.2V-1H-1.2V-2.6H1.2V-1H3.2V-4.8H5.4V-6.6H7.8V-4.8H9.2V-6.6H11.4V7Z';
const FLAG = p => `<path class="sqflag ${p}" d="M0 -11.6L6.2 -9.6L0 -7.6Z"/>`;
const LOCK = '<path class="sqgate" d="M-2.5 7V3A2.5 2.5 0 0 1 2.5 3V7Z"/><path class="sqshk" d="M-1.3 3.400V2.200A1.3 1.3 0 0 1 1.3 2.200V3.4"/><rect class="sqpad" x="-2" y="3.2" width="4" height="3.2" rx=".6"/>';
const swap = (was, now, t) => (t == null || was === now ? now : `<g class="tu" style="--u:${t}ms">${was}</g><g class="tf" style="--f:${t}ms">${now}</g>`);
const lead = ([x, o]) => (x > o ? 'X' : o > x ? 'O' : '');

function forts(mini, l, T, winner, note) {
  const now = l ? l.now : squadTally(mini).map(a => [a.X, a.O, a.lock ? 1 : 0]);
  return mini.f.map(([x, y], g) => {
    const n = now[g], w = l ? l.was[g] : n, h = T && T.hit.find(q => q.g === g), t = h ? h.t : null, shut = T && T.locks.includes(g), L = lead(n);
    const body = c => `<path class="sqwall ${c}" d="${WALL}"/>`, num = (p, v) => `<g class="sqn ${p}${v ? '' : ' nil'}"><rect x="${p === 'X' ? -11 : 3.6}" y="-3.5" width="7.4" height="7.4" rx="1"/><text x="${p === 'X' ? -7.3 : 7.3}" y="2.5">${v}</text></g>`;
    const won = winner && L === winner && (note !== 'locked' || n[2]);
    return `<g transform="translate(${x} ${y})" role="img" aria-label="Fort ${g + 1}: X ${n[0]}, O ${n[1]}${n[2] ? `, locked by ${L}` : ''}"><g class="sqfort${won ? ' sqwon' : ''}"${won ? ` style="--t:${T.end}ms"` : ''}>`
      + `<path class="sqsh" transform="translate(.8 1.2)" d="${WALL}"/>${swap(body(''), body(n[2] ? L : ''), shut ? T.lockAt : null)}<path class="sqpole" d="M0 -2.600V-11.6"/>${swap(lead(w) ? FLAG(lead(w)) : '', L ? FLAG(L) : '', t)}`
      + `${swap(num('X', w[0]), num('X', n[0]), t)}${swap(num('O', w[1]), num('O', n[1]), t)}`
      + (n[2] ? `<g class="sqlock${shut ? ' in' : ''}"${shut ? ` style="--t:${T.lockAt}ms"` : ''}>${LOCK}</g>` : '<path class="sqarch" d="M-2.5 7V3A2.5 2.5 0 0 1 2.5 3V7Z"/>') + '</g></g>';
  }).join('');
}
function camps(mini, l, T, open) {
  const last = mini.last;
  return mini.c.map((c, k) => {
    const w = mini.own[k], fresh = l && l.at === k, can = w === '.' && open;
    const men = w === '.' ? '' : squadPlaces(mini.num[k]).map(([x, y], i) => {
      const go = fresh ? ` class="sqin" style="--fx:${((w === 'X' ? -8 : 108) - c.x).toFixed(1)}px;--t:${SQT.step * i}ms"` : '';
      return `<g transform="translate(${x.toFixed(2)} ${y}) scale(${TALL[mini.num[k]] || 1})"><g${go}>${fresh ? `<g class="sqhop" style="--t:${SQT.step * i}ms">${MAN}</g>` : MAN}</g></g>`;
    }).join('');
    const base = w === '.' ? '' : `<g class="${fresh ? 'sqpop' : ''}"${fresh ? ` style="--t:${SQT.walk - 120}ms"` : ''}>${last && last.at === k ? BASE[w].replace('sqbase', 'sqbase sqlast') : BASE[w]}</g>`;
    const tent = w === '.' ? TENT : fresh ? `<g class="tu" style="--u:${SQT.walk - 120}ms">${TENT}</g>` : '';
    const at = `transform="translate(${c.x} ${c.y})"`, name = `Camp ${k + 1}, ${c.r.length} fort${c.r.length > 1 ? 's' : ''}`;
    return can ? `<g ${at} class="sqcamp open" data-act="move" ${mv(k)} role="button" tabindex="0" aria-label="${name}"><circle class="sqtap" r="7"/>${tent}</g>`
      : `<g ${at} class="sqcamp ${w === '.' ? '' : w}" role="img" aria-label="${name}${w === '.' ? '' : `: ${mini.num[k]} of ${w}`}">${tent}${base}${men}</g>`;
  }).join('');
}
const paths = (mini, l, T) => mini.c.map((c, k) => c.r.map(g => {
  const [x, y] = mini.f[g], w = mini.own[k], fresh = l && l.at === k, d = `M${c.x} ${c.y}L${x} ${y + 3}`;
  return `<path class="sqroad" d="${d}"/><path class="sqdash${w === '.' ? '' : ' ' + w}${fresh ? ' in' : ''}"${fresh ? ` style="--t:${T.in}ms"` : ''} d="${d}"/>`;
}).join('')).join('');
// The runners down the squad's paths, one a fort, each there as its count turns over.
const runners = (mini, l, T) => (l ? T.hit.map(h => { const c = mini.c[l.at], f = mini.f[h.g]; return `<g transform="translate(${c.x} ${c.y})"><circle class="sqrunner ${l.by}" r="1.9" style="--rx:${(f[0] - c.x).toFixed(1)}px;--ry:${(f[1] + 3 - c.y).toFixed(1)}px;--t:${h.t - SQT.run}ms"/></g>`; }).join('') : '');
// The marching order: every squad of the square; those gone out are faded, the one going out now is the mover's.
function order(mini, l, turn, over) {
  const k = l ? l.k : troopsDown(mini.own), p = l ? l.by : turn;
  return `<ol class="sqorder" aria-label="${over ? 'Every squad is out' : `This squad: ${squadSize(k)}`}">${Array.from({ length: mini.total }, (_, i) => `<li class="${i < k || over ? 'gone' : i === k ? 'at ' + p : ''}${i && squadSize(i) !== squadSize(i - 1) ? ' new' : ''}">${i === k && !over ? `<svg viewBox="-2.4 -5 4.8 5.6" aria-hidden="true">${MAN}</svg>` : ''}<b>${squadSize(i)}</b></li>`).join('')}</ol>`;
}
const took = l => l.now.filter((n, i) => lead(n) === l.by && lead(l.was[i]) !== l.by).length;   // (the forts this move took the lead in)
function words(l, T, a) {
  const men = l.n === 1 ? '1 soldier' : `${l.n} soldiers`, held = p => l.now.filter(n => lead(n) === p).length;
  if (a.note === 'tie') return `Level: ${held('X')} fort${held('X') === 1 ? '' : 's'} each`;
  if (a.note === 'more') return `Level on forts. ${N(a.winner || a.by)} ${isYou(a.winner || a.by) ? 'have' : 'has'} more soldiers!`;
  if (a.note === 'most') { const p = a.winner || a.by; return `${N(p)} ${isYou(p) ? 'hold' : 'holds'} ${held(p)} forts!`; }
  return T.locks.length ? (T.locks.length > 1 ? `${T.locks.length} forts locked!` : 'Fort locked!') : took(l) ? `${men} in · ${took(l) > 1 ? took(l) + ' forts' : 'a fort'} taken!` : `${men} in!`;
}
export function screen(sq, f, d, mini, view, locked, a, anim, won, wk, fresh, turn) {
  const l = a && a.sq ? a.sq : null, T = l ? squadTimes(l) : null, now = l ? l.now : squadTally(mini).map(q => [q.X, q.O, q.lock ? 1 : 0]), need = troopNeed(mini.f.length);
  const over = !l && !!troopResult(squadTally(mini), squadFuture(mini).length).note, open = !locked && !view && !l && !over, winner = l && a.winner ? a.winner : null;
  const big = p => {
    const cnt = s => s.filter(n => n[2] && lead(n) === p).length, n = cnt(now), was = l ? cnt(l.was) : n;
    return `<b class="dbig" aria-label="${n} fort${n === 1 ? '' : 's'} locked of ${need} to win">${n !== was ? `<span class="tu" style="--u:${T.lockAt}ms">${was}</span><span class="tf" style="--f:${T.lockAt}ms">${n}</span>` : `<span>${n}</span>`}<small>/${need}</small></b>`;
  };
  return `<div class="g-arc g-sqd${l ? ' play' : ''}" style="--walk:${SQT.walk}ms;--run:${SQT.run}ms;--lk:${SQT.lock}ms"><div class="ctals">${arcTally('X', { view, turn }, big('X'))}${arcTally('O', { view, turn }, big('O'))}</div>${order(mini, l, d ? d.next : turn, over)}`
    + `<div class="sqbox"><svg class="sqmap t${turn}${open ? ' go' : ''}" viewBox="-3 -5 106 121" role="group" aria-label="The battlefield"><rect class="sqmatsh" x="-.5" y="-.8" width="103" height="116" rx="5"/><rect class="sqmat" x="-2" y="-3" width="103" height="116" rx="5"/><path class="sqtuft" d="M5 60l1.5 -3l1.5 3M91 71l1.5 -3l1.5 3M47 105l1.5 -3l1.5 3M4 8l1.5 -3l1.5 3M92 108l1.5 -3l1.5 3"/>`
    + `${paths(mini, l, T)}${runners(mini, l, T)}${forts(mini, l, T, winner, a && a.note)}${camps(mini, l, T, open)}</svg></div>`
    + (l ? `<p ${lateAt('trline' + (T.locks.length || winner ? ' ok' : ''), T.locks.length ? T.lockAt : winner || a.note ? T.end : T.in)} role="status">${words(l, T, a)}</p>` : '<p class="trline"></p>') + '</div>';
}
// The miniature: the forts in their leader's colour (a heavy edge once locked) and the camps taken, beside each
// player's locked forts as pips.
export function miniature(mini) {
  const t = squadTally(mini), need = troopNeed(mini.f.length), locks = { X: t.filter(a => a.lock === 'X').length, O: t.filter(a => a.lock === 'O').length };
  const art = `<svg class="tsqd" viewBox="-3 -1 106 114" aria-hidden="true">${mini.c.map(c => c.r.map(g => `<path class="tsqr" d="M${c.x} ${c.y}L${mini.f[g][0]} ${mini.f[g][1]}"/>`).join('')).join('')}`
    + mini.f.map(([x, y], g) => `<path class="tsqf ${t[g].lead || ''}${t[g].lock ? ' lock' : ''}" transform="translate(${x} ${y}) scale(1.1)" d="M-10 9V-9H-5V-4H-2.500V-9H2.500V-4H5V-9H10V9Z"/>`).join('')
    + mini.c.map((c, k) => (mini.own[k] === '.' ? `<circle class="tsqc" cx="${c.x}" cy="${c.y}" r="3"/>` : mini.own[k] === 'X' ? `<rect class="tsqc X" x="${c.x - 5}" y="${c.y - 5}" width="10" height="10"/>` : `<circle class="tsqc O" cx="${c.x}" cy="${c.y}" r="5.6"/>`)).join('') + '</svg>';
  return thumbArt(art, pipRows(locks, need), 'tdistw tsqdw', `Squad Up: X has locked ${locks.X} of ${need} forts, O ${locks.O}`);
}
export function moveText(f, who) { return f && f.sq ? `${who} sent ${f.sq.n} soldier${f.sq.n === 1 ? '' : 's'}` : `${who} sent a squad`; }
// A footfall a soldier as he arrives, a tick a fort as its count turns over, the gate of a fort locked.
export function sounds(f, add) {
  if (!f.sq) return;
  const T = squadTimes(f.sq);
  add('sqHorn', 0);
  for (let i = 0; i < f.sq.n; i++) add('sqStep', SQT.walk + SQT.step * i, i % 2 ? 1.12 : 1);
  T.hit.forEach((h, i) => add('sqCount', h.t, 1 + i * 0.12));
  if (T.locks.length) add('sqGate', T.lockAt + 90);
}
