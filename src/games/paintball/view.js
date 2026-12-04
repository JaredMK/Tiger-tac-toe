// Paintball: the screen, the miniature, the move's words and sounds (December 2026 rework).
// The field, seen from behind this phone's player: the other player's row of covers along the top, this player's own
// along the bottom (two on one phone: X's at the bottom), grass between. A cover is a barricade of planks; one knocked
// down lies flat in the paint that felled it and is nobody's to tap. Each player is a little comic character in a
// helmet and goggles (original; the body carries the drawn mark).
// On the mover's turn their character stands up behind one of their covers with the marker ready, and each STANDING
// cover of the other row is a button with a crosshair: a tap shoots it. With picks (the square's mode 'pick') the
// mover first taps one of their own standing covers to duck behind for the other player's next shot (their character
// moves there, on this phone alone; the crosshairs wake once it is chosen; one cover left: chosen already), then taps
// a cover to shoot: one move. While the other player aims, this phone's own character sits behind its picked cover.
// A shot (rules.js PBT): the shooter pops up (PBT.pop), the ball flies across the field (PBT.fly) and splats on the
// cover in the shooter's colour (PBT.splat); then what it shows (PBT.show): a hit, the other player up from behind it,
// splattered; a miss, the cover falls and the other player peeks out from theirs; and a hit player's covers go back
// up (PBT.rise). Every moment is timed from the move's event (the field's --pop, --fly, --t; the stylesheet's
// [paintball] block). Words only in the reserved line. The miniature: both rows as they stand over each player's hits.
import { PBT, pbCfg, pbLand } from './rules.js';
import { SND, ownPress } from '../../audio/sound.js';
import { mySide } from '../../net/room.js';
import { mv, state } from '../../ui/app.js';
import { arcTally, lateAt, pips } from '../../ui/progress.js';
import { render } from '../../ui/render.js';
import { markSvgG, pipRows, thumbArt } from '../../ui/thumbs.js';

export const ownLine = true;
export const replay = { synth: () => [] };                         // a shot is shown from the flash (with picks the move never rides it)
const other = p => (p === 'X' ? 'O' : 'X');
let draft = null;                                                  // this phone's pick being made: { sq, n (the square's shots so far), h }
const draftOf = mini => (draft && draft.sq === state.zoom && draft.n === mini.shots ? draft : null);
// A cover (original drawing, 60 by 50): a barricade of three planks on two posts; and one knocked down: its planks
// flat on the grass under a splash of paint.
const WALL = '<svg class="pbwsvg" viewBox="0 0 60 50" preserveAspectRatio="none" aria-hidden="true"><path class="pbpost" d="M9 6h7v44H9zM44 6h7v44h-7z"/><rect class="pbplank" x="2" y="9" width="56" height="11" rx="2"/><rect class="pbplank" x="2" y="22" width="56" height="11" rx="2"/><rect class="pbplank" x="2" y="35" width="56" height="11" rx="2"/><path class="pbnail" d="M12.500 14.500h.01M47.500 14.500h.01M12.500 27.500h.01M47.500 27.500h.01M12.500 40.500h.01M47.500 40.500h.01"/></svg>';
const DOWN = '<svg class="pbwsvg pbdn" viewBox="0 0 60 50" preserveAspectRatio="none" aria-hidden="true"><ellipse class="pbpud" cx="30" cy="40" rx="27" ry="8"/><path class="pbplank" d="M3 36l52-5 1 7-52 5z"/><path class="pbplank" d="M8 44l46-2 0 6-46 1z"/><path class="pbpost" d="M40 27l9-2 2 7-9 2z"/><circle class="pbdrop" cx="14" cy="33" r="3"/><circle class="pbdrop" cx="47" cy="41" r="2.500"/></svg>';
// A splat of paint (original): a blob with drips, in the shooter's colour.
const SPLAT = '<svg class="pbsplat" viewBox="-20 -20 40 40" aria-hidden="true"><path d="M0-15c4-1 5 4 9 3 5-1 8 3 6 7-1 3 4 5 2 9-2 4-6 2-8 5-2 4-7 5-10 2-3-2-6 1-9-2-4-4 0-7-2-11-2-5 2-8 6-8 3 0 3-5 6-5z"/><circle cx="14" cy="13" r="2.600"/><circle cx="-15" cy="-9" r="2"/><circle cx="-3" cy="17" r="1.600"/></svg>';
// A player (original): shoulders in their colour with their drawn mark, a round head in a helmet and goggles; with
// `gun`, the marker held out towards the field (dir 1: down the screen, -1: up it).
const guy = (p, gun, dir) => `<svg class="pbguy ${p}" viewBox="-20 -22 40 44" aria-hidden="true">${gun ? `<rect class="pbbarrel" x="11" y="${dir > 0 ? 2 : -22}" width="6" height="20" rx="2"/><rect class="pbhop" x="9" y="${dir > 0 ? 0 : -6}" width="10" height="6" rx="2"/>` : ''}<path class="pbbody" d="M-14 22v-8c0-8 6-12 14-12s14 4 14 12v8z"/><g transform="translate(0 13)">${markSvgG(p, 4)}</g><circle class="pbhead" cx="0" cy="-8" r="11"/><path class="pbhelm" d="M-12-8c0-8 5-13 12-13s12 5 12 13z"/><rect class="pbgog" x="-9" y="-11" width="18" height="8" rx="4"/><circle class="pbeye" cx="-4" cy="-7" r="1.600"/><circle class="pbeye" cx="4" cy="-7" r="1.600"/></svg>`;
// The standing cover a row's shooter stands up behind: the one nearest the middle (public: nothing of a pick in it).
export const pbHome = (up, n) => { let b = -1; for (let i = 0; i < n; i++) if (up && up[i] && (b < 0 || Math.abs(i - (n - 1) / 2) < Math.abs(b - (n - 1) / 2))) b = i; return b; };
// A column's middle across the field, in hundredths of its width (the rows' padding 4 and gap 3: the stylesheet's).
const colX = (i, n) => { const w = (92 - 3 * (n - 1)) / n; return 4 + i * (w + 3) + w / 2; };
export function screen(sq, f, d, mini, view, locked, a, anim, won, wk, fresh, turn, g) {
  const c = pbCfg(mini), s = a && a.pb ? a.pb : null, o = { view, locked, turn }, n = mini.walls, land = pbLand(), pick = mini.mode === 'pick';
  const rest = !s && (view || d) && mini.last ? mini.last : null, l = s || rest, by = s ? s.by : turn, q = other(by), me = mySide(), low = me || 'X';
  const mine = !view && !s && !d && (me == null || turn === me), dr0 = mine && pick ? draftOf(mini) : null;
  const ownUp = (mini.up && mini.up[by]) || [], ownSt = ownUp.reduce((k, u) => k + (u ? 1 : 0), 0);
  const dr = dr0 && ownUp[dr0.h] ? dr0 : mine && pick && ownSt === 1 ? { h: ownUp.findIndex(u => u) } : null, ready = !pick || !!dr;   // (one cover left: nothing to choose)
  const shotFrom = s && s.by === me && draft && draft.sq === state.zoom && draft.n === s.n - 1 && ownUp[draft.h] ? draft.h : null;   // this phone's own shot: fired from the cover just picked
  const stand = s ? (shotFrom != null ? shotFrom : pbHome(ownUp, n)) : view || d ? -1 : dr ? dr.h : pbHome(ownUp, n);   // where the mover's character stands up
  const tal = p => arcTally(p, o, pips(p, mini.hits[p], c.hits, !!(s && s.hit && s.by === p), land + PBT.splat));
  const tShow = land + PBT.splat * 0.5, tRise = land + PBT.splat + PBT.show;
  const row = p => {
    const top = p !== low, tg = p === q, up = s && tg ? s.ub : (mini.up && mini.up[p]) || [], dir = top ? 1 : -1;
    const cells = Array.from({ length: n }, (_, i) => {
      const st = !!up[i], shot = !!(s && tg && s.s === i), was = !!(s && tg && s.at === i), falls = shot && s.down, rises = !!(s && tg && s.reb && !st);
      let who = '';
      if (was) who = `<span class="pbwho ${s.hit ? 'hit' : 'safe'}${pick && me === p ? ' known' : ''}" style="--tw:${Math.round(tShow)}ms">${guy(p)}${s.hit ? SPLAT : ''}</span>`;
      else if (!tg && stand === i) who = `<span class="pbwho ${s ? 'fire' : 'ready'}">${guy(p, true, dir)}</span>`;
      else if (!s && !view && !d && tg && pick && me === p && mini.spot && mini.spot[p] === i && st) who = `<span class="pbwho mine">${guy(p)}</span>`;   // (this phone's own pick, waiting for their shot)
      const cov = st ? `<span class="pbcov${falls ? ' fall' : ''}"${falls ? ` style="--tf:${Math.round(tShow)}ms"` : ''}>${WALL}${shot ? `<span class="pbhit">${SPLAT}</span>` : ''}</span>${falls ? `<span class="pbcov dn late" style="--tf:${Math.round(tShow + 180)}ms">${DOWN}</span>` : ''}`
        : `<span class="pbcov dn${rises ? ' gone' : ''}"${rises ? ` style="--tf:${Math.round(tRise)}ms"` : ''}>${DOWN}</span>${rises ? `<span class="pbcov rise" style="--tf:${Math.round(tRise)}ms">${WALL}</span>` : ''}`;
      const inner = `${who}${cov}`, label = `${tg ? 'Their' : 'Your'} cover ${i + 1} of ${n}`;
      if (mine && tg && st) return `<button class="pbw tg${ready ? '' : ' wait'}" data-act="move" ${mv(pick ? { s: i, h: dr ? dr.h : 0 } : { s: i })} aria-label="${label}: shoot here"${locked || !ready ? ' disabled' : ''}>${inner}<i class="pbaim"></i></button>`;
      if (mine && !tg && pick && st) { const sel = !!(dr && dr.h === i); return `<button class="pbw own${sel ? ' sel' : ''}${dr ? '' : ' ask'}" data-act="pb-hide" data-w="${i}" aria-label="${label}: hide here" aria-pressed="${sel}"${locked ? ' disabled' : ''}>${inner}</button>`; }
      return `<div class="pbw${st ? '' : ' down'}${shot ? ' shot' : ''}" role="img" aria-label="Cover ${i + 1} of ${n}${st ? '' : ', down'}${shot ? ', shot' : ''}${was ? ', where they were' : ''}">${inner}</div>`;
    }).join('');
    return `<div class="pbrow ${top ? 'top' : 'bot'} r${p}${tg ? ' tgt' : ''}">${cells}</div>`;
  };
  const words = l ? (l.hit ? 'Splat! A hit!' : l.down ? 'Missed! Cover down' : 'Missed!') : '';
  const line = s ? `<p ${lateAt('pbline ' + (s.hit ? 'ok' : 'no'), land + PBT.splat)} role="status">${words}</p>` : `<p class="pbline${l ? (l.hit ? ' ok' : ' no') : ''}">${words}</p>`;
  // the ball: from the shooter's marker to the cover shot at, in hundredths of the field (the rows' places: the stylesheet's)
  const sTop = s ? by !== low : false;
  const ball = s && stand >= 0 ? `<i class="pbball" style="--sx:${(colX(stand, n) + 100 / n * 0.16).toFixed(2)};--sy:${sTop ? 15 : 66};--ex:${colX(s.s, n).toFixed(2)};--ey:${sTop ? 80 : 21}"></i>` : '';
  return `<div class="g-pb pc-${by}"><div class="ctals${c.hits > 5 ? ' two' : ''}">${tal('X')}${tal('O')}</div>
    <div class="pbfield${s ? ' shot' : ''}${pick ? ' pick' : ''}" style="--n:${n};--pop:${PBT.pop}ms;--fly:${PBT.fly}ms;--t:${land}ms;--spl:${PBT.splat}ms;--shw:${PBT.show}ms;--rise:${PBT.rise}ms"><i class="pbline0"></i>${row(other(low))}${row(low)}${ball}</div>${line}</div>`;
}
// The miniature: both rows of covers as they stand (O's above, X's below; a cover down lies flat), a splat between,
// over each player's hits as pips.
export function miniature(mini, final) {
  const c = pbCfg(mini), n = mini.walls, w = (56 - 2 * (n - 1)) / n;
  const cover = (x, y, up) => (up ? `<path class="tpbp" d="M${(x + w * 0.16).toFixed(1)} ${y}h2v13h-2zM${(x + w * 0.84 - 2).toFixed(1)} ${y}h2v13h-2z"/><rect class="tpbk" x="${x.toFixed(1)}" y="${y + 1.5}" width="${w.toFixed(1)}" height="4.500" rx="1"/><rect class="tpbk" x="${x.toFixed(1)}" y="${y + 7}" width="${w.toFixed(1)}" height="4.500" rx="1"/>`
    : `<rect class="tpbk dn" x="${x.toFixed(1)}" y="${y + 9.5}" width="${w.toFixed(1)}" height="3" rx="1"/>`);
  const row = (p, y) => `<g class="tpbr ${p}">${Array.from({ length: n }, (_, i) => cover(2 + i * (w + 2), y, !mini.up || !mini.up[p] || mini.up[p][i])).join('')}</g>`;
  const art = `<svg class="tpb" viewBox="0 0 60 44" aria-hidden="true"><rect class="tpbg" x="1" y="1" width="58" height="42" rx="4"/>${row('O', 3)}${row('X', 28)}<path class="tpbs" transform="translate(30 22) scale(.34)" d="M0-15c4-1 5 4 9 3 5-1 8 3 6 7-1 3 4 5 2 9-2 4-6 2-8 5-2 4-7 5-10 2-3-2-6 1-9-2-4-4 0-7-2-11-2-5 2-8 6-8 3 0 3-5 6-5z"/></svg>`;
  return thumbArt(art, pipRows(mini.hits, c.hits), 'tpbw col', `Paintball: X ${mini.hits.X}, O ${mini.hits.O} of ${c.hits} hits`);
}
export function moveText(f, who) { const s = f.pb; return s ? (s.hit ? `${who} shot: a hit` : `${who} shot: a miss${s.down ? ', the cover is down' : ''}`) : `${who} shot`; }
// The marker's pop as it fires; at the cover the splat, then the result: a hit's cheer, or a miss's two notes and the
// planks clattering down.
export function sounds(f, add, won, mini, last) {
  const s = f.pb; if (!s) return;
  add('pbShot', PBT.pop); add('pbSplat', pbLand());
  if (!s.hit && s.down) add('pbFall', pbLand() + PBT.splat * 0.5 + 120);
  add(s.hit ? 'pbHit' : 'pbMiss', pbLand() + PBT.splat * 0.6);
  if (s.reb) add('pbUp', pbLand() + PBT.splat + PBT.show);
}
// The pick of a cover to duck behind: this phone's own, kept until the shot that sends it.
export const actions = {
  'pb-hide': (el) => {
    const sq = state.squares && state.squares[state.zoom], mini = sq && sq.mini, w = Number(el && el.dataset ? el.dataset.w : NaN);
    if (!mini || mini.type !== 'paintball' || mini.mode !== 'pick' || !Number.isInteger(w) || w < 0 || w >= mini.walls || !mini.up || !mini.up[state.turn] || !mini.up[state.turn][w]) return;
    ownPress(); SND.play('pop');
    draft = { sq: state.zoom, n: mini.shots, h: w };
    render();
  },
};
