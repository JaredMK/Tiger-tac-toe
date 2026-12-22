// One attempt, measured in integer milliseconds from the beginning of the walk.
// Both seeds stay in the private part of a match. Fakes cover the whole possible
// interval, so seeing the false alarms never reveals when the monster will wake.
import { makeRng, randInt, needRng } from '../../core/random.js';
import { tune } from '../../core/tune.js';

export const RED_SHOW = 1500;
export const redWaits = (mini, p) => mini.final?.by === p;
export function redCfg(mini) {
  const v = tune(mini);
  return { length: v.length, speed: v.speed, min: Math.round(1000 * Math.min(v.sleepMin, v.sleepMax)),
    max: Math.round(1000 * Math.max(v.sleepMin, v.sleepMax)), telegraph: v.telegraph,
    freq: v.freq, scare: v.scare / 100, penalty: v.penalty, fixed: v.fixed, even: v.even !== 'off',
    skill: v.skill, ai: { easy: v.aiEasy, normal: v.aiNormal, hard: v.aiHard } };
}
export function create(type, rng) {
  return { type, seed: randInt(needRng(rng), 1e9), fakeSeed: randInt(rng, 1e9),
    pos: { X: 0, O: 0 }, n: { X: 0, O: 0 }, final: null, last: null };
}
export function secret(m) { return m.seed == null ? null : { seed: m.seed, fakeSeed: m.fakeSeed }; }
export function hide(m) { delete m.seed; delete m.fakeSeed; }
export function publicView(m) {
  return { type: m.type, pos: { ...m.pos }, n: { ...m.n }, final: m.final ? { ...m.final } : null,
    last: m.last ? JSON.parse(JSON.stringify(m.last)) : null };
}
export function redTimeline(mini, p) {
  const c = redCfg(mini), key = `redlight:${p}:${mini.n[p]}:`;
  const wake = c.min + randInt(makeRng(key + mini.seed), c.max - c.min + 1);
  const rng = makeRng(key + 'f:' + mini.fakeSeed), fakes = [];
  const chance = { none: 0, low: 0.22, medium: 0.48, high: 0.8 }[c.freq];
  for (let at = 500 + randInt(rng, 350); at < c.max; at += 700 + randInt(rng, 350)) {
    const roll = rng(), kind = ['shuffle', 'twitch', 'snort', 'peek'][randInt(rng, 4)];
    const duration = 280 + randInt(rng, 180);
    if (roll < chance) fakes.push({ at, kind, duration });
  }
  return { wake, open: wake + c.telegraph, fakes };
}

// Alternate press and release. An unmatched press means still walking when the eyes open.
export function redWalk(times, t) {
  let total = 0;
  for (let i = 0; i < times.length && times[i] < t; i += 2) total += Math.min(t, times[i + 1] ?? t) - times[i];
  return total;
}
function finishTime(times, open, needed) {
  for (let i = 0; i < times.length; i += 2) {
    const span = (times[i + 1] ?? open) - times[i];
    if (span >= needed) return times[i] + needed;
    needed -= span;
  }
  return null;
}
export function redResult(mini, p, times, timeline) {
  const c = redCfg(mini), from = mini.pos[p], { open, wake, fakes } = timeline;
  const needed = Math.ceil(Math.round((c.length - from) * 1000) / c.speed);
  const finish = finishTime(times, open, needed), end = finish ?? open;
  const peak = finish == null ? Math.round(from * 1000 + c.speed * redWalk(times, end)) / 1000 : c.length;
  const caught = finish == null && times.length % 2 === 1;
  const penalty = c.penalty === 'fixed' ? Math.max(0, peak - c.fixed) : c.penalty === 'half' ? peak / 2 : 0;
  const to = caught ? Math.round(penalty * 1000) / 1000 : peak;
  return { by: p, wake, open, fakes, times: times.slice(), from, peak, to, end, caught };
}

// A local computer picks its response latency without seeing the secret. Only here,
// when playing its move, do we turn its reactions into the same press/release log.
// Online the server accepts only timestamp logs, never computer instructions.
function computerTimes(reaction, timeline, c) {
  const { wake, open, fakes } = timeline, times = [0];
  for (const f of fakes) {
    if (f.at + reaction >= wake || f.at <= times[times.length - 1]) break;
    if (reaction < 190 && f.kind !== 'peek') continue;
    times.push(f.at + reaction);
    const resume = f.at + Math.max(reaction + 1, f.duration + Math.round(reaction * (0.5 + c.scare)));
    if (resume >= wake) return times;
    times.push(resume);
  }
  if (wake + reaction <= open) times.push(wake + reaction);
  return times;
}
export function apply(mini, p, move) {
  if (redWaits(mini, p)) {
    if (move !== 'claim') return { ok: false, reason: 'bad' };
    mini.last = null;
    return { ok: true, outcome: 'win', note: 'unanswered' };
  }
  if (!move || typeof move !== 'object' || Object.keys(move).length !== 1 || mini.seed == null) return { ok: false, reason: 'bad' };
  const c = redCfg(mini), t = redTimeline(mini, p), o = p === 'X' ? 'O' : 'X';
  const times = Number.isInteger(move.reaction) && move.reaction > 0 && move.reaction <= 1000
    ? computerTimes(move.reaction, t, c) : move.times;
  if (!Array.isArray(times) || times.length > 128) return { ok: false, reason: 'bad' };
  let prev = -1;
  for (const at of times) {
    if (!Number.isInteger(at) || at <= prev || at > t.open) return { ok: false, reason: 'bad' };
    prev = at;
  }
  const last = mini.last = redResult(mini, p, times, t);
  mini.pos[p] = last.to;
  mini.n[p]++;
  if (mini.final?.by === o) {
    last.ans = last.to === c.length ? 'tie' : 'held';
    return last.ans === 'tie' ? { ok: true, outcome: 'draw', note: 'tie' } : { ok: true, outcome: 'win', winner: o, note: 'held' };
  }
  if (last.to < c.length) return { ok: true, outcome: 'continue', note: last.caught ? 'caught' : 'safe' };
  if (c.even && mini.n[p] > mini.n[o]) {
    mini.final = { by: p };
    last.reached = true;
    return { ok: true, outcome: 'continue', note: 'reached' };
  }
  return { ok: true, outcome: 'win', note: 'won' };
}
export function timeoutClose() { return null; }
export function randomMove(mini, p, rng) {
  if (redWaits(mini, p)) return 'claim';
  return { times: [0, Math.round(redCfg(mini).min * (0.75 + 0.25 * needRng(rng)()))] };
}
export function moveFlash(m, p, range, bjFrom, mini, flash) {
  // `sh`: the square's wake shadow (%), so a replay knows to stay silent before the eyes open at 0.
  if (mini.last) flash.redlight = { ...mini.last, sh: tune(mini).wakeShadow };
}
export function flashMs(f, winLen, won) { return f.redlight ? f.redlight.end + RED_SHOW + (won ? 400 : 0) : 0; }
