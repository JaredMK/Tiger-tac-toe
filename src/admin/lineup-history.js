import { lineupTimeline } from '../core/lineup-timeline.js';
import { VOTE_KINDS, votePlan, voteTimes, weekOk } from '../core/votes.js';

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const shortDate = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric' });
const fullDate = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric', year: 'numeric' });
const date = at => `<time datetime="${new Date(at).toISOString()}">${fullDate.format(at)}</time>`;
const ballotKind = kind => kind === 'add' ? 'Coming in' : 'Leaving';
const ballotLabel = b => `Week of ${date(b.at)} · ${ballotKind(b.kind)}`;
const percent = fraction => (100 * fraction).toFixed(4) + '%';

const knownAt = (at, now) => Number.isSafeInteger(at) && at > 0 && at <= now;
const gameId = value => typeof value === 'string' && /^[a-z0-9-]{2,16}$/.test(value);

function archivedVotes(log, now) {
  const byWeek = new Map();
  for (const event of Object.values(log || {})) {
    if (!knownAt(event?.at, now) || (event.what !== 'closed' && event.what !== 'live')) continue;
    const week = byWeek.get(event.wk) || {};
    if (!week[event.what] || event.at > week[event.what].at) week[event.what] = event;
    byWeek.set(event.wk, week);
  }
  return byWeek;
}

function ballotEntry(kind, plan, saved, archive, appearances, time, sources, names, now) {
  const pastOpening = time.open <= now;
  const result = gameId(saved?.win) ? saved : archive?.closed?.[kind];
  const applied = archive?.live?.did?.find?.(change => change?.what === (kind === 'add' ? 'released' : 'left') && gameId(change.type));
  const winner = pastOpening && (gameId(result?.win) ? result.win : applied?.type);
  const finalPair = votePlan({ [kind]: result })?.[kind];
  // Older results put numerical counts in a and b. A compatible saved plan supplies those names.
  const pair = finalPair || (plan && (!winner || winner === plan.a || winner === plan.b) ? plan : null);
  const finalists = pair ? [pair.a, pair.b] : winner ? [winner] : [];
  const seen = pastOpening ? Object.keys(appearances || {}).filter(t => appearances[t] === true && gameId(t)) : [];
  if (!finalists.length && !seen.length) return '';

  const name = type => {
    const text = esc(Object.hasOwn(names, type) ? names[type] : type);
    return Object.hasOwn(names, type) ? `<a href="#games/${encodeURIComponent(type)}">${text}</a>` : text;
  };
  const others = seen.filter(t => !finalists.includes(t));
  let outcome;
  if (winner) outcome = `<b>${kind === 'add' ? 'Picked to enter' : 'Picked to leave'} · ${name(winner)}</b>${result?.tie === true ? ' · tie settled by coin toss' : ''}`;
  else if (!pastOpening) outcome = 'Planned';
  else if (sources.done === undefined || sources.voteSchedule === undefined) outcome = 'Result unavailable';
  else if (now < time.close && plan) outcome = `Voting open · closes ${date(time.close)}`;
  else outcome = 'No result recorded';
  const match = finalists.length === 2 ? finalists.map(name).join(' <span class="dim">vs</span> ')
    : finalists.length ? `${name(finalists[0])} <span class="dim">· other candidate unavailable</span>`
      : 'Final matchup unavailable';
  const earlier = pair ? 'Earlier recorded candidates' : 'Recorded appearances';
  return `<div class="lhballot lhballot-${kind}">
    <h4>${ballotKind(kind)}</h4>
    <p>${match}</p>
    <p class="lhoutcome">${outcome}</p>
    ${others.length ? `<p class="note">${earlier} · ${others.map(name).join(', ')}</p>` : ''}
  </div>`;
}

export function ballotHistoryPage(sources, names, now) {
  const { plans, done, voteSchedule, voteLog, ballotHistory } = sources;
  const archive = archivedVotes(voteLog, now);
  const weeks = new Set([...Object.keys(plans || {}), ...Object.keys(done || {}), ...Object.keys(ballotHistory || {}), ...archive.keys()]);
  const history = [], future = [];
  for (const week of [...weeks].filter(weekOk).sort().reverse()) {
    const saved = done?.[week], logged = archive.get(week), plan = votePlan(plans?.[week]);
    const time = voteTimes(week, voteSchedule);
    const ballots = VOTE_KINDS.map(kind => ballotEntry(kind, plan?.[kind], saved?.[kind], logged, ballotHistory?.[week]?.[kind], time, sources, names, now));
    if (!ballots.some(Boolean)) continue;
    const closed = knownAt(saved?.at, now) ? saved.at : logged?.closed?.at;
    const live = knownAt(saved?.live, now) ? saved.live : logged?.live?.at;
    const dates = [closed ? `Result recorded ${date(closed)}` : '', live ? `Went live ${date(live)}` : ''].filter(Boolean);
    const group = time.open <= now ? history : future;
    group.push(`<li class="lhballotweek"><h3>Week of ${date(time.open)}</h3>
      ${dates.length ? `<p class="note">${dates.join(' · ')}</p>` : ''}
      <div class="lhballots">${ballots.join('')}</div></li>`);
  }
  const partial = ['plans', 'done', 'voteSchedule', 'voteLog', 'ballotHistory'].some(key => Object.hasOwn(sources, key) && sources[key] === undefined);
  return `<section class="card ctl lhhistory" aria-label="Weekly ballot history">
    <p class="note">Coming in and Leaving ballots, newest week first. Dates use New York time.</p>
    ${partial ? '<p class="note warn" role="status">Some ballot records could not be loaded. Refresh to try again.</p>' : ''}
    ${history.length ? `<ol class="lhballotlist">${history.join('')}</ol>` : '<p class="note">No past or open ballots recorded yet.</p>'}
    ${future.length ? `<section class="lhballotfuture"><h3>Saved future ballots</h3><ol class="lhballotlist">${future.join('')}</ol></section>` : ''}
  </section>`;
}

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
  const partial = Object.entries(sources).some(([key, value]) => key !== 'voteLog' && key !== 'voteSchedule' && value === undefined);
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
