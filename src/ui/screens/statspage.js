// A player's stats page (December 2026): the sections under the record on a profile, mine or anyone's (ui/screens/
// profile.js renderProfile). Every number is counted by src/core/playerstats.js and kept by the server (users/{uid}/ps,
// copied to profiles/{uid}/ps); the squares per mini-game are the records kept since launch (users/{uid}/minis online,
// localStats/{uid}/minis vs Computer: ui/pstats.js viewMinis, "the old per-mini-game stats", on show again).
//   Mini-games: most and least played, best and worst by win % (squares won of squares claimed), then in-rotation results.
//   Board: a 3x3 heat map of the squares won at each position (deeper the more won; the win % under each count), the
//   square they open first most often, the square they most often win first.
//   Every section follows the record's tab (vs Human by default: users/{uid}/pso; vs Computer psl; All ps).
//   X and O (December 2026, Jared's ask): games played as X and as O, each with its W-L-D and win rate (the records by
//   side the server keeps: users/{uid}/sides, friend/sides, localStats/{uid}/sides; ui/pstats.js viewSides).
//   Winning lines (December 2026, Jared's ask): the board with every line won on drawn, thicker the more, and the lines
//   ranked with their share of the wins made by three in a row (ps.ln, ps.lw).
//   Highlights: comeback wins, match points converted, the best (and current) win streak, shutouts (won with no square lost).
import { LINES, LINE_NAMES, PS_KEYS, SQUARE_NAMES, miniPicks, statsView } from '../../core/playerstats.js';
import { esc } from '../app.js';
import { gameIcon, toon } from '../art.js';
import { hashSvg } from '../hash.js';
import { lineupNow } from '../lineup.js';
import { games as nGames, recText, viewMinis, viewSides, winPct } from '../pstats.js';

let allOpen = false;
export function toggleAllMinis() { allOpen = !allOpen; }
export function resetStatsPage() { allOpen = false; }

const pctText = p => (p == null ? '–' : p + '%');
// The tint of a heat-map cell: deeper green the more squares were won there, against the square won most; none unwon.
function heat(c, top) {
  if (!c.w || !top) return '';
  return `--hc: color-mix(in srgb, #2fa35a ${Math.round(18 + 72 * (c.w / top))}%, #fff)`;
}
// A line's two ends on the 300-unit board, a little past the outer squares' middles.
const C = i => [50 + 100 * (i % 3), 50 + 100 * Math.floor(i / 3)];
function lineEnds(k) {
  const [a, , c] = LINES[k], [x1, y1] = C(a), [x2, y2] = C(c), dx = (x2 - x1) / 200, dy = (y2 - y1) / 200;
  return [x1 - 22 * dx, y1 - 22 * dy, x2 + 22 * dx, y2 + 22 * dy];
}
// The board of winning lines: each line won on drawn in green, thicker and deeper the more wins it made; the top one inked.
function linesBoard(lines) {
  const top = lines.length ? lines[0].n : 0;
  const seg = (l, i) => {
    const [x1, y1, x2, y2] = lineEnds(l.k), f = l.n / top;
    const w = Math.round(8 + 18 * f), col = `color-mix(in srgb, #2fa35a ${Math.round(35 + 65 * f)}%, #fff)`;
    return `${i === 0 ? `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#161210" stroke-width="${w + 7}" stroke-linecap="round"/>` : ''}<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${col}" stroke-width="${w}" stroke-linecap="round"/>`;
  };
  return `<div class="stln">${hashSvg('sthash', 7)}<svg class="stlines" viewBox="0 0 300 300" aria-hidden="true">${lines.slice().reverse().map((l, j) => seg(l, lines.length - 1 - j)).join('')}</svg></div>`;
}
// A line's small picture for its row: the nine squares as dots, the line's three filled.
const lineIcon = k => `<svg class="stli" viewBox="0 0 30 30" aria-hidden="true">${[0, 1, 2, 3, 4, 5, 6, 7, 8].map(i => `<rect x="${1 + 10 * (i % 3)}" y="${1 + 10 * Math.floor(i / 3)}" width="8" height="8" rx="2" class="${LINES[k].includes(i) ? 'on' : ''}"/>`).join('')}</svg>`;
// u: the account's numbers (users/{uid}, or profiles/{uid} for someone else); loc: the vs Computer ones (localStats, or
// the profile's local/lminis). who: 'You' or their name.
// view: the record's tab, 'online' (vs Human), 'local' (vs Computer) or 'all'.
export function statsSections(u, loc, who, view = 'online') {
  u = u || {};
  const rows = viewMinis(u, loc, view);
  const mp = miniPicks(rows);
  const current = new Set(lineupNow().now);
  const inRotation = (mp?.all || []).filter(r => current.has(r.t))
    .sort((a, b) => b.won / b.n - a.won / a.n || b.n - a.n || a.name.localeCompare(b.name));
  const v = statsView(u[PS_KEYS[view] || 'ps']);
  const tile = (label, r, sub) => (r ? `<div class="sttile"><small>${label}</small>${gameIcon(r.t)}<b>${esc(r.name)}</b><span>${sub(r)}</span></div>` : `<div class="sttile none"><small>${label}</small><b>–</b></div>`);
  const allList = () => inRotation.length
    ? `<div class="stlist">${inRotation.map(r => `<div class="strow">${gameIcon(r.t)}<span class="stn">${esc(r.name)}</span><small>${r.won}-${r.lost}</small><span class="stbar" aria-label="${r.pct}% won"><i style="width:${r.pct}%"></i></span><b>${r.pct}%</b></div>`).join('')}</div>`
    : '<p class="sohint">No finished squares in the current lineup.</p>';
  const minis = mp ? `<div class="sttiles">${tile('Most played', mp.most, r => `${r.n} square${r.n === 1 ? '' : 's'}`)}${tile('Least played', mp.least, r => `${r.n} square${r.n === 1 ? '' : 's'}`)}${tile('Best', mp.best, r => `${r.pct}% won`)}${tile('Worst', mp.worst, r => `${r.pct}% won`)}</div>
      <button class="stall" data-act="st-all" aria-expanded="${allOpen}">All mini-games (${inRotation.length}) ${allOpen ? '▴' : '▾'}</button>
      ${allOpen ? allList() : ''}`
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
  const sd = viewSides(u, loc, view), sn = nGames(sd.X) + nGames(sd.O);
  const sideCard = p => { const r = sd[p], g = nGames(r); return `<div class="sttile stside" aria-label="As ${p}: ${g} game${g === 1 ? '' : 's'}, ${r.wins} won, ${r.losses} lost, ${r.draws} drawn, ${winPct(r)} won">${toon(p)}<small>As ${p}</small><b class="stbig">${g}</b><span>game${g === 1 ? '' : 's'} · ${recText(r)}</span><span class="stwr">${winPct(r)} won</span></div>`; };
  const sides = sn ? `<div class="sttiles">${sideCard('X')}${sideCard('O')}</div>` : '<p class="sohint">No games yet.</p>';
  const lines = v.lw ? `${linesBoard(v.lines)}
      <div class="stlist stlnl">${v.lines.map((l, i) => `<div class="strow">${lineIcon(l.k)}<span class="stn">${i + 1}. ${LINE_NAMES[l.k]}</span><small>${l.n}</small><span class="stbar" aria-label="${l.pct}% of line wins"><i style="width:${l.pct}%"></i></span><b>${l.pct}%</b></div>`).join('')}</div>`
    : '<p class="sohint">No wins by three in a row yet.</p>';
  const hl = (label, big, sub) => `<div class="sttile hl"><small>${label}</small><b class="stbig">${big}</b><span>${sub}</span></div>`;
  const highlights = v.n ? `<div class="sttiles">
      ${hl('Comebacks', v.cb, 'matches won from match point down')}
      ${hl('Match point', v.mp.n ? pctText(v.mp.pct) : '–', v.mp.n ? `${v.mp.w} of ${v.mp.n} closed out` : 'none yet')}
      ${hl('Win streak', v.best, `best · now ${v.cur}`)}
      ${hl('Shutouts', v.so, 'won without losing a square')}</div>`
    : '';
  return `<h3 class="hh"><span>X and O</span></h3>${sides}
    <h3 class="hh"><span>Mini-games</span></h3>${minis}
    <h3 class="hh"><span>Board</span></h3>${board}
    <h3 class="hh"><span>Winning lines</span></h3>${lines}
    ${highlights ? `<h3 class="hh"><span>Highlights</span></h3>${highlights}` : ''}`;
}
