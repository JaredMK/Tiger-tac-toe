// Coin Flip Race: the screen, the miniature, the move's words and sounds.
// Two trays of coins on one table: this phone's player's at the bottom (against the computer the person's; two on one
// phone, or a watcher: X's), the other player's at the top. A coin is two-sided: right side up it shows its owner's
// colour and drawn mark, wrong side up a plain silver back. A flip (rules.js CRT) tosses every wrong coin of the
// mover's together, each a beat after the one before: it rises spinning end over end and lands on the side the move
// drew (the flash's `tossed` and `res`), a ring bursting off each one that lands right, a clink as each comes down; a
// single last coin goes higher and slower. Each tally counts "7/10" on as the coins land. Everything is timed from the
// move's event (the coins' --k, the row's --w; the stylesheet's [coinrace] block mirrors CRT).
// The miniature: both rows of small coins, the right-side ones filled, over each player's count as a bar.
import { CRT, raceMs, raceRight, raceWrong } from './rules.js';
import { N, NT, mv } from '../../ui/app.js';
import { mySide } from '../../ui/haptics.js';
import { arcTally, gaugeBar, lateAt } from '../../ui/progress.js';
import { markSvgG, thumbArt } from '../../ui/thumbs.js';
import { barRows } from '../../ui/tok.js';

export const ownLine = true;
const other = p => (p === 'X' ? 'O' : 'X');
// When the j-th of k tossed coins is down, ms from the move (a single coin: the long toss).
export const raceLand = (j, k) => (k === 1 ? Math.round(CRT.land * CRT.solo) : CRT.land + j * CRT.gap);
const RIM = '<circle class="crrim" r="9.2"/>';
const up = p => `<span class="crf up ${p}"><svg viewBox="-12 -12 24 24" aria-hidden="true">${RIM}${markSvgG(p, 5.2)}</svg></span>`;
const back = cls => `<span class="crf bk${cls ? ' ' + cls : ''}"><svg viewBox="-12 -12 24 24" aria-hidden="true">${RIM}<circle class="crdot" r="2.6"/></svg></span>`;
export function screen(sq, f, d, mini, view, locked, a, anim, won, wk, fresh, turn, g) {
  const n = mini.n, s = a && a.cr ? a.cr : null, o = { view, locked, turn }, me = mySide() || 'X', them = other(me);
  const k = s ? s.tossed.length : 0, end = s ? raceMs(s) : 0, solo = k === 1, by = s ? s.by : turn;
  const rest = !s && (view || d) && mini.last ? mini.last : null, l = s || rest;
  const all = p => !!(fresh && sq.owner === p && raceRight(mini, p) === n);   // the flip that took the square: that player's row hops in a wave once the last coin is down
  const cols = n <= 6 ? n : Math.ceil(n / 2);
  const coin = (p, v, i) => {
    const j = s && s.by === p ? s.tossed.indexOf(i) : -1, label = `${NT(p)}'s coin ${i + 1}: ${v ? 'right side up' : 'wrong side up'}`;
    if (j < 0) return `<span class="crc ${p} ${v ? 'ok' : 'no'}${!v && !s && !view && !d && raceWrong(mini, p) === 1 ? ' lone' : ''}" style="--i:${i}" role="img" aria-label="${label}"><span class="crj">${v ? up(p) : back()}</span></span>`;
    const hit = !!s.res[j];                                          // tossed: it showed its back; it lands on its mark (three and a half turns) or its back again (four)
    return `<span class="crc ${p} toss ${hit ? 'ok hit' : 'no'}${solo ? ' solo' : ''}" style="--i:${i};--k:${j};--r0:${hit ? -1260 : -1440}deg" role="img" aria-label="${label}"><i class="crsh"></i><span class="crj"><span class="cri">${hit ? up(p) + back('rv') : back() + up(p).replace('crf up', 'crf up rv')}</span></span></span>`;
  };
  const tally = p => {
    const now = raceRight(mini, p), moved = s && s.by === p && s.from !== now, t0 = raceLand(0, k), t1 = raceLand(Math.max(0, k - 1), k);
    const num = moved ? `<b class="cnt" data-from="${s.from}" data-delay="${t0}" data-ms="${Math.max(200, t1 - t0 + 120)}">${now}</b>` : `<b>${now}</b>`;
    return `<div class="ctals col">${arcTally(p, o, `<span class="wtal">${gaugeBar({ goal: n, now, was: moved ? s.from : now, at: t0, ms: Math.max(200, t1 - t0 + 120) })}<span class="npts" aria-label="${now} of ${n} right side up">${num}<small>/${n}</small></span></span>`)}</div>`;
  };
  const row = p => `<div class="crrow ${p}${s && s.by === p ? ' play' : ''}${all(p) ? ' all' : ''}" style="--n:${cols};--rows:${Math.ceil(n / cols)};--w:${end}ms">${mini.up[p].map((v, i) => coin(p, v, i)).join('')}</div>`;
  const W = p => `<b class="${p}">${N(p)}</b>`, got = l ? l.to - l.from : 0;
  const wait = !l && !view && mini.final ? `${W(mini.final.by)} is done: one flip to answer` : '';
  const words = !l ? wait : l.to === l.n ? 'All right side up!' : got ? `+${got}` : 'No luck';
  const line = s ? `<p ${lateAt('crline' + (got ? ' ok' : ' no'), raceLand(Math.max(0, k - 1), k))} role="status">${words}</p>` : `<p class="crline${l ? (got ? ' ok' : ' no') : ''}">${words}</p>`;
  const left = raceWrong(mini, turn), held = s || rest ? l.tossed.length : left;   // ("Flip N" stays what the flip on show started with)
  const btn = `<button class="big ${turn} crbtn" data-act="move" ${mv('flip')}${locked ? ' disabled' : ''}${view ? ' style="visibility:hidden" aria-hidden="true"' : ''}>Flip${view ? '' : held > 0 ? ' ' + held : ''}</button>`;
  return `<div class="g-cr pc-${by}" style="--land:${CRT.land}ms;--len:${CRT.len}ms;--gap:${CRT.gap}ms;--solo:${CRT.solo}"><div class="crtable"><div class="crside top">${tally(them)}<div class="crbox">${row(them)}</div></div>${line}<div class="crside bot"><div class="crbox">${row(me)}</div>${tally(me)}</div></div>${btn}</div>`;
}
// The miniature: both rows of small coins (X's over O's), a coin right side up filled in its player's colour, a wrong
// one a pale ring; beside them each player's count as a bar.
export function miniature(mini, final) {
  const n = mini.n, cols = n <= 6 ? n : Math.ceil(n / 2), rows = Math.ceil(n / cols), c = 40 / cols, r = Math.min(c * 0.4, 3.6), h = rows * c;
  const band = (p, y0) => mini.up[p].map((v, i) => `<circle class="tcrc ${v ? p : 'no'}" cx="${(2 + (i % cols + 0.5) * c).toFixed(1)}" cy="${(y0 + (Math.floor(i / cols) + 0.5) * c).toFixed(1)}" r="${r.toFixed(1)}"/>`).join('');
  const H = 2 * h + 8, art = `<svg class="tcrs" viewBox="0 0 44 ${H.toFixed(1)}" aria-hidden="true"><rect class="tcrb" x="1" y="1" width="42" height="${(H - 2).toFixed(1)}" rx="4"/><path class="tcrl" d="M4 ${(H / 2).toFixed(1)}h36"/>${band('X', 2)}${band('O', h + 6)}</svg>`;
  const x = raceRight(mini, 'X'), y = raceRight(mini, 'O');
  return thumbArt(art, barRows({ X: x, O: y }, n), 'tcrw col', `Coin Flip Race: X ${x} of ${n} coins right side up, O ${y}`);
}
export function moveText(f, who) { const s = f.cr; if (!s) return `${who} flipped`; const got = s.to - s.from; return s.to === s.n ? `${who} has every coin right side up` : got ? `${who} got ${got} of ${s.tossed.length}` : `${who} got none of ${s.tossed.length}`; }
// The thumb's flick and the coins ringing as they go up; as each comes down a bright clink for one that lands right
// (climbing a little down the run), a dull tick for one that lands wrong; a single last coin: a drum of ticks while it
// hangs, then its landing; every coin right: a short fanfare once the last is down.
export function sounds(f, add, won, mini, last) {
  const s = f.cr; if (!s || !s.tossed.length) return;
  const k = s.tossed.length; let hits = 0;
  add('coinFlick', 0); add('coinSpin', 30);
  if (k === 1) add('crTense', 120);
  s.tossed.forEach((i, j) => { const t = raceLand(j, k); if (s.res[j]) { add('crHit', t, Math.min(1.6, 1 + hits * 0.06)); hits++; } else add('crMiss', t); });
  if (s.to === s.n) add('crAll', raceLand(k - 1, k) + 140);
}
