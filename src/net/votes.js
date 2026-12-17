// Weekly votes on the page (December 2026, premium; the rules: core/votes.js, the server: functions/index.js voteCast and
// applyVotes). Read only while premium is visible (net/releases.js premiumVisible) and the Game lineup has been opened:
// the schedule (config/votes), last week's and this week's plans (votes/{wk}), counts (voteTally/{wk}), results
// (voteDone/{wk}) and, signed in, this player's ballot (voteBallot/{wk}/{uid}). A vote shows at once (the ballot and the
// counts moved on this phone) and is put back with a note if the server refuses it.
import { votePlan, votePhase, voteSched, voteTimes, voteWeeks, dayHour } from '../core/votes.js';
import { fb, call, serverNow } from './connect.js';
import { acct, isPremium } from './accounts.js';
import { premiumVisible } from './releases.js';
import { render } from '../ui/render.js';

export const vote = { sched: null, plans: {}, tally: {}, done: {}, ballot: {}, msg: '', busy: false };
let on = null, offs = [];   // (on: the weeks and account listened to)

export function watchVotes() {
  if (!premiumVisible() || !fb || !fb.m || !fb.db) return;
  const t = serverNow(), weeks = voteWeeks(t), uid = acct && acct.user && !acct.user.isAnonymous ? acct.user.uid : '';
  const key = weeks.join(',') + '|' + uid;
  if (on === key) return;
  for (const off of offs) try { off(); } catch (e) { /* (gone already) */ }
  offs = []; on = key;
  const m = fb.m, at = (p, f) => offs.push(m.onValue(m.ref(fb.db, p), s => { f(s.val()); render(); }, () => {}));
  at('config/votes', v => { vote.sched = v; });
  for (const wk of weeks) {
    at(`votes/${wk}`, v => { vote.plans[wk] = v; });
    at(`voteTally/${wk}`, v => { vote.tally[wk] = v || {}; });
    at(`voteDone/${wk}`, v => { vote.done[wk] = v; });
    if (uid) at(`voteBallot/${wk}/${uid}`, v => { vote.ballot[wk] = v || {}; });
  }
}

// What the lineup shows now: this week's open vote, else a week's result waiting to go live (last week's or this one's
// once closed). { wk, phase: 'open' | 'closed', plan, tally, done, ballot, times, sched } or null.
export function voteNow(t = serverNow()) {
  const s = voteSched(vote.sched), [last, wk] = voteWeeks(t);
  for (const w of [wk, last]) {
    const plan = votePlan(vote.plans[w]), phase = votePhase(w, s, t);
    if (!plan || (phase !== 'open' && phase !== 'closed')) continue;
    return { wk: w, phase, plan, tally: vote.tally[w] || {}, done: vote.done[w] || null, ballot: vote.ballot[w] || {}, times: voteTimes(w, s), sched: s };
  }
  return null;
}
export const closeWords = v => `Voting closes ${dayHour(v.sched.close)} ET`;
export const liveWords = v => `Goes live ${dayHour(v.sched.live)} ET`;

// A ballot for one vote (kind 'add' | 'leave'): only premium members; shown at once, the server's word after.
export async function castVote(kind, type) {
  const v = voteNow();
  if (!v || v.phase !== 'open' || !isPremium() || vote.busy) return false;
  const wk = v.wk, was = (vote.ballot[wk] || {})[kind];
  if (was === type) return true;
  const tl = vote.tally[wk] = Object.assign({}, vote.tally[wk]), k = tl[kind] = Object.assign({}, tl[kind]);
  k[type] = (Number(k[type]) || 0) + 1;
  if (was) k[was] = Math.max(0, (Number(k[was]) || 0) - 1);
  vote.ballot[wk] = Object.assign({}, vote.ballot[wk], { [kind]: type });
  vote.busy = true; vote.msg = ''; render();
  try {
    const r = await call('voteCast', { kind, type });
    if (!r || !r.ok) throw new Error((r && r.reason) || 'refused');
  } catch (e) {
    k[type] = Math.max(0, (Number(k[type]) || 0) - 1);
    if (was) k[was] = (Number(k[was]) || 0) + 1;
    vote.ballot[wk] = Object.assign({}, vote.ballot[wk], { [kind]: was || null });
    vote.msg = /closed/.test(String(e && e.message)) ? 'Voting has closed.' : 'Your vote did not go in. Try again.';
  }
  vote.busy = false; render();
  return true;
}
// A premium member may playtest any game in an open vote, the two that may come in and the two that may leave
// (ui/explainer.js practiceStart).
export function playtestOk(type) {
  const v = voteNow();
  return !!(v && v.phase === 'open' && isPremium() && ['add', 'leave'].some(k => v.plan[k] && (type === v.plan[k].a || type === v.plan[k].b)));
}
