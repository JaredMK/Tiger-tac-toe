'use strict';
// How often a player two moves down in a square still wins it (28 December 2026, Jared: two moves in a row must not
// guarantee a square, why Hex and Tic-tac-toe left). The computer against itself, square by square: one side takes the
// first two turns, then the turns alternate, the side that is two down moving next. Never part of npm test: slow.
//
//   node scripts/comeback-sim.js [--squares 200] [--only type,...] [--level normal|hard] [--config file] [--workers 4]
//                                [--secs 60] [--out file.json] [--add file.json,...] [--write]
//
// comeback: of the squares won after that, the share won by the side that was two down (the admin's Comeback % counts the
// same thing in real matches: core/board.js dn). fair: the same with no free turn, the second mover's share, to compare.
// early: the squares already over within the first two turns, in neither number. Both sides play at the same level, with
// none of its deliberate mistakes. --config: a saved copy of the database's public /config (the live settings; else the
// code's). --secs: the most time a game may take (its n is then smaller). --write: src/admin/comebacks.js, the admin
// page's Computer test column (a game with fewer than MIN squares left out). --add: earlier --out files, each game's larger sample kept
// (the slow games run apart, for longer).
const fs = require('node:fs'), path = require('node:path');
const { Worker, isMainThread, parentPort, workerData } = require('node:worker_threads');
const E = require('../src/core/engine.js');
E.setPhysics(require('../tests/physics.js'));                                 // (Mini Golf, Pool, Castle Smash...: dealt only with their physics)
E.setTriviaBank(JSON.parse(fs.readFileSync(path.join(__dirname, '../trivia.json'), 'utf8')));
const MIN = 30;
const other = p => (p === 'X' ? 'O' : 'X');
const CARDS = { run: 'setRunConfig', bulls: 'setBullsConfig', wheels: 'setWheelsConfig', plinko: 'setPlinkoConfig', pig: 'setPigConfig', roads: 'setRoadsConfig', oddone: 'setOddConfig', headcount: 'setHeadConfig', flash: 'setFlashConfig', snapshot: 'setSnapConfig', skyhop: 'setHopConfig', scoop: 'setScoopConfig', pinball: 'setPinConfig' };

// One square; free: the leader's turns before the other side's first. → { w } | { draw } | { early } | { stuck }
function square(type, k, level, free) {
  const rng = E.makeRng(`comeback:${type}:${k}`), lead = k % 2 ? 'O' : 'X', st = E.newMatch(rng, { games: [type], vs: 'cpu' }), sq = st.squares[0];
  let turns = 0, me = lead;
  for (let n = 0; n < 3000; n++) {
    const mini = sq.mini;
    st.turn = me;
    if (!E.canMove(mini, me)) { if (!E.canMove(mini, other(me))) return { stuck: 1 }; if (turns < free) return { early: 1 }; me = other(me); continue; }
    let mv = null;
    try { mv = E.localBest(E.publicMini(mini, me), me, rng, Object.assign({}, E.STYLE0), { value: 1, behind: 0, level, until: null }).move; } catch (e) { mv = null; }
    if (mv && mv.echo) mv = E.cpuEcho(mini, me, mv, rng);
    let r = mv == null ? { ok: false } : E.playMove(st, 0, mv, rng), bad = 0;
    if (!r.ok) { bad = 1; r = E.playMove(st, 0, E.randomLegalMove(mini, me, rng), rng); }
    if (!r.ok) return { stuck: 1 };
    const kind = r.flash.kind, log = st.sqlog[st.sqlog.length - 1];
    E.endFlash(st);
    if (kind === 'claim' || kind === 'match' || kind === 'draw' || log) return turns < free ? { early: 1, bad } : log.end === 'draw' ? { draw: 1 } : { w: log.w === lead ? 'lead' : 'down', bad };
    if (kind !== 'again') { turns++; if (turns >= free) me = other(me); st.lock = null; st.done = null; }
  }
  return { stuck: 1 };
}
function game({ type, n, level, secs, config }) {
  E.setTunes(config.tune || null); for (const [k, f] of Object.entries(CARDS)) if (config[k]) E[f](config[k]);
  const play = (free, till) => {
    const c = { n: 0, down: 0, lead: 0, draw: 0, early: 0, stuck: 0, bad: 0 };
    for (let k = 0; k < n && (k < 10 || Date.now() < till); k++) { const r = square(type, k, level, free); c.n++; c[r.w || (r.draw ? 'draw' : r.early ? 'early' : 'stuck')]++; if (r.bad) c.bad++; }
    return c;
  };
  const t0 = Date.now(), two = play(2, t0 + secs * 700), one = play(1, t0 + secs * 1000);
  const share = c => (c.down + c.lead ? c.down / (c.down + c.lead) : null);
  return { type, comeback: share(two), of: two.down + two.lead, fair: share(one), two, one, ms: Date.now() - t0 };
}
if (!isMainThread) parentPort.on('message', job => { let r; try { r = game(job); } catch (e) { r = { type: job.type, error: String((e && e.stack) || e).slice(0, 300) }; } parentPort.postMessage(r); });
else main();

function main() {
  const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; };
  const only = arg('only', null), level = arg('level', 'normal'), config = arg('config', null) ? JSON.parse(fs.readFileSync(arg('config'), 'utf8')) || {} : {};
  const jobs = (only ? only.split(',') : E.TYPES.slice()).map(type => ({ type, n: Number(arg('squares', 200)), level, secs: Number(arg('secs', 60)), config })), out = [];
  const total = jobs.length, name = t => (E.INFO[t] && E.INFO[t].name) || t, pc = v => (v == null ? '-' : Math.round(100 * v) + '%');
  const finish = () => {
    for (const f of (arg('add', '') || '').split(',').filter(Boolean)) for (const r of JSON.parse(fs.readFileSync(f, 'utf8'))) { const i = out.findIndex(x => x.type === r.type); if (i < 0) out.push(r); else if ((r.of || 0) > (out[i].of || 0)) out[i] = r; }
    out.sort((a, b) => (a.comeback == null) - (b.comeback == null) || a.comeback - b.comeback);
    if (arg('out', null)) fs.writeFileSync(arg('out'), JSON.stringify(out, null, 1));
    for (const r of out) console.log(r.error ? `${r.type}: ${r.error}` : `${name(r.type).padEnd(24)} ${r.type.padEnd(13)} comeback ${pc(r.comeback).padStart(4)} of ${String(r.of).padStart(4)}   fair ${pc(r.fair).padStart(4)}   draws ${r.two.draw} early ${r.two.early} stuck ${r.two.stuck} refused ${r.two.bad}   ${(r.ms / 1000).toFixed(0)} s`);
    if (process.argv.includes('--write')) {
      const g = Object.fromEntries(out.filter(r => r.of >= MIN).map(r => [r.type, [Math.round(100 * r.comeback), r.of]]).sort((a, b) => (a[0] < b[0] ? -1 : 1)));
      fs.writeFileSync(path.join(__dirname, '..', 'src', 'admin', 'comebacks.js'), `// Made by scripts/comeback-sim.js --write (never edited by hand): the computer against itself, how often the side two moves\n// down still wins the square. Each game: [the %, of how many squares].\nexport const COMEBACKS_ON = '${new Date().toISOString().slice(0, 10)}';\nexport const COMEBACKS = ${JSON.stringify(g).replace(/\],/g, '],\n  ').replace('{', '{\n  ').replace(/\}$/, '\n}')};\n`);
    }
  };
  for (let i = 0; i < Math.min(Number(arg('workers', 4)), total); i++) {
    const w = new Worker(__filename), next = () => { const j = jobs.shift(); if (j) w.postMessage(j); else w.terminate(); };
    w.on('message', r => { out.push(r); process.stderr.write(`${out.length}/${total} ${r.type}\n`); next(); if (out.length === total) finish(); });
    w.on('error', e => { console.error(e); process.exitCode = 1; });
    next();
  }
}
