// The walkthroughs' scripts (games.js says how one is written): the games played by a run played live by the finger.
import * as runner from '/src/ui/runner.js';
import { runPilot, runStart } from '/src/games/shared/runner.js';
import { shellTruth } from '/src/games/shell/rules.js';
import { makeRng } from '/src/core/random.js';

// The runners (Dash, Lane Rush, Flap, Chopper): the inputs that take a run safely to its `k`th obstacle and into it
// (none: to the finish), worked out ahead by the game's own pilot and then pressed by the finger as the run reaches them.
const course = (m, k) => {
  const sim = runStart(m, 'X');
  return runPilot(sim, k == null ? null : m.type === 'chopper' ? sim.from + k : sim.course[k], makeRng('clip')).rec.slice();
};
async function run(h, k, show) {
  const steps = course(h.mini(), k), lane = h.mini().type === 'lane';
  await h.tap(await h.until(() => h.q('[data-act="run-go"]:not(:disabled)'))); await h.wait(show ? 600 : 100);
  h.cut(); await h.until(() => runner.runDraft && runner.runDraft.phase === 'run', 9000);
  const s = h.q('[data-run="scene"]').getBoundingClientRect(), spot = [s.left + s.width * .5, s.top + s.height * .72];
  if (!lane) await h.glide(spot, 20);
  h.roll();
  for (let i = 0, d; (d = runner.runDraft) && d.phase === 'run';) {
    const at = steps[i];
    if (!at) { await h.frame(); continue; }
    if (lane && at[0] - d.sim.n < 130) { await h.glide(h.q(`[data-lane="${at[1] === 'l' ? -1 : 1}"]`), 260); }   // (the finger is on its way to the arrow before it is wanted)
    if (!runner.runDraft || at[0] > d.sim.n + 1) { await h.frame(); continue; }
    if (at[1] === 'r') h.lift(); else { h.press(); if (lane || h.mini().type === 'flap') { await h.wait(50); h.lift(); } }
    i++;
  }
  h.lift(); h.hide();
}
// Three scenes: a run that ends in a crash, its distance kept, and a later run that reaches the finish.
const runs = (k, near) => async h => {
  await h.wait(500); h.cue(); await run(h, k, true);
  h.cue(); await h.wait(400); await h.until(() => !runner.runDraft); await h.mine(); await h.wait(900);
  h.cut(); h.set(m => { m.dist.X = m.cfg.target - near; m.dist.O = Math.round(m.cfg.target * .6); });
  await h.wait(500); h.roll(); h.cue(); await run(h, null); await h.won();
};

// The attention games (Headcount, Flash, Snapshot, Shell Game): Start, the round as it plays, then the right answer.
const answers = {
  async headcount(h, r) {
    const n = String(r.items.filter(i => i.k === r.t).length);
    for (const k of [...n, 'ok']) await h.tap(await h.until(() => h.q(`[data-act="hc-key"][data-k="${k}"]:not(:disabled)`)), 420);
  },
  async flash(h, r) { await h.tap(await h.until(() => h.qa('[data-act="move"]:not(:disabled)')[r.ans]), 600); },
  async snapshot(h, r) {
    for (const i of r.cells) await h.tap(await h.until(() => h.q(`[data-act="snap-cell"][data-i="${i}"]:not(:disabled)`)), 230);
    await h.tap(h.q('[data-act="snap-submit"]'), 350);
  },
  async shell(h, r) { await h.tap(await h.until(() => h.qa('[data-act="move"]:not(:disabled)')[shellTruth(r)]), 600); },
};
async function round(h, cues) {
  const m = h.mini(), r = JSON.parse(JSON.stringify(m.round.X));
  await h.tap(await h.until(() => h.q('[data-act="att-start"]:not(:disabled)')), 600); h.hide();
  await h.until(() => h.q('.att.ph-ans'), 20000); if (cues) h.cue();
  await h.wait(350); await answers[m.type](h, r); h.hide();
}
const attention = (goal = 3) => async h => {
  h.cue(); await h.wait(700); await round(h, true); await h.mine();
  h.cut(); h.set(m => { m.right.X = goal - 1; m.right.O = 1; }); await h.wait(500); h.roll();
  h.cue(); await round(h); await h.won();
};

export const SCRIPTS = {
  dash: {
    play: runs(2, 45),
  },
  lane: {
    play: runs(3, 90),
  },
  flap: {
    play: runs(3, 25),
  },
  chopper: {
    play: runs(70, 55),
  },
  headcount: {
    play: attention(),
  },
  flash: {
    play: attention(),
  },
  snapshot: {
    set: m => { m.round.X.show = 2600; m.round.X.wait = 1500; },
    play: attention(),
  },
  shell: {
    play: attention(),
  },
};
