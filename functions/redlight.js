'use strict';
// A run starts once in the same transaction as the match lock. Only this server reads
// games/{id}/sec. Never base the wake on the board's RNG or return a future script to a phone.
const crypto = require('node:crypto');
const LEAD = 600, CUE = 650, SKEW = 150, EDGE_GRACE = 450;
const refused = reason => ({ ok: false, reason });

function start(E, rec, side, i, uid, now) {
  const st = rec.state, sq = st.squares?.[i];
  if (st.turn !== side || st.winner || st.sc) return refused('turn');
  if (sq?.mini?.type !== 'redlight' || sq.owner) return refused('bad');
  if (sq.mini.final?.by === side) return refused('bad');
  if (st.lock != null && st.lock !== i) return refused('locked');
  const deadline = E.clockDeadline(st.timer);
  if (deadline != null && now >= deadline) return refused('late');
  const sec = rec.secrets;
  if (!sec.redRun) {
    E.turnOpen(st, i);
    st.lock = i;
    st.lockBy = 'open';   // a single attempt, not a bonus move
    E.dailyLapse(st, i, now);
    // Independent randomness each run, including after an abandoned attempt.
    sec[i] = { seed: crypto.randomBytes(16).toString('hex'), fakeSeed: crypto.randomBytes(16).toString('hex') };
    // Only this attempt uses redRun. A move or timeout repacks the match, clearing it.
    sec.redRun = { uid, side, i, at: now + LEAD, times: [] };
  }
  const run = sec.redRun;
  if (run.side !== side || run.i !== i) return refused('locked');
  const { open } = E.redTimeline(E.fullState(rec).squares[i].mini, side);
  return { ok: true, rec, out: { start: run.at, times: run.times, expired: now >= run.at + open } };
}

// One short long-poll per cue on the warm move callable. Advancing the index or
// repeating a request can't bring a cue forward. The lead includes network latency
// and the rising snore just before a wake, separate from the actual eye animation.
async function cue(E, rec, side, i, at, index, now) {
  const run = rec.secrets.redRun;
  if (!run || run.side !== side || run.at !== at || run.i !== i ||
      rec.state.turn !== side || rec.state.lock !== i || rec.state.winner) return refused('stale');
  if (!Number.isSafeInteger(index) || index < 0) return refused('bad');
  const mini = E.fullState(rec).squares[i].mini;
  const { fakes, wake, open } = E.redTimeline(mini, side);
  const fake = fakes[index];
  const next = fake && fake.at < wake ? fake : null;
  const due = at + (next ? next.at : wake) - CUE;
  const ms = due - now();
  if (ms > 12000) return refused('bad');
  if (ms > 0) await new Promise(resolve => setTimeout(resolve, ms));
  if (now() < due) return refused('early');
  return next ? { ok: true, fake: next } : { ok: true, wake, open };
}

// Each press/release commits an append-only log in the private node. A packet
// carries its prefix too so reorderings can't drop an event. No public redraw,
// new deadline, or match history write until the actual move is settled.
function append(run, times, now) {
  if (!Array.isArray(times) || times.length > 128) return 'bad';
  const elapsed = now - run.at;
  for (let j = 0; j < times.length; j++) {
    const ms = times[j];
    if (!Number.isInteger(ms) || ms < 0 || (j && ms <= times[j - 1])) return 'bad';
    if (ms > elapsed + SKEW) return 'fast';
    if (j < run.times.length ? ms !== run.times[j] : ms < elapsed - EDGE_GRACE) return 'stale';
  }
  if (times.length > run.times.length) run.times = times;
  return null;
}

async function edge(ref, uid, i, at, times, received) {
  let why;
  const tx = await ref.transaction(raw => {
    if (raw === null) { why = 'stale'; return raw; }
    const sec = JSON.parse(raw), run = sec.redRun;
    if (!run || run.uid !== uid || run.i !== i || run.at !== at) { why = 'stale'; return undefined; }
    why = append(run, times, received);
    return why ? undefined : JSON.stringify(sec);
  }, undefined, false);
  return tx.committed && !why ? { ok: true } : refused(why || 'busy');
}

function check(E, rec, mini, side, i, move, now) {
  if (mini.final?.by === side) return move === 'claim' ? { move } : { why: 'bad' };
  const run = rec.secrets.redRun;
  if (!run || run.i !== i || run.side !== side || rec.state.lock !== i || rec.state.turn !== side) return { why: 'start' };
  // No AI policy, score, seed, wake time or claimed result from a phone.
  if (!move || !Array.isArray(move.times) || Object.keys(move).length !== 1) return { why: 'bad' };
  const why = append(run, move.times, now);
  if (why) return { why };
  const timeline = E.redTimeline(mini, side);
  // Edges during a delayed cue can arrive after the eyes opened. They cannot
  // change the result, even if the player disconnects and resumes a stale run.
  const times = run.times.filter(ms => ms <= timeline.open);
  const result = E.redResult(mini, side, times, timeline);
  if (now - run.at + SKEW < result.end) return { why: 'fast' };
  return { move: { times } };
}

// The turn ran out with a run under way. Once the eyes have opened its result is settled by the presses
// the server already holds, so closing the app while caught cannot dodge the penalty, and a run that
// crossed the line before a dropped connection still counts. A run the eyes had not judged is let go.
function settle(E, rec, now) {
  const st = rec.state, run = rec.secrets && rec.secrets.redRun;
  if (!run || st.winner || st.lock !== run.i || st.turn !== run.side) return null;
  const mini = E.fullState(rec).squares[run.i].mini;
  if (mini.type !== 'redlight' || mini.final?.by === run.side) return null;
  const timeline = E.redTimeline(mini, run.side);
  if (now < run.at + timeline.open) return null;
  return { i: run.i, move: { times: run.times.filter(ms => ms <= timeline.open) } };
}

module.exports = { start, cue, edge, check, settle };
