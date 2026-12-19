// Rotation records are global, like the Weekly votes planner's release switch. An iOS-only or web-only
// change does not end a global stint. Older release and ballot history can be incomplete.
import { TYPES, SC_ONLY } from '../games/index.js';
import { isReleased } from './games.js';
import { VOTE_KINDS, votePlan, voteTimes, weekAdd, weekOk } from './votes.js';

const BALLOT_WAIT_WEEKS = 3;
const SCHEDULE = 0, RELEASE_STAMP = 1, TRANSITION = 2;
const recorded = (at, now) => Number.isSafeInteger(at) && at > 0 && at <= now;

function rotationPeriods(type, live, releaseAt, schedule, releaseLog, now) {
  const events = new Map();
  const add = (at, on, source) => {
    if (!recorded(at, now) || typeof on !== 'boolean') return;
    const old = events.get(at);
    // A schedule may publish and remove a game in one update. The removal takes precedence.
    if (!old || source > old.source || (source === old.source && !on)) events.set(at, { at, on, source });
  };
  for (const event of schedule) add(event.at, event.what === 'released', SCHEDULE);
  for (const event of Object.values(releaseLog || {})) add(event?.at, event?.on, TRANSITION);
  if (live) add(releaseAt, true, RELEASE_STAMP);

  const periods = [];
  let previous = null;
  for (const event of [...events.values()].sort((a, b) => a.at - b.at)) {
    const last = periods.at(-1);
    if (!previous || previous.on !== event.on) {
      if (event.on) periods.push({ start: event.at, end: null, current: false });
      else if (last) last.end = event.at;
      else periods.push({ start: null, end: event.at, current: false });
      previous = event;
    } else if (event.source > previous.source) {
      // Legacy schedule logs recorded some repeated writes as well as actual changes. Prefer the
      // transition record (or the release stamp) when both describe the same switch state.
      if (event.on) last.start = event.at;
      else last.end = event.at;
      previous = event;
    }
  }

  // The published switch determines today's status, even if the history is missing a transition.
  if (live && !previous?.on) periods.push({ start: null, end: null, current: false });
  const last = periods.at(-1);
  if (live) last.current = true;
  return { type, live, enteredAt: last?.start ?? null, removedAt: last?.end ?? null, periods };
}

// `votes` contains saved plans, `voteDone` kept the final pairs (some legacy results only identify
// the winner), and the private ballot history also keeps candidates from edited open ballots.
function indexBallots(rows, plans, done, ballotHistory, now) {
  const weeks = new Set([...Object.keys(plans), ...Object.keys(done), ...Object.keys(ballotHistory)]);
  for (const week of [...weeks].filter(weekOk).sort()) {
    const at = voteTimes(week).open;
    const plan = votePlan(plans[week]);
    const started = at <= now;
    const record = done[week];
    const result = votePlan(record);
    const eligibleAt = started ? voteTimes(weekAdd(week, BALLOT_WAIT_WEEKS)).open : null;
    for (const kind of VOTE_KINDS) {
      const pair = (started ? result?.[kind] : null) || plan?.[kind];
      const games = new Set(pair ? [pair.a, pair.b] : []);
      if (started) {
        if (record?.[kind]?.win) games.add(record[kind].win);
        for (const [type, appeared] of Object.entries(ballotHistory[week]?.[kind] || {})) {
          if (appeared === true) games.add(type);
        }
      }
      for (const type of games) {
        const row = rows.get(type);
        if (!row) continue;
        if (started) {
          row.ballots.push({ week, kind, at, eligibleAt });
          row.nextBallotAt = eligibleAt;
        } else row.plannedBallots.push({ week, kind, at });
      }
    }
  }
}

// Timestamps are epoch milliseconds. A null start is unknown. A null end is unknown or still open
// (current=true). Ballot dates are New York week starts.
export function lineupTimeline({
  types = TYPES, releases, releaseAt, releaseLog, scheduleLog, plans, done, ballotHistory, now,
}) {
  const rows = new Map();
  const scheduleByType = new Map(types.filter(type => !SC_ONLY.includes(type)).map(type => [type, []]));
  for (const event of Object.values(scheduleLog || {})) {
    const list = scheduleByType.get(event?.t || event?.type);
    if (list && (event.p == null || event.p === 'all') && ['released', 'left', 'retired'].includes(event.what)) list.push(event);
  }
  for (const [type, schedule] of scheduleByType) {
    const row = rotationPeriods(type, isReleased(type, releases), releaseAt?.[type], schedule, releaseLog?.[type], now);
    rows.set(type, { ...row, ballots: [], plannedBallots: [], nextBallotAt: null });
  }
  indexBallots(rows, plans || {}, done || {}, ballotHistory || {}, now);
  return [...rows.values()];
}
