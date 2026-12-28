'use strict';
// Training data for the computer's trained judgment (src/core/judge.js; docs/ai.md, "The trained judgment").
//
// The computer plays matches against itself. At some of its decisions (one in four) every candidate square is tried
// for real: the candidate's move is played, then the whole match is played out by a quick computer on both sides, R
// times on the same seeds for each candidate. A decision's record holds what the computer knew at it (who holds which
// square, the turns each side needs in every open one, each candidate's reckoning by its game's tactics) and each
// candidate's share of those playouts won. scripts/ai-judge-train.py fits the network to the records.
//
//   node scripts/ai-judge-data.js <out.bin> <matches> [options]
//     --pool=lineup|all|a,b,c   the games dealt: the live lineup's (LINEUP below), every game, or a list (lineup)
//     --mix=n                   with --pool=all: n games of a board from every game, the rest from the quick ones of the
//                               lineup (FILL): a board of nine arbitrary games plays out several times slower
//     --set=file.json           the saved settings to play under: { tune: { type: {...} }, cards: { pig, bulls, wheels }, ai }
//                               (config/tune, config/pig... and config/ai as the public database gives them)
//     --cost=file.json          { type: ms a move of its tactics }: a slow game is dealt less often (--mix)
//     --judge=log               the logged matches choose their squares by the judgment now in the game, so the
//                               decisions tried out are the ones it meets in its own play; the playouts stay the
//                               plain score's (quick). The usual next round
//     --judge                   the playouts too choose by the judgment (about three times slower)
//                               AI_JUDGE=weights.json in the environment: by those numbers instead (the trainer's --json)
//     --rho=0.25  the share of decisions tried out    --R=8  playouts a candidate    --eps=0.15  how often a logged
//     match takes a square off its usual choice (so the positions vary)    --threads=4    --seed=j0
//     --inner=0.05              also keep, from inside the playouts, this share of the quick computer's own choices
//                               of square, each with how its playout ended (<out.bin>.inner): what the board looked
//                               like to the side that chose, the candidate it took, and whether it went on to win.
//                               One result each, so far noisier than a decision tried out, but there are about
//                               fifty times as many, from every stage of a match. (Fitting them too did not help
//                               when it was tried: the trainer's --wi, docs/ai.md. Off unless asked for.)
//
// Writes <out.bin> (records of 160 float32, laid out below) and <out.bin>.json (the engine's list of games the
// records' game numbers point into). Hours of computer time for a full set; never run by a deploy.
//
// The playouts are the real game, made quick where that costs little truth: each square's tactics are asked again
// only when the square has changed (cpuMove asks all nine every turn); the plain tactics, with no deliberate mistakes;
// Four in a Row looks two moves ahead instead of five, Codebreaker guesses as Easy does, and Castle Smash throws at
// the core without weighing each throw through the simulation first. Seven games are too slow even so (EXCL): they
// are never dealt here, the network is not trained on them, and the game judges them as the average game (judge.js).
//
// A record (float32 x 160):
//   0  the logged match's result for the side to move (1 won, 0.5 drawn, 0 lost)      1  R, the playouts a candidate
//   2  K, the candidates        3  the candidate the logged match took       4  its match's number (from 1)
//   5  the moves made in the match        6  the decision's number in its match
//   7..42   the nine squares, four numbers each: 0 open / 1 the mover's / 2 the other side's; the game (its place in
//           the engine's TYPES); the turns the mover needs there; the turns the other side needs (99: never)
//   52..159 nine candidates, twelve numbers each: its square (-1: no candidate); the chance its move claims the
//           square, or hands it over; what it leaves otherwise (1 the square as it was, 2 the needs its tactics give,
//           3 a turn less for the mover, 4 a turn less for both) and those needs (the mover's, the other side's); the
//           square's worth on the board, the move's gain, its plain score; close, safe (ai.js closeTo, safeLead);
//           its share of the playouts won.
// A choice kept from inside a playout (--inner; float32 x 52):
//   0  how the playout ended for the side that chose (1 won, 0.5 drawn, 0 lost)    1  its candidates then
//   2  the moves made in the match    3  the number of the logged match it came from (from 1)
//   4..39  the nine squares, as above    40..50  the candidate it took, as above
const { Worker, isMainThread, parentPort, workerData } = require('node:worker_threads');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const ROOT = path.join(__dirname, '..');
const REC = 160, INNER = 52, NEVER = 99, MUST_NEEDS = 1.5;
const LINEUP = 'apple,bingo,bs,bullseye,c4,candy,castle,coins,gems,hangman,hilo,hunt,pig,plinko,snakes,split,takeover,wordle,paintmix'.split(',');
const FILL = 'apple,candy,coins,snakes,pig,hilo,bullseye,split,gems,bs,takeover,plinko,hunt,bingo,hangman,paintmix,c4,wordle'.split(',');
const EXCL = ['pool', 'golf', 'hex', 'wtiles', 'twist', 'longshot', 'roadhop'];   // a move of their plain tactics takes 15 ms to over half a second
const ROLL_LEVELS = { mastermind: 'easy' };
const QUICK_COST = { c4: 1, mastermind: 1, castle: 5 };            // (ms a move as the playouts play them)

function engine(SET) {
  const E = require(path.join(ROOT, 'tests', 'engine.js'));
  E.setTriviaBank(JSON.parse(fs.readFileSync(path.join(ROOT, 'trivia.json'), 'utf8')));
  E.setPhysics(require(path.join(ROOT, 'tests', 'physics.js')));
  const tune = Object.assign({}, (SET && SET.tune) || {});
  tune.c4 = Object.assign({}, tune.c4, { depth: 2 });               // (the plain Four in a Row of the playouts; Hard's own search does not read it)
  E.setTunes(tune);
  const c = (SET && SET.cards) || {};
  if (c.pig) E.setPigConfig(c.pig); if (c.bulls) E.setBullsConfig(c.bulls); if (c.wheels) E.setWheelsConfig(c.wheels);
  E.setAiWeights(Object.assign({}, (SET && SET.ai) || {}, { hardSearch: 10, hardJudge: 0 }));   // (cpuMove is asked for the candidates alone: the square is chosen here)
  if (process.env.AI_JUDGE) E.setJudge(JSON.parse(fs.readFileSync(process.env.AI_JUDGE, 'utf8')));
  return E;
}
const clone = x => JSON.parse(JSON.stringify(x));
const fin = x => (x === Infinity || !(x < NEVER) ? NEVER : x);

// A decision as the network is shown it (the record's squares and candidates).
function record(E, st, p, pool) {
  const o = E.other(p), K = pool.length, r = new Float32Array(REC);
  r[2] = K; r[5] = st.moves || 0;
  st.squares.forEach((q, j) => {
    const b = 7 + 4 * j;
    r[b] = q.owner ? (q.owner === p ? 1 : 2) : 0; r[b + 1] = q.mini ? E.TYPES.indexOf(q.mini.type) : -1;
    if (!q.owner) { const c = pool.find(x => x.square === j), pm = c ? c.pm : E.publicMini(q.mini, p); r[b + 2] = fin(E.needsOf(pm, p)); r[b + 3] = fin(E.needsOf(pm, o)); }
  });
  pool.forEach((c, k) => {
    const b = 52 + 12 * k, j = E.judgeCand(c, E.needsOf(c.pm, p), E.needsOf(c.pm, o), p);
    r[b] = j.square; r[b + 1] = j.q; r[b + 2] = j.ql; r[b + 3] = j.kind; r[b + 4] = fin(j.aa); r[b + 5] = fin(j.ab);
    r[b + 6] = j.value; r[b + 7] = j.gain; r[b + 8] = j.score; r[b + 9] = j.close; r[b + 10] = j.safe;
  });
  for (let k = K; k < 9; k++) r[52 + 12 * k] = -1;
  return r;
}

// The quick computer of the playouts: cpuMove's choice of square (the plain score's best, or the trained judgment's)
// with each square's reckoning kept until the square changes.
function quickPlayer(E, judge, margin) {
  const AI = E.AI, S0 = E.STYLE0, A = E.aiOf('castle'), CR = require(path.join(ROOT, 'src', 'games', 'castle', 'rules.js'));
  const special = { castle: (pm, p, rng) => { const cands = A.castleCands(pm.c[p === 'X' ? 'O' : 'X'], CR.castleCfg(pm)); return { move: cands.length ? cands[Math.floor(rng() * Math.min(5, cands.length))] : CR.castleMove({ aim: 0.8, power: 0.7 }), q: 0.03 }; } };
  function entry(st, i, p, o, cache, rng, behind) {
    const sq = st.squares[i], c = cache[i] || (cache[i] = {});
    let e = c[p];
    if (!e || e.mini !== sq.mini || e.stamp !== c.stamp) {
      const pm = E.publicMini(sq.mini, p), lv = ROLL_LEVELS[pm.type] || 'normal';
      const local = special[pm.type] ? special[pm.type](pm, p, rng) : E.localPlain(pm, p, rng, S0, { value: E.squareValue(st.squares, i, p, S0), behind, level: lv, diff: lv, until: null });
      if (pm.type === 'echo' && local.move && local.move.echo) local.move = E.cpuEcho(sq.mini, p, local.move, rng);
      e = c[p] = { mini: sq.mini, stamp: c.stamp, pm, local, a: E.needsOf(pm, p), b: E.needsOf(pm, o), gain: E.moveGain(pm, p, local) };
    }
    return e;
  }
  function decide(st, rng, cache) {
    const p = st.turn, o = E.other(p);
    const open = st.lock != null ? [st.lock] : st.squares.map((s, i) => (s.owner || !E.canMove(s.mini, p) ? -1 : i)).filter(i => i >= 0);
    if (!open.length) return null;
    const owned = q => st.squares.filter(s => s.owner === q).length, behind = owned(o) - owned(p), cands = [];
    for (const i of open) {
      const value = st.lock != null ? 1 : E.squareValue(st.squares, i, p, S0), e = entry(st, i, p, o, cache, rng, behind);
      if (value >= AI.win && (e.local.win || e.local.q >= 1)) return { square: i, move: e.local.move, K: 0 };
      cands.push({ square: i, value, score: value * Math.max(e.gain, 0.01) * E.catchUp(e.a, e.b, value), e });
    }
    let pool = cands, best = null;
    if (st.lock == null) { const must = cands.filter(c => c.value >= AI.block && (c.value >= AI.win || c.e.b <= MUST_NEEDS)); if (must.some(c => c.value < AI.win) && must.length < cands.length) pool = must; }
    if (judge && pool.length > 1 && st.lock == null && E.judgeReads(st)) {
      const own = new Int8Array(9), type = new Array(9), a = new Float64Array(9), b = new Float64Array(9);
      st.squares.forEach((s, j) => {
        if (s.owner) { own[j] = s.owner === p ? 1 : 2; return; }
        const c = cache[j] && cache[j][p], e = c && c.mini === s.mini && c.stamp === cache[j].stamp ? c : null;
        if (e) { type[j] = e.pm.type; a[j] = e.a; b[j] = e.b; } else { const pm = E.publicMini(s.mini, p); type[j] = pm.type; a[j] = E.needsOf(pm, p); b[j] = E.needsOf(pm, o); }
      });
      const cs = pool.map(c => {
        const e = c.e, safe = E.safeLead(st.squares, c.square, e.pm, p, c.value, margin), close = !safe && E.closeTo(e.pm, p, e.local, c.value);
        if (!e.jc) e.jc = E.judgeCand({ square: c.square, local: e.local, value: 0, gain: e.gain, score: 0 }, e.a, e.b, p);
        return Object.assign({}, e.jc, { value: c.value, score: c.score, close: close ? 1 : 0, safe: safe ? 1 : 0 });
      });
      const v = E.judgeCore(own, type, a, b, cs, st.moves || 0);
      let k = 0; for (let i = 1; i < v.length; i++) if (v[i] > v[k]) k = i;
      best = pool[k];
    } else for (const c of pool) if (!best || c.score > best.score) best = c;
    return { square: best.square, move: best.e.local.move, K: st.lock == null ? pool.length : 0, best };
  }
  // A choice of the quick computer's own, as the network is shown a decision (--inner): the board as the side to
  // move saw it and the candidate it took. Its first number, how the playout ended, is filled in at the end.
  function inner(st, p, o, cache, K, c) {
    const r = new Float32Array(INNER), e = c.e;
    r[1] = K; r[2] = st.moves || 0;
    st.squares.forEach((s, j) => {
      const b = 4 + 4 * j;
      r[b] = s.owner ? (s.owner === p ? 1 : 2) : 0; r[b + 1] = s.mini ? E.TYPES.indexOf(s.mini.type) : -1;
      if (s.owner) return;
      const h = cache[j] && cache[j][p], k = h && h.mini === s.mini && h.stamp === cache[j].stamp ? h : null;
      if (k) { r[b + 2] = fin(k.a); r[b + 3] = fin(k.b); } else { const pm = E.publicMini(s.mini, p); r[b + 2] = fin(E.needsOf(pm, p)); r[b + 3] = fin(E.needsOf(pm, o)); }
    });
    const safe = E.safeLead(st.squares, c.square, e.pm, p, c.value, margin), close = !safe && E.closeTo(e.pm, p, e.local, c.value);
    const j = E.judgeCand({ square: c.square, local: e.local, value: c.value, gain: e.gain, score: c.score }, e.a, e.b, p), b = 40;
    r[b] = j.square; r[b + 1] = j.q; r[b + 2] = j.ql; r[b + 3] = j.kind; r[b + 4] = fin(j.aa); r[b + 5] = fin(j.ab);
    r[b + 6] = j.value; r[b + 7] = j.gain; r[b + 8] = j.score; r[b + 9] = close ? 1 : 0; r[b + 10] = safe ? 1 : 0;
    return r;
  }
  // The match played out from st (changed in place): its winner ('X', 'O', 'draw'), null when a move was refused.
  // keep ({ chance, rng, out }): some of its choices of square are kept, with how it ended (--inner).
  return function playout(st, rng, keep) {
    const cache = new Array(9).fill(null), kept = [];
    for (let k = 0; !st.winner && k < 400; k++) {
      const d = decide(st, rng, cache);
      if (!d) { st.turn = E.other(st.turn); continue; }
      if (keep && d.K > 1 && keep.rng() < keep.chance) kept.push({ r: inner(st, st.turn, E.other(st.turn), cache, d.K, d.best), p: st.turn });
      const pl = E.fingPlay(st, { square: d.square, move: d.move }, st.turn, rng);
      if (!E.playMove(st, pl.square, pl.move, rng).ok) return null;
      E.endFlash(st);
      const c = cache[d.square] || (cache[d.square] = {}); c.stamp = (c.stamp || 0) + 1;
    }
    const w = st.winner || null;
    if (keep && w) for (const x of kept) { x.r[0] = w === x.p ? 1 : w === 'draw' ? 0.5 : 0; keep.out.push(x.r); }
    return w;
  };
}

let PLAYOUT = null;
function play(job) {
  const E = engine(job.SET), rng = E.makeRng('judge-data:' + job.seed);
  if (!PLAYOUT) PLAYOUT = quickPlayer(E, job.judge === 'all', (job.SET && job.SET.ai && job.SET.ai.margin) || E.AI_DEFAULTS.margin);
  const shuffled = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; };
  let nine = shuffled(job.pool).slice(0, 9);
  if (job.mix) {
    const left = job.pool.slice(), pick = [];
    while (pick.length < job.mix && left.length) {
      const w = left.map(t => Math.min(1, 1 / Math.sqrt(Math.max(0.05, job.cost[t] || 1)))), tot = w.reduce((x, y) => x + y, 0);
      let u = rng() * tot, k = 0; for (; k < left.length - 1; k++) { u -= w[k]; if (u <= 0) break; }
      pick.push(left.splice(k, 1)[0]);
    }
    nine = pick.concat(shuffled(FILL.filter(t => !pick.includes(t))).slice(0, 9 - pick.length));
  }
  const st = E.newMatch(rng, { games: nine }), recs = [];
  const keep = job.inner > 0 ? { chance: job.inner, rng: E.makeRng('inner:' + job.seed), out: [] } : null;
  let dec = 0;
  for (let guard = 0; !st.winner && guard < 600; guard++) {
    const p = st.turn, o = E.other(p);
    let pool = null;
    const m = E.cpuMove(st, rng, null, { level: 'hard', seen: (s, me, pl) => { pool = pl; } });
    if (!m) { st.turn = o; continue; }
    let plan = m;
    if (pool && pool.length > 1 && st.lock == null) {
      const K = pool.length, r = record(E, st, p, pool);
      if (rng() < job.rho) {
        const sum = new Float64Array(K);
        for (let R = 0; R < job.R; R++) for (let k = 0; k < K; k++) {
          const st2 = clone(st), rr = E.makeRng(`p:${job.seed}:${dec}:${R}`), c = pool[k];
          const pl = E.fingPlay(st2, { square: c.square, move: clone(c.local.move) }, p, rr);
          if (!E.playMove(st2, pl.square, pl.move, rr).ok) { sum[k] += 0.5; continue; }
          E.endFlash(st2);
          const w = PLAYOUT(st2, rr, keep);
          sum[k] += w === p ? 1 : w === o ? 0 : 0.5;
        }
        for (let k = 0; k < K; k++) r[52 + 12 * k + 11] = sum[k] / job.R;
        r[1] = job.R; r[4] = job.n + 1; r[6] = dec;
        recs.push({ r, p });
      }
      dec++;
      const jv = job.judge ? E.judgeValues(st, p, pool) : null;
      let pick = 0;
      for (let k = 1; k < K; k++) if (jv ? jv[k] > jv[pick] : pool[k].score > pool[pick].score) pick = k;
      if (rng() < job.eps) {                                      // a square off its usual choice: half the time any candidate, else one of the best three by the plain score
        if (rng() < 0.5) pick = Math.floor(rng() * K);
        else { const ord = pool.map((c, k) => k).sort((x, y) => pool[y].score - pool[x].score).slice(0, 3); pick = ord[Math.floor(rng() * ord.length)]; }
      }
      r[3] = pick;
      plan = E.fingPlay(st, { square: pool[pick].square, move: pool[pick].local.move }, p, rng);
    }
    const res = E.playMove(st, plan.square, plan.move, rng);
    if (!res.ok) throw new Error(`${st.squares[plan.square].mini.type}: ${JSON.stringify(plan.move).slice(0, 80)} refused (${res.reason})`);
    E.endFlash(st);
  }
  const w = st.winner, out = new Float32Array(recs.length * REC);
  recs.forEach((x, i) => { x.r[0] = w === x.p ? 1 : w === 'draw' || !w ? 0.5 : 0; out.set(x.r, i * REC); });
  const kept = new Float32Array(keep ? keep.out.length * INNER : 0);
  if (keep) keep.out.forEach((r, i) => { r[3] = job.n + 1; kept.set(r, i * INNER); });
  return { out, kept };
}

if (!isMainThread && workerData && workerData.judgeData) {
  parentPort.on('message', m => { try { const o = play(m.job); parentPort.postMessage({ buf: o.out.buffer, kept: o.kept.buffer }, [o.out.buffer, o.kept.buffer]); } catch (e) { parentPort.postMessage({ err: String((e && e.stack) || e) }); } });
} else if (require.main === module) {
  const args = process.argv.slice(2), flags = Object.fromEntries(args.filter(a => a.startsWith('--')).map(a => { const i = a.indexOf('='); return i < 0 ? [a.slice(2), '1'] : [a.slice(2, i), a.slice(i + 1)]; })), pos = args.filter(a => !a.startsWith('--'));
  if (pos.length < 2) { console.error('usage: node scripts/ai-judge-data.js <out.bin> <matches> [--pool=lineup|all|a,b,c] [--mix=n] [--set=file.json] [--cost=file.json] [--judge[=log]] [--rho=0.25] [--R=8] [--eps=0.15] [--inner=0.05] [--threads=4] [--seed=j0]'); process.exit(1); }
  const SET = flags.set ? JSON.parse(fs.readFileSync(flags.set, 'utf8')) : null, T = Number(flags.threads || Math.max(1, os.cpus().length)), M = Number(pos[1]);
  const E = engine(SET), all = E.TYPES.filter(t => !E.SC_ONLY.includes(t) && !EXCL.includes(t) && E.dealable(t));
  const pool = !flags.pool || flags.pool === 'lineup' ? LINEUP : flags.pool === 'all' ? all : flags.pool.split(',');
  const cost = Object.assign(flags.cost ? JSON.parse(fs.readFileSync(flags.cost, 'utf8')) : {}, QUICK_COST);
  const jobs = Array.from({ length: M }, (_, k) => ({ n: k, seed: (flags.seed || 'j0') + ':' + k, pool, SET, cost, judge: !flags.judge ? '' : flags.judge === 'log' ? 'log' : 'all', mix: Number(flags.mix || 0), eps: Number(flags.eps || 0.15), rho: Number(flags.rho || 0.25), R: Number(flags.R || 8), inner: Number(flags.inner || 0) }));
  const fd = fs.openSync(pos[0], 'w'), fdK = Number(flags.inner || 0) > 0 ? fs.openSync(pos[0] + '.inner', 'w') : null, t0 = Date.now();
  fs.writeFileSync(pos[0] + '.json', JSON.stringify({ types: E.TYPES, made: new Date().toISOString(), matches: M, pool: flags.pool || 'lineup', mix: Number(flags.mix || 0), judge: flags.judge || '', R: Number(flags.R || 8) }));
  let next = 0, live = 0, recs = 0, done = 0, kept = 0;
  for (let k = 0; k < Math.min(T, M); k++) {
    const wk = new Worker(__filename, { workerData: { judgeData: true } }); live++;
    const feed = () => { if (next >= jobs.length) { wk.terminate(); if (--live === 0) { fs.closeSync(fd); if (fdK != null) fs.closeSync(fdK); console.log(`${recs} decisions tried out from ${M} matches (${(recs / M).toFixed(1)} a match)${fdK != null ? `, ${kept} choices kept from inside the playouts` : ''}, ${((Date.now() - t0) / 1000).toFixed(0)} s: ${pos[0]}`); } return; } wk.postMessage({ job: jobs[next++] }); };
    wk.on('message', m => { if (m.err) { console.error(m.err); process.exit(1); } const b = Buffer.from(m.buf); fs.writeSync(fd, b); recs += b.length / 4 / REC; if (fdK != null && m.kept.byteLength) { fs.writeSync(fdK, Buffer.from(m.kept)); kept += m.kept.byteLength / 4 / INNER; } if (++done % 200 === 0) process.stderr.write(`${done}/${M} matches, ${recs} decisions, ${((Date.now() - t0) / 1000).toFixed(0)} s\n`); feed(); });
    wk.on('error', e => { console.error(e); process.exit(1); });
    feed();
  }
}
module.exports = { REC, INNER, LINEUP, EXCL, record, engine, quickPlayer };
