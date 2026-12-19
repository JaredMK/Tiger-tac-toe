const DAY = 86400000;
const BARS = 30;
const NY = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' });
const DATE = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' });
const DATE_YEAR = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' });

function ratingDay(at) {
  const parts = Object.fromEntries(NY.formatToParts(new Date(at)).map(({ type, value }) => [type, value]));
  return Date.UTC(+parts.year, +parts.month - 1, +parts.day);
}

// One bar per day, or the closing rating in each period for longer histories.
// Carry a recorded rating forward through days without a match. Days before the first point stay blank.
export function ratingBars(history, mine, range, now) {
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

  const start = range === 'all' ? entries[0][0] : end - (BARS - 1) * DAY;
  const daysPerBar = Math.max(1, Math.ceil(((end - start) / DAY + 1) / BARS));
  const bars = [];
  let i = 0, value = null;
  for (let from = start; from <= end; from += daysPerBar * DAY) {
    const to = Math.min(end, from + (daysPerBar - 1) * DAY);
    while (i < entries.length && entries[i][0] <= to) value = entries[i++][1];
    bars.push({ from, to, value });
  }
  return bars;
}

export function renderRatingHistory(history, mine, range, now) {
  const tabs = `<div class="rh-ranges" role="group" aria-label="Rating history range">${[['30', '30 days'], ['all', 'All time']].map(([key, title]) =>
    `<button type="button" class="seg${range === key ? ' on' : ''}" aria-pressed="${range === key}" data-act="rating-range" data-v="${key}">${title}</button>`).join('')}</div>`;
  const bars = ratingBars(history, mine, range, now);
  const values = bars.map(b => b.value).filter(Number.isFinite);
  const retry = '<button type="button" class="btn" data-act="rating-retry">Try again</button>';
  let body;
  if (!values.length) {
    const message = history === undefined ? 'Loading rating history…' : history === null ? 'Rating history is unavailable right now.' : 'Play a rated match to start your rating history.';
    body = `<p class="rh-empty" role="status">${message}${history === null ? ' ' + retry : ''}</p>`;
  } else {
    const low = Math.floor((Math.min(...values) - 10) / 25) * 25;
    const high = Math.max(low + 100, Math.ceil((Math.max(...values) + 10) / 25) * 25);
    const date = bars[0].from < ratingDay(now) - 330 * DAY ? DATE_YEAR : DATE;
    const label = b => (b.from === b.to ? date.format(b.to) : `${date.format(b.from)} – ${date.format(b.to)}`);
    body = `<div class="rh-plot"><div class="rh-scale" aria-hidden="true"><span>${high}</span><span>${low}</span></div>
      <ol class="rh-bars" aria-label="Rating by date" style="--bars:${bars.length}">${bars.map(b => b.value === null ? '<li aria-hidden="true"></li>' :
        `<li title="${label(b)} · ${b.value}"><span class="rh-bar" aria-hidden="true" style="--height:${((b.value - low) / (high - low) * 100).toFixed(2)}%"></span><span class="rh-sr">${label(b)}: ${b.value}</span></li>`).join('')}</ol>
      <div class="rh-dates" aria-hidden="true"><span>${date.format(bars[0].from)}</span><span>${date.format(bars.at(-1).to)}</span></div></div>
      <p class="rh-caption">Latest recorded: <strong>${values.at(-1)}</strong>${history && !Object.keys(history).length ? ' · History builds as you play' : ''}</p>
      ${history === null ? `<p class="rh-empty" role="status">Couldn’t refresh rating history. ${retry}</p>` : ''}`;
  }
  return `<section class="pcard rh-card" aria-labelledby="rating-history"><h3 id="rating-history">Rating history</h3>${tabs}${body}</section>`;
}
