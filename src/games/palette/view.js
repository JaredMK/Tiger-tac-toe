// Palette Duel: the screen, the miniature, the move's words and sounds, and this phone's bowl.
// Each player's tally (their closest guess, in %) stands over the list of their guesses: a guess is a row with the color
// they mixed, its % match on it, and a dot for every squirt that went in, so both players read all of them. On this
// phone's turn a tap on any guess puts its paints in the bowl to go on from (as in Perfect Palette's daily color). Under
// the lists Paint Mix's own table (paintmix/view.js paintTable): the color to match with both players' tokens on its
// strip, and the bowl, where a tap on a dollop takes it out; then the five pots, Undo, Clear and Mix. A color already
// guessed says so and cannot be mixed again. Only the recipe is sent. A mix plays from the move as Paint Mix's does
// (paintTimes), then the guess lands in its player's list. Red and yellow are paints here: the lists' marks are ink.
// The miniature: the color to match beside the closest guess so far, over each player's closest guess as a bar.
import { PM_KEYS, PM_PAINT, PMT, paintMix, paintSum, paintTimes } from '../paintmix/rules.js';
import { counts, paintTable, plop, pot, rgb, seqOf } from '../paintmix/view.js';
import { palBest, palCfg, palGuesses, palRecipe, palTried } from './rules.js';
import { SND, ownPress } from '../../audio/sound.js';
import { haptic } from '../../net/platform.js';
import { blocked } from '../../net/room.js';
import { NT, mv, state } from '../../ui/app.js';
import { arcTally, gaugeBar, lateAt } from '../../ui/progress.js';
import { render } from '../../ui/render.js';
import { thumbArt } from '../../ui/thumbs.js';
import { barRows, tok } from '../../ui/tok.js';

export const ownLine = true;
export const replay = { synth: () => [] };                         // the mix plays from the move (never the filling, the undoing)
let draft = null;                                                  // this phone's bowl being filled: { key (the square, the color, the guesses so far), seq: [paints in the order squirted] }
const keyOf = (zoom, p, mini) => `${zoom}|${p}|${mini.t}|${palGuesses(mini).length}`;
const live = () => { const sq = state.squares && state.squares[state.zoom], m = sq && sq.mini; return m && m.type === 'palette' && !sq.owner && !state.flash && !state.done && !blocked() ? m : null; };
function here() { const m = live(); if (!m) return null; const key = keyOf(state.zoom, state.turn, m); if (!draft || draft.key !== key) draft = { key, seq: [] }; return { m, d: draft }; }
const take = (h, i) => { h.d.seq.splice(i, 1); SND.play('cardSlide'); haptic('tap'); render(); };
export const actions = {
  'pal-add': el => { const h = here(), k = el.dataset.v; if (!h || !PM_KEYS.includes(k)) return; ownPress(); if (h.d.seq.length >= palCfg(h.m).squirts) return; h.d.seq.push(k); SND.play('pmSquirt', { rate: 0.9 + h.d.seq.length * 0.05 }); haptic('tap'); render(); plop(); },
  'pal-out': el => { const h = here(), i = Number(el.dataset.i); if (!h || !(i >= 0 && i < h.d.seq.length)) return; ownPress(); take(h, i); },
  'pal-undo': () => { const h = here(); if (!h || !h.d.seq.length) return; ownPress(); take(h, h.d.seq.length - 1); },
  'pal-clr': () => { const h = here(); if (!h || !h.d.seq.length) return; ownPress(); h.d.seq = []; SND.play('cardSlide'); render(); },
  'pal-from': el => { const h = here(), q = h && palGuesses(h.m)[Number(el.dataset.i)]; if (!q) return; ownPress(); h.d.seq = seqOf(palRecipe(q.m)); SND.play('pmSquirt'); haptic('tap'); render(); },
};
// Words on a color: dark on a light one, light on a dark one.
const onto = c => (c[0] * 0.299 + c[1] * 0.587 + c[2] * 0.114 < 125 ? '#fff' : 'var(--ink)');
const paints = m => PM_KEYS.filter(k => m[k]).map(k => `${m[k]} ${PM_PAINT[k].name.toLowerCase()}`).join(', ');
export function screen(sq, f, d, mini, view, locked, a, anim, won, wk, fresh, turn, g) {
  const c = palCfg(mini), s = a && a.pal ? a.pal : null, o = { view, locked, turn }, T = s ? paintTimes(s) : null, all = palGuesses(mini);
  const l = s || ((view || d) && mini.last ? mini.last : null), mine = !view && !locked && !s && !d;
  const dr = mine && draft && draft.key === keyOf(state.zoom, turn, mini) ? draft : null;
  const seq = l ? seqOf(l.m) : dr ? dr.seq : [], n = seq.length, m = counts(seq), mixed = l ? l.c : paintMix(m);
  const seen = s ? all.slice(0, -1) : all, top = seen.reduce((x, q) => (!x || q.pct > x.pct ? q : x), null);   // (while a guess plays, the closest is still the one before it)
  const mineBest = (p, gs) => gs.reduce((v, q) => (q.by === p ? Math.max(v, q.pct) : v), 0);
  const tal = p => {
    const now = mineBest(p, all), was = mineBest(p, seen), moved = s && now !== was, num = `${now}%`;
    return arcTally(p, o, `<span class="wtal">${gaugeBar({ goal: 100, now, was, at: T ? T.say : 0, ms: 300 })}<span class="npts" aria-label="${now ? `closest guess ${now}%` : 'no guess yet'}">${moved ? `<b class="bswap"><span class="tu" style="--u:${T.say}ms">${was}%</span><span class="tf" style="--f:${T.say}ms">${num}</span></b>` : `<b>${num}</b>`}</span></span>`);
  };
  const row = (q, i) => {
    const r = palRecipe(q.m), col = paintMix(r), late = s && i === all.length - 1;
    return `<button data-act="pal-from" data-i="${i}" ${late ? lateAt('palg', T.say, 'nw') : `class="palg${q === top ? ' top' : ''}"`}${mine ? '' : ' disabled'} aria-label="${NT(q.by)}: ${q.pct}% match, ${paints(r)}"><b class="palp" style="background:${rgb(col)};color:${onto(col)}">${q.pct}%</b><i class="pald">${seqOf(r).map(k => `<i style="background:${rgb(PM_PAINT[k].c)}"></i>`).join('')}</i></button>`;
  };
  const list = p => `<div class="pall ${p}"><div>${all.map((q, i) => (q.by === p ? row(q, i) : '')).join('')}</div></div>`;
  const art = paintTable({ seq, l, s, target: mini.t, mixed, squirts: c.squirts, preview: false, by: null, tap: mine ? 'pal-out' : null });
  const tried = mine && n > 0 && palTried(mini, mixed);
  let line = '<p class="pmline"></p>';
  if (l) {
    const pct = s ? `<b class="cnt" data-from="0" data-delay="${Math.round(T.side)}" data-ms="${PMT.count}">${l.pct}</b>` : `<b>${l.pct}</b>`, hit = l.pct >= c.need;
    const tail = hit ? ' · Square won!' : l.was && l.pct > l.was ? ' · closest yet' : '';
    line = `<p ${s ? lateAt('pmline ok', T.side) : 'class="pmline ok"'} role="status">${pct}% match${tail ? `<span ${s ? lateAt('pmtail', T.say) : 'class="pmtail"'}>${tail}</span>` : ''}</p>`;
  } else if (tried) line = '<p class="pmline note" role="status">Already guessed</p>';
  const pots = `<div class="pmpots">${PM_KEYS.map(k => pot(k, mine ? m[k] : 0, mine && n < c.squirts, 'pal-add')).join('')}</div>`, can = mine && n > 0;
  const btns = `<div class="cbtns three pmbtns"${view ? ' style="visibility:hidden" aria-hidden="true"' : ''}><button class="big" data-act="pal-undo"${can ? '' : ' disabled'}>Undo</button><button class="big" data-act="pal-clr"${can ? '' : ' disabled'}>Clear</button><button class="big pmgo" data-act="move" ${mv(can && !tried ? m : null)}${can && !tried ? '' : ' disabled'}>${tok(turn)}Mix!</button></div>`;
  const vars = T ? `--tm:${T.mixAt}ms;--tw:${PMT.swirl}ms;--tc:${T.col}ms;--tl:${PMT.slide}ms;--ts:${T.side}ms` : '';
  return `<div class="g-pal" style="${vars}"><div class="ctals two">${tal('X')}${tal('O')}</div><div class="palls">${list('X')}${list('O')}</div><div class="pmbox">${art}</div>${line}${pots}${btns}</div>`;
}
export function miniature(mini) {
  const top = palBest(mini), score = {}; for (const p of ['X', 'O']) { const q = palBest(mini, p); score[p] = q ? q.pct : 0; }
  const near = top ? `<rect class="tpalc" x="35" y="6" width="28" height="36" rx="5" fill="${rgb(paintMix(palRecipe(top.m)))}"/>` : '<rect class="tpalc no" x="35" y="6" width="28" height="36" rx="5"/>';
  const art = `<svg class="tpal" viewBox="0 0 68 48">${near}<rect class="tpalc" x="5" y="6" width="34" height="36" rx="5" fill="${rgb(mini.t)}"/></svg>`;
  return thumbArt(art, barRows(score, 100), 'tpalw col', `Palette Duel: closest guess X ${score.X}%, O ${score.O}%`);
}
export function moveText(f, who) { const l = f.pal; return !l ? `${who} took the square` : `${who} mixed a ${l.pct}% match`; }
// Paint Mix's own sounds (a squirt a dollop, the swirl, the slide, ticks as the match counts up), then the guess landing
// in its list: a ding for the closest yet, with a sparkle for a full match; a peg's tick otherwise.
export function sounds(f, add, won, mini, last) {
  const l = f.pal; if (!l) return;
  const T = paintTimes(l), n = paintSum(l.m);
  for (let i = 0; i < n; i++) add('pmSquirt', i * PMT.drop, 0.9 + (i + 1) * 0.05);
  add('pmSwirl', T.mixAt); add('cardSlide', T.col);
  for (let i = 0; i < 4; i++) add('rtTick', T.side + i * PMT.count / 4, 1 + i * 0.08);
  if (won) { add('ding', T.say); add('sparkle', T.say + 130); } else add(l.pct > l.was ? 'ding' : 'peg', T.say);
}
