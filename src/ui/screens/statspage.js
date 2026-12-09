// A player's stats page (December 2026): the sections under the record on a profile, mine or anyone's (ui/screens/
// profile.js renderProfile). Every number is counted by src/core/playerstats.js and kept by the server (users/{uid}/ps,
// copied to profiles/{uid}/ps); the squares per mini-game are the records kept since launch (users/{uid}/minis online,
// localStats/{uid}/minis vs Computer: ui/pstats.js viewMinis, "the old per-mini-game stats", on show again).
//   Mini-games: most and least played, best and worst by win % (squares won of squares claimed), then every game.
//   Board: a 3x3 heat map of the squares won at each position (deeper the more won; the win % under each count), the
//   square they open first most often, the square they most often win first.
//   Every section follows the record's tab (vs Human by default: users/{uid}/pso; vs Computer psl; All ps).
//   Highlights: comeback wins, match points converted, the best (and current) win streak.
import { PS_KEYS, SQUARE_NAMES, miniPicks, statsView } from '../../core/playerstats.js';
import { esc } from '../app.js';
import { gameIcon } from '../art.js';
import { hashSvg } from '../hash.js';
import { viewMinis } from '../pstats.js';

let allOpen = false;
export function toggleAllMinis() { allOpen = !allOpen; }
export function resetStatsPage() { allOpen = false; }

const pctText = p => (p == null ? '–' : p + '%');
// The tint of a heat-map cell: deeper green the more squares were won there, against the square won most; none unwon.
function heat(c, top) {
  if (!c.w || !top) return '';
  return `--hc: color-mix(in srgb, #2fa35a ${Math.round(18 + 72 * (c.w / top))}%, #fff)`;
}
// u: the account's numbers (users/{uid}, or profiles/{uid} for someone else); loc: the vs Computer ones (localStats, or
// the profile's local/lminis). who: 'You' or their name.
// view: the record's tab, 'online' (vs Human), 'local' (vs Computer) or 'all'.
export function statsSections(u, loc, who, view = 'online') {
  u = u || {};
  const rows = viewMinis(u, loc, view);
  const mp = miniPicks(rows);
  const v = statsView(u[PS_KEYS[view] || 'ps']);
  const tile = (label, r, sub) => (r ? `<div class="sttile"><small>${label}</small>${gameIcon(r.t)}<b>${esc(r.name)}</b><span>${sub(r)}</span></div>` : `<div class="sttile none"><small>${label}</small><b>–</b></div>`);
  const minis = mp ? `<div class="sttiles">${tile('Most played', mp.most, r => `${r.n} square${r.n === 1 ? '' : 's'}`)}${tile('Least played', mp.least, r => `${r.n} square${r.n === 1 ? '' : 's'}`)}${tile('Best', mp.best, r => `${r.pct}% won`)}${tile('Worst', mp.worst, r => `${r.pct}% won`)}</div>
      <button class="link stall" data-act="st-all" aria-expanded="${allOpen}">All mini-games (${mp.all.length}) ${allOpen ? '▴' : '▾'}</button>
      ${allOpen ? `<div class="stlist">${mp.all.map(r => `<div class="strow">${gameIcon(r.t)}<span class="stn">${esc(r.name)}</span><small>${r.won}-${r.lost}</small><span class="stbar" aria-label="${r.pct}% won"><i style="width:${r.pct}%"></i></span><b>${r.pct}%</b></div>`).join('')}</div>` : ''}`
    : '<p class="sohint">No squares finished yet.</p>';
  const top = Math.max(0, ...v.heat.map(c => c.w));
  const cell = (c, i) => `<div class="sthc${c.n ? '' : ' none'}" style="${heat(c, top)}" aria-label="${SQUARE_NAMES[i]}: ${c.n ? `${c.w} won, ${c.pct}% of ${c.n}` : 'none finished'}">
      <b>${c.w}</b><small>${c.n ? pctText(c.pct) : ''}</small>${v.open && v.open.i === i ? '<i class="stmk op" title="Opens here most">Opens</i>' : ''}${v.first && v.first.i === i ? '<i class="stmk fw" title="Wins first here most">1st win</i>' : ''}</div>`;
  const board = v.n ? `<div class="sthm">${hashSvg('sthash', 7)}${v.heat.map(cell).join('')}</div>
      <ul class="stfacts">
        <li><b>Opens with</b> ${v.open ? `${SQUARE_NAMES[v.open.i]} <small>(${v.open.pct}% of ${v.order} matches)</small>` : '<small>counting from now</small>'}</li>
        <li><b>Wins first</b> ${v.first ? `${SQUARE_NAMES[v.first.i]} <small>(${v.first.pct}%)</small>` : '<small>counting from now</small>'}</li>
      </ul>`
    : '<p class="sohint">No matches yet.</p>';
  const hl = (label, big, sub) => `<div class="sttile hl"><small>${label}</small><b class="stbig">${big}</b><span>${sub}</span></div>`;
  const highlights = v.n ? `<div class="sttiles three">
      ${hl('Comebacks', v.cb, v.cbn ? `of ${v.cbn} match${v.cbn === 1 ? '' : 'es'} from match point down` : 'none yet')}
      ${hl('Match point', v.mp.n ? pctText(v.mp.pct) : '–', v.mp.n ? `${v.mp.w} of ${v.mp.n} closed out` : 'none yet')}
      ${hl('Win streak', v.best, `best · now ${v.cur}`)}</div>
      <p class="stnote">Comeback: won after the other side reached match point first. Match point: reached it first, then won.</p>`
    : '';
  return `<h3 class="hh"><span>Mini-games</span></h3>${minis}
    <h3 class="hh"><span>Board</span></h3>${board}
    ${highlights ? `<h3 class="hh"><span>Highlights</span></h3>${highlights}` : ''}`;
}
