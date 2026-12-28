import { h, setSq } from './stage.js';
import { makeRng } from '/src/core/random.js';
import { localBest } from '/src/core/ai.js';
import { publicMini } from '/src/core/engine.js';
import { PHYSICS } from '/src/games/shared/physics.js';
import { poolLook } from '/src/ui/physics.js';
import { bullsRing, bullsWave } from '/src/games/bullseye/rules.js';
import { snakeHand, snakePlan } from '/src/games/snake/rules.js';
import { bowlPick } from '/src/games/bowling/ai.js';
import { bowlMeterU, bowlPeriods, bowlWave } from '/src/games/bowling/rules.js';
import { clawTarget, clawX } from '/src/games/claw/rules.js';
import { tune } from '/src/core/tune.js';
const E = h.E, clock = () => window.__clock.now();
const marks = {};
const mark = k => { marks[k] = clock(); };
const own = (list, p) => { for (const i of list) state.squares[i].owner = p; };
const sq = i => state.squares[i].mini;
const busy = () => !!(state.flash || state.done || state.spot);
const rect = s => { const r = document.querySelector(s).getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(v => Math.round(v * 10) / 10); };
// The move as it would come out, on a copy.
const tryMove = (i, by, m, seed = 1) => { const st = structuredClone(state); st.turn = by; st.flash = null; st.done = null; st.lock = null; const r = E.playMove(st, i, m, makeRng('film' + seed), { at: Date.now() }); return { r, st, mini: st.squares[i].mini }; };
const smart = (i, by, level = 'hard') => localBest(publicMini(sq(i), by), by, makeRng('smart'), {}, { value: 1, behind: 0, level, diff: 'hard', until: null }).move;
const SETUPS = {
  // the match as it stands at each point of the story
  start() { },
  two() { own([2, 6], 'X'); },
  three() { own([2, 6], 'X'); own([8], 'O'); },
  four() { own([2, 6], 'X'); own([0, 8], 'O'); },
};
const POOL0 = { cue: [36, 122], o1: [69, 55], x3: [20, 34], black: [24, 96] };
function poolSet(balls) { const m = state.squares.find(q => q.mini.type === 'pool').mini; m.balls = structuredClone(balls); m.down = {}; for (const id of ['x1', 'x2', 'x3', 'o1', 'o2', 'o3', 'cue', 'black']) if (!balls[id]) m.down[id] = true; m.pocketed = { X: 2, O: 2 }; m.last = null; }
function progress() {   // a match under way: every open square has been played in
  sq(1).last = null;
  const p = sq(3); if (p.pts) p.pts = { X: 0, O: 0 };
}
async function open(i, by) {
  state.turn = by; state.lock = null; state.flash = null; state.done = null; commit(); setSq(i);
  await h.wait(500);
}
async function enter(i, ms = 380) { await h.tap(`.board .sq[data-i="${i}"]`, ms); mark('tap'); await h.until(() => state.screen === 'mini'); await h.wait(420); mark('in'); marks.gwrap = rect('main .gwrap'); }
async function leave(i, hold = 2300) { await h.until(() => state.squares[i].owner, 30000); mark('won'); await h.until(() => state.screen !== 'mini', 30000); mark('out'); await h.wait(hold); }
async function poolShot(s, k = 1) {
  const { cue, at } = poolLook(), butt = a => [at.ball[0] - Math.sin(a) * 38 * at.k, at.ball[1] + Math.cos(a) * 38 * at.k], from = cue.aim;
  await h.glide(butt(from), 300 * k); h.press(); await h.wait(80);
  let a = from; const by = Math.atan2(Math.sin(s.aim - from), Math.cos(s.aim - from)), to = from + by;
  for (let i = 1; i <= 10; i++) { a = from + (to - from) * i / 10; await h.glide(butt(a), 520 * k / 10); }
  await h.wait(120 * k); h.lift(); await h.wait(120 * k); mark('aimed');
  await h.glide(at.grip(0), 260 * k); h.press(); await h.wait(70); await h.glide(at.grip(s.power), 480 * k); await h.wait(200 * k); mark('shoot'); h.lift(); h.hide();
}
function meets(f, t, want, near) { for (let k = 0; k < 6000; k++) if (Math.abs(f(t + k) - want) <= near) return t + k; throw new Error('the meter never gets to ' + want); }
async function stop(t) { await h.when(t, h.press); await h.wait(110); h.lift(); }
const SHOTS = {
  // The hook: the board at match point, into Pool, Opie's shot at the last ball rattles out.
  async hook() {
    SETUPS.four(); poolSet(POOL0); await open(4, 'O');
    const plan = smart(4, 'O'); let pick = null;
    for (let k = 1; k < 80 && !pick; k++) for (const sg of [1, -1]) for (const pw of [0, -0.08, 0.08]) {
      const m = { aim: plan.aim + sg * k * 0.004, power: Math.min(1, plan.power + pw) }, t = tryMove(4, 'O', m), l = t.mini.last, b = t.mini.balls.o1;
      if (!pick && t.r.ok && l && !l.pocketed.length && b && Math.hypot(b[0] - 100, b[1]) < 30 && Math.hypot(b[0] - 100, b[1]) > 9) pick = m;
    }
    if (!pick) throw new Error('no near miss');
    marks.plan = [plan, pick]; await h.wait(400); mark('start'); await h.wait(650);
    await enter(4); await h.wait(250);
    await poolShot(pick, 0.75); await h.until(() => state.flash, 5000); await h.until(() => !busy(), 30000); mark('rest'); await h.wait(900);
  },
  async bullseye() {
    SETUPS.start(); sq(2).pts = { X: 6, O: 5 }; await open(2, 'X'); mark('start'); await h.wait(500); await enter(2);
    const peek = window.__peek.bullseye;
    await h.glide('main .gwrap button[data-act="bulls"]', 400); await h.until(() => peek().aim);
    const { aim, src } = peek(); await stop(meets(t => bullsWave(t - aim.t0, src.per), clock() + 500, 0.5, 0.004)); mark('s1');
    await stop(meets(t => bullsWave(t - peek().aim.t1, src.perY), clock() + 450, 0.452, 0.004)); mark('s2');
    await stop(meets(t => bullsRing(src.circ, t - peek().aim.t2), clock() + 450, src.circ.rmin, 0.25)); mark('throw'); h.hide();
    await leave(2);
  },
  async snake() {
    SETUPS.start(); own([2], 'X'); sq(6).score = { X: 26, O: 19 }; sq(6).tries = { X: 3, O: 3 }; await open(6, 'X'); mark('start'); await h.wait(500); await enter(6);
    const get = () => { const d = window.__peek.snake().draft; return d && d.phase !== 'end' ? d : null; }, hand = { ...snakeHand(sq(6), 'hard'), slip: 0 }, WAYS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
    const box = () => document.querySelector('main .gwrap').getBoundingClientRect();
    const swipe = async way => { const r = box(), c = [r.left + r.width / 2, r.top + r.height * 0.7]; await h.glide([c[0] - way[0] * 20, c[1] - way[1] * 20], 50); h.press(); await h.glide([c[0] + way[0] * 30, c[1] + way[1] * 30], 70); h.lift(); };
    await h.tap('[data-act="snk-start"]', 400); mark('go'); await h.until(get, 4000);
    while (get()) { const sim = get().sim, k = sim.k, d = snakePlan(sim, hand); if (d != null && d !== sim.dir) await swipe(WAYS[d]); await h.until(() => !get() || get().sim.k > k, 30000); }
    mark('end'); h.hide(); await leave(6);
  },
  async golf() {
    SETUPS.two(); const m = sq(8), o = PHYSICS.lib.HOLES[m.hole], far = q => Math.hypot(q[0] - o.cup[0], q[1] - o.cup[1]);
    m.balls.O = o.path.slice().reverse().find(q => far(q) >= 22).slice(); m.balls.X = o.path.slice().reverse().find(q => far(q) >= 55).slice(); m.shots = { X: 3, O: 2 };
    await open(8, 'O');
    let s = null;
    for (const rad of [26, 22, 30, 18]) for (let k = 0; k < 16 && !s; k++) {
      const an = k * Math.PI / 8 + 0.2, b0 = [o.cup[0] + Math.sin(an) * rad, o.cup[1] + Math.cos(an) * rad]; if (b0[0] < 8 || b0[0] > 92 || b0[1] < 8) continue;
      m.balls.O = b0.map(v => Math.round(v * 10) / 10); const direct = Math.atan2(o.cup[0] - b0[0], -(o.cup[1] - b0[1]));
      for (const pw of [0.34, 0.4, 0.3, 0.46]) for (const d of [0, 0.012, -0.012]) { const c = { aim: direct + d, power: pw }; let t; try { t = tryMove(8, 'O', c); } catch (e) { continue; } if (!s && t.r.ok && t.st.squares[8].owner === 'O') s = c; }
    }
    if (!s) throw new Error('the putt misses ' + JSON.stringify([o.cup, o.tee]));
    commit(); await h.wait(100);
    marks.putt = [s, m.balls.O]; mark('start'); await h.wait(500); await enter(8); await h.wait(200);
    const r = document.querySelector('main .gwrap [data-phys="scene"]').getBoundingClientRect(), from = [r.left + r.width * 0.5, r.top + r.height * 0.45], len = s.power * 0.42 * r.height;
    await h.glide(from, 380); h.press(); await h.wait(120);
    await h.glide([from[0] - Math.sin(s.aim) * len, from[1] + Math.cos(s.aim) * len], 650); await h.wait(260); mark('shoot'); h.lift(); h.hide();
    await leave(8);
  },
  async plinko() {
    SETUPS.three(); const m = sq(0); m.pts = { X: 4, O: 10 }; m.used = [false, true, false, false, true, false, false];
    await open(0, 'O'); mark('start'); await h.wait(500); await enter(0); await h.wait(250);
    let slot = null; for (const k of [3, 2, 5, 0, 6]) { try { h.luck('O', k, (x, r, st) => !!st.squares[0].owner && x.last.pts >= 3); slot = k; break; } catch (e) { /* another slot */ } }
    if (slot == null) throw new Error('no winning drop');
    const b = await h.until(() => h.btn(slot)); await h.glide(b, 420); await h.tap(null); mark('drop'); h.hide();
    await leave(0);
  },
  // The decider: one ball left each, Opie sinks it; the stamp, three in a row, the result.
  async win() {
    SETUPS.four(); poolSet({ cue: [58, 96], o1: [82, 30], x3: [20, 34], black: [24, 96] }); await open(4, 'O');
    const plan = smart(4, 'O'); let pick = null;
    for (let k = 0; k < 60 && !pick; k++) for (const sg of [1, -1]) for (const pw of [0, 0.1, -0.1]) { const m = { aim: plan.aim + sg * k * 0.003, power: Math.max(0.3, Math.min(1, plan.power + pw)) }, t = tryMove(4, 'O', m); if (!pick && t.r.ok && t.st.winner === 'O' && !t.mini.last.scratch) pick = m; }
    if (!pick) throw new Error('no winning shot');
    mark('start'); await h.wait(700); await enter(4); await h.wait(250);
    await poolShot(pick, 0.9); await h.until(() => state.flash, 5000);
    await h.until(() => state.squares[4].owner, 30000); mark('won'); await h.until(() => state.screen !== 'mini', 30000); mark('out');
    await h.until(() => state.screen === 'win', 30000); mark('result'); await h.wait(3200);
  },
  // ---- the Friends ad's match: bowling, claw, pool, gems, peg drop (centre), four in a row, snake, pinball, golf ----
  async f_bowl() {
    own([8], 'X'); own([5], 'O'); const m = sq(0); await open(0, 'X');
    const per = bowlPeriods(tune(m)); let pick = null;
    for (const pins of [27, 26, 25]) { m.pins = { X: pins, O: 22 }; m.rolls = { X: 4, O: 4 }; const c = bowlPick(m, 'X', makeRng('film'), 'hard').c, t = tryMove(0, 'X', { aim: c.aim, curve: c.curve, power: c.power }); if (t.r.ok && t.st.squares[0].owner === 'X' && t.mini.last && (t.mini.last.strike || t.mini.last.down >= 9 || true)) { pick = c; marks.roll = [pins, t.mini.last && { strike: t.mini.last.strike, n: t.mini.last.n }]; break; } }
    if (!pick) throw new Error('no winning roll');
    commit(); await h.wait(100); mark('start'); await h.wait(500); await enter(0); await h.wait(150);
    const v = [pick.aim, pick.curve, pick.power], f = h.q('.phys').getBoundingClientRect();
    await h.glide([f.left + f.width / 2, f.bottom - 40], 350);
    for (let k = 0; k < 3; k++) { await stop(meets(t => bowlWave(t - window.__peek.bowling().live.t0, per[k], k), clock() + 380, bowlMeterU(k, v[k]), 0.004)); mark('b' + k); }
    h.hide(); await leave(0);
  },
  async f_claw() {
    own([0, 8], 'X'); own([5], 'O'); const m = sq(1); m.won = { X: 1, O: 1 }; m.got.X = m.case.slice(0, 1); m.got.O = m.case.slice(1, 2); m.case = m.case.slice(2); await open(1, 'O'); mark('start'); await h.wait(500); await enter(1); await h.wait(150);
    await h.glide('main .gwrap [data-act="claw-drop"]', 400);
    const P = window.__peek.claw(), t0 = P.sweep.t0, x = k => clawX(m, k);
    let k = Math.round((clock() + 700 - t0) * 0.12);
    for (;; k++) { const g = clawTarget(m.case, x(k)); if (g && Math.abs(x(k) - m.case[g.i].x) <= 0.5) break; if (k > 6000) throw new Error('no prize under the claw'); }
    h.luck('O', { k }, x2 => x2.won.O === 2); await stop(t0 + k / 0.12 + 4); mark('drop'); h.hide();
    await h.until(() => state.flash, 5000); await h.until(() => !busy(), 30000); mark('rest'); await h.wait(700);
  },
  async f_pool() {
    own([0, 8], 'X'); own([1, 5], 'O'); poolSet({ cue: [40, 104], x3: [22, 44], o1: [74, 120], black: [70, 60] }); await open(2, 'X');
    const plan = smart(2, 'X'); let pick = null;
    for (let k = 0; k < 60 && !pick; k++) for (const sg of [1, -1]) for (const pw of [0, 0.1, -0.1]) { const mv = { aim: plan.aim + sg * k * 0.003, power: Math.max(0.3, Math.min(1, plan.power + pw)) }, t = tryMove(2, 'X', mv); if (!pick && t.r.ok && t.st.squares[2].owner === 'X' && !t.mini.last.scratch) pick = mv; }
    if (!pick) throw new Error('no winning shot');
    mark('start'); await h.wait(500); await enter(2); await h.wait(200);
    await poolShot(pick, 0.85); await leave(2);
  },
  async f_win() {
    own([0, 2, 8], 'X'); own([1, 5], 'O'); const m = sq(4); m.pts = { X: 9, O: 7 }; m.used = [false, true, false, false, true, false, false];
    await open(4, 'X'); mark('start'); await h.wait(700); await enter(4); await h.wait(250);
    let slot = null; for (const k of [3, 2, 5, 0, 6]) { try { h.luck('X', k, (x, r, st) => st.winner === 'X' && x.last.pts >= 3); slot = k; break; } catch (e) { /* another slot */ } }
    if (slot == null) throw new Error('no winning drop');
    const b = await h.until(() => h.btn(slot)); await h.glide(b, 420); await h.tap(null); mark('drop'); h.hide();
    await h.until(() => state.squares[4].owner, 30000); mark('won'); await h.until(() => state.screen !== 'mini', 30000); mark('out');
    await h.until(() => state.screen === 'win', 30000); mark('result'); await h.wait(3200);
  },
};
export async function run(name, rate) {
  await h.wait(200);
  window.__clock.rate(rate);
  await h.wait(60); window.__snd.length = 0; try { marks.board = rect('.board'); marks.hdr = rect('.hdr'); } catch (e) { /* not on the board */ }
  await SHOTS[name](h);
  h.hide(); const end = clock(), t0 = marks.start || end;
  const rects = {}; for (const [k, s] of [['app', '#app']]) try { rects[k] = rect(s); } catch (e) { /* none */ }
  return { t0, end, marks, snd: window.__snd, rects };
}
