// Daily games on screen (December 2026, docs/daily-games-design.md §2): "Your games" (Your turn, soonest deadline first;
// Their turn, the latest move first; Recent, finished in the last 14 days, with Rematch), the same rows at the top of the
// Play screen (up to three, then See all), the chooser a challenge opens (Live or Daily), and the line under the board in
// a daily game (whose turn, the day's clock, Next game). The list itself: net/daily.js.
import { dailyGroups, agoText, leftText, now } from '../../net/daily.js';
import { note } from '../../net/social.js';
import { esc } from '../app.js';
import { CHEV, toon } from '../art.js';

const back = (act, label, aria) => `<button class="back" data-act="${act}" aria-label="${aria || label}">${CHEV}${label}</button>`;
// A 3x3 of the board: who holds each square (the history snapshot's look, small).
const snap = sq => `<span class="dgsnap" aria-hidden="true">${String(sq || '.........').split('').slice(0, 9).map(c => `<i class="${c === 'X' ? 'X' : c === 'O' ? 'O' : ''}"></i>`).join('')}</span>`;
const score = (g) => { const s = String(g.sq || ''), me = s.split(g.side).length - 1, them = s.split(g.side === 'X' ? 'O' : 'X').length - 1; return `${me}–${them}`; };
const RES = { win: 'You won', loss: 'You lost', draw: 'Draw' };
export function gameRow(g, t = now()) {
  const sub = g.over ? `${RES[g.over.res] || 'Over'}${g.over.how === 'timeout' ? ' · missed turns' : g.over.how === 'resign' ? ' · resigned' : ''}`
    : g.turn === 'me' ? `<b class="dgurg${g.dl && g.dl - t < 2 * 3600000 ? ' low' : ''}">Your turn · ${leftText(g.dl ? g.dl - t : null)}</b>`
    : `Their turn · moved ${agoText(t, g.upd)}`;
  const warn = !g.over && g.turn === 'me' && g.miss >= 1 ? '<span class="dgwarn">1 miss: miss again and you lose</span>' : '';
  return `<div class="dgrow${g.turn === 'me' && !g.over ? ' mine' : ''}"><button class="dgopen" data-act="daily-open" data-id="${esc(g.id)}" aria-label="Your daily game against ${esc(g.oppName)}">
      ${snap(g.sq)}<span class="dgtx"><span class="dgnm"><i class="dgme ${g.side}" aria-hidden="true">${toon(g.side)}</i>vs ${esc(g.oppName)}</span><small>${sub}</small>${warn}</span><b class="dgsc">${score(g)}</b></button>
      ${g.over && g.opp ? `<button class="pk sopill" data-act="so-chdaily" data-uid="${esc(g.opp)}" data-name="${esc(g.oppName)}" aria-label="Rematch ${esc(g.oppName)}: a daily challenge">Rematch</button>` : ''}</div>`;
}
// The Play screen's section: what is waiting first, up to three rows, then See all.
export function playSection() {
  const g = dailyGroups(), rows = g.mine.concat(g.theirs);
  if (!rows.length && !g.done.length) return '';
  const top = rows.slice(0, 3);
  return `<div class="dgplay"><h3 class="hh"><span>Your games</span><small>${g.mine.length ? `your turn (${g.mine.length})` : ''}</small></h3>
    <div class="dglist">${top.length ? top.map(x => gameRow(x)).join('') : '<p class="sohint">No daily games running.</p>'}</div>
    <button class="link dgall" data-act="games">See all${rows.length + g.done.length > 3 ? ` (${rows.length + g.done.length})` : ''} ›</button></div>`;
}
export function renderGames() {
  const g = dailyGroups(), t = now();
  const sec = (title, list, empty) => `<h3 class="hh"><span>${title}</span><small>${list.length || ''}</small></h3><div class="dglist">${list.length ? list.map(x => gameRow(x, t)).join('') : `<p class="sohint">${empty}</p>`}</div>`;
  return `<main class="scr setup games-scr cc calm">
    <div class="bar">${back('play-go', 'Back', 'Back to Play')}<div class="ttl"><b>Your games</b><small>A day a move</small></div></div>
    <div class="setup-box" data-keep-scroll="games">
      ${sec('Your turn', g.mine, 'Nothing waiting on you.')}
      ${sec('Their turn', g.theirs, 'None.')}
      ${g.done.length ? sec('Recent', g.done, '') : ''}
      ${note ? `<p class="sonote" role="status">${esc(note)}</p>` : ''}
      <p class="sohint dgnew">Start one: Play a Friend, Challenge, Daily.</p>
      <button class="link dgall" data-act="friend-go">Play a Friend ›</button>
    </div></main>`;
}
