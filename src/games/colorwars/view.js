// Color Wars: the screen, the miniature, the move's words and sounds.
// The field is a dark tray of n by n wells; a circle is a disc in its player's colour with its dots as pips. The
// mover's own circles are the buttons. A move (rules.js CW) is played from its flash alone: the field as it was
// (`pre`), the tapped circle's new dot popping in (CW.pop), then the chain wave by wave (CW.wave each): the circles
// of a wave burst (a ring, the well left empty), a dot flies from each to every neighbour, and as they land the
// neighbours show their new dots, a captured one turning over to the mover's colour. Each well holds its looks over
// the move as layers, one on show at a time (from --a to --b ms); the counts change as the last wave lands. All of
// it is timed from the move's event (the stylesheet's [colorwars] block), nothing from a render.
// The miniature: the field with its circles (bigger for more dots), over each player's circles as a bar.
import { CW, cwCount, cwMs, cwNbrs, cwReplay } from './rules.js';
import { mv } from '../../ui/app.js';
import { lateAt } from '../../ui/progress.js';
import { thumbArt } from '../../ui/thumbs.js';
import { barRows, ptsTally } from '../../ui/tok.js';

export const ownLine = true;
// Where the pips sit on a disc (a viewBox of -10..10), by how many there are.
const PIPS = { 1: [[0, 0]], 2: [[-3, 0], [3, 0]], 3: [[0, -3.2], [-3.2, 2.4], [3.2, 2.4]], 4: [[-3, -3], [3, -3], [-3, 3], [3, 3]], 5: [[-3.4, -3.4], [3.4, -3.4], [0, 0], [-3.4, 3.4], [3.4, 3.4]] };
const disc = (p, d) => `<svg class="cwd ${p}" viewBox="-10 -10 20 20" aria-hidden="true"><circle class="cwb" r="8.3"/>${(PIPS[Math.max(1, Math.min(5, d))] || []).map(([a, b]) => `<circle class="cwp" cx="${a}" cy="${b}" r="1.75"/>`).join('')}</svg>`;
// A move's looks, well by well: [{ a: from (ms), own, dots }] in order, from the field before it through every wave.
export function cwLayers(s) {
  const r = cwReplay(s), pre = r.pre, cells = s.n * s.n;
  const lay = Array.from({ length: cells }, (_, k) => [{ a: 0, own: pre.own[k], dots: pre.dots[k] + (k === s.at ? 1 : 0) }]);
  const put = (k, a, own, dots) => { const L = lay[k], last = L[L.length - 1]; if (last.a === a) { last.own = own; last.dots = dots; } else if (last.own !== own || last.dots !== dots) L.push({ a, own, dots }); };
  r.waves.forEach((w, i) => {
    const t = CW.pop + i * CW.wave, final = i === r.waves.length - 1;
    for (const k of w.b) put(k, t, null, 0);
    for (const k of w.got) put(k, t + CW.wave, final ? r.own[k] : w.own[k], final ? r.dots[k] : w.dots[k]);
  });
  return { lay, waves: r.waves };
}
export function screen(sq, f, d, mini, view, locked, a, anim, won, wk, fresh, turn, g) {
  const n = mini.n, s = a && a.cw ? a.cw : null, o = { view, locked, turn }, end = s ? cwMs(s) : 0;
  const by = s ? s.by : turn, goal = mini.goal > 0 ? mini.goal : n * n, now = { X: cwCount(mini.own, 'X'), O: cwCount(mini.own, 'O') };
  const tal = p => ptsTally(p, o, goal, now[p], s ? s.from[p] : null, end);
  const cellAt = k => `style="grid-area:${Math.floor(k / n) + 1}/${(k % n) + 1}"`, where = k => `Row ${Math.floor(k / n) + 1}, column ${(k % n) + 1}`, say = (own, dots) => (own ? `${own}, ${dots} dot${dots === 1 ? '' : 's'}` : 'empty');
  let cells = '', over = '';
  if (s) {
    const { lay, waves } = cwLayers(s);
    cells = lay.map((L, k) => {
      const last = L[L.length - 1];
      const layers = L.map((l, i) => {
        if (!l.own) return '';
        const b = i < L.length - 1 ? L[i + 1].a : null, prev = i ? L[i - 1] : null;
        const how = !i ? (k === s.at ? ' tap' : '') : prev.own && prev.own !== l.own ? ' in flip' : ' in';
        return `<i class="cwl${how}${b != null ? ' out' : ''}" style="--a:${l.a}ms${b != null ? `;--b:${b}ms` : ''}">${disc(l.own, l.dots)}</i>`;
      }).join('');
      return `<div class="cwc" ${cellAt(k)} role="img" aria-label="${where(k)}: ${say(last.own, last.dots)}">${layers}</div>`;
    }).join('');
    waves.forEach((w, i) => {
      const t = CW.pop + i * CW.wave;
      for (const k of w.b) {
        const at = `grid-area:${Math.floor(k / n) + 1}/${(k % n) + 1}`;
        over += `<i class="cwring ${s.by}" style="${at};--a:${t}ms"></i>`;
        for (const j of cwNbrs(n, k)) over += `<i class="cwfly ${s.by}" style="${at};--a:${t}ms;--dc:${(j % n) - (k % n)};--dr:${Math.floor(j / n) - Math.floor(k / n)}"></i>`;
      }
    });
  } else {
    const rest = mini.last, live = !view && !d;
    cells = mini.own.map((v, k) => {
      const mark = rest && rest.at === k && v ? ' last' : '';
      if (v && v === turn && live) return `<button class="cwc can ${v}${mark}" ${cellAt(k)} data-act="move" ${mv(k)} aria-label="${where(k)}: ${say(v, mini.dots[k])}. Add a dot"${locked ? ' disabled' : ''}><i class="cwl">${disc(v, mini.dots[k])}</i></button>`;
      return `<div class="cwc${mark}" ${cellAt(k)} role="img" aria-label="${where(k)}: ${say(v, mini.dots[k])}">${v ? `<i class="cwl">${disc(v, mini.dots[k])}</i>` : ''}</div>`;
    }).join('');
  }
  const l = s || ((view || d) ? mini.last : null), words = !l || !l.w ? '' : l.w > 1 ? `Chain ×${l.w}!` : 'Burst!';
  const line = s ? `<p ${lateAt('cwline', CW.pop + CW.wave)} role="status">${words}</p>` : `<p class="cwline">${words}</p>`;
  return `<div class="g-cw pc-${by}"><div class="ctals two">${tal('X')}${tal('O')}</div><div class="cwbox"><div class="cwboard${s ? ' play' : ''}" style="--n:${n};--pp:${CW.pop}ms;--wv:${CW.wave}ms">${cells}${over}</div></div>${line}</div>`;
}
// The miniature: the field with its circles (each a disc in its player's colour, bigger for more dots), over each player's circles as a bar.
export function miniature(mini, final) {
  const n = mini.n, c = 40 / n, cx = cwCount(mini.own, 'X'), co = cwCount(mini.own, 'O'), goal = mini.goal > 0 ? mini.goal : n * n;
  let wells = '', discs = '';
  mini.own.forEach((v, k) => {
    const x = (2 + (k % n + 0.5) * c).toFixed(1), y = (2 + (Math.floor(k / n) + 0.5) * c).toFixed(1);
    wells += `<circle class="tcww" cx="${x}" cy="${y}" r="${(c * 0.4).toFixed(1)}"/>`;
    if (v) discs += `<circle class="tcwd ${v}" cx="${x}" cy="${y}" r="${(c * (0.2 + 0.07 * Math.min(3, mini.dots[k]))).toFixed(1)}"/>`;
  });
  const art = `<svg class="tcws" viewBox="0 0 44 44" aria-hidden="true"><rect class="tcwb" x="1" y="1" width="42" height="42" rx="5"/>${wells}${discs}</svg>`;
  return thumbArt(art, barRows({ X: cx, O: co }, goal), 'tcwv col', `Color Wars: X ${cx} circles, O ${co}, first to ${goal}`);
}
export function moveText(f, who) { const s = f.cw; return s && s.w ? `${who} set off ${s.w === 1 ? 'a burst' : `a chain of ${s.w} bursts`}` : `${who} added a dot`; }
// The dot's pop, then each wave's burst (climbing in pitch wave by wave) and, as its dots land, a tick where a circle was taken.
export function sounds(f, add, won, mini, last) {
  const s = f.cw; if (!s) return;
  add('cwDot', 0);
  if (!s.w) return;
  const r = cwReplay(s);
  let own = r.pre.own;
  r.waves.forEach((w, i) => {
    const rate = Math.min(2.2, 1 + i * 0.12);
    add('cwBurst', CW.pop + i * CW.wave, rate);
    if (w.got.some(k => own[k] && own[k] !== s.by)) add('cwTake', CW.pop + (i + 1) * CW.wave, rate);
    own = w.own;
  });
}
