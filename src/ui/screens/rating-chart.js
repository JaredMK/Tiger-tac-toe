const DAY = 86400000;
const DAYS = 30;         // the short range
const POINTS = 90;       // the most points a line carries
const NY = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' });
const DATE = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' });
const DATE_YEAR = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' });

function ratingDay(at) {
  const parts = Object.fromEntries(NY.formatToParts(new Date(at)).map(({ type, value }) => [type, value]));
  return Date.UTC(+parts.year, +parts.month - 1, +parts.day);
}

// The line's points: one per day, or the closing rating in each period for longer histories. A recorded rating carries
// forward through days without a match. The axis never starts before the first recorded rating (Jared, December 2026: no
// empty room before it), so an account with less than 30 days of history shows just those days in either range.
export function ratingPoints(history, mine, range, now) {
  const end = ratingDay(now);
  const entries = Object.entries(history || {}).flatMap(([date, rating]) => {
    const at = /^\d{4}-\d{2}-\d{2}$/.test(date) ? Date.parse(date + 'T00:00:00Z') : NaN;
    return Number.isFinite(at) && at <= end && Number.isFinite(rating) ? [[at, Math.round(rating)]] : [];
  }).sort((a, b) => a[0] - b[0]);
  // Existing accounts may have a current Elo from before daily tracking began.
  if (!entries.length && mine?.n > 0 && Number.isFinite(mine.elo) && Number.isFinite(mine.at) && mine.at > 0) {
    entries.push([Math.min(end, ratingDay(mine.at)), Math.round(mine.elo)]);
  }
  if (!entries.length) return [];

  const start = range === 'all' ? entries[0][0] : Math.max(entries[0][0], end - (DAYS - 1) * DAY);
  const step = Math.max(1, Math.ceil(((end - start) / DAY + 1) / POINTS));
  const points = [];
  let i = 0, value = null;
  for (let from = start; from <= end; from += step * DAY) {
    const to = Math.min(end, from + (step - 1) * DAY);
    while (i < entries.length && entries[i][0] <= to) value = entries[i++][1];
    points.push({ from, to, value });
  }
  return points;
}

export function renderRatingHistory(history, mine, range, now) {
  const tabs = `<div class="rh-ranges" role="group" aria-label="Rating history range">${[['30', '30 days'], ['all', 'All time']].map(([key, title]) =>
    `<button type="button" class="seg${range === key ? ' on' : ''}" aria-pressed="${range === key}" data-act="rating-range" data-v="${key}">${title}</button>`).join('')}</div>`;
  const points = ratingPoints(history, mine, range, now);
  const values = points.map(p => p.value);
  const retry = '<button type="button" class="btn" data-act="rating-retry">Try again</button>';
  let body;
  if (!points.length) {
    const message = history === undefined ? 'Loading rating history…' : history === null ? 'Rating history is unavailable right now.' : 'Play a rated match to start your rating history.';
    body = `<p class="rh-empty" role="status">${message}${history === null ? ' ' + retry : ''}</p>`;
  } else {
    const low = Math.floor((Math.min(...values) - 10) / 25) * 25;
    const high = Math.max(low + 100, Math.ceil((Math.max(...values) + 10) / 25) * 25);
    const first = points[0], last = points.at(-1), n = points.length;
    const date = first.from < ratingDay(now) - 330 * DAY ? DATE_YEAR : DATE;
    const label = p => (p.from === p.to ? date.format(p.to) : `${date.format(p.from)} – ${date.format(p.to)}`);
    const x = i => +(n === 1 ? 50 : 100 * i / (n - 1)).toFixed(2), y = v => +(100 - 100 * (v - low) / (high - low)).toFixed(2);   // (a single day: a dot in the middle)
    const hit = 100 / n;
    body = `<div class="rh-plot"><div class="rh-scale" aria-hidden="true"><span>${high}</span><span>${low}</span></div>
      <div class="rh-line" role="img" aria-label="${n === 1 ? `Rating on ${label(first)}: ${first.value}` : `Rating from ${date.format(first.from)} to ${date.format(last.to)}: started at ${first.value}, now ${last.value}, lowest ${Math.min(...values)}, highest ${Math.max(...values)}`}">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path class="rh-grid" d="M0 50H100"/>${n > 1 ? `<polyline class="rh-path" points="${points.map((p, i) => `${x(i)},${y(p.value)}`).join(' ')}"/>` : ''}${points.map((p, i) => `<rect class="rh-hit" x="${(i * hit).toFixed(2)}" y="0" width="${hit.toFixed(2)}" height="100"><title>${label(p)} · ${p.value}</title></rect>`).join('')}</svg>
        <i class="rh-dot" style="left:${x(n - 1)}%;top:${y(last.value)}%"></i></div>
      <div class="rh-dates${n === 1 ? ' one' : ''}" aria-hidden="true"><span>${date.format(first.from)}</span>${n === 1 ? '' : `<span>${date.format(last.to)}</span>`}</div></div>
      ${history === null ? `<p class="rh-empty" role="status">Couldn’t refresh rating history. ${retry}</p>` : ''}`;
  }
  return `<section class="pcard rh-card" aria-labelledby="rating-history"><h3 id="rating-history">Rating history</h3>${tabs}${body}</section>`;
}
