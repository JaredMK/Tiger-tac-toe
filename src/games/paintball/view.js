// Paintball: the screen, the miniature, the move's words and sounds.
// The field: the walls of the player being shot at along the top (each a button: a tap shoots it), the shooter's own
// walls along the bottom, the shooter between them with their marker. With picks (the square's mode 'pick') the
// shooter first taps one of their own walls to hide behind for the other player's next shot (their token ducks in
// behind it, on this phone alone; the top walls wake once it is chosen), then taps a wall to shoot: one move.
// A shot (rules.js PBT): the ball flies to the wall (PBT.fly) and splats on it in the shooter's colour; then the
// other player is shown where they were (PBT.show): behind that wall, splattered; or peeking out from another, safe.
// Every moment is timed from the move's event (the field's --fly, --t; the stylesheet's [paintball] block). Words only
// in the reserved line. The miniature: three walls with a splat, over each player's hits as pips.
import { PBT, pbCfg, pbLand } from './rules.js';
import { SND, ownPress } from '../../audio/sound.js';
import { mySide } from '../../net/room.js';
import { mv, state } from '../../ui/app.js';
import { arcTally, lateAt, pips } from '../../ui/progress.js';
import { render } from '../../ui/render.js';
import { pipRows, thumbArt } from '../../ui/thumbs.js';
import { tok } from '../../ui/tok.js';

export const ownLine = true;
export const replay = { synth: () => [] };                         // a shot is shown from the flash (with picks the move never rides it)
const other = p => (p === 'X' ? 'O' : 'X');
let draft = null;                                                  // this phone's pick being made: { sq, n (the square's shots so far), h }
const draftOf = mini => (draft && draft.sq === state.zoom && draft.n === mini.shots ? draft : null);
// A wall (original drawing, 60 by 50): a barricade of three planks on two posts.
const WALL = '<svg class="pbwsvg" viewBox="0 0 60 50" preserveAspectRatio="none" aria-hidden="true"><path class="pbpost" d="M9 6h7v44H9zM44 6h7v44h-7z"/><rect class="pbplank" x="2" y="9" width="56" height="11" rx="2"/><rect class="pbplank" x="2" y="22" width="56" height="11" rx="2"/><rect class="pbplank" x="2" y="35" width="56" height="11" rx="2"/><path class="pbnail" d="M12.500 14.500h.01M47.500 14.500h.01M12.500 27.500h.01M47.500 27.500h.01M12.500 40.500h.01M47.500 40.500h.01"/></svg>';
// A splat of paint (original): a blob with drips, in the shooter's colour.
const SPLAT = '<svg class="pbsplat" viewBox="-20 -20 40 40" aria-hidden="true"><path d="M0-15c4-1 5 4 9 3 5-1 8 3 6 7-1 3 4 5 2 9-2 4-6 2-8 5-2 4-7 5-10 2-3-2-6 1-9-2-4-4 0-7-2-11-2-5 2-8 6-8 3 0 3-5 6-5z"/><circle cx="14" cy="13" r="2.600"/><circle cx="-15" cy="-9" r="2"/><circle cx="-3" cy="17" r="1.600"/></svg>';
export function screen(sq, f, d, mini, view, locked, a, anim, won, wk, fresh, turn, g) {
  const c = pbCfg(mini), s = a && a.pb ? a.pb : null, o = { view, locked, turn }, n = mini.walls, land = pbLand(), pick = mini.mode === 'pick';
  const rest = !s && (view || d) && mini.last ? mini.last : null, l = s || rest, by = s ? s.by : turn, q = other(by), me = mySide();
  const mine = !view && !s && !d, dr = mine && pick ? draftOf(mini) : null, ready = !pick || !!dr;
  const tal = p => arcTally(p, o, pips(p, mini.hits[p], c.hits, !!(s && s.hit && s.by === p), land + PBT.splat));
  const xOf = i => ((i + 0.5) * 100 / n).toFixed(2);
  // the walls being shot at: each a button once the shooter is ready; as a shot lands, its splat, and the other player shown where they were
  const top = Array.from({ length: n }, (_, i) => {
    const shot = !!(s && s.s === i), was = !!(s && s.at === i), mineHere = !s && pick && me === q && mini.spot && mini.spot[q] === i;   // (this phone's own pick, waiting for their shot)
    const inner = `${was ? `<span class="pbwho ${s.hit ? 'hit' : 'safe'}">${tok(q, 'pbtok')}${s.hit ? SPLAT : ''}</span>` : mineHere ? `<span class="pbwho mine">${tok(q, 'pbtok')}</span>` : ''}${WALL}${shot ? `<span class="pbhit">${SPLAT}</span>` : ''}`;
    const label = `Wall ${i + 1} of ${n}`;
    return mine ? `<button class="pbw tg${ready ? '' : ' wait'}" data-act="move" ${mv(pick ? { s: i, h: dr ? dr.h : 0 } : { s: i })} aria-label="${label}: shoot here"${locked || !ready ? ' disabled' : ''}>${inner}<i class="pbaim"></i></button>`
      : `<div class="pbw${shot ? ' shot' : ''}" role="img" aria-label="${label}${shot ? ', shot' : ''}${was ? ', where they were' : ''}">${inner}</div>`;
  }).join('');
  // the shooter's own walls: with picks, buttons to hide behind (the chosen one holds their token, on this phone alone)
  const bot = Array.from({ length: n }, (_, i) => {
    const sel = !!(dr && dr.h === i), inner = `${sel ? `<span class="pbwho mine">${tok(by, 'pbtok')}</span>` : ''}${WALL}`;
    return mine && pick ? `<button class="pbw own${sel ? ' sel' : ''}${dr ? '' : ' ask'}" data-act="pb-hide" data-w="${i}" aria-label="Your wall ${i + 1} of ${n}: hide here"${locked ? ' disabled' : ''}>${inner}</button>` : `<div class="pbw own" aria-hidden="true">${inner}</div>`;
  }).join('');
  const words = l ? (l.hit ? 'Hit!' : 'Miss!') : '';
  const line = s ? `<p ${lateAt('pbline ' + (s.hit ? 'ok' : 'no'), land + PBT.splat)} role="status">${words}</p>` : `<p class="pbline${l ? (l.hit ? ' ok' : ' no') : ''}">${words}</p>`;
  const ball = s ? `<i class="pbball ${by}" style="--tx:${xOf(s.s)}"></i>` : '';
  return `<div class="g-pb pc-${by}"><div class="ctals${c.hits > 5 ? ' two' : ''}">${tal('X')}${tal('O')}</div>
    <div class="pbfield${s ? ' shot' : ''}${pick ? ' pick' : ''}" style="--n:${n};--fly:${PBT.fly}ms;--t:${land}ms;--spl:${PBT.splat}ms;--shw:${PBT.show}ms"><div class="pbrow top q${q}">${top}</div><div class="pbmid"><span class="pbgun ${by}">${tok(by, 'pbme')}<i class="pbbar"></i></span>${ball}</div><div class="pbrow bot q${by}">${bot}</div></div>${line}</div>`;
}
// The miniature: three walls, a splat on the middle one, over each player's hits as pips.
export function miniature(mini, final) {
  const c = pbCfg(mini);
  const wall = x => `<path class="tpbp" d="M${x + 2} 14h3v24h-3zM${x + 11} 14h3v24h-3z"/><rect class="tpbk" x="${x}" y="16" width="16" height="6" rx="1.200"/><rect class="tpbk" x="${x}" y="23.500" width="16" height="6" rx="1.200"/><rect class="tpbk" x="${x}" y="31" width="16" height="6" rx="1.200"/>`;
  const art = `<svg class="tpb" viewBox="0 0 60 44" aria-hidden="true">${wall(2)}${wall(22)}${wall(42)}<path class="tpbs" d="M30 17c2.500-.600 3 2.400 5.400 1.800 3-.600 4.800 1.800 3.600 4.200-.600 1.800 2.400 3 1.200 5.400-1.200 2.400-3.600 1.200-4.800 3-1.200 2.400-4.200 3-6 1.200-1.800-1.200-3.600.600-5.400-1.200-2.400-2.400 0-4.200-1.200-6.600-1.200-3 1.200-4.800 3.600-4.800 1.800 0 1.800-3 3.600-3z"/></svg>`;
  return thumbArt(art, pipRows(mini.hits, c.hits), 'tpbw col', `Paintball: X ${mini.hits.X}, O ${mini.hits.O} of ${c.hits} hits`);
}
export function moveText(f, who) { const s = f.pb; return s ? (s.hit ? `${who} shot: a hit` : `${who} shot: a miss`) : `${who} shot`; }
// The marker's pop as it fires; at the wall the splat, then the result: a hit's cheer or a miss's thud on the planks.
export function sounds(f, add, won, mini, last) {
  const s = f.pb; if (!s) return;
  add('pbShot', 0); add('pbSplat', pbLand());
  add(s.hit ? 'pbHit' : 'pbMiss', pbLand() + PBT.splat * 0.6);
}
// The pick of a wall to hide behind: this phone's own, kept until the shot that sends it.
export const actions = {
  'pb-hide': (el) => {
    const sq = state.squares && state.squares[state.zoom], mini = sq && sq.mini, w = Number(el && el.dataset ? el.dataset.w : NaN);
    if (!mini || mini.type !== 'paintball' || mini.mode !== 'pick' || !Number.isInteger(w) || w < 0 || w >= mini.walls) return;
    ownPress(); SND.play('pop');
    draft = { sq: state.zoom, n: mini.shots, h: w };
    render();
  },
};
