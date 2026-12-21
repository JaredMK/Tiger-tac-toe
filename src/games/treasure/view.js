// All motion is a function of a settled flash. This view never sees or needs
// the private lock state, including for a move played back on the next day.
import { toon } from '../../ui/art.js';
import { mv, state, esc, REDUCED } from '../../ui/app.js';
import { keyNames, keyArt, keyTip, chest, cavern } from './art.js';
import { prizeById } from './prizes.js';
import { prizeArt } from './prize-art.js';

const gags = { clunk: 'CLUNK!', trombone: 'Womp womp…', raspberry: 'Pffft!', bend: 'BOING!' };
const gagSounds = { clunk: 'tkClunk', trombone: 'tkSad', raspberry: 'tkRasp', bend: 'tkBend' };
let attemptId = 0;
const winner = l => l.auto == null ? l.by : l.by === 'X' ? 'O' : 'X';
export const ownLine = true;
export const drawAt = f => (f.treasure?.t.end || 680) - 260;
export function sounds(f, add) {
  const l = f.treasure;
  if (!l) return;
  const { insert, result, open } = l.t, pace = Math.min(1.65, 1 + .066 * (l.tryNo - 1));
  add('tkSlide', 0);
  add('tkTurn', insert);
  for (let t = 120; t < result - 95; t += Math.round(480 / pace)) add('tkBeat', t, pace);
  if (l.wrong) add(gagSounds[l.wrong], result);
  if (l.auto != null) { add('tkSlide', open - 1000); add('tkTurn', open - 400); }
  if (l.prize) {
    add('tkOpen', open); add('tkCoins', open + 300);
    if (l.rare) { add('tkRare', open + 600); add('tkCoins', open + 1250); }
  }
}
export function moveText(f, who) {
  const l = f.treasure;
  return !l ? '' : l.auto != null ? 'The last key opened it!' : l.prize ? `${who} opened the chest!` : `${who} tried the ${keyNames[l.key].toLowerCase()} key`;
}

// The hooks fill the lower 44% in two rows. The flight below uses the same
// source positions, but seats by the shaft tip instead of the key's centre.
function hooks(m, l, moving, disabled) {
  const keys = m.order, count = Math.ceil(keys.length / 2);
  return keys.map((id, i) => {
    const row = i < count ? 0 : 1, col = i % count + (row && keys.length % 2 ? .5 : 0);
    const flight = moving && (id === l.key || id === l.auto), auto = flight && id === l.auto;
    const gone = !flight && (m.used.includes(id) || id === l?.auto);
    const style = `left:${col * 100 / count}%;width:${100 / count}%;top:${56 + row * 22}%`;
    const hook = '<i class="tkpeg"></i>';
    if (gone) return `<div class="tkslot gone" style="${style}">${hook}</div>`;
    const act = flight ? ` fly${auto ? ' auto' : l.wrong ? ' jam ' + l.wrong : ''}` : '';
    return `<button class="tkslot${act}" style="${style}" data-act="move" ${mv(id)} aria-label="${keyNames[id]} key"${disabled ? ' disabled' : ''}>${hook}
      ${flight ? '' : `<span class="tkflight"><span class="tktwist"><span class="tktoss">${keyArt(id)}</span></span></span>`}</button>`;
  }).join('');
}
// The key's tip meets the centre of the keyhole, then its shaft slides behind
// the lock face. The bow stays outside and turns around the seated shaft.
function attempts(m, l, moving) {
  if (!moving) return '';
  const count = Math.ceil(m.order.length / 2);
  return [l.key, l.auto].filter(k => k != null).map((id, n) => {
    const i = m.order.indexOf(id), row = i < count ? 0 : 1, col = i % count + (row && m.order.length % 2 ? .5 : 0);
    const clip = 'tk-lock-' + (++attemptId);
    const key = keyArt(id).replace('<svg ', '<svg x="-28" y="-26" width="56" height="118" ');
    const x = (col + .5) * 100 / count - 50, y = 56 + row * 22 + 20 - 27;
    return `<div class="tkattempt${n ? ' auto' : l.wrong ? ' jam ' + l.wrong : ''}" style="--fromx:${x}cqw;--fromy:${y}cqh;--rackscale:${Math.min(1.8,10.4 / count).toFixed(3)}">
      <div class="tkapproach"><svg viewBox="-110 -85 220 170" aria-hidden="true">
        <defs><clipPath id="${clip}"><rect x="-220" y="-150" width="220" height="300"/></clipPath></defs>
        <g class="tkattempt-result"><g clip-path="url(#${clip})"><g class="tkattempt-turn">
          <g class="tkattempt-advance"><g transform="translate(-${keyTip(id)} 0) rotate(-90)">${key}</g></g>
        </g></g></g>
        <ellipse class="tkinsertion-rim" cx="0" cy="0" rx="2" ry="7" fill="var(--line)"/>
      </svg></div></div>`;
  }).join('');
}
function loot(l) {
  if (!l.prize) return '';
  const prize = prizeById(l.prize);
  const pieces = Array.from({ length: l.rare ? 42 : 23 }, (_, i) => {
    const x = ((i * 17) % 23 - 11) * 3.9, y = -12 - i * 19 % 26;
    return `<i class="tkbit${i % 3 === 0 ? ' coin' : ''}" style="--x:${x}cqw;--y:${y}cqh;--lag:${i * 37}ms;--spin:${i % 2 ? 570 : -470}deg"></i>`;
  }).join('');
  const human = state.online?.me || (state.cpu === 'O' ? 'X' : state.cpu === 'X' ? 'O' : null);
  const lost = human && human !== winner(l);
  const rays = Array.from({ length: 16 }, (_, i) => `<path d="M0 0L-30-250H30Z" transform="rotate(${22.5 * i})"/>`).join('');
  return `<div class="tkloot">
    <svg class="tkshine" viewBox="-180 -140 360 280" aria-hidden="true"><g fill="var(--panel)">${rays}</g></svg>
    ${pieces}<svg class="tkprize" viewBox="0 0 100 100" aria-hidden="true">${prizeArt(l.prize)}</svg>
    <b class="tkbanner${prize.name.length > 16 ? ' long' : ''}">${esc(prize.name)}</b>
    ${lost ? '<b class="tkclose">So close…</b>' : ''}</div>`;
}

export function screen(sq, f, d, m, view, locked, a, anim, won, wk, fresh, turn) {
  // A draw has already dealt a fresh chest. Animate the outgoing rack.
  if (a?.drawn) m = a.drawn;
  const l = a?.treasure || d?.treasure || (view && m.last?.prize ? m.last : null), moving = !!a?.treasure && !REDUCED;
  const next = m.v >= 2 ? turn : m.next;
  const waiting = !l && next && (turn !== next || (state.online && state.online.me !== next));
  const n = m.order.length - m.used.length + (moving ? 1 : 0), heat = (m.order.length - n) / (m.order.length - 1);
  const t = l?.t, timing = t ? `--in:${t.insert}ms;--res:${t.result}ms;--open:${t.open}ms;` : '';
  const title = waiting ? `${next} picks next` : `${n} keys left`;
  const className = ['g-treasure', l ? moving ? 'moving' : 'still' : 'idle', l?.wrong || '', l?.prize ? 'opening' : '', l?.rare ? 'rare' : ''].join(' ');
  return `<div class="${className}" style="${timing}--heat:${Math.round(heat * 100)}%;--beat:${Math.round(2600 - 1950 * heat)}ms;--shake:${(1 + 4 * heat).toFixed(2)}deg">
    ${cavern()}<div class="tkshelf"></div>
    <div class="tkcast">${toon('X')}${toon('O')}</div>
    <div class="tksafe"><div class="tkchest"><svg viewBox="0 0 220 150" aria-hidden="true">${chest()}</svg></div></div>
    ${!l ? `<b class="tksign">${title}</b>` : ''}
    ${l?.wrong ? `<b class="tkgag">${gags[l.wrong]}</b>` : ''}
    ${l?.prize ? loot(l) : ''}
    ${hooks(m, l, moving, !!(locked || waiting || l || view))}
    ${attempts(m, l, moving)}
  </div>`;
}
export function miniature(m) {
  const left = m.order.length - m.used.length;
  const line = Array.from({ length: left }, (_, i) => `<path transform="translate(${(i - (left - 1) / 2) * 8} 0)" d="M0 3v7h2M0 7h2M0-2a2.5 2.5 0 1 0 .01 0" fill="none" stroke="var(--line)" stroke-width="1.7" stroke-linecap="round"/>`).join('');
  return `<svg viewBox="0 0 100 60" aria-label="${left} keys left" class="tktile">
    <g transform="translate(18 0) scale(.29)">${chest()}</g>
    <g transform="translate(50 47)">${line}</g></svg>`;
}
