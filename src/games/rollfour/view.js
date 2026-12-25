// Roll Four: the screen, the miniature, the move's words and sounds.
// The board of numbers (each cell its number, a piece a token in its owner's color over it, a piece that bumped one
// with a small padlock: it stays), under it the dice tray: the two dice (the shared 3-D die), a chip for their total
// while both are still to play, and Roll. After a roll the cells the dice can cover are the buttons, ringed in the
// mover's color (a cell held by the other player, when it can be bumped, too). A roll plays from its flash (the dice
// tumble, R4T.land; a roll that matches nothing says so), a placement drops its piece (R4T.drop), a bumped piece
// flies off, a line's pieces hop. Both controls are plain moves (data-act="move"), so a replay presses the same ones.
import { R4T, ROLL4, r4Cells, r4Dice, r4Owner, r4Locked, r4Windows } from './rules.js';
import { N, NT, mv } from '../../ui/app.js';
import { DIE_BOUNCE, die3d } from '../../ui/dice.js';
import { arcTally, lateAt } from '../../ui/progress.js';
import { tok } from '../../ui/tok.js';

export const ownLine = true;
export const hold = f => (f.r4 && f.r4.rolled ? 0 : null);         // a roll: its cells are open the moment the dice have landed
const up = c => (c === 'x' ? 'X' : c === 'o' ? 'O' : c);
// The most pieces a player has in a window still open to them.
export function r4Best(mini, p) {
  let most = 0; const o = p === 'X' ? 'O' : 'X';
  for (const w of r4Windows(mini.n, mini.line)) { let a = 0, b = 0; for (const i of w) { const c = up(mini.cells[i]); if (c === p) a++; else if (c === o) b++; } if (!b && a > most) most = a; }
  return most;
}
const pips = (p, n, of) => `<span class="rf4pips" role="img" aria-label="${n} of ${of} in a row">${Array.from({ length: of }, (_, k) => `<i class="${p}${k < n ? ' on' : ''}"></i>`).join('')}</span>`;
const LOCK = '<svg class="rf4lock" viewBox="0 0 12 12" aria-hidden="true"><path d="M3.500 5.500V4a2.500 2.500 0 0 1 5 0v1.500"/><rect x="2.500" y="5.500" width="7" height="5" rx="1.200"/></svg>';
const words = s => (s.none ? 'No match!' : s.rolled ? '' : s.line ? 'Four in a row!' : s.bump ? 'Bumped!' : s.lost ? `No spot for the ${s.lost}` : '');
export function screen(sq, f, d, mini, view, locked, a, anim, won, wk, fresh, turn, g) {
  const s = a && a.r4 ? a.r4 : null, roll = s && (s.rolled || s.none) ? s : null, put = s && !roll ? s : null, o = { view, locked, turn }, n = mini.n;
  const dice0 = roll ? null : view || d ? null : r4Dice(mini), open = !locked && !view && !roll, can = open && dice0 ? r4Cells(mini, turn, dice0) : [], dice = dice0 && open && !can.length ? null : dice0;   // (dice a timed-out turn left that fit nothing of this player's: Roll again)
  const by = s ? a.by : turn, at = R4T.land + R4T.judge;
  const tal = p => arcTally(p, o, pips(p, r4Best(mini, p), mini.line));
  const cells = mini.nums.map((v, i) => {
    const own = r4Owner(mini, i), ok = can.includes(i), fresh1 = put && put.at === i, lit = won(i) && fresh, name = `${v}, row ${Math.floor(i / n) + 1}, column ${i % n + 1}${own ? ', ' + NT(own) + (r4Locked(mini, i) ? ' (safe)' : '') : ''}`;
    const piece = own ? `<i class="rf4pc${fresh1 ? ' drop' : ''}${lit ? ' hop' : ''}"${lit ? ` style="--k:${wk(i)}"` : ''}>${tok(own)}${r4Locked(mini, i) ? LOCK : ''}</i>` : '';
    const out = fresh1 && put.bump ? `<i class="rf4pc out">${tok(put.by === 'X' ? 'O' : 'X')}</i>` : '';
    const body = `<b class="rf4n${own ? ' sm' : ''}">${v}</b>${out}${piece}`;
    return ok ? `<button class="rf4c way ${turn}${own ? ' hit' : ''}" data-act="move" ${mv(i)} aria-label="${own ? 'Bump' : 'Cover'} ${name}">${body}</button>` : `<div class="rf4c${won(i) ? ' win' : ''}" role="img" aria-label="${name}">${body}</div>`;
  }).join('');
  // the dice: a roll's two tumbling; else the dice still to play (a spent one greyed beside them), else two at rest
  let shown;
  if (roll) shown = roll.dice.map((v, k) => `<span class="rf4d">${die3d(v, { roll: R4T.land, t: 0, v: k })}</span>`).join('') + `<b ${lateAt('rf4sum', R4T.land)}>${roll.dice[0] + roll.dice[1]}</b>`;
  else if (dice) {
    const l = mini.last, full = l && !l.rolled && !l.none && l.left && l.left.length && l.by === turn ? l.dice : dice, left = dice.slice();
    shown = full.map((v, k) => { const j = left.indexOf(v), used = j < 0; if (!used) left.splice(j, 1); return `<span class="rf4d${used ? ' used' : ''}">${die3d(v, { v: k })}</span>`; }).join('') + (dice.length === 2 ? `<b class="rf4sum">${dice[0] + dice[1]}</b>` : '<b class="rf4sum none"></b>');
  } else { const l = !view && mini.last && mini.last.dice ? mini.last.dice : null; shown = [0, 1].map(k => `<span class="rf4d idle">${die3d(l ? l[k] : null, { v: k })}</span>`).join('') + '<b class="rf4sum none"></b>'; }
  const w = s ? words(s) : '', line = w ? `<p ${lateAt('rf4line ' + (s.none || s.lost ? 'no' : 'ok'), roll ? at : R4T.drop)} role="status">${w}</p>` : '<p class="rf4line"></p>';
  const btn = view ? '<span class="rf4roll none"></span>' : `<button class="rf4roll ${turn}" data-act="move" ${mv(ROLL4)}${open && !dice ? '' : ' disabled'}>Roll</button>`;
  return `<div class="g-rf4 pc-${by}" style="--land:${R4T.land}ms;--drop:${R4T.drop}ms"><div class="ctals two">${tal('X')}${tal('O')}</div><div class="rf4box"><div class="rf4grid" style="--n:${n}">${cells}</div></div>${line}<div class="rf4tray"><div class="rf4dice" aria-label="The dice">${shown}</div>${btn}</div></div>`;
}
// The title bar's line while dice wait: what is still to play.
export function heldSub(mini, turn, f, a) { const d = r4Dice(mini); return f || !d ? '' : `<b class="${turn}">${N(turn)}</b> rolled ${d.join(' and ')}`; }
// The miniature: the board as small squares, each piece its owner's color with their drawn mark's dot.
export function miniature(mini, final) {
  const n = mini.n, u = 60 / n; let gx = '', X = 0, O = 0;
  for (let i = 0; i < n * n; i++) { const own = r4Owner(mini, i); if (own === 'X') X++; else if (own === 'O') O++; gx += `<rect class="trf4c${own ? ' ' + own : ''}" x="${(i % n * u + 1).toFixed(1)}" y="${(Math.floor(i / n) * u + 1).toFixed(1)}" width="${(u - 2).toFixed(1)}" height="${(u - 2).toFixed(1)}" rx="2.200"/>`; }
  return `<div class="trf4w" aria-label="Roll Four: ${X} X and ${O} O pieces, best lines ${r4Best(mini, 'X')} and ${r4Best(mini, 'O')} of ${mini.line}"><svg viewBox="0 0 60 60" aria-hidden="true">${gx}</svg></div>`;
}
export function moveText(f, who) { const s = f.r4; return !s ? `${who} played` : s.none ? `${who} rolled ${s.dice.join(' and ')}: no match` : s.rolled ? `${who} rolled ${s.dice.join(' and ')}` : s.bump ? `${who} bumped a piece` : `${who} placed a piece`; }
export function sounds(f, add, won, mini, last) {
  const s = f.r4; if (!s) return;
  if (s.rolled || s.none) { add('rattle', 0); add('diceTap', Math.round(R4T.land * DIE_BOUNCE)); add('thunk', R4T.land); if (s.none) add('diceLose', R4T.land + R4T.judge); return; }
  add(s.bump ? 'r4Bump' : 'r4Put', R4T.drop * 0.8);
  if (won) add('swish', R4T.drop + 120);
}
