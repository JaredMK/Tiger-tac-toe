// Weekly votes (December 2026, premium): the admin page's #votes. The schedule (when voting closes and when the winners
// go live, New York's times: config/votes) and a planner of weeks, last week's to WEEKS_AHEAD ahead: for each, the two
// games that may come IN (not released) and the two that may LEAVE (released), saved to votes/{wk}; this week's and last
// week's counts (voteTally) and result (voteDone). A week that has closed is read only. Live updates change the
// results in place so they never replace the planner controls. Under each count, who voted for that game, by name
// (voteBallot, the admin's to read: this week's in Current votes, last week's in its row). The rules are src/core/votes.js's, the server's too.
// Protected games (29 December 2026, Jared): protectedGames, a reminder and never a block. Each week also has planning
// notes and the games being considered for it (admin/voteNotes/{wk} { text, games: { [type]: { at, n } } }, the admin's alone).
import { voteSched, voteTimes, votePhase, votePlan, voteWeeks, weekAdd, VOTE_DAYS, VOTE_KINDS, weekOk, dayHour } from '../core/votes.js';
import { lbWeek } from '../core/leaderboard.js';
import { RATE_WHY, rateTally, whyWords } from '../core/ratings.js';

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

// The games not to put up to leave (Jared: immune): in the last PROTECT_VOTES votes, the one players voted in and the one
// that was up to leave and stayed. { [type]: { wk, why: 'in' | 'kept', left } } (left: the votes it stays protected for).
// before: as of that week's vote, so a vote planned between now and then counts as one of the three.
export const PROTECT_VOTES = 3;
export function protectedGames({ done, plans } = {}, now, before = null) {
  const result = wk => (done && done[wk] && VOTE_KINDS.some(k => done[wk][k]?.win) ? done[wk] : null), since = weekAdd(lbWeek(now), -1);
  const weeks = [...new Set([...Object.keys(done || {}), ...(before ? Object.keys(plans || {}) : [])])]
    .filter(wk => weekOk(wk) && (!before || wk < before) && (result(wk) || (before && wk >= since && votePlan(plans && plans[wk])))).sort().reverse().slice(0, PROTECT_VOTES);
  const out = {};
  weeks.forEach((wk, i) => {
    const d = result(wk), add = (t, why) => { if (t && !out[t]) out[t] = { wk, why, left: PROTECT_VOTES - i }; };
    if (!d) return;
    if (d.leave?.win) {
      const pr = votePlan({ leave: d.leave })?.leave || votePlan(plans && plans[wk])?.leave;   // (an older result kept the counts in a and b)
      if (pr && (pr.a === d.leave.win || pr.b === d.leave.win)) add(pr.a === d.leave.win ? pr.b : pr.a, 'kept');
    }
    add(d.add?.win, 'in');
  });
  return out;
}
const weekOf = wk => 'week of ' + day(voteTimes(wk).open);
export const protectWhy = x => `${x.why === 'in' ? 'voted in' : 'voted to stay'}, ${weekOf(x.wk)}`;
// here(t): still in the lineup, or on its way in (a game taken out some other way has nothing to protect).
export function protectedCard(prot, names, here = () => true) {
  const list = Object.keys(prot).filter(here).sort((a, b) => prot[b].left - prot[a].left || String(names[a] || a).localeCompare(String(names[b] || b)));
  return `<h2>Protected games</h2>${list.length ? `<ul class="vprot">${list.map(t => `<li><a href="#games/${esc(t)}">${esc(names[t] || t)}</a> <span class="badge prot">Protected</span> <span class="note">${esc(protectWhy(prot[t]))} · for ${prot[t].left === 1 ? 'the next vote' : `the next ${prot[t].left} votes`}</span></li>`).join('')}</ul>` : '<p class="note">None right now.</p>'}
    <p class="note">Don’t put these up to leave: players voted them in or kept them in one of the last three votes.</p>`;
}
// Under a week's leaving pair: a protected game picked anyway.
export function protectedWarning(types, prot, names) {
  const hit = types.filter(t => prot[t]);
  return hit.length ? `Protected: ${hit.map(t => `${esc(names[t] || t)} (${esc(protectWhy(prot[t]))})`).join('; ')}.` : '';
}

// Player ratings (29 December 2026, Jared: to help pick the votes): the thumbs from the Game lineup, the least liked first
// (by thumbs down less thumbs up), each with its reasons and comments. The admin's own left out. data.rates undefined: not read.
export const commenters = rates => [...new Set(Object.values(rateTally(rates)).flatMap(x => x.notes.filter(n => !n.g).map(n => n.uid)))];
export function ratingsCard(data, o) {
  const head = '<h2>Player ratings</h2>';
  if (!data || data.rates === undefined) return head + '<p class="note bad">Ratings unavailable. Refresh to retry.</p>';
  const tally = rateTally(data.rates), names = o.names;
  const list = Object.keys(tally).filter(t => names[t]).sort((a, b) => (tally[b].down - tally[b].up) - (tally[a].down - tally[a].up) || tally[b].down - tally[a].down || String(names[a]).localeCompare(String(names[b])));
  // (the owner's own, shown but never counted: with none to see, a rating of theirs looked lost)
  const my = {};
  for (const by of Object.values(data.rates)) for (const [t, r] of Object.entries(by || {})) if (r && r.own && names[t] && (r.v === 1 || r.v === -1) && !(my[t] && my[t].at > r.at)) my[t] = r;
  const mine = Object.keys(my).sort((a, b) => String(names[a]).localeCompare(String(names[b]))).map(t => `${my[t].v > 0 ? '👍' : '👎'} ${esc(names[t])}${my[t].why || my[t].note ? ` (${esc([...whyWords(my[t].why), my[t].note].filter(Boolean).join(', '))})` : ''}`);
  const own = mine.length ? `<p class="note"><b>Your own, not counted:</b> ${mine.join(' · ')}</p>` : '';
  if (!list.length) return head + '<p class="note">No ratings from players yet. They rate games in the Game lineup.</p>' + own;
  const row = t => {
    const x = tally[t], why = RATE_WHY.filter(([id]) => x.why[id]).sort((a, b) => x.why[b[0]] - x.why[a[0]]).map(([id, w]) => `${w} (${x.why[id]})`).join(', ');
    const notes = x.notes.filter(n => n.note), who = n => (n.g ? 'Guest' : (data.raters && data.raters[n.uid]) || 'Player');
    return `<li><div class="rthead"><a href="#games/${esc(t)}"><b>${esc(names[t])}</b></a>${o.released(t) ? '' : '<span class="note">not in the lineup</span>'}<span class="rtn"><span>👍 <b>${x.up}</b></span><span>👎 <b>${x.down}</b></span><span class="note">${Math.round(100 * x.up / (x.up + x.down))}% like it</span></span></div>
      ${why ? `<div class="note">${esc(why)}</div>` : ''}${notes.length ? `<details data-rt="${esc(t)}"><summary>${notes.length} comment${notes.length === 1 ? '' : 's'}</summary><ul>${notes.map(n => `<li>${esc(n.note)} <span class="note">${esc(who(n))} · ${esc(day(n.at))}${n.why ? ' · ' + esc(whyWords(n.why).join(', ')) : ''}</span></li>`).join('')}</ul></details>` : ''}</li>`;
  };
  return `${head}<p class="note">Thumbs up and down from the Game lineup, least liked first.</p><ul class="rtlist">${list.map(row).join('')}</ul>${own}`;
}

// A week's notes and the games being considered for it. o adds: icon(t), statusBadge(t).
export function planBox(wk, data, o, prot, locked) {
  if (data.notes === undefined) return '<p class="note bad">Notes unavailable. Refresh to retry.</p>';
  const v = (data.notes && data.notes[wk]) || {}, names = o.names, games = v.games || {};
  const by = (a, b) => String(names[a]).localeCompare(String(names[b]));
  const listed = Object.keys(games).filter(t => names[t]).sort((a, b) => (games[a].at || 0) - (games[b].at || 0) || by(a, b));
  const free = Object.keys(names).filter(t => !games[t]).sort(by), out = free.filter(t => !o.released(t));
  const row = t => `<li class="vcand"><div class="vchead"><a href="#games/${esc(t)}">${o.icon ? o.icon(t) : ''}<b>${esc(names[t])}</b></a>${o.statusBadge ? o.statusBadge(t) : ''}${prot[t] && o.released(t) ? '<span class="badge prot">Protected</span>' : ''}</div>
      <input type="text" id="vcn-${t}-${wk}" data-vcn="${t}" data-wk="${wk}" maxlength="300" value="${esc(games[t].n || '')}" placeholder="Note about this game" aria-label="Note about ${esc(names[t])}">
      <div class="vcbtns"><button class="btn sm" data-testplay="${t}">Playtest</button>${locked || o.depri(t) ? '' : `<button class="btn sm" data-vuse="${t}" data-wk="${wk}">Put in vote</button>`}<button class="btn sm" data-vcdel="${t}" data-wk="${wk}" aria-label="Remove ${esc(names[t])}">Remove</button></div></li>`;
  const part = (lab, ts) => (ts.length ? `<h4>${lab}</h4><ul class="vcands">${ts.map(row).join('')}</ul>` : '');
  const opt = t => `<option value="${esc(t)}">${esc(names[t])}</option>`, grp = (lab, ts) => (ts.length ? `<optgroup label="${lab}">${ts.map(opt).join('')}</optgroup>` : '');
  return `<label class="vnl" for="vn-${wk}">Notes</label><textarea id="vn-${wk}" data-vnote="${wk}" rows="2" maxlength="4000" placeholder="Anything to remember for this week">${esc(v.text || '')}</textarea>
    <h3>Games I’m considering</h3>${part('To come in', listed.filter(t => !o.released(t)))}${part('To leave', listed.filter(t => o.released(t)))}
    <div class="row"><select id="vcadd-${wk}" data-vcadd="${wk}" aria-label="Add a game to consider"><option value="">Add a game…</option>${o.status ? grp('Ready for release', out.filter(t => o.status(t) === 'ready')) + grp('Not ready yet', out.filter(t => o.status(t) !== 'ready' && !o.depri(t))) + grp('Deprioritized', out.filter(t => o.depri(t))) : grp('Not in the lineup', out)}${grp('In the lineup, to leave', free.filter(t => o.released(t)))}</select><span class="note" data-vnsaid="${wk}" role="status"></span></div>`;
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
    for (const el of row.querySelectorAll('select, button')) if (el.dataset?.vuse || !el.closest?.('.vplan')) el.disabled = true;   // (its notes stay open)
  }
}

// data: { notes (undefined: could not be read), sched, plans, tallies, done, ballots: { [wk]: { uid: { add, leave } } }, voters: { uid: name } }; o: { now, names, released(t), depri(t), msg: { [wk|'sched']: { ok, text } } }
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
    const prot = protectedGames(data || {}, now, wk);
    const lgroups = [['Can be put up', outList.filter(t => !prot[t])], ['Protected', outList.filter(t => prot[t])]];
    const pair = (k, list, pr, groups) => `<div class="vpair"><span class="vlab">${k === 'add' ? 'Coming in' : 'Leaving'}</span>${select(`v-${k}a-${wk}`, list, pr && pr.a, names, locked, groups)} <span class="dim">or</span> ${select(`v-${k}b-${wk}`, list, pr && pr.b, names, locked, groups)}${(ph !== 'soon') && pr ? `<div class="vres" data-vresult="${k}">${result(k, wk, data, names, { named: wk !== lbWeek(now) })}</div>` : ''}</div>`;
    return `<div class="card ctl vweek ph-${ph}" data-vwk="${wk}"><div class="row"><h3>Week of ${esc(day(v.open))}${wk === lbWeek(now) ? ' <span class="badge">this week</span>' : ''}</h3><span class="badge" data-vphase>${esc(PHASE[ph])}</span></div>
      <p class="note dim">Closes ${esc(fmt(v.close))} · goes live ${esc(fmt(v.live))}</p>
      ${pair('add', inList, p.add, groups)}${pair('leave', outList, p.leave, lgroups)}
      <p class="note warn" data-vwarn="${wk}"${locked || !p.leave || !protectedWarning([p.leave.a, p.leave.b], prot, names) ? ' hidden' : ''}>${p.leave ? protectedWarning([p.leave.a, p.leave.b], prot, names) : ''}</p>
      ${dup.length ? `<p class="note bad">Also in another week: ${esc([...new Set(dup)].map(t => names[t] || t).join(', '))}.</p>` : ''}
      ${locked ? '' : `<div class="fields"><button class="btn" data-vsave="${wk}">Save week</button>${p.add || p.leave ? `<button class="btn sm" data-vclear="${wk}">Clear</button>` : ''}</div>`}${note(wk)}
      <div class="vplan" data-vplan="${wk}">${planBox(wk, data || {}, o, prot, locked)}</div></div>`;
  }).join('');
  const current = `<div class="card" data-vcurrent="${weeks[1]}" aria-live="polite">${currentVotes(weeks[1], data, names, now)}</div>`;
  const guard = `<div class="card" id="protCard">${protectedCard(protectedGames(data || {}, now), names, o.here)}</div>`;
  return `${current}${guard}<div class="card" id="rateCard">${ratingsCard(data, o)}</div>${sched}<h2 class="vh">Weeks</h2><p class="note">Pick two games for each vote. Coming in: games not in the lineup, the ones Ready for release first. Leaving: games in the lineup. Plan as many weeks ahead as you like; a week with nothing picked has no vote. Notes and games to consider are yours alone and save by themselves.</p>${rows}`;
}
