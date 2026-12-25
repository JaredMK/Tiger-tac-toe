// Beam Down: the screen, the miniature, the move's words and sounds, and the inputs.
//
// Five planets in a night sky, each overlapping its neighbors (the overlap is paler, its pad says x2), with a row of dots
// for each player in a planet's middle: a full row wins it, and it turns its winner's color with their mark on it. Between the tallies
// stands the wheel. A tap on a pad is the move: a saucer flies in over it while the wheel spins, then beams down as many
// aliens as the wheel says, and the dots fill in on every planet they count for. All of it plays from the move's flash at
// rules.js beamTimes.
import { BMF, BMT, beamBlanks, beamGoal, beamMoves, beamNeed, beamResult, beamTimes, beamWheel, beamWon } from './rules.js';
import { N, isYou, mv } from '../../ui/app.js';
import { arcTally, lateAt } from '../../ui/progress.js';
import { spinTicks } from '../../ui/spin.js';
import { markSvgG, pipRows, thumbArt } from '../../ui/thumbs.js';

export const ownLine = true;

// The wheel's numbers: its zeros, then 1 up; and its turn (degrees) for a move: from rest to its number, four times round first.
const faces = (z, w) => [...Array(z).fill(0), ...Array.from({ length: w }, (_, i) => i + 1)];
const REST = 0;
export const beamSpin = l => { const f = faces(l.z, l.w), k = f.indexOf(l.n), step = 360 / f.length; return { from: REST, end: 1800 - step * (k + l.stop), n: f.length }; };
// An alien of p's: X's square with two crossed feelers, O's round with one big eye and one feeler (told apart without color).
const ALIEN = {
  X: '<path class="bmfeel" d="M-3 -8.6L-1 -5M3 -8.6L1 -5"/><circle class="bmtip" cx="-3" cy="-8.6" r=".9"/><circle class="bmtip" cx="3" cy="-8.6" r=".9"/><path class="bmskin" d="M-5.6 4.8V-2.4A3 3 0 0 1 -2.6 -5.4H2.6A3 3 0 0 1 5.6 -2.4V4.8L3.7 3.4L1.9 4.8L0 3.4L-1.9 4.8L-3.7 3.4Z"/>',
  O: '<path class="bmfeel" d="M0 -8.8V-5"/><circle class="bmtip" cy="-8.8" r="1.1"/><circle class="bmskin" r="6"/>',
};
const EYES = { X: '<circle class="bmeye" cx="-2.2" cy="-3" r="1.5"/><circle class="bmeye" cx="2.2" cy="-3" r="1.5"/><circle class="bmpup" cx="-2.2" cy="-2.9" r=".65"/><circle class="bmpup" cx="2.2" cy="-2.9" r=".65"/>', O: '<circle class="bmeye" cy="-2.7" r="2.3"/><circle class="bmpup" cy="-2.6" r="1"/>' };
const numY = p => (p === 'X' ? 3.7 : 4.9);
const swap = (was, now, t) => (t == null || was === now ? now : `<g class="tu" style="--u:${t}ms">${was}</g><g class="tf" style="--f:${t}ms">${now}</g>`);
const hov = c => ({ x: Math.max(9, Math.min(91, c.x)), y: Math.max(3, c.y - 16) });   // where the saucer hangs over a pad

// The planets under everything else: each a disc, its winner's color once won.
function planets(mini, l, T) {
  const R = BMF.R, won = l ? l.now.won : mini.won, was = l ? l.was.won : won;
  const disc = ([x, y], v) => `<circle class="bmpl${v === '.' ? '' : ' ' + v}" cx="${x}" cy="${y}" r="${R}"/>`;
  const at = g => (T && T.wins.includes(g) ? T.winAt : null);
  // (the part two planets share: paler while either is still open)
  const pairs = mini.c.filter((c, i) => c.r.length > 1 && mini.c.findIndex(q => q.r.join() === c.r.join()) === i);
  const lens = pairs.map(c => {
    const [a, b] = c.r.map(g => mini.o[g]), dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy), mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, h = Math.sqrt(R * R - d * d / 4), p = s => `${(mx - s * dy / d * h).toFixed(2)} ${(my + s * dx / d * h).toFixed(2)}`;
    const one = w => { const [u, v] = c.r.map(g => w[g]); return `<path class="bmlens${u !== '.' && u === v ? ' ' + u : u !== '.' && v !== '.' ? ' off' : ''}" d="M${p(1)}A${R} ${R} 0 0 0 ${p(-1)}A${R} ${R} 0 0 0 ${p(1)}Z"/>`; };
    return swap(one(was), one(won), T && T.wins.some(g => c.r.includes(g)) ? T.winAt : null);
  }).join('');
  const edge = mini.o.map(([x, y]) => `<circle class="bmedge" cx="${x}" cy="${y}" r="${R}"/>`).join('');
  const lit = T ? T.hit.map(h => `<circle class="bmlit ${l.by}" cx="${mini.o[h.g][0]}" cy="${mini.o[h.g][1]}" r="${R}" style="--t:${T.dots}ms;--ms:${T.end - T.dots + BMT.hold}ms"/>`).join('') : '';
  return mini.o.map((q, g) => swap(disc(q, was[g]), disc(q, won[g]), at(g))).join('') + lens + edge + lit;
}
// A planet's middle: a row of dots a player, one an alien, up to the number that wins it; once won, its winner's mark.
function middles(mini, l, T) {
  const need = beamNeed(mini), cnt = l ? l.now.cnt : mini.cnt, won = l ? l.now.won : mini.won, pitch = Math.min(4.4, 18 / need), r = pitch * 0.4, w = pitch * need + 1.6;
  return mini.o.map(([x, y], g) => {
    const row = (p, dy) => Array.from({ length: need }, (_, i) => {
      const on = i < cnt[p][g], from = l ? l.was.cnt[p][g] : cnt[p][g], late = on && i >= from, cx = ((i - (need - 1) / 2) * pitch).toFixed(2);
      return `<circle class="bmdot ${p}" cx="${cx}" cy="${dy}" r="${r.toFixed(2)}"/>${on ? `<circle class="bmdot ${p} on${late ? ' late' : ''}"${late ? ` style="--t:${T.dots + BMT.dot * (i - from)}ms"` : ''} cx="${cx}" cy="${dy}" r="${r.toFixed(2)}"/>` : ''}`;
    }).join('');
    const plate = `<g><rect class="bmplate" x="${(-w / 2).toFixed(2)}" y="-5.2" width="${w.toFixed(2)}" height="10.4" rx="3"/>${row('X', -2.3)}${row('O', 2.3)}</g>`;
    const flag = v => `<g class="bmflag ${v}${T && T.wins.includes(g) ? ' in' : ''}"${T && T.wins.includes(g) ? ` style="--t:${T.winAt}ms"` : ''}><circle class="bmbadge" r="8.4"/>${markSvgG(v, v === 'O' ? 5 : 4.4)}</g>`;
    return `<g transform="translate(${x} ${y})" role="img" aria-label="Planet ${g + 1}: ${won[g] !== '.' ? `won by ${won[g]}` : `X ${cnt.X[g]} of ${need}, O ${cnt.O[g]} of ${need}`}">${won[g] === '.' ? plate : T && T.wins.includes(g) ? `<g class="tu" style="--u:${T.winAt}ms">${plate}</g>${flag(won[g])}` : flag(won[g])}</g>`;
  }).join('');
}
function pads(mini, l, T, open) {
  const can = new Set(beamMoves(mini));
  return mini.c.map((c, k) => {
    const w = mini.own[k], fresh = l && l.at === k && l.n > 0, n = mini.num[k], two = c.r.length > 1, shut = w === '.' && !can.has(k) && !(l && l.at === k);
    const pad = `<circle class="bmpsh" cx=".6" cy=".9" r="5.2"/><circle class="bmpad" r="5.2"/>${w === '.' || fresh ? (two ? '<text class="bmx2" y="2.1">×2</text>' : '<circle class="bmspotc" r="2.2"/>') : ''}`;
    let who = '';
    if (w !== '.') {
      const land = i => T.beam + BMT.beam + BMT.land + BMT.drop * i;
      const num = !fresh ? `<text class="bmnum" y="${numY(w)}">${n}</text>` : Array.from({ length: n }, (_, i) => `<g${i ? ` class="tf" style="--f:${land(i)}ms"` : ''}><text class="bmnum${i < n - 1 ? ' tu' : ''}"${i < n - 1 ? ` style="--u:${land(i + 1)}ms"` : ''} y="${numY(w)}">${i + 1}</text></g>`).join('');
      who = `<g class="bmalien ${w}${fresh ? ' in' : ''}${mini.last && mini.last.at === k ? ' last' : ''}"${fresh ? ` style="--t:${land(0) - 90}ms"` : ''}>${ALIEN[w]}${EYES[w]}${num}</g>`;
      if (fresh) who = Array.from({ length: n }, (_, i) => `<g class="bmfall ${w}" style="--dy:${hov(c).y - c.y + 4}px;--t:${land(i) - BMT.land}ms"><g transform="scale(.62)">${ALIEN[w]}${EYES[w]}</g></g>`).join('') + who;
    }
    const at = `transform="translate(${c.x} ${c.y})"`, name = `Pad ${k + 1}, on ${two ? 'two planets' : 'one planet'}`;
    return can.has(k) && open ? `<g ${at} class="bmspot open" data-act="move" ${mv(k)} role="button" tabindex="0" aria-label="${name}"><circle class="bmtap" r="8"/>${pad}</g>` : `<g ${at} class="bmspot${shut ? ' shut' : ''}" role="img" aria-label="${name}${w === '.' ? '' : `: ${n} of ${w}`}">${pad}${who}</g>`;
  }).join('');
}
function saucer(mini, l, T) {
  if (!l) return '';
  const c = mini.c[l.at], h = hov(c), side = c.x < 50 ? -1 : 1;
  return (l.n ? `<path class="bmbeam ${l.by}" style="--t:${T.beam}ms;--u:${T.down}ms" d="M${h.x - 3} ${h.y + 2}L${c.x - 6.5} ${c.y + 3}H${c.x + 6.5}L${h.x + 3} ${h.y + 2}Z"/>` : '')
    + `<g transform="translate(${h.x} ${h.y})"><g class="bmship ${l.by}" style="--sx:${side * 70}px;--u:${T.down}ms"><g class="bmbob"><path class="bmdome" d="M-4 -1.5A4 4.2 0 0 1 4 -1.5Z"/><ellipse class="bmhull" cy=".4" rx="8.6" ry="2.9"/><circle class="bmbulb" cx="-4.6" cy=".7" r=".9"/><circle class="bmbulb" cy="1.4" r=".9"/><circle class="bmbulb" cx="4.6" cy=".7" r=".9"/></g></g></g>`;
}
// The wheel: an even share a number, under a pointer in the mover's color. It rests where the last spin left it.
function wheel(mini, l, T, turn, over) {
  const q = l || mini.last, f = q ? faces(q.z, q.w) : faces(beamBlanks(mini), beamWheel(mini)), p = l ? l.by : turn, R = 44, step = 360 / f.length, s = q ? beamSpin(q) : null;
  const pt = (r, a) => `${(r * Math.sin(a * Math.PI / 180)).toFixed(2)} ${(-r * Math.cos(a * Math.PI / 180)).toFixed(2)}`;
  const seg = f.length === 1 ? `<circle class="bmseg s1" r="${R}"/><text y="-17">1</text>` : f.map((v, i) => `<path class="bmseg ${v ? 's' + v : 'z'}" d="M0 0L${pt(R, i * step)}A${R} ${R} 0 0 1 ${pt(R, (i + 1) * step)}Z"/><g transform="rotate(${((i + 0.5) * step).toFixed(2)})"><text y="-20">${v}</text></g>`).join('');
  return `<svg class="bmwheel${over ? ' over' : ''}" viewBox="-50 -53 100 103" role="img" aria-label="The wheel: ${f[0]} to ${f[f.length - 1]}"><circle class="bmwsh" cx="1.5" cy="2.5" r="47"/><circle class="bmrim" r="47"/>`
    + `<g class="bmturn"${l ? ` style="--from:${s.from}deg;--end:${s.end.toFixed(1)}deg;--ms:${T.stop}ms"` : ` style="--from:${(s ? s.end : REST).toFixed(1)}deg"`}>${seg}<circle class="bmhub" r="5"/></g><path class="bmptr ${p}" d="M-6.5 -51.5H6.5L0 -36Z"/></svg>`;
}
function words(l, T, a, mini) {
  const x = beamWon(mini, 'X'), o = beamWon(mini, 'O');
  if (a.note === 'tie') return `No pads left. Tied ${x}–${o}`;
  if (a.note === 'most') { const p = a.winner || a.by; return `No pads left. ${N(p)} ${isYou(p) ? 'win' : 'wins'} ${Math.max(x, o)}–${Math.min(x, o)}`; }
  if (T.wins.length) return T.wins.length > 1 ? 'Two planets won!' : 'Planet won!';
  if (!l.n) return 'Nobody landed';
  return `${l.n} landed${mini.c[l.at].r.filter(g => l.was.won[g] === '.').length > 1 ? ' on both planets' : ''}!`;
}
const STARS = [[6, 5, 1], [94, 12, 0.7], [50, 4, 0.7], [3, 40, 0.7], [97, 53, 1], [5, 74, 0.7], [95, 96, 0.8], [8, 104, 1], [50, 107, 0.7], [73, 3, 0.6], [24, 101, 0.6]].map(([x, y, r]) => `<circle class="bmstar" cx="${x}" cy="${y}" r="${r}"/>`).join('');
export function screen(sq, f, d, mini, view, locked, a, anim, won, wk, fresh, turn) {
  const l = a && a.bm ? a.bm : null, T = l ? beamTimes(l) : null, goal = beamGoal(mini), over = !l && !!beamResult(mini).note, open = !locked && !view && !l && !over;
  // By each name, the planets won of the number that wins: a little planet each, filled in as it is won.
  const got = p => {
    const n = beamWon(mini, p), was = l ? l.was.won.split(p).length - 1 : n;
    return `<span class="bmgot" role="img" aria-label="${n} of ${goal} planets won">${Array.from({ length: goal }, (_, i) => `<i class="${i < n ? 'on' + (i >= was ? ' late' : '') : ''}"${i < n && i >= was ? ` style="--t:${T.winAt}ms"` : ''}></i>`).join('')}</span>`;
  };
  return `<div class="g-arc g-bmd${l ? ' play' : ''}" style="--land:${BMT.land}ms;--lk:${BMT.win}ms"><div class="bmtop">${arcTally('X', { view, turn }, got('X'))}${wheel(mini, l, T, turn, over)}${arcTally('O', { view, turn }, got('O'))}</div>`
    + `<div class="bmbox"><svg class="bmmap t${turn}${open ? ' go' : ''}" viewBox="-4 -4 109 109" role="group" aria-label="The planets"><rect class="bmsksh" x="-1.5" y="-.5" width="106" height="105" rx="6"/><rect class="bmsky" x="-3" y="-3" width="106" height="105" rx="6"/>${STARS}`
    + `${planets(mini, l, T)}${pads(mini, l, T, open)}${middles(mini, l, T)}${saucer(mini, l, T)}</svg></div>`
    + (l ? `<p ${lateAt('trline' + (T.wins.length || (a.note && a.note !== 'tie') ? ' ok' : ''), T.wins.length ? T.winAt : a.note ? T.end : T.down)} role="status">${words(l, T, a, mini)}</p>` : '<p class="trline"></p>') + '</div>';
}
// The miniature: the five planets, a won one in its winner's color with their mark, an open one with each player's aliens on it as a bar.
export function miniature(mini) {
  const need = beamNeed(mini), goal = beamGoal(mini), R = BMF.R;
  const bar = (p, n, y) => `<rect class="tbmb" x="-13" y="${y}" width="26" height="7.5" rx="2"/>${n ? `<rect class="tbmb ${p}" x="-13" y="${y}" width="${(26 * n / need).toFixed(1)}" height="7.5" rx="2"/>` : ''}`;
  const art = `<svg class="tbmd" viewBox="-2 -2 104 104" aria-hidden="true"><rect class="tbmsky" x="-1" y="-1" width="102" height="102" rx="9"/>${mini.o.map(([x, y], g) => `<circle class="tbmr ${mini.won[g] === '.' ? '' : mini.won[g]}" cx="${x}" cy="${y}" r="${R - 0.5}"/>`).join('')}`
    + mini.o.map(([x, y], g) => `<g transform="translate(${x} ${y})">${mini.won[g] === '.' ? bar('X', mini.cnt.X[g], -9) + bar('O', mini.cnt.O[g], 1.5) : `<g class="tbmw ${mini.won[g]}">${markSvgG(mini.won[g], mini.won[g] === 'O' ? 11 : 9)}</g>`}</g>`).join('') + '</svg>';
  return thumbArt(art, pipRows({ X: beamWon(mini, 'X'), O: beamWon(mini, 'O') }, goal), 'tdistw tbmdw', `Beam Down: X has won ${beamWon(mini, 'X')} of ${goal} planets, O ${beamWon(mini, 'O')}`);
}
export function moveText(f, who) { return f && f.bm ? `${who} beamed down ${f.bm.n || 'nobody'}` : `${who} spun the wheel`; }
// The saucer's hum as it flies in, the wheel's ticks and its stop, the beam, a plop an alien, a blip a dot, and a planet won.
export function sounds(f, add) {
  if (!f.bm) return;
  const l = f.bm, T = beamTimes(l), s = beamSpin(l);
  add('bmHover', 0);
  for (const t of spinTicks(s.from, s.end, 360 / Math.max(6, 2 * s.n), T.stop, 60)) add('bmTick', t);
  if (!l.n) { add('thud', T.stop); return; }
  add('bmStop', T.stop, 1 + (l.n - 1) * 0.12);
  add('bmBeam', T.beam);
  for (let i = 0; i < l.n; i++) add('bmPlop', T.beam + BMT.beam + BMT.land + BMT.drop * i, 1 + i * 0.1);
  for (let i = 0; i < T.most; i++) add('bmBlip', T.dots + BMT.dot * i, 1 + i * 0.12);
  if (T.wins.length) add('bmShield', T.winAt);
}
