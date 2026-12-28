// Walkthrough scripts, part 5: the games played live (runs, timed rounds, shots) and the last few with controls of
// their own. The finger plays them for real: it reads the attempt under way through window.__peek (record.js PEEK).
import { later, smart } from './play.js';
import { makeRng } from '/src/core/random.js';
import { fingDraft } from '/src/ui/finger.js';
import { fingAi, fingUnlog, FING } from '/src/games/shared/finger.js';
import { munDraft } from '/src/games/muncher/view.js';
import { layoutOf, munHand, munPilot, munUnlog } from '/src/games/muncher/rules.js';
import { snakeHand, snakePlan } from '/src/games/snake/rules.js';
import { pushCfg, pushDrops, pushGoal, pushHz, pushSim } from '/src/games/pusher/rules.js';
import { SW, swarmHand, swarmPlan } from '/src/games/swarm/rules.js';
import { SLICE, sliceAt } from '/src/games/slice/rules.js';
import { hippoAi, hippoHand, hippoUnlog } from '/src/games/hippo/rules.js';
import { SHK } from '/src/games/shark/rules.js';
import { FF, frenzyHand, frenzyLook } from '/src/games/frenzy/rules.js';
import { rallyTrack } from '/src/games/rally/rules.js';
import { rhHit, rhStart } from '/src/games/roadhop/rules.js';
import { hivePuzzle } from '/src/games/hive/rules.js';
import { blockTry } from '/src/games/blocks/rules.js';
import { PHYSICS } from '/src/games/shared/physics.js';
import { poolLook } from '/src/ui/physics.js';
import { gpPlace } from '/src/games/geopin/rules.js';
import { MAPH, mapY } from '/src/games/geopin/view.js';

const peek = id => window.__peek[id](), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const box = (h, sel) => (sel ? h.q(sel) : document.querySelector('main .gwrap')).getBoundingClientRect();   // (none: the whole game)
// An attempt let run on unseen to its end, then the square as `f` leaves it, on show again.
async function near(h, live, f) {
  h.cut(); h.lift(); h.hide(); await h.until(() => !live(), 60000);
  await h.until(() => state.flash || state.turn !== 'X', 3000).catch(() => {}); await h.mine();   // (its result shows a moment after it ends)
  await later(h, f);
}
// The best of the computer's own attempts at this square (each from its own seed): the shortest that is `good`.
function bestRun(n, make, good) {
  let best = null;
  for (let s = 0; s < n; s++) { const r = make(makeRng('clip' + s)); if (r && good(r) && (!best || r.steps < best.steps)) best = r; }
  if (!best) throw new Error('no attempt wins it');
  return best;
}
const wonRun = r => r.end === 'won' || r.end === 'win' || r.end === 'top' || r.end === 'all';

// ---------- the timed rounds ----------
const live = id => () => peek(id).round.live;
const went = L => performance.now() - L.t0;
async function sliceRound(h, stop) {
  const get = live('slice'), t0 = h.clock();
  await h.tap('[data-act="fs-go"]', 600);
  const cut = new Set();
  while (get() && !(stop && h.clock() - t0 > stop)) {
    const L = get(), t = went(L) + 230, r = box(h, 'canvas.fscv'), u = r.width / SLICE.w, up = i => sliceAt(L.items[i], t);
    const bombs = L.items.map((x, i) => i).filter(i => L.items[i].k < 0 && up(i)).map(up);
    const i = L.items.findIndex((x, k) => x.k >= 0 && !cut.has(k) && up(k) && up(k)[1] < 88 && up(k)[1] > 14 && !bombs.some(b => Math.abs(b[1] - up(k)[1]) < 24 && Math.abs(b[0] - up(k)[0]) < 34));
    if (i < 0) { await h.wait(16); continue; }
    cut.add(i); const q = up(i), put = (dx, dy) => [r.left + (q[0] + dx) * u, r.top + (q[1] + dy) * u];
    await h.glide(put(-16, 7), 150); h.press(); await h.glide(put(16, -7), 150); h.lift();
  }
}
async function rhythmRound(h, stop) {
  const get = live('rhythm'), t0 = h.clock();
  await h.tap('[data-act="rt-go"]', 600);
  const notes = [...get().notes].sort((a, b) => a.t - b.t);
  for (const n of notes) {
    if (!get() || stop && h.clock() - t0 > stop) return;
    const r = box(h, '.rtfield'), left = n.t - went(get());
    await h.glide([r.left + r.width * (8 + (n.lane + 0.5) * 28) / 100, r.top + r.height * 97 / 120], clamp(left - 60, 30, 260));
    await h.until(() => !get() || went(get()) >= n.t - 12, 4000);
    if (get()) { h.press(); await h.wait(60); h.lift(); }
  }
}
async function molesRound(h, stop) {
  const get = live('moles'), t0 = h.clock();
  await h.tap('[data-act="ml-go"]', 600);
  const items = get().items.map((x, i) => ({ ...x, i })).filter(x => x.k === 0).sort((a, b) => a.t - b.t);
  for (const x of items) {
    if (!get() || stop && h.clock() - t0 > stop) return;
    await h.until(() => !get() || went(get()) >= x.t + 90, 5000); const L = get(); if (!L) return;
    const r = box(h, 'canvas.mlcv'), u = r.width / 100, q = L.holes[x.h];
    await h.glide([r.left + q.x * u, r.top + (q.y - 14) * u], 280); h.press(); await h.wait(70); h.lift();
  }
}
async function hippoRound(h, stop) {
  const get = live('hippo'), t0 = h.clock(), m = h.mini();
  const run = bestRun(60, rng => hippoAi(m, 'X', rng, hippoHand(m, 'hard')).move, r => stop || r.end === 'won');
  await h.tap('[data-act="hgb-go"]', 600);
  for (const [n] of hippoUnlog(run.log, run.steps)) {
    await h.until(() => !get() || get().sim.n >= n, 9000);
    if (!get() || stop && h.clock() - t0 > stop) return;
    h.press(); await h.wait(90); h.lift();
  }
}
async function sharkRound(h, stop) {
  const get = live('shark'), t0 = h.clock(), Q = SHK.Q;
  await h.tap('[data-act="shk-go"]', 600);
  const at = () => { const r = box(h, 'canvas.shkcv'); return (x, y) => [r.left + r.width * x / SHK.W, r.top + r.height * y / SHK.H]; };
  await h.glide(at()(SHK.W / 2, SHK.H / 2 + 8), 200); h.press();
  while (get() && !(stop && h.clock() - t0 > stop)) {
    const s = get().sim, hx = s.hx / Q, hy = s.hy / Q, all = s.balls.filter(b => b.on), v = s.hv / Q;
    let best = null;
    for (let k = 0; k < 24; k++) {                                  // (each way it could swim: the food it nears, the wrong fish it would meet)
      const a = k / 24 * 2 * Math.PI, dx = Math.cos(a), dy = Math.sin(a); let score = 0;
      for (const b of all) for (let n = 4; n <= 48; n += 4) {
        const gap = Math.hypot(clamp(hx + dx * v * n, 4, SHK.W - 4) - (b.x + b.vx * n) / Q, clamp(hy + dy * v * n, 4, SHK.H - 4) - (b.y + b.vy * n) / Q);
        if (b.k) score -= gap < 11 ? (11 - gap) * 2 : 0; else score += gap < 7 ? 160 / n : 12 / (gap + n / 2);
      }
      if (!best || score > best.score) best = { score, dx, dy };
    }
    await h.glide(at()(clamp(hx + best.dx * 16, 4, SHK.W - 4), clamp(hy + best.dy * 16, 4, SHK.H - 4)), 110);
  }
  h.lift();
}
async function frenzyRound(h, stop) {
  const get = live('frenzy'), t0 = h.clock(), m = h.mini(), hand = { ...frenzyHand(m, 'hard'), care: 1, err: 0 }, memo = new Map(), rng = makeRng('clip');
  await h.glide('.ffpad', 600); h.press();
  while (get() && !(stop && h.clock() - t0 > stop)) {
    const s = get().sim, c = frenzyLook(s, rng, hand, memo), dx = c % (FF.W + 1) - s.x / FF.Q, dy = Math.floor(c / (FF.W + 1)) - s.y / FF.Q, d = Math.hypot(dx, dy) || 1;
    const r = box(h, '.ffpad'), k = Math.min(1, d / 10) * r.width / 2 * 0.66;
    await h.glide([r.left + r.width / 2 + dx / d * k, r.top + r.height / 2 + dy / d * k], 90);
  }
  h.lift();
}
// Road Race: the wheel held and turned to follow the road; `crash` ms in, held straight on until the car leaves it.
async function drive(h, crash) {
  const get = live('rally'); await h.glide('.rrgo', 600);
  const r = box(h), b = box(h, '.rrgo'), x0 = b.left + b.width / 2, y0 = b.top + b.height / 2, t0 = h.clock();
  let w = 0; h.press();
  while (get()) {
    const L = get(), S = L.S, tr = rallyTrack(h.mini()), c = L.c;
    if (S && c && !(crash && h.clock() - t0 > crash)) {
      const q = (S.i + c.look) % tr.x.length, dx = tr.x[q] - S.x, dy = tr.y[q] - S.y;
      const want = clamp(2 * (S.hx * dy - S.hy * dx) / (dx * dx + dy * dy) * c.speed / c.turn, -1, 1);
      w += clamp(want - w, -0.16, 0.16);
    }
    await h.glide([x0 + w * Math.max(24, r.width * 0.2), y0], 1);
  }
  h.lift(); h.hide();
}
async function hop(h, stop) {
  const get = live('roadhop'), t0 = h.clock(), m = h.mini();
  // The soonest way home by one of X's tokens, begun a moment after Go with 12 steps or more between hops, every square
  // clear of cars whether the finger is on time or up to two steps late.
  const s0 = rhStart(m, 'X'), LATE = 2, REST = 12, HOPS = [[0, 1], [1, 0], [0, -1], [-1, 0]];
  const free = (x, y, a, b) => { for (let n = a; n <= b; n++) if (rhHit({ ...s0, x, y, n })) return false; return true; };
  const tok = (x, y) => (s0.tok.find(t => t[0] === y && t[1] === x) || [])[2];
  const seen = new Set(), todo = Array.from({ length: 700 }, () => []); let moves = null;
  todo[14].push({ x: s0.x, y: s0.y, got: false, w: [] });
  for (let n = 14; n < 660 && !moves; n++) for (const st of todo[n]) {
    const id = [st.x, st.y, st.got, n].join(); if (seen.has(id)) continue; seen.add(id);
    if (st.y === s0.c.lanes + 1) { if (st.got) moves = st.w; continue; }
    if (free(st.x, st.y, n, n + 1)) todo[n + 1].push(st);
    for (let d = 0; d < 4; d++) {
      const x = st.x + HOPS[d][0], y = st.y + HOPS[d][1];
      if (x < 0 || x > 6 || y < 0 || y === s0.c.lanes + 1 && !st.got || tok(x, y) === 'O' || !free(st.x, st.y, n, n + LATE) || !free(x, y, n, n + REST + LATE)) continue;
      todo[n + REST].push({ x, y, got: st.got || tok(x, y) === 'X', w: [...st.w, [n, d]] });
    }
  }
  if (!moves) throw new Error('no way home ' + seen.size + ' ' + Math.max(...[...seen].map(q => +q.split(',')[1])));
  await h.tap('[data-act="rh-go"]', 600);
  for (const [n, d] of moves) {
    if (stop && h.clock() - t0 > stop) return;
    // Tap anywhere to hop forward; a short swipe hops sideways or back (the finger already down, so the flick is on time).
    const r = box(h), c = [r.left + r.width / 2, r.top + r.height * 0.62], w = [[0, 0], [1, 0], [0, 1], [-1, 0]][d];
    await h.glide([c[0] - w[0] * 12, c[1] - w[1] * 12], 70); if (d) h.press();
    await h.until(() => !get() || get().sim.n >= n - 1, 9000); if (!get()) { if (d) h.lift(); return; }
    if (d) await h.glide([c[0] + w[0] * 14, c[1] + w[1] * 14], 16); else { h.press(); await h.wait(20); }
    h.lift();
  }
}

// ---------- the runs ----------
const WAYS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
async function swipe(h, way) {                                       // (a short flick of the finger that way, about the middle of the game)
  const r = box(h), c = [r.left + r.width / 2, r.top + r.height * 0.7];
  await h.glide([c[0] - way[0] * 20, c[1] - way[1] * 20], 50); h.press(); await h.glide([c[0] + way[0] * 30, c[1] + way[1] * 30], 70); h.lift();
}
// (steered as it goes: the computer's own choice at each step, so a turn made a step late never ends the run)
async function slither(h, stop) {
  const get = () => { const d = peek('snake').draft; return d && d.phase !== 'end' ? d : null; }, t0 = h.clock(), hand = { ...snakeHand(h.mini(), 'hard'), slip: 0 };
  await h.tap('[data-act="snk-start"]', 600); await h.until(get, 4000);
  while (get() && !(stop && h.clock() - t0 > stop)) {
    const sim = get().sim, k = sim.k, d = snakePlan(sim, hand);
    if (d != null && d !== sim.dir) await swipe(h, WAYS[d]);
    await h.until(() => !get() || get().sim.k > k, 30000);
  }
}
const MUN_WAYS = [[0, -1], [1, 0], [0, 1], [-1, 0]];
async function munch(h, good) {
  const get = () => (munDraft && munDraft.phase === 'play' ? munDraft : null), m = h.mini(), hand = munHand(m, 'hard');
  const run = bestRun(24, rng => munPilot(m, 'X', rng, hand).move, good);
  await h.tap('[data-act="mun-start"]', 600);
  await h.until(get, 4000);
  for (const [n, d] of munUnlog(run.log, run.steps)) {
    await h.until(() => !get() || get().sim.n >= n - 5, 20000); if (!get()) return;
    await swipe(h, MUN_WAYS[d]);
  }
}
async function shootUp(h, stop) {
  const get = () => { const d = peek('swarm').swDraft; return d && d.phase === 'play' ? d : null; }, t0 = h.clock(), m = h.mini(), hand = swarmHand(m, 'hard'), memo = new Map(), rng = makeRng('clip');
  await h.tap('[data-act="swarm-start"]', 600);
  const r = box(h); let x = r.left + r.width / 2, y = r.top + r.height * 0.8, want = SW.w / 2;
  await h.glide([x, y], 200); h.press();
  while (get() && !(stop && h.clock() - t0 > stop)) {
    const d = get(), plan = swarmPlan(d.sim, hand, rng, memo); if (plan) want = plan.x;
    const go = clamp((want - d.tx) * d.kpx * 0.3, -7, 7); x += go; await h.glide([x, y], 1);
  }
  h.lift();
}

// ---------- the finger games ----------
const playing = () => (fingDraft && fingDraft.phase === 'play' ? fingDraft : null);
async function follow(h, good, stop) {                               // (Sky Hop, Scoop Stack: the finger drags to where the computer's attempt went)
  const t0 = h.clock(), m = h.mini(), run = bestRun(24, rng => fingAi(m, 'X', rng, 'hard'), good), log = fingUnlog(run.log, 1e6, 1e6);
  await h.tap('[data-act="fing-start"]', 600);
  const r = box(h); let x = r.left + r.width / 2, i = 0, want = null; const y = r.top + r.height * 0.78;
  await h.glide([x, y], 160); h.press();
  while (playing() && !(stop && h.clock() - t0 > stop)) {
    const d = playing(); while (i < log.length && log[i][0] <= d.sim.n) want = log[i++][1] / FING.q;
    x += want == null ? 0 : (want - d.tx) * d.kpx; await h.glide([x, y], 1);
  }
  h.lift();
}
async function pinball(h, good, stop, tries = 24) {
  const t0 = h.clock(), m = h.mini(), run = bestRun(tries, rng => fingAi(m, 'X', rng, 'hard'), good), log = fingUnlog(run.log, 1e6, 1e6);
  await h.tap('[data-act="fing-start"]', 600); await h.until(playing, 4000);
  const r = box(h, '[data-fing="scene"]'), mid = r.top + r.height * 0.62; let off = 0, down = false;
  for (const [n, v] of log) {
    if (!playing() || stop && h.clock() - t0 > stop) break;
    if (v >= 4) {
      if (down) { h.lift(); down = false; }
      await h.glide([r.left + r.width * 0.72, mid], 350); h.press(); await h.glide([r.left + r.width * 0.72, mid + 0.22 * r.height * (v - 4) / 100], 650); await h.wait(200);
      h.lift(); off = playing() ? playing().w.n - n : off; continue;
    }
    if (v && !down) await h.glide([r.left + r.width * (v & 1 ? 0.25 : 0.75), mid], 60);
    await h.until(() => !playing() || playing().w.n >= n + off, 20000);
    if (v && !down) { h.press(); down = true; } else if (!v && down) { h.lift(); down = false; }
  }
  if (down) h.lift(); h.hide();
}

// ---------- the pulled shots ----------
async function shot(h, s) {
  const r = box(h, '[data-phys="scene"]'), from = [r.left + r.width * 0.5, r.top + r.height * 0.5], len = s.power * 0.42 * r.height;
  await h.glide(from, 600); h.press(); await h.wait(150);
  await h.glide([from[0] - Math.sin(s.aim) * len, from[1] + Math.cos(s.aim) * len], 1000); await h.wait(450); h.lift(); h.hide();
}
// Pool: the cue taken near its butt and turned round the white, then the power bar slid up and let go.
async function poolShot(h, s) {
  const { cue, at } = poolLook(), butt = a => [at.ball[0] - Math.sin(a) * 38 * at.k, at.ball[1] + Math.cos(a) * 38 * at.k], from = cue.aim;
  const by = Math.atan2(Math.sin(s.aim - from), Math.cos(s.aim - from)), wide = Math.abs(by) < 0.25 ? [from + (by < 0 ? 0.3 : -0.3), from + by] : [from + by];   // (a small turn: out the other way first, so it is seen)
  await h.glide(butt(from), 600); h.press(); await h.wait(150);
  let a = from; for (const to of wide) { const a0 = a; for (let i = 1; i <= 8; i++) { a = a0 + (to - a0) * i / 8; await h.glide(butt(a), 1000 / wide.length / 8); } }
  await h.wait(200); h.lift(); await h.wait(250);
  await h.glide(at.grip(0), 500); h.press(); await h.wait(120); await h.glide(at.grip(s.power), 800); await h.wait(300); h.lift(); h.hide();
}
const plan = h => smart(h, 'X', 'hard');

// ---------- Letter Hive, Block Drop, Drop a Pin ----------
async function burst(h, words, slow) {
  const get = () => peek('hive').live;
  await h.tap('[data-act="move"]', 600); await h.until(get, 6000); await h.wait(250);
  if (slow) h.cue();
  const pz = hivePuzzle(h.mini().pz), found = h.mini().found, pick = (pz.plain ? [...pz.plain] : pz.words).filter(w => w.length >= 4 && w.length <= 5 && !found.includes(w)).sort((a, b) => b.length - a.length).slice(0, words);
  for (const w of pick) {
    for (const ch of w) await h.tap(await h.until(() => h.q(`.hvc[data-k="${ch}"]`) || h.q(`.hvc[data-k="${ch.toUpperCase()}"]`)), 190);
    if (!get()) return; await h.wait(120); await h.tap('[data-act="hive-ent"]', 260); await h.wait(500);
  }
}
async function lay(h, s) {                                           // (one piece: turned, moved along, dropped)
  const d = () => peek('blocks').draft;
  for (let i = 0; i < 4 && d().r !== s.r; i++) await h.tap('.bdturn', 450), await h.wait(120);
  for (let i = 0; i < 9 && d().c !== s.c; i++) { const c = d().c; await h.tap(h.qa('.bdshift')[s.c > c ? 1 : 0], i ? 130 : 450); await h.wait(60); }
  await h.wait(150); await h.tap('.bddrop', 450); await h.mine();
}
// A board one drop of the piece in hand from clearing rows: the piece's own cells left open at its foot.
function ready(kind, cols, rows) {
  let best = null;
  for (let r = 0; r < 4; r++) for (let c = 0; c < cols; c++) {
    const t = blockTry(Array.from({ length: rows }, () => Array(cols).fill(0)), kind, r, c); if (!t || !t.at || t.at.some(q => q[1] >= rows)) continue;
    const ys = [...new Set(t.at.map(q => q[1]))], grid = Array.from({ length: rows }, () => Array(cols).fill(0));
    ys.forEach(y => { for (let x = 0; x < cols; x++) if (!t.at.some(q => q[0] === x && q[1] === y)) grid[y][x] = 5 + (x + y) % 6; });
    const u = blockTry(grid, kind, r, c); if (u && u.cleared.length && (!best || u.cleared.length > best.n || u.cleared.length === best.n && Math.abs(c - 3) < Math.abs(best.c - 3))) best = { n: u.cleared.length, r, c, grid };
  }
  return best;
}
const tower = (cols, high, rows) => Array.from({ length: rows }, (_, y) => Array.from({ length: cols }, (_, x) => (y < high && x !== (y * 3 + 1) % cols ? 5 + (x * 2 + y) % 6 : 0)));
async function pin(h, lat, lon) {
  const r = box(h, 'canvas.gpncv'), cam = peek('geopin').cam, s = Math.min(r.width / 360, r.height / MAPH) * cam.k;
  await h.tap([r.left + (lon + 180 - cam.x) * s + r.width / 2, r.top + (mapY(lat) - cam.y) * s + r.height / 2], 900); await h.wait(500);
  await h.tap('[data-act="gpn-go"]', 600); h.hide();
}

// ---------- Red Light Green Light ----------
async function walk(h, late) {                                       // (held down to walk, let go as the monster stirs; `late`: a beat too late)
  const get = () => peek('redlight').live;
  await h.glide('.rl-hold', 600); h.press();
  await h.glide('.rl-hold', 600); h.press();
  await h.until(get, 5000);
  await h.until(() => !get() || Number.isFinite(get().wake) && performance.now() - get().start >= get().wake + (late ? 900 : -120), 30000); h.lift(); h.hide();
}

// Mini Golf: a place on the way to the cup, one easy putt short of it.
function byCup(m) {
  const o = PHYSICS.lib.HOLES[m.hole], far = q => Math.hypot(q[0] - o.cup[0], q[1] - o.cup[1]);
  return o.path.slice().reverse().find(q => far(q) >= 16).slice();
}

export const SCRIPTS = {
  golf: {
    async play(h) {
      h.cue(); await h.wait(500); await shot(h, plan(h)); h.cue(); await h.wait(900); await h.mine(); await h.wait(700);
      await later(h, m => { m.balls.X = byCup(m); m.shots.X = 2; });
      await shot(h, plan(h)); await h.won();
    },
  },
  pool: {
    async play(h) {
      h.cue(); await h.wait(500); await poolShot(h, plan(h)); h.cue(); await h.wait(900); await h.mine(); await h.wait(700);
      await later(h, m => { m.balls = { cue: [50, 110], x3: [76, 40], o1: [30, 60], black: [40, 90] }; m.pocketed.X = 2; m.pocketed.O = 2; });
      await poolShot(h, plan(h)); await h.won();
    },
  },
  pusher: {
    async play(h) {
      // (the shelf slid towards its front edge until three coins dropped anywhere push at least `n` over)
      const ripe = (m, n) => {
        const c = pushCfg(m), gap = Math.round(pushHz(c) * 1.5), base = m.coins;
        for (let d = 0; d < 4000; d += 100) {
          const coins = base.map(a => [a[0], Math.min(9950, a[1] + d), a[2], a[3]]);
          if (Array.from({ length: 20 }, (_, i) => i / 20).every(dp => { const r = pushSim(c, coins, pushDrops(c, { ph: 0, dp: dp * 1000, k: [0, gap, gap * 2] }, [0, 0, 0], 1), false, m.ph || 0, 'X', pushGoal(m, c)); return r.pts >= n; })) { m.coins = coins; return; }
        }
        throw new Error('no coin would fall');
      };
      const get = () => peek('pusher').pd, drop = async () => { const r = box(h); for (let i = 0; i < 3 && !state.flash && !state.done && state.screen === 'mini'; i++) { await h.tap([r.left + r.width * 0.55, r.top + r.height * 0.62], i ? 500 : 700); for (let n = 0; n < 14 && !(state.flash && state.flash.type === 'pusher'); n++) await h.wait(50); } h.hide(); };
      h.set(m => ripe(m, 1)); h.cue(); await h.wait(500); const go = drop(); await h.wait(3400); h.cue(); await go; await h.until(() => !get() || false, 20000); await h.mine();
      await later(h, m => { m.score.X = 13; m.score.O = 9; m.coins = m.coins.map((c, i) => [c[0], c[1], c[2] || 0, i % 3 ? 1 : 2]); ripe(m, 1); }); await drop(); await h.won();
    },
  },
  snake: {
    async play(h) {
      const on = () => { const d = peek('snake').draft; return d && d.phase !== 'end' ? d : null; };
      h.cue(); await h.wait(300); const go = slither(h, 8000); await h.wait(3600); h.cue(); await go; await h.wait(1200);
      await near(h, on, m => { m.score.X = 28; m.score.O = 19; }); await slither(h); await h.won();
    },
  },
  muncher: {
    async play(h) {
      const on = () => munDraft && munDraft.phase === 'play';
      h.cue(); await h.wait(300); const go = munch(h, () => true); await h.wait(4600); h.cue(); await go; await h.wait(900);
      await near(h, on, m => { const L = layoutOf(m); m.ate.X = L.dots.slice().sort((a, b) => a - b).slice(0, 64); m.ate.O = L.dots.slice(0, 40); });
      await munch(h, r => r.end === 'win'); await h.won();
    },
  },
  swarm: {
    async play(h) {
      const on = () => { const d = peek('swarm').swDraft; return d && d.phase === 'play'; };
      h.cue(); await h.wait(300); const go = shootUp(h, 9000); await h.wait(5000); h.cue(); await go;
      await near(h, on, m => { m.score.X = 88; m.score.O = 61; }); await shootUp(h); await h.won();
    },
  },
  skyhop: {
    async play(h) {
      h.cue(); await h.wait(300); const go = follow(h, r => r.steps > 500, 6000); await h.wait(4100); h.cue(); await go; await h.wait(700);
      await near(h, playing, m => { m.height.X = 128; m.height.O = 90; }); await follow(h, wonRun); await h.won();
    },
  },
  scoop: {
    async play(h) {
      h.cue(); await h.wait(300); const go = follow(h, r => r.steps > 600, 8000); await h.wait(4500); h.cue(); await go;
      await near(h, playing, m => { m.stack.X = Array.from({ length: m.cfg.target - 1 }, (_, i) => i % 4); m.stack.O = [0, 2, 1, 3, 1, 0, 2, 3, 1, 2, 0]; }); await follow(h, wonRun); await h.won();
    },
  },
  pinball: {
    async play(h) {
      h.cue(); await h.wait(300); const go = pinball(h, r => r.steps > 700, 9500); await h.wait(4200); h.cue(); await go;
      await near(h, playing, m => { m.lit.X = [0, 1, 1, 1, 1, 1, 1]; m.lit.O = [1, 0, 1, 0, 1, 0, 0]; }); await pinball(h, wonRun, 0, 90); await h.won();
    },
  },
  slice: {
    async play(h) {
      h.cue(); await h.wait(300); const go = sliceRound(h, 7000); await h.wait(4200); h.cue(); await go;
      await near(h, live('slice'), m => { m.score.X = 19; m.score.O = 14; }); await sliceRound(h); await h.won();
    },
  },
  rhythm: {
    async play(h) {
      h.cue(); await h.wait(300); const go = rhythmRound(h, 7000); await h.wait(4200); h.cue(); await go;
      await near(h, live('rhythm'), m => { m.score.X = 48; m.score.O = 37; }); await rhythmRound(h); await h.won();
    },
  },
  moles: {
    async play(h) {
      h.cue(); await h.wait(300); const go = molesRound(h, 6500); await h.wait(4000); h.cue(); await go;
      await near(h, live('moles'), m => { m.score.X = 8; m.score.O = 6; }); await molesRound(h); await h.won();
    },
  },
  hippo: {
    async play(h) {
      h.cue(); await h.wait(300); const go = hippoRound(h, 6500); await h.wait(4000); h.cue(); await go;
      await near(h, live('hippo'), m => { m.ate.X = 9; m.ate.O = 6; }); await hippoRound(h); await h.won();
    },
  },
  shark: {
    async play(h) {
      h.cue(); await h.wait(300); const go = sharkRound(h, 7000); await h.wait(4000); h.cue(); await go;
      await near(h, live('shark'), m => { m.ate.X = 14; m.ate.O = 9; }); await sharkRound(h); await h.won();
    },
  },
  frenzy: {
    tall: true,
    async play(h) {
      h.cue(); await h.wait(300); const go = frenzyRound(h, 8500); await h.wait(5000); h.cue(); await go;
      await near(h, live('frenzy'), m => { m.total.X = 108; m.total.O = 71; }); await frenzyRound(h); await h.won();
    },
  },
  rally: {
    async play(h) {
      h.cue(); await h.wait(300); const go = drive(h, 5600); await h.wait(6900); h.cue(); await go; await h.wait(600); await h.mine();
      await near(h, live('rally'), m => { m.laps.X = 2; m.laps.O = 1; m.pos.X = rallyTrack(m).x.length - 90; }); await drive(h); await h.won();
    },
  },
  roadhop: {
    tall: true,
    async play(h) {
      h.cue(); await h.wait(300); const go = hop(h); await h.wait(3000); h.cue(); await go; await h.wait(700);
      await near(h, live('roadhop'), m => { m.bank.X = 2; m.bank.O = 1; }); await hop(h); await h.won();
    },
  },
  hive: {
    tall: true,
    async play(h) {
      h.cue(); await h.wait(300); await burst(h, 2, true);
      await near(h, () => peek('hive').live, m => { m.pts.X = 36; m.pts.O = 24; }); await burst(h, 1); await h.won();
    },
  },
  blocks: {
    tall: true,
    async play(h) {
      const at = () => { const m = h.mini(), k = peek('blocks').draft; return ready(k.kind, m.cols, m.rows); };
      const s = at(); h.cut(); h.set(m => { m.grid.X = s.grid; m.grid.O = tower(m.cols, 4, m.rows); }); await h.wait(600); h.roll();
      h.cue(); await h.wait(500); const go = lay(h, s); await h.wait(2100); h.cue(); await go; h.hide(); await h.wait(1100);
      let q; await later(h, m => { q = at(); m.grid.X = q.grid; m.grid.O = tower(m.cols, m.rows - 1, m.rows); }); await lay(h, q); await h.won();
    },
  },
  redlight: {
    async play(h) {
      h.cue(); await h.wait(300); await walk(h); h.cue(); await h.until(() => !peek('redlight').live, 20000); await h.wait(300); await h.mine(); await h.wait(500);
      await later(h, m => { m.pos.X = 78; m.pos.O = 30; m.n.O = m.n.X + 1; }); await walk(h); await h.won();
    },
  },
  geopin: {
    tall: true,
    async play(h) {
      const g = gpPlace(h.mini().ph);
      h.cue(); await h.wait(900); await pin(h, clamp(g.lat - 14, -50, 65), g.lon > 0 ? g.lon - 38 : g.lon + 38); h.cue(); await h.mine(); await h.wait(700);
      await later(h, () => {}); const n = gpPlace(h.mini().ph); await h.wait(500); await pin(h, n.lat, n.lon); await h.won();
    },
  },
};
