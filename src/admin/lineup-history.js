import { lineupTimeline } from '../core/lineup-timeline.js';

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const shortDate = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric' });
const fullDate = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric', year: 'numeric' });
const date = at => `<time datetime="${new Date(at).toISOString()}">${fullDate.format(at)}</time>`;
const ballotKind = kind => kind === 'add' ? 'Coming in' : 'Leaving';
const ballotLabel = b => `Week of ${date(b.at)} · ${ballotKind(b.kind)}`;
const percent = fraction => (100 * fraction).toFixed(4) + '%';

function timeRange(rows, now) {
  let start = now - 28 * 86400000, end = now;
  for (const row of rows) {
    for (const p of row.periods) start = Math.min(start, p.start ?? start, p.end ?? start);
    for (const b of row.ballots) start = Math.min(start, b.at);
    for (const b of row.plannedBallots) end = Math.max(end, b.at);
  }
  // Leave space between the last saved plan and the right-hand date label.
  if (end > now) end += (end - start) * .04;
  return { start, end, pos: at => percent(Math.max(0, Math.min(1, (at - start) / (end - start)))) };
}

function axis(range) {
  const ticks = [0, .25, .5, .75, 1].map((fraction, i) =>
    `<span class="lhtick lhtick-${i}" style="left:${percent(fraction)}">${shortDate.format(range.start + (range.end - range.start) * fraction)}</span>`);
  return `<div class="lhaxis" aria-hidden="true">${ticks.join('')}</div>`;
}

function track(row, now, range) {
  const { pos } = range;
  const bars = row.periods.map(p => {
    if (p.start === null || p.end === null && !p.current) {
      // A single known date gets a point, not a bar extending into the unknown.
      return `<span class="lhend" style="left:${pos(p.start ?? p.end ?? now)}"></span>`;
    }
    return `<span class="lhbar" style="left:${pos(p.start)};right:calc(100% - ${pos(p.end ?? now)})"></span>`;
  });
  const mark = (b, planned) => `<span class="lhmarker lh${b.kind === 'add' ? 'add' : 'leave'}${planned ? ' lhplanned' : ''}" style="left:${pos(b.at)}" title="${planned ? 'Planned · ' : ''}${ballotKind(b.kind)} · Week of ${fullDate.format(b.at)}"></span>`;
  return `<div class="lhtrack" aria-hidden="true"><span class="lhtoday" style="left:${pos(now)}"></span>${bars.join('')}${row.ballots.map(b => mark(b, false)).join('')}${row.plannedBallots.map(b => mark(b, true)).join('')}</div>`;
}

function lineupLabel(row) {
  if (row.live) return row.enteredAt === null ? 'Live · start date unknown' : `Live since ${date(row.enteredAt)}`;
  return row.removedAt === null ? 'No removal date recorded' : `Removed ${date(row.removedAt)}`;
}

function periodLabel({ start, end, current }) {
  if (start === null) return end === null ? 'Live · start date unknown' : `Start date unknown · removed ${date(end)}`;
  if (current) return `${date(start)}–present`;
  return end === null ? `${date(start)} · removal date unknown` : `${date(start)}–${date(end)}`;
}

function gameRow(row, name, now, range) {
  const latest = row.ballots.at(-1), prior = row.ballots.filter(b => b.week !== latest?.week).reverse();
  const kinds = row.ballots.filter(b => b.week === latest?.week).map(b => ballotKind(b.kind)).join(' and ');
  const ballot = latest ? `Latest ballot · Week of ${date(latest.at)} · ${kinds}` : 'No ballot recorded';
  const spacing = row.nextBallotAt === null ? '' :
    `<span${now < row.nextBallotAt ? ' class="lhwait"' : ''}>Earliest return · Week of ${date(row.nextBallotAt)}</span>`;
  const details = [
    row.periods.length && (!row.live || row.periods.length > 1) ? ['Recorded lineup periods', row.periods.slice().reverse().map(periodLabel)] : null,
    prior.length ? ['Earlier ballots', prior.map(ballotLabel)] : null,
    row.plannedBallots.length ? ['Saved future ballots', row.plannedBallots.map(ballotLabel)] : null,
  ].filter(Boolean);
  return `<li class="lhgame" data-lh-name="${esc(name)}">
    <div class="lhidentity"><b><a href="#games/${encodeURIComponent(row.type)}">${esc(name)}</a></b><span>${lineupLabel(row)}</span></div>
    <div class="lhdata">${track(row, now, range)}
      <div class="lhsummary"><span>${ballot}</span>${spacing}</div>
      ${details.length ? `<details class="lhdetails"><summary>More history</summary>${details.map(([label, list]) =>
        `<p>${label}</p><ul>${list.map(item => `<li>${item}</li>`).join('')}</ul>`).join('')}</details>` : ''}
    </div></li>`;
}

export function lineupHistoryPage(sources, names, now) {
  const rows = lineupTimeline({ ...sources, types: Object.keys(names), now })
    .sort((a, b) => names[a.type].localeCompare(names[b.type]));
  const range = timeRange(rows, now);
  const groups = [
    ['Currently live', rows.filter(r => r.live)],
    ['Previously live', rows.filter(r => !r.live && r.periods.length)],
    ['Outside the lineup · no recorded live period', rows.filter(r => !r.live && !r.periods.length)],
  ];
  const section = ([label, games]) => `<section class="lhgroup" data-lh-group>
    <div class="lhaxisrow"><h3>${label}</h3>${axis(range)}</div>
    <ul class="lhgames">${games.map(row => gameRow(row, names[row.type], now, range)).join('')}</ul></section>`;
  const partial = Object.values(sources).includes(undefined);
  return `<section class="card ctl lhhistory" aria-label="Game lineup timeline">
    <p class="note">Compare the global lineup and ballots before choosing games. Earliest return is three weeks from the start of a game’s latest ballot, whether it won or lost.</p>
    <p class="note">Dates use New York time. Earlier lineup changes and ballot appearances may be missing from the records.</p>
    ${partial ? '<p class="note warn" role="status">Some history could not be loaded. Refresh to try again.</p>' : ''}
    <label class="lhfilter">Find a game <input id="lineupGameFilter" type="search" autocomplete="off" aria-controls="lineupGameRows"></label>
    <div class="lhlegend" aria-label="Timeline legend">
      <span><i class="lhbar" aria-hidden="true"></i> Live period</span>
      <span><i class="lhend" aria-hidden="true"></i> Missing start or end date</span>
      <span><i class="lhmarker lhadd" aria-hidden="true"></i> Coming in ballot</span>
      <span><i class="lhmarker lhleave" aria-hidden="true"></i> Leaving ballot</span>
      <span><i class="lhmarker lhadd lhplanned" aria-hidden="true"></i> Saved future ballot</span>
      <span><i class="lhtoday" aria-hidden="true"></i> Today</span>
    </div>
    <div id="lineupGameRows">${groups.filter(([, games]) => games.length).map(section).join('')}</div>
    <p class="note" data-lh-empty role="status" hidden>No matching games.</p>
  </section>`;
}

export function filterLineupHistory(app, value) {
  const query = value.trim().toLocaleLowerCase();
  let found = false;
  for (const group of app.querySelectorAll('[data-lh-group]')) {
    let matches = false;
    for (const row of group.querySelectorAll('[data-lh-name]')) {
      row.hidden = !row.dataset.lhName.toLocaleLowerCase().includes(query);
      matches ||= !row.hidden;
    }
    group.hidden = !matches;
    found ||= matches;
  }
  app.querySelector('[data-lh-empty]').hidden = found;
}
