// The walkthroughs of the games played by a stopped meter, a hold, a flick or a drag (lib.js reads each entry's own lines).
import { finish, later, smart, wins } from './play.js';
import { bullsWave } from '/src/games/bullseye/rules.js';
import { targetCfg, targetLine, targetRing } from '/src/games/target/rules.js';
import { CRK, cricketCfg, cricketSpot } from '/src/games/cricket/rules.js';
import { KEYD, keydCfg, keydHole, keydSpeed } from '/src/games/keydrop/rules.js';
import { barrelAim, barrelCfg, barrelTarget } from '/src/games/barrel/rules.js';
import { tallAligns, tallTop } from '/src/games/tallorder/rules.js';
import { stwTarget } from '/src/games/stopwatch/rules.js';
import { ptCfg, ptFlips } from '/src/games/pageturn/rules.js';
import { PZ, pzAt } from '/src/games/pizza/rules.js';
import { paintMix, paintTarget } from '/src/games/paintmix/rules.js';
import { FM, fmCfg, fmKind, fmSim } from '/src/games/fmerge/rules.js';
import { fmGeom } from '/src/games/fmerge/view.js';
import { TANK, tankCfg, tankHeights, tankTry } from '/src/games/tanks/rules.js';
import { TANKV } from '/src/games/tanks/view.js';
import { lsCfg, lsFly, lsSweep } from '/src/games/longshot/rules.js';
import { MARB, marbleCfg, marbleFlick, marbleRun, marbleSnap } from '/src/games/marble/rules.js';
import { marblePower } from '/src/games/marble/view.js';
import { shufCfg } from '/src/games/shuffle/rules.js';
import { shufScreenFlick } from '/src/games/shuffle/view.js';
import { tossScreenFlick } from '/src/games/toss/view.js';
import { PONG, pongFlick, pongGeom } from '/src/games/pong/rules.js';
import { tune } from '/src/core/tune.js';
import { eyeDraft } from '/src/ui/eye.js';
import { eyeCfg } from '/src/games/shared/eye.js';
import { clawTarget, clawX } from '/src/games/claw/rules.js';

// The first moment from t on that f comes within `near` of `want`, and a press at just that moment.
function meets(f, t, want, near) { for (let k = 0; k < 9000; k++) if (Math.abs(f(t + k) - want) <= near) return t + k; throw new Error('never comes to ' + want); }
async function stop(h, t) { await h.when(t, h.press); await h.wait(110); h.lift(); }
const peek = t => window.__peek[t]();

// The flick games: the swipe (`to(ang, v)`: the move it makes) nearest the move `want`, made up the pad `sel`, coming out as `ok` says.
const around = m => Object.keys(m).flatMap(k => [-0.008, 0.008].map(d => ({ ...m, [k]: m[k] + d })));   // (as near as a flick is ever measured)
async function swipe(h, sel, to, want, ok) {
  let best = null; const keys = Object.keys(want);
  for (let a = -0.8; a <= 0.8; a += 0.01) for (let v = 0.3; v <= 2.4; v += 0.02) {
    const m = to(a, v); if (!m) continue;
    const d = keys.reduce((n, k) => n + Math.abs(m[k] - want[k]), 0); if (!best || d < best.d) best = { d, a, v, m };
  }
  const r = h.q(sel).getBoundingClientRect();
  await h.flick([r.left + r.width / 2, r.bottom - r.height * 0.1], best.a, best.v, () => h.luck('X', best.m, ok, around(best.m)), Math.min(130, r.height * 0.6 / best.v));
}
const scored = n => (m, r, st) => m.last && m.last.by === 'X' && (m.last.pts || 0) === n && !st.squares[4].owner;

// The judge-by-eye games: look, then the guess dragged to `err` (in the game's own unit) from the answer, and locked in.
async function look(h) { const b = await h.until(() => h.q('[data-act="ey-look"]:not(:disabled)')); await h.tap(b, 600); h.hide(); await h.until(() => eyeDraft() && eyeDraft().ph === 'set', 12000); await h.wait(300); }
async function guess(h, err) {
  const D = eyeDraft(), sp = D.spec, [lo, hi] = sp.R.spec.range(D.q), c = v => Math.max(lo, Math.min(hi, Math.round(v))), want = c(sp.R.spec.place(D.q, err));
  let place;
  if (h.q('.eytrack.live')) place = v => { const r = h.q('.eytrack .eyrail').getBoundingClientRect(); return [r.left + r.width * (v - lo) / (hi - lo), r.top + r.height / 2]; };
  else {
    const r = h.q('.eyfield.live canvas').getBoundingClientRect(), k = Math.min(r.width / 100, r.height / 60), ox = r.left + (r.width - 100 * k) / 2, oy = r.top + r.height - 60 * k;
    place = v => {
      let b = null;
      for (const y of [34, 26, 18, 42, 50]) for (let x = 2; x < 98; x += 0.05) { const d = Math.abs(sp.at(x, y, D.q) - v); if (!b || d < b.d - 0.6) b = { d, p: [ox + x * k, oy + y * k] }; }
      return b.p;
    };
  }
  const v0 = D.v == null ? c((lo + hi) / 2) : D.v;
  await h.glide(place(v0), 500); h.press(); await h.wait(120); await h.glide(place(c(want + (want > v0 ? 1 : -1) * (hi - lo) * 0.05)), 800); await h.glide(place(want), 450); await h.wait(150); h.lift(); await h.wait(350);
  await h.tap(await h.until(() => h.q('[data-act="ey-go"]:not(:disabled)')));
}
const eyeGame = {
  async play(h) {
    const b = eyeCfg(h.mini()).b, sees = !!h.q('[data-act="ey-look"]');
    h.cue(); await h.wait(700);
    if (sees) { await look(h); h.cue(); await h.wait(200); }
    await guess(h, b[0] * 1.6); if (!sees) h.cue(); await h.mine(); await h.wait(300);
    await later(h, m => { m.pts.X = 7; m.pts.O = 6; m.n = { X: 2, O: 3 }; }, 300);
    if (sees) { h.cut(); await look(h); h.roll(); }
    await guess(h, 0); await h.won();
  },
};

// Target Practice: the two lines and the circle stopped on target i.
async function aimed(h, i, cues) {
  const m = h.mini(), c = targetCfg(m), g = m.tg.X[i], a = () => peek('target').aim;
  await h.glide('main .gwrap .tpbtn', 600);
  await stop(h, meets(t => targetLine(c, t - a().t0), h.clock() + 700, g.x, 0.12)); cues && h.cue();
  await stop(h, meets(t => targetLine(c, t - a().t0), h.clock() + 700, g.y, 0.12)); cues && h.cue();
  const at = meets(t => targetRing(c, t - a().t0), h.clock() + 900, c.rmin, 0.25);
  h.luck('X', { x: a().x, y: a().y, r: Math.round(c.rmin * 10) / 10 }, x => !x.tg.X[i].on);
  await stop(h, at); h.hide();
}
// Darts Cricket: the two lines stopped at a place on the wall.
async function dart(h, s, cues) {
  const c = cricketCfg(h.mini()), a = () => peek('cricket').aim, v = t => CRK.lo + (CRK.hi - CRK.lo) * bullsWave(t - a().t0, c.sweep);
  await h.glide('main .gwrap .ckbtn', 600);
  await stop(h, meets(v, h.clock() + 700, s.x, 0.3)); cues && h.cue();
  await stop(h, meets(v, h.clock() + 700, s.y, 0.3)); h.hide();
}

export const SCRIPTS = {
  target: {
    async play(h) {
      h.cue(); await aimed(h, 0, true); await h.mine(); await h.wait(300);
      await later(h, m => { m.tg.X.forEach((g, i, all) => { g.on = i === all.length - 1; }); m.tg.O[1].on = m.tg.O[2].on = false; });
      await aimed(h, h.mini().tg.X.length - 1); await h.won();
    },
  },
  cricket: {
    async play(h) {
      const spot = t => { const [x, y] = cricketSpot(h.mini(), cricketCfg(h.mini()), t, false); return { x, y }; };
      h.cue(); await dart(h, spot(0), true); await h.mine(); await h.wait(300);
      await later(h, m => { const c = cricketCfg(m); m.marks.X = m.marks.X.map((v, i, all) => (i === all.length - 1 ? c.hits - 1 : c.hits)); m.marks.O[1] = c.hits; m.marks.O[2] = 1; });
      await dart(h, spot(h.mini().marks.X.length - 1)); await h.won();
    },
  },
  homer: {
    set: m => { m.hr = { X: 2, O: 1 }; },
    async play(h) {
      const b = 'main .gwrap .hrbtn';
      h.cue(); await h.wait(500); await h.tap(b, 600);
      const L = () => peek('homer').live, hit = (i, off) => stop(h, L().t0 + L().plan.at[i].c + off);
      await h.until(L); await h.glide(b, 60);
      h.cue(); await hit(0, 0);
      await h.wait(400); h.cue(); await hit(1, -150);
      await h.wait(500); h.cue(); await hit(2, 0); await h.won();
    },
  },
  tallorder: {
    set: m => { m.fl = [[40, 20, 'O'], [41, 17, 'O'], [40, 20, 'N'], [40, 20, 'X'], [41, 17, 'X'], [42, 14, 'X'], [40, 20, 'N'], [40, 20, 'X'], [41, 18, 'X'], [41, 16, 'X'], [40, 20, 'N']]; m.n = 12; },
    async play(h) {
      const b = 'main .gwrap .tobtn', L = () => peek('tallorder').live;
      // a drop `off` ms from the moment the block is dead on the floor below
      const drop = async off => { const i = L().drops.length; await h.until(() => L() && L().at[i]); const l = L(), al = tallAligns(l.c, i, tallTop(l.c, l.fl), l.n0 + i, 9000).filter(t => t > 700)[0]; await stop(h, l.t0 + l.at[i].s + al + off); };
      h.cue(); await h.wait(500); await h.tap(b, 600); await h.until(L); await h.glide(b, 60);
      await h.wait(250); h.cue(); await drop(0);
      await h.wait(250); h.cue(); await drop(45);
      await h.wait(300); h.cue(); await drop(0); await h.won();
    },
  },
  keydrop: {
    set: m => { m.got = { X: 1, O: 1 }; m.wall.X[4] = 0; m.wall.O[2] = 0; },
    async play(h) {
      const m = h.mini(), at = keydHole(m, 5), v = keydSpeed(keydCfg(m), m.n.X);
      const hold = async ms => { await h.wait(250); h.press(); const t0 = peek('keydrop').aim.t0; await h.when(t0 + ms, h.lift); };
      h.cue(); await h.wait(300); await h.glide('main .gwrap .kydbtn', 600); await hold((at.x - KEYD.x0) / v.x * 1000);
      await h.wait(300); h.cue(); await h.wait(300); await hold((at.y - KEYD.y0) / v.y * 1000); h.hide();
      h.cue(); await h.won();
    },
  },
  barrel: {
    async play(h) {
      const fire = async off => {                                    // (off: degrees wide of the barrel above)
        await h.until(() => { const a = peek('barrel').aim; return a && a.phase === 0; });
        const m = h.mini(), c = barrelCfg(m), i = m.at.X, P = peek('barrel'), g = barrelTarget(m, c, i).phi;
        await stop(h, meets(t => barrelAim(m, c, i, P.tauOf('X', t)), h.clock() + 700, g + (off || 0), 0.6));
      };
      h.cue(); await h.wait(700); await h.glide('main .gwrap .brlbtn', 600); h.cue(); await fire();
      await h.wait(1100); h.cue(); await fire(16); await h.wait(1300); await h.mine();
      await later(h, m => { const c = barrelCfg(m); m.at.X = c.top - 1; m.at.O = c.top - 3; }); await h.glide('main .gwrap .brlbtn', 400); await fire(); h.hide(); await h.won();
    },
  },
  stopwatch: {
    set: m => { while (stwTarget(m, 'X') !== 5) m.seed++; m.pts = { X: 6, O: 3 }; m.n.O = 1; },
    async play(h) {
      const b = 'main .gwrap .stwbtn';
      h.cue(); await h.wait(600); await h.tap(b, 600);
      await h.wait(1300); h.cue(); await h.glide(b, 200); await stop(h, peek('stopwatch').live.t0 + 5030); h.hide();
      h.cue(); await h.won();
    },
  },
  pageturn: {
    set: m => { m.pts = { X: 6, O: 5 }; m.n = { X: 2, O: 3 }; },
    async play(h) {
      h.cue(); await h.wait(900); await h.tap('main .gwrap .ptbtn', 600); const L = await h.until(() => peek('pageturn').live);
      await h.wait(900); h.cue();
      const c = ptCfg(h.mini()), to = Math.floor(L.target / 2), f = h.q('.ptfield').getBoundingClientRect();
      const flip = async n => {                                      // (n leaves on, or back: held until just that many have gone over)
        await h.glide([f.left + f.width * (n > 0 ? 0.8 : 0.2), f.top + f.height * 0.6], 500);
        let ms = 0; while (ptFlips(c, ms) < Math.abs(n)) ms += 2;
        h.press(); const t0 = L.cur ? L.cur.t0 + L.t0 : h.clock(); await h.when(t0 + ms + 3, h.lift); await h.wait(250);
      };
      const n = to - L.start; await flip(n); h.cue(); await h.tap('main .gwrap .ptbtn', 500); h.hide(); await h.won();
    },
  },
  pizza: {
    set: m => { m.pts = { X: 6, O: 5 }; m.n = { X: 1, O: 2 }; },
    async play(h) {
      h.cue(); await h.wait(500); await h.tap('main .gwrap .pzbtn', 600); const L = await h.until(() => peek('pizza').live);
      await h.glide('main .gwrap .pzbtn', 60);
      const c = L.c, cuts = []; let a = L.st.a * 10;
      for (let i = 0; i < c.cuts; i++) {
        await h.until(() => h.clock() >= L.leg);
        const ok = t => { const v = ((pzAt(c, i, a, L.st.d, t) % 1800) + 1800) % 1800; return cuts.every(u => { const d = Math.abs(v - u) % 1800, e = Math.min(d, 1800 - d); return Math.abs(e % (1800 / c.cuts) - 0) < 12 && e > 200 || Math.abs(e % (1800 / c.cuts) - 1800 / c.cuts) < 12; }); };
        let t = 700; while (!ok(t)) t++;
        if (i === 1) h.cue();
        await stop(h, L.leg + t); const to = Math.round(pzAt(c, i, a, L.st.d, L.t[i])); cuts.push(((to % 1800) + 1800) % 1800); a = to + 1800;
      }
      h.hide(); await h.wait(PZ.cut); h.cue(); await h.won();
    },
  },
  palette: {
    set: m => { m.t = paintMix({ r: 0, y: 2, b: 1, k: 0, w: 1 }); },
    async play(h) {
      const pot = (k, ms) => h.tap(`main .gwrap .pmpot[data-v="${k}"]`, ms), mix = () => h.tap('main .gwrap .pmgo', 450);
      h.cue(); await h.wait(900); await pot('y', 420); await pot('b', 380); await h.wait(200); await mix(); await h.mine(); await h.wait(200);
      h.cue(); await h.them({ r: 0, y: 1, b: 1, k: 0, w: 1 }); await h.wait(500);
      h.cue(); await h.tap('main .gwrap .pall.O .palg', 500); await h.wait(600); await pot('y', 500); await h.wait(450);
      h.cue(); await mix(); await h.won();
    },
  },
  paintmix: {
    set: m => { m.tune = { ...m.tune, moves: 2 }; m.score = { X: 8, O: 6 }; m.raw = { X: 8, O: 6 }; m.n = { X: 2, O: 3 }; },
    async play(h) {
      const r = paintTarget(h.mini(), 'X').m, all = Object.keys(r).filter(k => r[k]);
      const pots = async m => { for (const k of all) for (let i = 0; i < (m[k] || 0); i++) await h.tap(`main .gwrap .pmpot[data-v="${k}"]`, i ? 80 : 420); };
      const miss = all.reduce((a, k) => (r[k] > r[a] ? k : a), all[0]), first = { ...r, [miss]: r[miss] - 1 };   // (a squirt short on the first attempt)
      h.cue(); await h.wait(900); await pots(first); await h.wait(200);
      h.cue(); await h.tap('main .gwrap .pmgo', 500); await h.mine(); await h.wait(700);
      h.cue(); await h.wait(1100); await h.tap(`main .gwrap .pmpot[data-v="${miss}"]`, 600); await h.wait(700); await h.tap('main .gwrap .pmgo', 500); h.cue(); await h.wait(3300);
    },
  },
  tanks: {
    async play(h) {
      const shoot = async drive => {
        for (let i = 0; i < drive; i++) await h.tap('main .gwrap [data-act="tanks-r"]', i ? 60 : 500);
        drive && h.cue();
        const m = h.mini(), s = smart(h, 'X', 'hard'), to = m.at.X + drive, H = tankHeights(m.h), r = h.q('canvas.tkcv').getBoundingClientRect(), u = r.width / TANK.w;
        const put = (a, p) => { const l = p / 100 * TANKV.reach, k = a * Math.PI / 180; return [r.left + (to + 0.5 + l * Math.cos(k)) * u, r.bottom - (H[to] + TANK.cy + l * Math.sin(k)) * u]; };
        let best = null;                                             // (from where it stands: the lob that hits full on)
        for (let a = 40; a <= 62 && !best; a++) for (let p = 30; p <= 95 && !best; p++) if (tankTry(tankCfg(m), H, m.wind, m.at, 'X', { d: drive, a, p }).hit === 'O') best = { a, p };
        await h.glide(put(30, 40), 600); h.press(); await h.glide(put(best ? best.a : s.a, best ? best.p : s.p), 1100); await h.wait(250); h.lift();
        await h.tap('main .gwrap .tkfire', 500); h.hide();
      };
      h.cue(); await h.wait(300); await shoot(2); await h.mine(); await h.wait(200);
      h.cue(); await h.them(smart(h, 'O', 'normal')); await h.wait(200);
      await later(h, m => { m.hp.O = 20; m.hp.X = Math.min(m.hp.X, 60); }); await shoot(0); await h.won();
    },
  },
  longshot: {
    tall: true,
    async play(h) {
      // (the launch that goes farthest and still does when the finger is a degree or a point off; `ok`: what every one of those must do)
      const far = (m, ok) => {
        const c = lsCfg(m); let b = null;
        for (let a = 16; a <= 74; a++) for (let p = 50; p <= 99; p++) {
          let worst = Infinity;
          for (const da of [-1, 0, 1]) for (const dp of [-1, 0, 1]) { const f = lsFly(c, m.it, m.at.X, { a: a + da, p: p + dp }); worst = Math.min(worst, ok(f) ? f.x : -1); }
          if (worst > 0 && (!b || worst > b.x)) b = { a, p, x: worst };
        }
        if (!b) throw new Error('no such launch');
        return b;
      };
      // (two taps on the field: the first as the barrel swings through the angle, the second as the meter runs through the power)
      const shoot = async (mv, first) => {
        const c = lsCfg(h.mini()), a = () => peek('longshot').aim;
        await h.glide('main .gwrap .lgsfield', 600);
        await stop(h, meets(t => lsSweep(c, t - a().t0).a, h.clock() + 700, mv.a, 0));
        if (first) h.cue();
        await stop(h, meets(t => lsSweep(c, t - a().t0).p, h.clock() + 600, mv.p, 0)); h.hide();
        if (first) { await h.wait(1300); h.cue(); }
      };
      h.cue(); await h.wait(700); const met = f => f.hits.k + f.hits.b + f.hits.r + f.hits.t; let one; try { one = far(h.mini(), f => met(f) >= 2 && f.n > 200 && f.n < 840); } catch (e) { one = far(h.mini(), f => met(f) >= 1 && f.n > 150 && f.n < 1000); }
      await shoot(one, true); await h.mine(); await h.wait(300);
      await later(h, m => { m.at = { X: m.len - 75, O: m.len - 260 }; m.n = { X: 3, O: 4 }; }, 900); await shoot(far(h.mini(), f => f.over && f.n < 560)); await h.won();
    },
  },
  fmerge: {
    async play(h) {
      const drop = async (x, from) => {
        const m = h.mini(), r = h.q('canvas.fmcv').getBoundingClientRect(), w = fmCfg(m).w, G = fmGeom(w), R = FM.R[fmKind(m, m.n.X + m.n.O, fmCfg(m).kinds)];
        const at = v => [r.left + (G.x0 + R + v / 1000 * (w - 2 * R)) / G.vw * r.width, r.top + r.height * 0.3];
        await h.glide(at(from), 500); h.press(); await h.glide(at(x), 900); await h.wait(150); h.lift(); h.hide();
      };
      h.cue(); await h.wait(300); await drop(smart(h, 'X', 'hard').x, 500); await h.wait(500); h.cue(); await h.mine(); await h.wait(300);
      h.cue(); await h.them(smart(h, 'O', 'hard')); await h.wait(200);
      // (the fruit in hand is one that merges with something in the jar as it stands)
      const merge = m => {
        const c = fmCfg(m), k = fmKind(m, m.n.X + m.n.O, c.kinds); let best = null;
        for (let x = 0; x <= 1000; x += 50) { const r = fmSim(c, m.jar, k, x); if (r.pts && (!best || r.pts > best.pts)) best = { x, pts: r.pts }; }
        return best;
      };
      await later(h, m => { m.score = { X: 24, O: 19 }; for (let i = 0; i < 12 && !merge(m); i++) { m.n.X++; m.n.O++; } }); await drop(merge(h.mini()).x, 300); await h.won();
    },
  },
  claw: {
    async play(h) {
      const grab = async (ok, off) => {
        await h.glide('main .gwrap [data-act="claw-drop"]', 700);
        const m = h.mini(), P = peek('claw'), t0 = P.sweep.t0, x = k => clawX(m, k);
        let k = Math.round((h.clock() + 1100 - t0) * 0.12);
        for (;; k++) { const g = clawTarget(m.case, x(k)); if (g && Math.abs(Math.abs(x(k) - m.case[g.i].x) - off) <= 0.5) break; if (k > 6000) throw new Error('no prize under the claw'); }
        const hit = async () => { h.luck('X', { k }, ok); await stop(h, t0 + k / 0.12 + 4); };
        await hit(); h.hide();
      };
      h.cue(); await h.wait(300); await grab(m => m.won.X === 1, 0); await h.wait(900); h.cue(); await h.mine(); await h.wait(300);
      h.cue(); await grab(m => m.last.res === 'slip', 3); await h.mine();
      await later(h, m => { m.won = { X: 2, O: 1 }; m.got.X = m.case.slice(0, 1).concat(m.got.X); m.got.O = m.case.slice(1, 2); }); await grab(wins, 0); await h.won();
    },
  },
  marble: {
    async play(h) {
      // A flick from the near edge that drops into a hole worth `v` (0: over a hole and on), and still does when it is measured a hair off.
      const toss = async v => {
        const m = h.mini(), c = marbleCfg(m), T = tune(m), made = (q, a, s) => marbleFlick(c, q[0], q[1], Math.sin(a), -Math.cos(a), marblePower(s, T));
        const worth = (q, a, s) => { const f = made(q, a, s), r = marbleRun(c, m.holes, f.x, f.y, f.dx, f.dy); return r.hole >= 0 ? m.holes[r.hole].v : r.ev.some(e => e[1] === 'r') ? 0 : -1; };
        let best = null;
        for (let x = 24; x <= 76; x += 4) for (let a = -0.6; a <= 0.6; a += 0.05) for (let s = 0.4; s <= 1.5; s += 0.05) {
          const q = marbleSnap(c, x, MARB.h - 5); if (worth(q, a, s) !== v) continue;
          let n = 0; for (const da of [-0.03, 0, 0.03]) for (const ds of [-0.05, 0, 0.05]) if (worth(q, a + da, s + ds) === v) n++;
          if (!best || n > best.n) best = { n, q, a, s };
        }
        if (!best || best.n < 7) throw new Error('no toss worth ' + v);
        const r = h.q('canvas.mbcv').getBoundingClientRect(), u = r.width / MARB.w;
        await h.flick([r.left + best.q[0] * u, r.top + best.q[1] * u], best.a, best.s, null, Math.min(200, 130 / best.s)); h.hide();
      };
      h.cue(); await h.wait(700); await toss(2); await h.mine(); await h.wait(200);
      h.cue(); await toss(0); await h.mine(); await h.wait(200);
      await later(h, m => { m.score = { X: 11, O: 9 }; m.run = null; }); await toss(2); await h.won();
    },
  },
  shuffle: {
    async play(h) {
      const c = shufCfg(h.mini()), go = (want, ok) => swipe(h, '.sbfield.live', (a, v) => shufScreenFlick(a, v, tune(h.mini()), c), want, ok);
      h.cue(); await h.wait(700); await go({ a: 0, p: 0.76 }, scored(2)); await h.mine(); await h.wait(300);
      h.cue(); await go({ a: 0.02, p: 0.96 }, scored(0)); await h.mine(); await h.wait(300);
      await later(h, m => { m.score = { X: 8, O: 6 }; }); await go({ a: -0.02, p: 0.84 }, wins); await h.won();
    },
  },
  toss: {
    async play(h) {
      const go = (want, ok) => swipe(h, '.tsfield.live', (a, v) => tossScreenFlick(a, v, tune(h.mini())), want, ok), got = n => (m, r, st) => m.in.X === n && !st.squares[4].owner;
      const into = m => ({ a: Math.atan(-m.wind.X / m.dist), p: 0.47 });   // (into the wind, as far as the bin)
      h.cue(); await h.wait(900); await go({ a: 0, p: 0.53 }, got(0)); await h.mine(); await h.wait(300);
      h.cue(); await h.wait(300); await go(into(h.mini()), got(1)); await h.mine(); await h.wait(300);
      await later(h, m => { m.in = { X: 2, O: 1 }; }); await go(into(h.mini()), wins); await h.won();
    },
  },
  pong: {
    async play(h) {
      const left = m => m.cups.X.filter(Boolean).length;
      const go = (i, ok) => {
        const [x, y] = PONG.cups[i], d = Math.hypot(x, y), cv = h.q('.pong.live[data-pong="area"] canvas'), G = pongGeom(cv.offsetWidth, cv.offsetHeight);
        return swipe(h, '.pong.live[data-pong="area"]', (a, v) => pongFlick(G, Math.sin(a) * 200, Math.cos(a) * 200, v, tune(h.mini())), { aim: Math.asin(x / d) / PONG.angle, power: (d - PONG.near) / (PONG.far - PONG.near) }, ok);
      };
      const n = left(h.mini()), sunk = k => (m, r, st) => Math.min(left(m), m.cups.O.filter(Boolean).length) === k && !st.squares[4].owner;
      h.cue(); await h.wait(800); await go(0, sunk(n - 1)); await h.mine(); await h.wait(300);
      h.cue(); await h.them(smart(h, 'O')); await h.mine(); await h.wait(300);
      await later(h, m => { m.cups.X = [false, false, true]; m.cups.O = [false, true, true]; }); await go(2, wins); await h.won();
    },
  },
  safetynet: {
    play: eyeGame.play,
  },
  crocbite: {
    play: eyeGame.play,
  },
  fullhouse: {
    play: eyeGame.play,
  },
  tippytray: {
    play: eyeGame.play,
  },
  rampup: {
    play: eyeGame.play,
  },
  lumberjack: {
    play: eyeGame.play,
  },
  leftover: {
    play: eyeGame.play,
  },
  patiojob: {
    play: eyeGame.play,
  },
  birdsong: {
    play: eyeGame.play,
  },
  marchband: {
    async play(h) {
      const band = async off => {
        await h.until(() => h.q('[data-act="ey-look"]:not([disabled])'), 9000);
        await h.tap('main .gwrap [data-act="ey-look"]', 600); const D = await h.until(() => eyeDraft() && eyeDraft().ph === 'play' && eyeDraft()), q = D.q;
        await h.glide('main .gwrap .eygo', 300);
        for (let i = 0; i < q.taps; i++) { await h.when(D.t0 + (q.lead + i) * q.beat + off(i), h.press); if (!i && !h.said) { h.said = true; h.cue(); } await h.wait(90); h.lift(); }
      };
      h.cue(); await h.wait(600); await band(i => [0, 30, -20, 40, 10, -30, 20, 0][i % 8]); h.hide(); await h.until(() => state.flash || state.turn !== 'X', 3000); await h.mine();   // (the result shows a moment after the last tap)
      await h.wait(300);
      await later(h, m => { m.pts.X = 7; m.pts.O = 6; m.n = { X: 2, O: 3 }; }); await band(() => 0); h.hide(); await h.won();
    },
  },
};
