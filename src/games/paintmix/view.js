// Paint Mix: the screen, the miniature, the move's words and sounds, and this phone's bowl.
// The table (an SVG, 200 by 124): the mover's target on a paint chip at the left (their mark on its strip), the mixing
// bowl at the right with a measure mark on its rim for every squirt it holds. Under it the five pots (a tap is a squirt:
// a dollop of that paint in the bowl, lying unmixed; with the `preview` setting the bowl shows the blended color too),
// then Undo, Clear and Mix. Only the recipe is sent, never the filling. With several mixes per turn a mix that can be
// changed is shown as a result (the percent, its points, its chip lit) over two buttons, Try again and Finalize: Try
// again is this phone's alone (the draft's `edit`: back to the bowl with its paints, Undo / Keep N% / Mix!). A mix plays from the move (rules.js PMT,
// paintTimes): its squirts drop in one after the other, the paints swirl into the one color, the bowl slides over to the
// chip and dabs the mix onto it, edge to edge with the target; the match counts up, then the points land (the band's
// chip lit, the tally counting on). Red and yellow are paints here, so nothing but the tallies' own gauges wears a
// player's color: the mover is marked by their token (on the chip, on Mix) and by ink outlines.
// The miniature: a painter's palette with the next color to match as its big blob and a tiny dot for each paint there is
// to mix (this phone's player's color, else the player on the move's; a finished square its last one), over the points as bars.
import { PM_KEYS, PM_PAINT, PMT, paintCfg, paintLeft, paintMix, paintOpen, paintSum, paintTarget, paintTimes, paintWaits } from './rules.js';
import { movesPerTurn } from '../../core/tune.js';
import { SND, ownPress } from '../../audio/sound.js';
import { haptic } from '../../net/platform.js';
import { blocked, mySide } from '../../net/room.js';
import { N, isYou, mv, state } from '../../ui/app.js';
import { lateAt } from '../../ui/progress.js';
import { render } from '../../ui/render.js';
import { markSvgG, thumbArt } from '../../ui/thumbs.js';
import { barRows, ptsTally, tok } from '../../ui/tok.js';

export const ownLine = true;
export const hold = f => (f.kind === 'again' ? 0 : null);         // (several mixes per turn: the bowl is there to change once a mix has been read, PMT.hold)
export const replay = { synth: () => [] };                         // the mix plays from the move: its squirts go in, then the swirl (never the filling, the undoing)
export const rgb = c => `rgb(${c[0]},${c[1]},${c[2]})`;
const BOWL = { x: 147, y: 62, rim: 47, r: 39, slide: -24 };       // the bowl on the table; how far it slides to the chip
const CHIP = { x: 12, y: 12, w: 78, h: 100, strip: 24, rx: 9 };
// Where the i-th dollop lies in the bowl (a sunflower's spiral: the first in the middle), and how big.
export function pmSlot(i, n) { const a = i * 2.39996, d = n <= 1 ? 0 : 10.5 * Math.sqrt(i + 0.25); return [BOWL.x + Math.cos(a) * d, BOWL.y + Math.sin(a) * d, n <= 3 ? 12 : n <= 5 ? 10.5 : 9.5]; }
export const seqOf = m => { const out = []; for (const k of PM_KEYS) for (let i = 0; i < (m[k] || 0); i++) out.push(k); return out; };
export const counts = seq => { const m = { r: 0, y: 0, b: 0, k: 0, w: 0 }; for (const k of seq) m[k]++; return m; };
let draft = null;                                                  // this phone's bowl being filled: { sq, p, n (the round), left (its mixes left), seq: [paints in the order squirted] }
const draftOf = (sq, p, mini) => (draft && draft.sq === sq && draft.p === p && draft.n === mini.n[p] && draft.left === paintLeft(mini, p) && draft.seed === mini.seed ? draft : null);   // (the square's own seed: a bowl never carries into another match or a square dealt again)
const live = () => { const sq = state.squares && state.squares[state.zoom], m = sq && sq.mini; return m && m.type === 'paintmix' && !sq.owner && !state.flash && !state.done && !blocked() && !paintWaits(m, state.turn) ? m : null; };
const startSeq = (m, p) => (paintOpen(m, p) ? seqOf(m.last.m) : []);   // (an open mix starts from the paints already in it)
function here() { const m = live(); if (!m) return null; let d = draftOf(state.zoom, state.turn, m); if (!d) d = draft = { sq: state.zoom, p: state.turn, n: m.n[state.turn], left: paintLeft(m, state.turn), seed: m.seed, seq: startSeq(m, state.turn) }; return { m, d }; }
export function plop() {                                                  // the dollop just squirted pops in (from the tap itself, once: never from a redraw)
  const el = typeof document !== 'undefined' && document.querySelector && document.querySelector('.pmblob.nw');
  if (el && el.animate) el.animate([{ transform: 'scale(.2)' }, { transform: 'scale(1.12)' }, { transform: 'scale(1)' }], { duration: 190, easing: 'ease-out' });
}
export const actions = {
  'pm-add': el => { const h = here(); if (!h) return; ownPress(); const k = el.dataset.v; if (!PM_KEYS.includes(k) || h.d.seq.length >= paintCfg(h.m).squirts) return; h.d.seq.push(k); SND.play('pmSquirt', { rate: 0.9 + h.d.seq.length * 0.05 }); haptic('tap'); render(); plop(); },
  'pm-out': el => { const h = here(), i = Number(el.dataset.i); if (!h || !(i >= 0 && i < h.d.seq.length)) return; ownPress(); h.d.seq.splice(i, 1); SND.play('cardSlide'); haptic('tap'); render(); },
  'pm-undo': () => { const h = here(); if (!h || !h.d.seq.length) return; ownPress(); h.d.seq.pop(); SND.play('cardSlide'); haptic('tap'); render(); },
  'pm-edit': () => { const h = here(); if (!h || !paintOpen(h.m, state.turn) || h.d.edit) return; ownPress(); h.d.edit = true; SND.play('cardSlide'); haptic('tap'); render(); },   // Try again: back to the bowl, its paints still in it (nothing sent)
  'pm-clr': () => { const h = here(); if (!h || !h.d.seq.length) return; ownPress(); h.d.seq = []; SND.play('cardSlide'); render(); },
};
// The table: the target's chip and the bowl. seq: the paints in the bowl in order; l: the mix being shown (null: still
// filling); s: the move while it plays (l then); mixed: the bowl's color; by: whose target it is (null: both players');
// tap: the act a dollop still lying unmixed answers to (a tap takes it out); was: the color last mixed for this target,
// left on the chip beside it while the mix is changed.
export function paintTable({ seq, l, s, target, mixed, squirts, preview, by, tap, was }) {
  const n = seq.length;
  // the bowl: its rim and measure marks, the dollops (dropping in one by one while a move plays), the blended color
  const marks = Array.from({ length: squirts }, (_, i) => { const ang = Math.PI * (0.5 + (i - (squirts - 1) / 2) * 0.19), x = BOWL.x + Math.cos(ang) * 43, y = BOWL.y + Math.sin(ang) * 43; return `<circle class="pmmk${i < n ? ' on' : ''}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2.3"${s && i < n ? ` style="--t:${i * PMT.drop}ms"` : ''}/>`; }).join('');
  const blobs = seq.map((k, i) => { const [x, y, r] = pmSlot(i, n); return `<circle class="pmblob${s ? ' late' : ''}${!l && i === n - 1 ? ' nw' : ''}${k === 'w' ? ' wh' : ''}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${preview && !l ? r * 0.55 : r}" fill="${rgb(PM_PAINT[k].c)}"${s ? ` style="--t:${i * PMT.drop}ms"` : ''}${tap && !l ? ` data-act="${tap}" data-i="${i}"` : ''}/>`; }).join('');
  const fin = l ? `<circle class="pmfin${s ? ' go' : ''}" cx="${BOWL.x}" cy="${BOWL.y}" r="${BOWL.r}" fill="${rgb(mixed)}"/>` : preview && n ? `<circle class="pmfin" cx="${BOWL.x}" cy="${BOWL.y}" r="${BOWL.r}" fill="${rgb(mixed)}"/>` : '';
  // the swirl: an arm of each paint in the recipe winding into the middle, turning as the dollops smear into the one color
  const arms = s ? PM_KEYS.filter(k => l.m[k]) : [], arm = `M${BOWL.x} ${BOWL.y}m0-5a5 5 0 0 1 5 5a10 10 0 0 1-10 10a16 16 0 0 1-16-16a23 23 0 0 1 23-23a30 30 0 0 1 30 30`;
  const swirl = s ? `<g class="pmswl" clip-path="url(#pmwellc)"><g class="pmarms">${arms.map((k, i) => `<path d="${arm}" stroke="${rgb(PM_PAINT[k].c)}" transform="rotate(${Math.round(360 * i / arms.length)} ${BOWL.x} ${BOWL.y})"/>`).join('')}</g></g>` : '';
  const bowl = `<g class="pmbowl${l ? (s ? ' go' : ' at') : ''}"><circle class="pmrim" cx="${BOWL.x}" cy="${BOWL.y}" r="${BOWL.rim}"/><circle class="pmwell" cx="${BOWL.x}" cy="${BOWL.y}" r="${BOWL.r}"/>${fin && !l ? fin : ''}<g class="pmblobs${l ? (s ? ' go' : ' gone') : ''}">${blobs}</g>${swirl}${l ? fin : ''}<circle class="pmedge" cx="${BOWL.x}" cy="${BOWL.y}" r="${BOWL.r}"/>${marks}</g>`;
  // the chip: the target, its owner's mark on the strip; a mix dabbed onto it, edge to edge with the target
  const dab = l || was ? `<g clip-path="url(#pmclip)"><circle class="pmdab${s ? ' go' : ''}" cx="${CHIP.x + CHIP.w - 17}" cy="${CHIP.y + (CHIP.h - CHIP.strip) / 2}" r="25" fill="${rgb(l ? mixed : was)}"/></g>` : '';
  const top = CHIP.h - CHIP.strip, R = CHIP.rx;
  // the strip: whose color it is (their token), or both players' tokens where the color is shared (by null: Palette Duel)
  const token = (p, x) => `<g class="pmown ${p}" transform="translate(${x} ${CHIP.y + CHIP.h - CHIP.strip / 2})"><circle r="8"/>${markSvgG(p, 3.6)}</g>`, midX = CHIP.x + CHIP.w / 2;
  const own = by ? token(by, midX) : token('X', midX - 13) + token('O', midX + 13);
  const chip = `<g class="pmchip"><rect class="pmcard" x="${CHIP.x}" y="${CHIP.y}" width="${CHIP.w}" height="${CHIP.h}" rx="${R}"/><rect x="${CHIP.x}" y="${CHIP.y}" width="${CHIP.w}" height="${top}" fill="${rgb(target)}" clip-path="url(#pmclip)"/>${dab}<path class="pmstrip" d="M${CHIP.x} ${CHIP.y + top}h${CHIP.w}"/><rect class="pmcard ol" x="${CHIP.x}" y="${CHIP.y}" width="${CHIP.w}" height="${CHIP.h}" rx="${R}"/>${own}</g>`;
  const defs = `<defs><clipPath id="pmclip"><path d="M${CHIP.x} ${CHIP.y + R}a${R} ${R} 0 0 1 ${R}-${R}h${CHIP.w - 2 * R}a${R} ${R} 0 0 1 ${R} ${R}v${top - R}h-${CHIP.w}z"/></clipPath><clipPath id="pmwellc"><circle cx="${BOWL.x}" cy="${BOWL.y}" r="${BOWL.r}"/></clipPath></defs>`;
  return `<svg class="pmsvg" viewBox="0 0 200 124" role="img" aria-label="The color to match, and the mixing bowl">${defs}${chip}${bowl}</svg>`;
}
// A pot of paint (a squat tin seen from the front: the paint in its open top, a drip down its side).
export const pot = (k, n, on, act = 'pm-add') => {
  const c = rgb(PM_PAINT[k].c);
  return `<button class="pmpot" data-act="${act}" data-v="${k}"${on ? '' : ' disabled'} aria-label="${PM_PAINT[k].name}${n ? `: ${n} in the bowl` : ''}"><svg viewBox="0 0 44 46" aria-hidden="true"><path class="pmtin" d="M6 14v22c0 3.600 6.300 6.500 16 6.500s16-2.900 16-6.500V14z"/><path class="pmlab" d="M6 22v9c0 3.600 6.300 6.500 16 6.500s16-2.900 16-6.500v-9c0 3.600-6.300 6.500-16 6.500S6 25.600 6 22z" fill="${c}"/><ellipse class="pmtop" cx="22" cy="14" rx="16" ry="6.500" fill="${c}"/><path class="pmdrip" d="M30 18.500c0 3 .300 6.500 2.200 6.500s2.200-3.200 2.300-8.200z" fill="${c}"/><ellipse class="pmsh" cx="17" cy="12.500" rx="6" ry="1.800"/></svg><i class="pmn${n ? ' on' : ''}">${n || ''}</i></button>`;
};
export function screen(sq, f, d, mini, view, locked, a, anim, won, wk, fresh, turn, g) {
  const c = paintCfg(mini), s = a && a.pm ? a.pm : null, sw = s && !s.done ? s : null, o = { view, locked, turn };
  const l = s || ((view || d) && mini.last ? mini.last : null), by = l ? l.by : turn;
  const waits = !l && paintWaits(mini, turn);                      // the mover has reached the target and was never answered: the square is theirs to take
  const mine = !view && !locked && !s && !d, dr = mine && !waits ? draftOf(state.zoom, turn, mini) : null;
  const open = !l && paintOpen(mini, turn) ? mini.last : null;     // the mover's mix, to be tried again or finalized (Mixes per turn)
  const edit = !!(open && dr && dr.edit);                          // this phone's player chose Try again: the bowl is theirs to change
  const r = l || (open && !edit ? open : null);                    // the result on show: the move playing or just played, or the open mix
  const seq = r ? seqOf(r.m) : dr ? dr.seq : [], n = seq.length, T = s ? paintTimes(s) : null;
  const target = r ? r.t : paintTarget(mini, turn).c, mixed = r ? r.c : paintMix(counts(seq));
  const raw = p => (mini.raw && mini.raw[p] != null ? Math.max(mini.raw[p], mini.score[p]) : mini.score[p]);   // (the true total, past the target too: an answer has to beat it; the bar stops at the target)
  const tal = p => ptsTally(p, o, c.target, raw(p), s && s.by === p ? s.from : null, T ? T.say : 0);
  const art = paintTable({ seq, l: r, s: sw, target, mixed, squirts: c.squirts, preview: c.preview, by, tap: edit ? 'pm-out' : null, was: edit ? open.c : null });
  // the result: the match counting up as the bowl comes alongside, then its points (a pill: "2 pts" while the mix can
  // still be changed, "+2" once it counts, "0 pts" for none) and, under it, the scoring chip it earns lit
  const W = p => `<b>${N(p)}</b>`, ansWords = { passed: 'takes it!', held: 'not enough', tie: 'tied!' };
  let line = '<p class="pmline"></p>';
  if (r) {
    const pct = sw ? `<b class="cnt" data-from="0" data-delay="${Math.round(T.side)}" data-ms="${PMT.count}">${r.pct}</b>` : `<b>${r.pct}</b>`;
    const kept = r.pts && !r.open, pill = `<b class="pmpts ${kept ? 'ok' : r.pts ? 'pend' : 'no'}">${kept ? `+${r.pts}` : `${r.pts} pt${r.pts === 1 ? '' : 's'}`}</b>`;
    line = `<p ${sw ? lateAt('pmline res', T.side) : 'class="pmline res"'} role="status"><span class="pmpct">${pct}%</span><span ${sw ? lateAt('pmtail', T.say) : 'class="pmtail"'}>${pill}${r.ans ? `<i class="pmans">${ansWords[r.ans]}</i>` : ''}</span></p>`;
  } else if (waits) line = `<p class="pmline note">${W(turn)} was not answered</p>`;
  else if (!view && !edit && mini.final) line = `<p class="pmline note">${W(mini.final.by)} is there: one ${movesPerTurn(mini) > 1 ? 'turn' : 'mix'} to answer</p>`;
  const best = c.perfect > c.bands[0][1], hitBand = !r || !r.pts ? -1 : r.perf && best ? 0 : r.band + (best ? 1 : 0);   // (the chips: a perfect match first, where it scores more)
  const chip = i => (!r ? 'class="pmk"' : i === hitBand ? (s ? lateAt('pmk hit', T.say, 'late') : 'class="pmk hit"') : s ? lateAt('pmk off', T.say, 'offlate') : 'class="pmk off"');   // (a result on show: its chip lit and bigger, the others set back; none lit: no points)
  const key = [...(best ? [[100, c.perfect]] : []), ...c.bands].map((bd, i) => (bd[1] > 0 ? `<span ${chip(i)}><b>${bd[0]}%${bd[0] < 100 ? '+' : ''}</b><i>${bd[1]}</i></span>` : '')).join('');
  const m = counts(mine ? seq : []), same = edit && PM_KEYS.every(x => (open.m[x] || 0) === m[x]), fill = mine && !waits && !r, can = fill && n < c.squirts;
  const pots = `<div class="pmpots">${PM_KEYS.map(k => pot(k, fill ? m[k] : 0, can)).join('')}</div>`;
  const hid = view ? ' style="visibility:hidden" aria-hidden="true"' : '', undo = `<button class="big" data-act="pm-undo"${fill && n ? '' : ' disabled'}>Undo</button>`;
  const mix = `<button class="big pmgo" data-act="move" ${mv(fill && n && !same ? m : null)}${fill && n && !same ? '' : ' disabled'}>${tok(turn)}Mix!</button>`;
  // the buttons: a mix that can be changed: Try again | Finalize (greyed while it plays and on the other side's turn);
  // changing it: Undo | Keep N% (the mix already made, as it is) | Mix!; else Undo | Clear | Mix! (or Take it)
  const btns = r && r.open ? `<div class="cbtns two pmbtns"${hid}><button class="big pmtry" data-act="pm-edit"${mine ? '' : ' disabled'}>Try again</button><button class="big pmkeep" data-act="move" ${mv(mine ? 'done' : null)}${mine ? '' : ' disabled'}>Finalize</button></div>`
    : edit ? `<div class="cbtns three pmbtns"${hid}>${undo}<button class="big pmkeep" data-act="move" ${mv('done')}>Keep ${open.pct}%</button>${mix}</div>`
      : `<div class="cbtns three pmbtns"${hid}>${undo}<button class="big" data-act="pm-clr"${fill && n ? '' : ' disabled'}>Clear</button>${waits ? `<button class="big pmgo" data-act="move" ${mv('claim')}${mine ? '' : ' disabled'}>${tok(turn)}Take it</button>` : mix}</div>`;
  const vars = T ? `--tm:${T.mixAt}ms;--tw:${PMT.swirl}ms;--tc:${T.col}ms;--tl:${PMT.slide}ms;--ts:${T.side}ms` : '';
  return `<div class="g-pm" style="${vars}"><div class="ctals two">${tal('X')}${tal('O')}</div><div class="pmbox">${art}</div>${line}<div class="pmlegend" role="group" aria-label="Scoring: how near a match scores">${key}</div>${pots}${btns}</div>`;
}
// The line under the game's name while a turn of several mixes goes on (ui/mini.js heldSub; the line under the table says what the open mix is worth).
export function heldSub(mini, turn, f, a) { return f ? '' : isYou(turn) ? `<b class="${turn}">Your</b> turn` : `<b class="${turn}">${N(turn)}</b>'s turn`; }
// The miniature: the bowl with the last mix in it (three dollops before any), over each player's points as a bar.
const DOTS = [[11, 29], [18, 17.5], [30, 11], [43, 11], [54.5, 17]];   // the five paints along the palette's edge, in PM_KEYS' order
export function miniature(mini, final) {
  const c = paintCfg(mini), l = mini.last, p = mySide() || (state.turn === 'O' ? 'O' : 'X');
  const next = l && (final || paintWaits(mini, p)) ? l.t : paintTarget(mini, p).c;
  const art = `<svg class="tpm" viewBox="0 0 68 58"><path class="tpmp" fill-rule="evenodd" d="M35 3C16 3 3 14 3 29s13 26 30 26c8 0 9-4 8-8s1-7 7-7h7c7 0 10-5 10-12C65 13 52 3 35 3zM19 38.500a4.500 4.500 0 1 0 0 9a4.500 4.500 0 1 0 0-9z"/><circle class="tpmt" cx="36" cy="29" r="11.500" fill="${rgb(next)}"/>${PM_KEYS.map((k, i) => `<circle class="tpmd" cx="${DOTS[i][0]}" cy="${DOTS[i][1]}" r="4" fill="${rgb(PM_PAINT[k].c)}"/>`).join('')}</svg>`;
  return thumbArt(art, barRows(mini.score, c.target), 'tpmw col', `Paint Mix: X ${mini.score.X}, O ${mini.score.O} of ${c.target} points`);
}
export function moveText(f, who) { const l = f.pm; return !l ? `${who} took the square` : l.done ? `${who} kept a ${l.pct}% match for ${l.pts}` : `${who} mixed a ${l.pct}% match for ${l.pts}`; }
// A squirt as each dollop drops in (climbing), the swirl, a soft slide as the bowl comes alongside, ticks as the match
// counts up, then the verdict: a ding (with a sparkle for the best band), a thud for no points.
export function sounds(f, add, won, mini, last) {
  const l = f.pm; if (!l) return;
  const T = paintTimes(l), n = paintSum(l.m);
  if (!l.done) {
    for (let i = 0; i < n; i++) add('pmSquirt', i * PMT.drop, 0.9 + (i + 1) * 0.05);
    add('pmSwirl', T.mixAt); add('cardSlide', T.col);
    for (let i = 0; i < 4; i++) add('rtTick', T.side + i * PMT.count / 4, 1 + i * 0.08);
  }
  if (!l.pts) add('thud', T.say); else { add('ding', T.say); if (l.band === 0) add('sparkle', T.say + 130); }
}
