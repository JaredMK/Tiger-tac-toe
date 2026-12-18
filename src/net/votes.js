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

export const vote = { sched: null, plans: {}, tally: {}, done: {}, ballot: {}, msg: '' };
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
    const plan = votePlan(vote.plans[w]), done = vote.done[w] || null, scheduled = votePhase(w, s, t);
    if (!plan || done?.live || scheduled === 'soon') continue;
    const phase = done || scheduled !== 'open' ? 'closed' : 'open';
    return { wk: w, phase, plan, tally: vote.tally[w] || {}, done, ballot: Object.assign({}, vote.ballot[w], want[w]), times: voteTimes(w, s), sched: s };
  }
  return null;
}
export const closeWords = v => `Voting closes ${dayHour(v.sched.close)} ET`;
export const liveWords = v => `Goes live ${dayHour(v.sched.live)} ET`;

// A ballot for one vote (kind 'add' | 'leave'): only premium members; shown at once, the server's word after. The tick
// can be moved again straight away (Jared: the buttons were greyed until the server answered): while a call is out the
// latest pick is what shows (want) and it is sent as soon as the one before has answered; a refusal puts back the last
// vote the server took.
const want = {}, lines = {};   // want[wk][kind]: the pick on show while its calls are out; lines: one sender a week and kind
function shift(wk, kind, from, to) {
  const tl = vote.tally[wk] = Object.assign({}, vote.tally[wk]), k = tl[kind] = Object.assign({}, tl[kind]);
  if (to) k[to] = (Number(k[to]) || 0) + 1;
  if (from) k[from] = Math.max(0, (Number(k[from]) || 0) - 1);
}
export async function castVote(kind, type) {
  const v = voteNow();
  if (!v || v.phase !== 'open' || !isPremium()) return false;
  const wk = v.wk, was = v.ballot[kind] || null, id = wk + '|' + kind;
  if (was === type) return true;
  shift(wk, kind, was, type);
  (want[wk] = want[wk] || {})[kind] = type;
  vote.msg = ''; render();
  if (lines[id]) return true;                                           // (a call is out: this pick goes after it)
  let ok = lines[id] = { at: was };
  while (want[wk][kind] !== ok.at) {
    const t = want[wk][kind];
    try {
      const r = await call('voteCast', { wk, kind, type: t });
      if (!r || !r.ok) throw new Error((r && r.reason) || 'refused');
      ok.at = t;
    } catch (e) {
      shift(wk, kind, want[wk][kind], ok.at);
      want[wk][kind] = ok.at;
      vote.msg = /closed/.test(String(e && e.message)) ? 'Voting has closed.' : 'Your vote did not go in. Try again.';
    }
  }
  vote.ballot[wk] = Object.assign({}, vote.ballot[wk], { [kind]: ok.at });
  delete want[wk][kind]; delete lines[id];
  render();
  return true;
}
// A premium member may playtest any game in an open vote, the two that may come in and the two that may leave
// (ui/explainer.js practiceStart).
export function playtestOk(type, v = voteNow()) {
  return !!(premiumVisible() && v && v.phase === 'open' && isPremium() && ['add', 'leave'].some(k => v.plan[k] && (type === v.plan[k].a || type === v.plan[k].b)));
}

// The local vote window is for display. Every playtest start needs the server's current ballot and clock.
export async function authorizePlaytest(type) {
  const v = voteNow();
  if (!playtestOk(type, v)) return { ok: false, reason: 'closed' };
  try { return await call('votePlaytest', { wk: v.wk, type }); }
  catch (e) { return { ok: false }; }
}
