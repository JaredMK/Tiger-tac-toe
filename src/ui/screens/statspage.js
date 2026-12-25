// A player's stats page (December 2026): the sections under the record on a profile, mine or anyone's (ui/screens/
// profile.js renderProfile). Every number is counted by src/core/playerstats.js and kept by the server (users/{uid}/ps,
// copied to profiles/{uid}/ps); the squares per mini-game are the records kept since launch (users/{uid}/minis online,
// localStats/{uid}/minis vs Computer: ui/pstats.js viewMinis, "the old per-mini-game stats", on show again).
//   Highlights (first, right under the rating history: Jared, December 2026): games played as X and as O, each with its
//   W-L-D and win rate (users/{uid}/sides, friend/sides, localStats/{uid}/sides; ui/pstats.js viewSides); every mini-game
//   won and lost; comeback wins, match points converted, the best (and current) win streak, shutouts.
//   Mini-games: most played, most won, best and worst by win % (squares won of squares claimed), the first pick (the
//   mini-game most often in the first square they open in a match: ps.og), and last, side by side, the worst and the nemesis
//   (most squares lost), all from the current lineup alone (Jared, December 2026); then every game played, In lineup and Out of lineup apart.
//   Board: a 3x3 heat map of the squares won at each position (deeper the more won; the win % under each count) or,
//   by its switch, of the win rate there (deeper the higher; the squares won of those claimed under it), the
//   square they open first most often, the square they most often win first.
//   Every section follows the record's tab (vs Human by default: users/{uid}/pso; vs Computer psl; All ps).
//   Winning lines (December 2026, Jared's ask): the board with every line won on drawn, thicker the more, and the lines
//   ranked with their share of the wins made by three in a row (ps.ln, ps.lw).
import { LINES, LINE_NAMES, PS_KEYS, SQUARE_NAMES, miniPicks, statsView } from '../../core/playerstats.js';
import { INFO } from '../../games/index.js';
import { esc } from '../app.js';
import { acct } from '../../net/accounts.js';
import { outLineup } from '../../net/releases.js';
import { gameIcon, toon } from '../art.js';
import { hashSvg } from '../hash.js';
import { lineupNow } from '../lineup.js';
import { games as nGames, recText, viewMinis, viewSides, winPct } from '../pstats.js';

let allOpen = false, heatBy = 'wins';   // the board's numbers: 'wins' or 'rate'
export function toggleAllMinis() { allOpen = !allOpen; }
export function setHeatBy(v) { heatBy = v === 'rate' ? 'rate' : 'wins'; }
export function resetStatsPage() { allOpen = false; heatBy = 'wins'; }

const pctText = p => (p == null ? '–' : p + '%');
// The tint of a heat-map cell, deeper green the higher f (0 to 1); none where nothing was won.
function heat(c, f) {
  if (!c.w) return '';
  return `--hc: color-mix(in srgb, #2fa35a ${Math.round(18 + 72 * f)}%, #fff)`;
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
  const current = new Set(lineupNow().now);
  const mp = miniPicks(rows.filter(r => current.has(r.t)));
  const byRate = (a, b) => b.won / b.n - a.won / a.n || b.n - a.n || a.name.localeCompare(b.name);
  // Out of lineup: every other game you finished squares in. On someone else's page only the games that were once in the
  // lineup (a game never released is the admin's alone to see).
  const every = (miniPicks(rows)?.all || []).slice().sort(byRate);
  const inL = every.filter(r => current.has(r.t)), outL = every.filter(r => !current.has(r.t) && (who === 'You' || acct.admin || outLineup[r.t]));
  const v = statsView(u[PS_KEYS[view] || 'ps']);
  const pick = v.picks.find(p => current.has(p.t) && INFO[p.t]);
  const tile = (label, r, sub) => (r ? `<div class="sttile"><small>${label}</small>${gameIcon(r.t)}<b>${esc(r.name).replace('/', '/<wbr>')}</b><span>${sub(r)}</span></div>` : `<div class="sttile none"><small>${label}</small><b>–</b></div>`);
  const listOf = l => `<div class="stlist">${l.map(r => `<div class="strow">${gameIcon(r.t)}<span class="stn">${esc(r.name)}</span><small>${r.won}-${r.lost}</small><span class="stbar" aria-label="${r.pct}% won"><i style="width:${r.pct}%"></i></span><b>${r.pct}%</b></div>`).join('')}</div>`;
  const allList = () => `<h4 class="stsub">In lineup (${inL.length})</h4>${inL.length ? listOf(inL) : '<p class="sohint">No finished squares in the current lineup.</p>'}
      ${outL.length ? `<h4 class="stsub">Out of lineup (${outL.length})</h4>${listOf(outL)}` : ''}`;
  const minis = inL.length || outL.length ? `<div class="sttiles">${tile('Most played', mp?.most, r => `${r.n} square${r.n === 1 ? '' : 's'}`)}${tile('Most won', mp?.won, r => `${r.won} won`)}${tile('Best', mp?.best, r => `${r.pct}% won`)}${tile('First pick', pick && Object.assign({ name: INFO[pick.t].name }, pick), r => `${Math.round((100 * r.n) / r.of)}% of matches`)}${tile('Worst', mp?.worst, r => `${r.pct}% won`)}${tile('Nemesis', mp?.nemesis, r => `${r.lost} lost`)}</div>
      <button class="stall" data-act="st-all" aria-expanded="${allOpen}">All mini-games (${inL.length + outL.length}) ${allOpen ? '▴' : '▾'}</button>
      ${allOpen ? allList() : ''}`
    : '<p class="sohint">No squares finished yet.</p>';
  // By wins, against the square won most; by win rate, between the lowest and highest rate (they sit close together).
  const rate = heatBy === 'rate', top = Math.max(1, ...v.heat.map(c => c.w));
  const rates = v.heat.filter(c => c.w).map(c => c.pct), lo = Math.min(...rates), span = Math.max(...rates) - lo;
  const depth = c => (rate ? (span ? (c.pct - lo) / span : 1) : c.w / top);
  const cell = (c, i) => `<div class="sthc${c.n ? '' : ' none'}" style="${heat(c, depth(c))}" aria-label="${SQUARE_NAMES[i]}: ${c.n ? `${c.w} won, ${c.pct}% of ${c.n}` : 'none finished'}">
      <b>${!rate ? c.w : c.n ? pctText(c.pct) : '–'}</b><small>${!c.n ? '' : rate ? `${c.w} of ${c.n}` : pctText(c.pct)}</small>${v.open && v.open.i === i ? '<i class="stmk op" title="Opens here most">Opens</i>' : ''}${v.first && v.first.i === i ? '<i class="stmk fw" title="Wins first here most">1st win</i>' : ''}</div>`;
  const by = (k, name) => `<button type="button" class="seg${heatBy === k ? ' on' : ''}" aria-pressed="${heatBy === k}" data-act="st-heat" data-v="${k}">${name}</button>`;
  const board = v.n ? `<p class="stsub">${rate ? 'Win rate' : 'Mini-games won'} in each square</p>
      <div class="rh-ranges sthby" role="group" aria-label="Board numbers">${by('wins', 'Wins')}${by('rate', 'Win rate')}</div>
      <div class="sthm">${hashSvg('sthash', 7)}${v.heat.map(cell).join('')}</div>
      <ul class="stfacts">
        <li><b>Opens with</b> ${v.open ? `${SQUARE_NAMES[v.open.i]} <small>(${v.open.pct}% of ${v.order} matches)</small>` : '<small>counting from now</small>'}</li>
        <li><b>Wins first</b> ${v.first ? `${SQUARE_NAMES[v.first.i]} <small>(${v.first.pct}%)</small>` : '<small>counting from now</small>'}</li>
      </ul>`
    : '<p class="sohint">No matches yet.</p>';
  const sd = viewSides(u, loc, view), sn = nGames(sd.X) + nGames(sd.O);
  const sideCard = p => { const r = sd[p], g = nGames(r); return `<div class="sttile stside" aria-label="As ${p}: ${g} game${g === 1 ? '' : 's'}, ${r.wins} won, ${r.losses} lost, ${r.draws} drawn, ${winPct(r)} won">${toon(p)}<small>As ${p}</small><b class="stbig">${g}</b><span>game${g === 1 ? '' : 's'} · <span class="strec">${recText(r)}</span></span><span class="stwr">${winPct(r)} won</span></div>`; };
  const lines = v.lw ? `${linesBoard(v.lines)}
      <div class="stlist stlnl">${v.lines.map((l, i) => `<div class="strow">${lineIcon(l.k)}<span class="stn">${i + 1}. ${LINE_NAMES[l.k]}</span><small>${l.n}</small><span class="stbar" aria-label="${l.pct}% of line wins"><i style="width:${l.pct}%"></i></span><b>${l.pct}%</b></div>`).join('')}</div>`
    : '<p class="sohint">No wins by three in a row yet.</p>';
  const hl = (label, big, sub) => `<div class="sttile hl"><small>${label}</small><b class="stbig">${big}</b><span>${sub}</span></div>`;
  const total = k => rows.reduce((t, r) => t + r[k], 0);   // every mini-game finished, in the lineup or out of it
  const highlights = sn || v.n || rows.length ? `<div class="sttiles">${sideCard('X')}${sideCard('O')}
      ${hl('Mini-games won', total('won'), 'squares ' + (who === 'You' ? 'you' : 'they') + ' claimed')}
      ${hl('Mini-games lost', total('lost'), 'squares claimed against ' + (who === 'You' ? 'you' : 'them'))}
      ${hl('Comebacks', v.cb, 'matches won from match point down')}
      ${hl('Match point', v.mp.n ? pctText(v.mp.pct) : '–', v.mp.n ? `${v.mp.w} of ${v.mp.n} closed out` : 'none yet')}
      ${hl('Win streak', v.best, `best · now ${v.cur}`)}
      ${hl('Shutouts', v.so, 'won without losing a square')}</div>`
    : '<p class="sohint">No games yet.</p>';
  return `<h3 class="hh"><span>Highlights</span></h3>${highlights}
    <h3 class="hh"><span>Mini-games</span></h3>${minis}
    <h3 class="hh"><span>Board</span></h3>${board}
    <h3 class="hh"><span>Winning lines</span></h3>${lines}`;
}
