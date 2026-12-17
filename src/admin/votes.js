// Weekly votes (December 2026, premium): the admin page's #votes. The schedule (when voting closes and when the winners
// go live, New York's times: config/votes) and a planner of weeks, last week's to WEEKS_AHEAD ahead: for each, the two
// games that may come IN (not released) and the two that may LEAVE (released), saved to votes/{wk}; this week's and last
// week's counts (voteTally) and result (voteDone). A week that has closed is read only. Pure: HTML from the data and the
// page's state (admin.js reads, draws and saves). The rules are src/core/votes.js's, the server's too.
import { voteSched, voteTimes, votePhase, votePlan, weekAdd, VOTE_DAYS, dayHour } from '../core/votes.js';
import { lbWeek } from '../core/leaderboard.js';

export const WEEKS_AHEAD = 6;
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const PHASE = { soon: 'Planned', open: 'Voting now', closed: 'Closed · waiting to go live', live: 'Done' };
const fmt = t => new Date(t).toLocaleString('en-US', { timeZone: 'America/New_York', weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric' });
const day = t => new Date(t).toLocaleDateString('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric' });

// The weeks the planner shows at t: last week, this week, then WEEKS_AHEAD more.
export const planWeeks = t => { const wk = lbWeek(t); const out = []; for (let i = -1; i <= WEEKS_AHEAD; i++) out.push(weekAdd(wk, i)); return out; };

// Where each game is planned: { type: [wk, ...] } over the weeks given.
export function plannedIn(plans, weeks) {
  const out = {};
  for (const wk of weeks) {
    const p = votePlan(plans && plans[wk]);
    if (!p) continue;
    for (const pr of [p.add, p.leave]) if (pr) for (const t of [pr.a, pr.b]) (out[t] = out[t] || []).push(wk);
  }
  return out;
}

// What is wrong with a plan before it is saved (null: fine). pick = { add: [a, b], leave: [a, b] } ('' for none).
export function planProblem(pick, released) {
  for (const k of ['add', 'leave']) {
    const [a, b] = pick[k] || [];
    if (!a && !b) continue;
    if (!a || !b) return `Pick both games for the ${k === 'add' ? 'game coming in' : 'game leaving'}, or neither.`;
    if (a === b) return 'Pick two different games.';
    for (const t of [a, b]) {
      if (k === 'add' && released(t)) return 'A game coming in must not be released yet.';
      if (k === 'leave' && !released(t)) return 'A game leaving must be released.';
    }
  }
  if (!(pick.add || []).some(Boolean) && !(pick.leave || []).some(Boolean)) return 'Nothing picked: use Clear to remove a week.';
  return null;
}

function select(id, list, val, names, off) {
  return `<select id="${id}"${off ? ' disabled' : ''}><option value="">—</option>${list.map(t => `<option value="${esc(t)}"${t === val ? ' selected' : ''}>${esc(names[t] || t)}</option>`).join('')}${val && !list.includes(val) ? `<option value="${esc(val)}" selected>${esc(names[val] || val)}</option>` : ''}</select>`;
}

function result(kind, pr, tally, done, names) {
  const n = t => Math.max(0, Number(tally && tally[kind] && tally[kind][t]) || 0);
  const d = done && done[kind];
  return `${esc(names[pr.a] || pr.a)} <b>${n(pr.a)}</b> – <b>${n(pr.b)}</b> ${esc(names[pr.b] || pr.b)}${d ? ` · winner <b>${esc(names[d.win] || d.win)}</b>${d.tie ? ' (level: coin toss)' : ''}` : ''}`;
}

// data: { sched, plans, tallies, done }; o: { now, names, released(t), depri(t), msg: { [wk|'sched']: { ok, text } } }
export function votesPage(data, o) {
  const s = voteSched(data && data.sched), names = o.names, now = o.now;
  const types = Object.keys(names).sort((a, b) => String(names[a]).localeCompare(String(names[b])));
  const inList = types.filter(t => !o.released(t) && !o.depri(t)), outList = types.filter(t => o.released(t));
  const weeks = planWeeks(now), used = plannedIn(data && data.plans, weeks), msg = o.msg || {};
  const note = k => (msg[k] ? `<p class="note ${msg[k].ok ? 'good' : 'bad'}">${esc(msg[k].text)}</p>` : '');
  const dsel = (id, v) => `<select id="${id}">${VOTE_DAYS.map((d, i) => `<option value="${i}"${i === v ? ' selected' : ''}>${d}</option>`).join('')}</select>`;
  const hsel = (id, v) => `<select id="${id}">${Array.from({ length: 24 }, (_, h) => `<option value="${h}"${h === v ? ' selected' : ''}>${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}</option>`).join('')}</select>`;
  const sched = `<div class="card ctl" id="voteSched"><h2>Schedule</h2>
    <p class="note">Each week's vote opens Monday 12 AM and closes at the time below; the winners go live at the first live time after the close. New York time. Now: closes ${esc(dayHour(s.close))}, goes live ${esc(dayHour(s.live))}.</p>
    <div class="fields"><label>Voting closes ${dsel('vsCd', s.close.d)} ${hsel('vsCh', s.close.h)}</label><label>Winners go live ${dsel('vsLd', s.live.d)} ${hsel('vsLh', s.live.h)}</label><button class="btn" data-act="vsched">Save schedule</button></div>${note('sched')}
    <p class="note dim">Players: everyone sees both votes and the counts; only premium members playtest and vote. A level count is settled by a coin toss. At the close the winner coming in is marked Coming soon and the one leaving Leaving soon; at go-live one is released and the other taken out.</p></div>`;
  const rows = weeks.map(wk => {
    const v = voteTimes(wk, s), ph = votePhase(wk, s, now), p = votePlan(data && data.plans && data.plans[wk]) || {}, locked = ph === 'closed' || ph === 'live';
    const done = data && data.done && data.done[wk], tally = data && data.tallies && data.tallies[wk];
    const dup = [p.add, p.leave].filter(Boolean).flatMap(pr => [pr.a, pr.b]).filter(t => (used[t] || []).length > 1);
    const pair = (k, list, pr) => `<div class="vpair"><span class="vlab">${k === 'add' ? 'Coming in' : 'Leaving'}</span>${select(`v-${k}a-${wk}`, list, pr && pr.a, names, locked)} <span class="dim">or</span> ${select(`v-${k}b-${wk}`, list, pr && pr.b, names, locked)}${(ph !== 'soon') && pr ? `<div class="vres">${result(k, pr, tally, done, names)}</div>` : ''}</div>`;
    return `<div class="card ctl vweek ph-${ph}" data-vwk="${wk}"><div class="row"><h3>Week of ${esc(day(v.open))}${wk === lbWeek(now) ? ' <span class="badge">this week</span>' : ''}</h3><span class="badge">${esc(PHASE[ph])}</span></div>
      <p class="note dim">Closes ${esc(fmt(v.close))} · goes live ${esc(fmt(v.live))}${done && done.live ? ' · live' : ''}</p>
      ${pair('add', inList, p.add)}${pair('leave', outList, p.leave)}
      ${dup.length ? `<p class="note bad">Also in another week: ${esc([...new Set(dup)].map(t => names[t] || t).join(', '))}.</p>` : ''}
      ${locked ? '' : `<div class="fields"><button class="btn" data-vsave="${wk}">Save week</button>${p.add || p.leave ? `<button class="btn sm" data-vclear="${wk}">Clear</button>` : ''}</div>`}${note(wk)}</div>`;
  }).join('');
  return `${sched}<h2 class="vh">Weeks</h2><p class="note">Pick two games for each vote. Coming in: games not released yet (Testing). Leaving: released games. Plan as many weeks ahead as you like; a week with nothing picked has no vote.</p>${rows}`;
}
