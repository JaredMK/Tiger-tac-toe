// Weekly votes (December 2026, premium): the admin page's #votes. The schedule (when voting closes and when the winners
// go live, New York's times: config/votes) and a planner of weeks, last week's to WEEKS_AHEAD ahead: for each, the two
// games that may come IN (not released) and the two that may LEAVE (released), saved to votes/{wk}; this week's and last
// week's counts (voteTally) and result (voteDone). A week that has closed is read only. Live updates change the
// results in place so they never replace the planner controls. Under each count, who voted for that game, by name
// (voteBallot, the admin's to read: this week's in Current votes, last week's in its row). The rules are src/core/votes.js's, the server's too.
import { voteSched, voteTimes, votePhase, votePlan, voteWeeks, weekAdd, VOTE_DAYS, dayHour } from '../core/votes.js';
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

// groups: [[title, its games]…], or null for one plain list.
function select(id, list, val, names, off, groups) {
  const opts = ts => ts.map(t => `<option value="${esc(t)}"${t === val ? ' selected' : ''}>${esc(names[t] || t)}</option>`).join('');
  return `<select id="${id}"${off ? ' disabled' : ''}><option value="">—</option>${groups ? groups.filter(g => g[1].length).map(([lab, ts]) => `<optgroup label="${esc(lab)}">${opts(ts)}</optgroup>`).join('') : opts(list)}${val && !list.includes(val) ? `<option value="${esc(val)}" selected>${esc(names[val] || val)}</option>` : ''}</select>`;
}

// Who voted for a game, by name: under its count. n is the count: a deleted account's vote still counts, but its ballot is gone.
function voters(kind, type, n, wk, data) {
  const ballots = data.ballots?.[wk];
  if (!n) return '';
  if (ballots === undefined) return '<div class="vwho dim">Loading names…</div>';
  if (ballots === null) return '<div class="vwho dim">Names unavailable. Refresh to retry.</div>';
  const list = Object.keys(ballots).filter(uid => ballots[uid]?.[kind] === type)
    .map(uid => { const name = data.voters?.[uid]; return name === undefined ? '…' : name || 'Unknown player'; })
    .sort((a, b) => a.localeCompare(b));
  if (n > list.length) list.push(`${n - list.length} no longer listed`);
  return `<div class="vwho">${list.map(esc).join(', ')}</div>`;
}

// summary: the Current votes card's form. named: the one-line form lists the voters too.
function result(kind, wk, data, names, { summary = false, named = false } = {}) {
  const pr = votePlan(data.plans[wk])[kind], tally = data.tallies?.[wk], done = data.done?.[wk];
  if (tally === null || done === null) return 'Results unavailable. Refresh to retry.';
  if (tally === undefined) return 'Loading…';
  const n = t => Math.max(0, Number(tally && tally[kind] && tally[kind][t]) || 0);
  const d = done && done[kind];
  const winner = d ? ` · winner <b>${esc(names[d.win] || d.win)}</b>${d.tie ? ' (level: coin toss)' : ''}` : '';
  if (summary) {
    const total = n(pr.a) + n(pr.b);
    const candidate = t => `<div class="vcount"><span>${esc(names[t] || t)}</span> <b class="lg">${n(t)}</b></div>${voters(kind, t, n(t), wk, data)}`;
    return `${candidate(pr.a)}${candidate(pr.b)}<div class="note">${total} vote${total === 1 ? '' : 's'}${winner}</div>`;
  }
  return `${esc(names[pr.a] || pr.a)} <b>${n(pr.a)}</b> – <b>${n(pr.b)}</b> ${esc(names[pr.b] || pr.b)}${winner}${[pr.a, pr.b].map(t => {
    const who = named ? voters(kind, t, n(t), wk, data) : '';
    return who && `<div class="vwhos"><b>${esc(names[t] || t)}</b>${who}</div>`;
  }).join('')}`;
}

function currentVotes(wk, data, names, now) {
  const plan = votePlan(data?.plans?.[wk]);
  const title = '<h2>Current votes</h2>';
  if (!plan) return title + '<p class="note">No ballots scheduled for this week.</p>';
  const ph = adminVotePhase(wk, data, now), { close } = voteTimes(wk, data.sched);
  const ballot = (k, label) => `<section><h3>${label}</h3>${plan[k]
    ? result(k, wk, data, names, { summary: true })
    : 'No ballot this week.'}</section>`;
  return `<div class="row">${title}<span class="badge">${PHASE[ph]}</span></div>
    <p class="note">${ph === 'open' ? 'Closes' : 'Closed'} ${esc(fmt(close))} New York time</p>
    <div class="vballots">${ballot('add', 'Coming in')}${ballot('leave', 'Leaving')}</div>`;
}

// The scheduled live time is only a target. The sweep confirms the change in voteDone/{wk}/live.
export function adminVotePhase(wk, data, now) {
  const done = data?.done?.[wk], phase = votePhase(wk, data?.sched, now);
  if (done?.live) return 'live';
  return done?.at || phase === 'live' ? 'closed' : phase;
}
export function voteWindow(now, sched) {
  const weeks = voteWeeks(now), wk = weeks[1];
  const { close } = voteTimes(wk, sched);
  const next = voteTimes(weekAdd(wk, 1), sched).open;
  return { weeks, wake: now < close ? close : next };
}

// Results always describe the saved candidates, even while the admin is choosing a different pair.
export function syncVoteResults(app, wk, data, names, now) {
  const current = app.querySelector(`[data-vcurrent="${wk}"]`);
  if (current) current.innerHTML = currentVotes(wk, data, names, now);
  const row = app.querySelector(`[data-vwk="${wk}"]`);
  if (!row) return;
  const plan = votePlan(data.plans[wk]), ph = adminVotePhase(wk, data, now);
  for (const el of row.querySelectorAll('[data-vresult]')) {
    const k = el.dataset.vresult;
    if (plan?.[k]) el.innerHTML = result(k, wk, data, names, { named: wk !== lbWeek(now) });
  }
  if (row.classList.contains('ph-' + ph)) return;
  row.className = 'card ctl vweek ph-' + ph;
  row.querySelector('[data-vphase]').textContent = PHASE[ph];
  if (ph === 'closed' || ph === 'live') {
    for (const el of row.querySelectorAll('select, button')) el.disabled = true;
  }
}

// data: { sched, plans, tallies, done, ballots: { [wk]: { uid: { add, leave } } }, voters: { uid: name } }; o: { now, names, released(t), depri(t), msg: { [wk|'sched']: { ok, text } } }
export function votesPage(data, o) {
  const s = voteSched(data && data.sched), names = o.names, now = o.now;
  const types = Object.keys(names).sort((a, b) => String(names[a]).localeCompare(String(names[b])));
  const inList = types.filter(t => !o.released(t) && !o.depri(t)), outList = types.filter(t => o.released(t));
  const isReady = t => !!o.status && o.status(t) === 'ready', groups = [['Ready for release', inList.filter(isReady)], ['Not ready yet', inList.filter(t => !isReady(t))]];
  const weeks = planWeeks(now), used = plannedIn(data && data.plans, weeks), msg = o.msg || {};
  const note = k => (msg[k] ? `<p class="note ${msg[k].ok ? 'good' : 'bad'}">${esc(msg[k].text)}</p>` : '');
  const dsel = (id, v) => `<select id="${id}">${VOTE_DAYS.map((d, i) => `<option value="${i}"${i === v ? ' selected' : ''}>${d}</option>`).join('')}</select>`;
  const hsel = (id, v) => `<select id="${id}">${Array.from({ length: 24 }, (_, h) => `<option value="${h}"${h === v ? ' selected' : ''}>${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}</option>`).join('')}</select>`;
  const sched = `<div class="card ctl" id="voteSched"><h2>Vote schedule</h2>
    <p class="note">Each week's vote opens Monday 12 AM and closes at the time below; the winners go live at the first live time after the close. New York time. Now: closes ${esc(dayHour(s.close))}, goes live ${esc(dayHour(s.live))}.</p>
    <div class="fields"><label>Voting closes ${dsel('vsCd', s.close.d)} ${hsel('vsCh', s.close.h)}</label><label>Winners go live ${dsel('vsLd', s.live.d)} ${hsel('vsLh', s.live.h)}</label><button class="btn" data-act="vsched">Save schedule</button></div>${note('sched')}
    <p class="note dim">Players: everyone sees both votes and the counts; only premium members playtest and vote. A level count is settled by a coin toss. At the close the winner coming in is marked Coming soon and the one leaving Leaving soon; at go-live one is released and the other taken out.</p></div>`;
  const rows = weeks.map(wk => {
    const v = voteTimes(wk, s), ph = adminVotePhase(wk, data, now), p = votePlan(data && data.plans && data.plans[wk]) || {}, locked = ph === 'closed' || ph === 'live';
    const dup = [p.add, p.leave].filter(Boolean).flatMap(pr => [pr.a, pr.b]).filter(t => (used[t] || []).length > 1);
    const pair = (k, list, pr, groups) => `<div class="vpair"><span class="vlab">${k === 'add' ? 'Coming in' : 'Leaving'}</span>${select(`v-${k}a-${wk}`, list, pr && pr.a, names, locked, groups)} <span class="dim">or</span> ${select(`v-${k}b-${wk}`, list, pr && pr.b, names, locked, groups)}${(ph !== 'soon') && pr ? `<div class="vres" data-vresult="${k}">${result(k, wk, data, names, { named: wk !== lbWeek(now) })}</div>` : ''}</div>`;
    return `<div class="card ctl vweek ph-${ph}" data-vwk="${wk}"><div class="row"><h3>Week of ${esc(day(v.open))}${wk === lbWeek(now) ? ' <span class="badge">this week</span>' : ''}</h3><span class="badge" data-vphase>${esc(PHASE[ph])}</span></div>
      <p class="note dim">Closes ${esc(fmt(v.close))} · goes live ${esc(fmt(v.live))}</p>
      ${pair('add', inList, p.add, groups)}${pair('leave', outList, p.leave)}
      ${dup.length ? `<p class="note bad">Also in another week: ${esc([...new Set(dup)].map(t => names[t] || t).join(', '))}.</p>` : ''}
      ${locked ? '' : `<div class="fields"><button class="btn" data-vsave="${wk}">Save week</button>${p.add || p.leave ? `<button class="btn sm" data-vclear="${wk}">Clear</button>` : ''}</div>`}${note(wk)}</div>`;
  }).join('');
  const current = `<div class="card" data-vcurrent="${weeks[1]}" aria-live="polite">${currentVotes(weeks[1], data, names, now)}</div>`;
  return `${current}${sched}<h2 class="vh">Weeks</h2><p class="note">Pick two games for each vote. Coming in: games not in the lineup, the ones Ready for release first. Leaving: games in the lineup. Plan as many weeks ahead as you like; a week with nothing picked has no vote.</p>${rows}`;
}
