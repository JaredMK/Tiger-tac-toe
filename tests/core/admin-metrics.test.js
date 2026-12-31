'use strict';
// The admin dashboard's one metrics layer (src/admin/metrics.js): the model joined from rows (matches, devices and their
// events, accounts, Find Match searches), the filters (my devices, the range, the platform, the mode, the settings version)
// and the definitions: a metric's value is the count of its rows, the same wherever it is asked, with and without my devices.
const test = require('node:test');
const assert = require('node:assert/strict');

let X;
test.before(async () => { X = await import('../../src/admin/metrics.js'); });

const { NOW, day, H, world } = require('../admin-world.js');
const val = (S, id) => X.metric(S, id).v;

test('the model: people are accounts or guests\' devices; a device belongs to the account last signed in on it; bots are nobody', () => {
  const M = X.build(world(), NOW);
  assert.deepEqual([...M.people.keys()].sort(), ['d:' + H('a'), 'd:' + H('c'), 'u:boss', 'u:u1']);
  assert.equal(M.people.get('u:u1').devices[0].short, 'bbbbbbbb'); assert.equal(M.people.get('u:u1').tag, 'tiktok');
  assert.equal(M.people.get('d:' + H('a')).tag, 'reddit'); assert.equal(M.people.get('d:' + H('a')).name, 'Guest aaaaaaaa');
  assert.equal(M.people.get('u:boss').owner, true, 'an owner device makes its person the owner');
  const g1 = M.matches.find(m => m.id === 'g1');
  assert.deepEqual(g1.who.map(w => w.pid), ['u:u1', 'd:' + H('c')], 'a match\'s players, by account or by device');
  assert.equal(g1.status, 'abandoned'); assert.equal(g1.logKey, 'mg1'); assert.equal(g1.log.reported, day(1));
  assert.equal(M.matches.find(m => m.id === 'l_a2').status, 'unfinished', 'started over 3 hours ago, never ended');
  assert.equal(M.matches.find(m => m.id === 'g2').who[1].pid, null, 'the computer is nobody');
});

test('every metric is the count of its rows, and the same number whoever asks; my devices are left out until asked for', () => {
  const M = X.build(world(), NOW), S = X.scope(M, { range: '30' }), Smine = X.scope(M, { range: '30', mine: true });
  assert.deepEqual([val(S, 'active'), val(Smine, 'active')], [3, 4]);
  assert.deepEqual([val(S, 'started'), val(S, 'finished'), val(S, 'abandoned'), val(S, 'unfinished')], [4, 2, 1, 1]);
  assert.deepEqual([val(Smine, 'started'), val(Smine, 'finished')], [5, 3], 'with my devices: one more');
  assert.equal(val(S, 'completion'), 0.5);
  assert.equal(val(S, 'squares'), 3, 'won squares of finished matches: an abandoned match\'s are not counted');
  assert.equal(X.metric(S, 'resets').n, 1); assert.equal(X.metric(S, 'resets').of, 4);
  assert.equal(val(S, 'played'), 3); assert.equal(val(S, 'newPlayers'), 3); assert.equal(val(S, 'newAccounts'), 1);
  assert.deepEqual([val(S, 'opens'), val(S, 'errors'), val(Smine, 'errors')], [7, 1, 2]);
  assert.equal(val(S, 'errorRate'), 100 / 7);
  assert.deepEqual([val(S, 'reports'), val(Smine, 'reports')], [2, 2], 'problem reports: my devices\' always shown');
  assert.deepEqual([val(S, 'findBot'), val(S, 'findCancel'), val(S, 'findPeople'), val(Smine, 'findPeople')], [1, 1, 0, 1]);
  assert.equal(val(S, 'findFill'), 1); assert.equal(val(S, 'findWait'), 21);
  assert.deepEqual([val(S, 'invitesSent'), val(S, 'inviteJoins'), val(S, 'shares')], [1, 1, 1]);
  for (const id of X.METRIC_IDS) {                              // a count is its rows; a share is n of its denominator
    const m = X.metric(S, id);
    assert.ok(Array.isArray(m.rows), id + ': its rows');
    if (m.of == null && Number.isInteger(m.v) && !['turns', 'turnsTaken', 'findWait', 'sessionLen', 'minutes'].includes(id)) assert.equal(m.v, m.rows.length, id + ': the count of its rows');
    assert.ok(X.tip(id), id + ': a one-line definition'); assert.ok(X.label(id));
    assert.equal(X.metric(S, id), m, 'asked twice: the same answer');
  }
});

test('the filters: the range, the platform and the mode apply to every number', () => {
  const M = X.build(world(), NOW);
  const today = X.scope(M, { range: 'today' });
  assert.deepEqual([val(today, 'active'), val(today, 'started'), val(today, 'finished'), val(today, 'errors')], [1, 2, 1, 1]);
  const ios = X.scope(M, { range: '30', platform: 'ios' });
  assert.deepEqual([val(ios, 'active'), val(ios, 'started'), val(ios, 'opens'), val(ios, 'errors')], [1, 2, 2, 0]);
  const cpu = X.scope(M, { range: '30', mode: 'cpu' }), find = X.scope(M, { range: '30', mode: 'find' }), friend = X.scope(M, { range: '30', mode: 'friend' });
  assert.deepEqual([val(cpu, 'started'), val(find, 'started'), val(friend, 'started')], [2, 1, 1], 'a match that took the computer is a Find Match match');
  assert.equal(val(cpu, 'started') + val(find, 'started') + val(friend, 'started'), val(X.scope(M, { range: '30' }), 'started'), 'the modes add up to all');
  const ai = X.scope(M, { range: '30', opp: 'ai' }), human = X.scope(M, { range: '30', opp: 'human' });
  assert.deepEqual([val(ai, 'started'), val(human, 'started')], [3, 1], 'against the computer (Find Match\'s too), or a person');
  assert.equal(val(ai, 'turnsTaken') + val(human, 'turnsTaken'), val(X.scope(M, { range: '30' }), 'turnsTaken'), 'the turns too, adding up to all');
  assert.equal(val(X.scope(M, { range: '30', opp: 'human', mode: 'find' }), 'started'), 0);
  const custom = X.scope(M, { range: 'custom', from: M.today, to: M.today });
  assert.equal(val(custom, 'started'), val(today, 'started'));
  assert.deepEqual(X.normFilters({ mine: 'yes', range: 'x', platform: 'tv', mode: 'q' }), X.FILTER_DEFAULTS);
});

test('retention and the first-run funnel: by person, by the day they were first seen', () => {
  const M = X.build(world(), NOW), S = X.scope(M, { range: '30' });
  const d1 = X.metric(S, 'd1'), d7 = X.metric(S, 'd7'), w1 = X.metric(S, 'w1');
  assert.deepEqual([d1.n, d1.of], [1, 3], 'three people are a day old; one came back the next day');
  assert.deepEqual([d7.n, d7.of], [1, 1], 'device a: first seen 8 days ago, back on day 7');
  assert.deepEqual([w1.n, w1.of], [1, 1]);
  assert.deepEqual(['fOpened', 'fTap', 'fMove', 'fFinished', 'fSecond'].map(k => val(S, k)), [3, 1, 0, 1, 0]);
  const rows = X.cohortRows(S);
  assert.equal(rows.reduce((n, r) => n + r.n, 0), val(S, 'newPlayers'), 'the cohorts add up to the new players');
  assert.equal(rows.reduce((n, r) => n + (r.d1 || 0), 0), d1.n, 'and their D1 to the headline\'s');
  assert.deepEqual(X.sourceRows(S).map(r => [r.tag, r.people.length, r.signups.length]).sort(), [['(none)', 1, 0], ['reddit', 1, 0], ['tiktok', 1, 1]]);
});

test('Growth splits next-day returns by first platform and never converts a legacy stamp to a win', () => {
  const data = world(), app = H('b'), web = H('e');
  data.logs[app].claim = { ev: 'step', step: 'claim', t: day(3) + 10 };
  data.logs[app].start = { ev: 'start', g: 'same', t: day(3) + 5 };
  data.devices[web] = { p: 'web', first: day(2), u: { u1: day(2) } };
  data.logs[web] = {
    open: { ev: 'open', p: 'web', t: day(2) }, play: { ev: 'step', step: 'play', t: day(2) + 1 },
    start: { ev: 'start', g: 'same', t: day(2) + 2 }, move: { ev: 'step', step: 'move', t: day(2) + 3 },
    own: { ev: 'step', step: 'own', t: day(2) + 4 }, finish: { ev: 'finish', g: 'same', t: day(2) + 5 },
  };
  const M = X.build(data, NOW), scope = platform => X.scope(M, { range: '30', platform });
  const appOnly = scope('ios'), webOnly = scope('web'), all = scope('all');
  const counts = S => ['newPlayers', 'd1', 'd1Same', 'd1Other'].map(id => X.metric(S, id).rows.length);
  assert.deepEqual(counts(appOnly), [1, 0, 0, 1]);
  assert.deepEqual(counts(webOnly), [2, 1, 1, 0], 'the linked account was first seen on iOS');
  assert.deepEqual(counts(all), [3, 2, 1, 1]);
  assert.equal(X.metric(appOnly, 'd1Other').of, 1);
  assert.equal(X.cohortRows(appOnly)[0].d1, 0);
  assert.equal(X.activeByDay(appOnly).at(-3), 0, 'the web return is not an active day on iOS');
  const steps = S => ['fPlay', 'fStarted', 'fMove', 'fClaim', 'fOwn', 'fFinished', 'fSecond'].map(id => val(S, id));
  assert.deepEqual(steps(appOnly), [0, 1, 0, 1, 0, 0, 0]);
  assert.deepEqual(steps(all), [1, 2, 1, 1, 1, 2, 0], 'a start on two devices is still one match');
  for (const [key, id] of Object.entries(X.FUNNEL)) assert.equal(X.cohortRows(all).reduce((sum, row) => sum + row[key], 0), val(all, id));
  data.logs[app].also = { ev: 'open', p: 'ios', t: day(2) + 10 };
  assert.deepEqual(counts(X.scope(X.build(data, NOW), { range: '30' })), [3, 2, 2, 0], 'returning on both counts once as same');
  data.logs[H('z')] = [{ ev: 'open', t: day(3) }, { ev: 'open', t: day(2) }];
  const old = X.scope(X.build(data, NOW), { range: '30' });
  assert.deepEqual(counts(old), [4, 3, 2, 0], 'events with no platform inform only overall retention');
  assert.equal(X.metric(old, 'd1Same').of, 3);
});

test('a game\'s numbers by settings version; match length by mode and timer; the series; a person\'s row', () => {
  const M = X.build(world(), NOW), S = X.scope(M, { range: '30', mine: true });
  const g = X.gameStats(S, 'ttt', { ttt: 2 });
  assert.equal(g.current, 2); assert.equal(g.n, 2, 'the current version\'s completed squares');
  assert.deepEqual([g.moves.med, g.firstMover], [3, 0.5]);
  assert.deepEqual(g.byVersion.map(v => [v.v, v.n]), [[2, 2], [1, 1]]);
  assert.equal(X.gameStats(S, 'ttt', { ttt: 2 }, 'all').n, 3);
  assert.equal(X.gameStats(S, 'ttt', { ttt: 2 }, 'all').n + X.gameStats(S, 'c4', {}, 'all').n, X.metric(S, 'squares').v, 'the games add up to the headline');
  const len = X.lengthRows(S);
  assert.equal(len.reduce((n, r) => n + r.started, 0), X.metric(S, 'started').v); assert.equal(len.reduce((n, r) => n + r.finished, 0), X.metric(S, 'finished').v);
  assert.equal(X.activeByDay(S).reduce((a, b) => Math.max(a, b), 0) <= X.metric(S, 'active').v, true);
  assert.equal(X.matchesByDay(S).reduce((n, s) => n + s.values.reduce((a, b) => a + b, 0), 0), X.metric(S, 'started').v, 'the chart adds up to the headline');
  assert.equal(X.eventsByDay(S, 'error').reduce((a, b) => a + b, 0), X.metric(S, 'errors').v);
  const sam = X.personRow(S, M.people.get('u:u1'));
  assert.deepEqual([sam.name, sam.kind, sam.devices, sam.platform, sam.tag, sam.matches, sam.record, sam.excluded], ['sam', 'account', 1, 'ios', 'tiktok', 2, '1-1-0', false]);
  assert.equal(X.resultFor(M.matches.find(m => m.id === 'g1'), 'u:u1'), 'lost'); assert.equal(X.resultFor(M.matches.find(m => m.id === 'g1'), 'd:' + H('c')), 'won');
  assert.deepEqual(X.personGames(M.people.get('u:u1')), [{ t: 'ttt', played: 1, won: 1, lost: 0 }]);
  assert.deepEqual(X.buildRows(S).map(r => [r.build, r.opens, r.errors]), [['b2', 6, 2], ['b1', 2, 0]]);
});

// December 2026, the Games page's quality table (metrics.js gameQuality): every number from the match rows (factStart's setup,
// factEnd's plays), under the filters, my devices left out, the opponent type and the board position; an online match's "?" taps
// joined from its phones' end events by the play's pick number; rematches from the next match's setup.
test('game quality: exclusion, play and never-played, unfinished, length, draws, first mover, human v AI, pick order, help taps, rematches', () => {
  const S0 = require('../../functions/statsRules.js'), T = ['ttt', 'c4', 'pig', 'bs'];
  const board = ['ttt', 'c4', 'ttt', 'c4', 'pig', 'c4', 'ttt', 'c4', 'ttt'];   // corners ttt, sides c4, the centre pig
  const su = o => S0.factSetup(Object.assign({ av: T, ex: ['bs'], b: board, f1: 'X' }, o), T);
  const play = (t, i, k, end, w, o) => Object.assign({ t, i, k, end, w, X: 2, O: 2, f: 'X', s: 0, e: 30000 }, o || {});
  const row = (mode, t0, who, setup, plays, winner, reason, own) => Object.assign(S0.factStart(mode, t0, who, { su: setup, own }), S0.factEnd(S0.checkEnd({ squares: plays, winner, reason }, T), 60000, t0 + 60000));
  const matches = {}, put = (id, r) => { const d = S0.periodKeys(r.t0).d; (matches[d] = matches[d] || {})[id] = r; };
  // vs Computer, a guest playing X: ttt in a corner won by X (the human), c4 on a side drawn, the centre's pig never played
  put('l_q1', row('cpu', day(1), [{ s: 'X', h: H('a') }], su({ lv: 'easy' }), [play('ttt', 0, 1, 'won', 'X', { hX: 2 }), play('c4', 1, 2, 'draw', null)], 'X', 'line'));
  // its rematch: ttt in a corner won by O (the computer), the second mover; c4 left open when the guest left
  put('l_q2', row('cpu', day(1) + 70000, [{ s: 'X', h: H('a') }], su({ rp: 'l_q1' }), [play('ttt', 2, 1, 'won', 'O', { f: 'X' }), play('c4', 3, 2, 'open', null)], null, 'left'));
  // a friend room (two people): pig in the centre won; one "?" tap from O's phone, on the match's play 1
  put('g9', row('friend', day(1) + 200000, [{ s: 'X', u: 'u1' }, { s: 'O', h: H('c') }], su({ ex: ['bs', 'c4'], by: 'X' }), [play('pig', 4, 1, 'won', 'X')], 'X', 'line'));
  // the owner's match: left out of every number until Include my devices
  put('l_own', row('cpu', day(1) + 300000, [{ s: 'X', h: H('d') }], su({}), [play('ttt', 0, 1, 'won', 'X')], 'X', 'line', true));
  const data = { matches, users: { u1: { username: 'sam', joined: day(5) } }, devices: { [H('a')]: { first: day(1), last: day(1) }, [H('c')]: { first: day(1), last: day(1) } },
    logs: { [H('c')]: { e: { t: day(1) + 260000, ev: 'finish', m: 'friend', g: 'mg9', s: 'O', hp: '1:1' } } }, meta: { dddddddd: { ex: true } } };
  const M = X.build(data, NOW), Q = f => Object.fromEntries(X.gameQuality(X.scope(M, Object.assign({ range: '7' }, f))).map(r => [r.t, r]));
  const q = Q({});
  // exclusion: two unique setup choosers (the guest's two matches count once).
  // The guest and host exclude bs; only the host excludes c4. The guest who joins
  // the room is not treated as choosing the host's exclusions.
  assert.deepEqual([q.bs.exclusion, q.c4.exclusion, q.ttt.exclusion], [1, 1 / 2, 0]);
  assert.deepEqual([q.c4.exCount, q.c4.exOf, q.c4.exUnknown], [1, 2, 0]);
  assert.equal(q.bs.plays, 0);
  // play and never-played, of the matches it was dealt into: pig dealt into all three, played in one
  assert.deepEqual([q.pig.boardOf, q.pig.playRate, q.pig.neverRate], [3, 1 / 3, 2 / 3]);
  assert.deepEqual([q.ttt.playRate, q.c4.playRate], [2 / 3, 2 / 3]);
  // unfinished: c4's play in the match left part way
  assert.deepEqual([q.c4.plays, q.c4.unfinished, q.c4.drawRate], [2, 0.5, 1]);
  assert.deepEqual([q.ttt.secs, q.ttt.turns], [30, 4], 'a finished play: its first move to its end, both sides\' turns');
  assert.deepEqual([q.ttt.firstMover, q.ttt.fmOf], [0.5, 2], 'X began both ttt plays and won one');
  assert.deepEqual([q.ttt.humanWin, q.ttt.humanOf], [0.5, 2], 'against the computer: the guest (X) won one of two');
  assert.equal(q.pig.humanWin, null, 'a match between two people: no human v AI number');
  assert.equal(q.c4.pick, 2); assert.equal(q.ttt.pick, 1);
  assert.equal(q.ttt.help, 1, 'two taps over two plays');
  assert.equal(q.pig.help, 1, 'the online match\'s tap, from its phone\'s end event');
  assert.deepEqual([q.ttt.rematch, q.ttt.remOf], [1, 1], 'the finished match with ttt was rematched; the left one does not count');
  assert.equal(M.matches.find(m => m.id === 'l_q2').status, 'abandoned', 'left part way: abandoned');
  // my devices: the owner's match comes in only when asked for
  assert.equal(Q({ mine: true }).ttt.plays, 3);
  // the opponent type and the board position
  assert.deepEqual(Object.keys(Q({ opp: 'human' })).filter(t => Q({ opp: 'human' })[t].plays).sort(), ['pig']);
  assert.deepEqual([Q({ opp: 'ai' }).ttt.plays, Q({ opp: 'ai' }).pig.plays], [2, 0]);
  const corners = Q({ pos: 'corner' });
  assert.deepEqual([corners.ttt.plays, corners.c4.plays, corners.pig.plays], [2, 0, 0], 'the corners: ttt\'s plays alone');
  assert.deepEqual([corners.ttt.boardOf, corners.pig.boardOf], [3, 0], 'dealt into a corner: ttt in all three, pig never');
  assert.deepEqual(X.normFilters({ opp: 'x', pos: 'y' }).opp + X.normFilters({ pos: 'y' }).pos, 'allall');
});

// 28 December 2026 (Jared): how often a player two moves down in a square still wins it.
test('comebacks: of the times a side was two moves down in a square that was then won, the ones that side won', () => {
  const plays = [
    { t: 'ttt', end: 'won', w: 'X', X: 4, O: 2, dO: 1 }, { t: 'ttt', end: 'won', w: 'O', X: 4, O: 4, dO: 1 },
    { t: 'ttt', end: 'won', w: 'X', X: 5, O: 5, dX: 1, dO: 1 },                  // both were, at different times: one of the two came back
    { t: 'ttt', end: 'draw', X: 4, O: 2, dO: 1 }, { t: 'ttt', end: 'open', X: 2, O: 0, dO: 1 }, { t: 'ttt', end: 'won', w: 'X', X: 3, O: 2 },
    { t: 'c4', end: 'won', w: 'X', X: 4, O: 3 }
  ];
  const raw = { t0: day(1), t1: day(1) + 60000, end: 'line', m: 'cpu', sq: JSON.stringify(plays), who: [{ s: 'X', u: 'p1' }] };
  const q = Object.fromEntries(X.gameQuality(X.scope(X.build({ matches: { [day(1)]: { test: raw } } }, NOW), { range: '7' })).map(r => [r.t, r]));
  assert.deepEqual([q.ttt.comeback, q.ttt.comebackOf], [2 / 4, 4], 'draws and squares left open do not count');
  assert.deepEqual([q.c4.comeback, q.c4.comebackOf], [null, 0]);
});

test('comebacks of past online matches: a match\'s log gives back what the engine noted, joined only where it agrees with the row', () => {
  const E = require('../engine.js'), ML = require('../../functions/matchLogRules.js'), S0 = require('../../functions/statsRules.js');
  const matches = {}, downs = {}, want = [];
  for (let g = 0; g < 40; g++) {
    const rng = E.makeRng('downs' + g), st = E.newMatch(rng, { games: ['ttt', 'pig', 'hilo', 'hangman', 'coins', 'war'], vs: 'cpu' }), ev = [];
    for (let n = 0; n < 400 && !st.winner; n++) {
      const i = st.lock != null ? st.lock : [0, 1, 2, 3, 4, 5, 6, 7, 8].filter(k => !st.squares[k].owner && E.canMove(st.squares[k].mini, st.turn)).sort(() => rng() - 0.5)[0];
      const r = E.playMove(st, i, E.randomLegalMove(st.squares[i].mini, st.turn, rng), rng);
      assert.ok(r.ok);
      ev.push(ML.entryEvent(Object.assign({ seq: n + 1 }, r.flash), day(1) + n * 1000)); E.endFlash(st);
    }
    const sum = S0.checkEnd(E.matchStats(st), E.TYPES), raw = Object.assign({ t0: day(1), m: 'friend', who: [{ s: 'X', u: 'p1' }] }, S0.factEnd(sum, 60000, day(1) + 60000)), sq = JSON.parse(raw.sq);
    for (const e of sq) if (e.end === 'won') for (const s of ['X', 'O']) if (e['d' + s]) want.push(e.w === s);
    raw.sq = JSON.stringify(sq.map(e => { const x = Object.assign({}, e); delete x.dX; delete x.dO; return x; }));   // (as a row before it was noted)
    (matches.d = matches.d || {})['g' + g] = raw; downs['mg' + g] = X.downsFromLog(ev.reverse());
  }
  const sum = d => X.gameQuality(X.scope(X.build({ matches, downs: d }, NOW), { range: '7' })).reduce((s, r) => [s[0] + Math.round((r.comeback || 0) * r.comebackOf), s[1] + r.comebackOf], [0, 0]);
  assert.ok(want.length > 40);
  assert.deepEqual(sum(downs), [want.filter(Boolean).length, want.length], 'the same as the engine noted');
  assert.deepEqual(sum(null), [0, 0]);
  assert.deepEqual(sum(Object.fromEntries(Object.entries(downs).map(([k, v]) => [k, v.slice(1)]))), [0, 0], 'a log with a play missing is left out whole');
});

test('game exclusions count unique setup choosers only when that game was offered, retaining unknown historical hosts', () => {
  const S0 = require('../../functions/statsRules.js'), T = ['ttt', 'c4'], matches = { [S0.periodKeys(day(1)).d]: {} };
  const add = (id, who, su, mode = 'cpu', own = false) => {
    matches[S0.periodKeys(day(1)).d][id] = S0.factStart(mode, day(1), who, { su: S0.factSetup(su, T), own });
  };
  add('l_a1', [{ s: 'X', u: 'p1', h: H('a'), pl: 'web' }], { av: T, ex: ['c4'] });
  add('l_a2', [{ s: 'O', u: 'p1', h: H('b'), pl: 'ios' }], { av: T, ex: ['c4'], by: 'local' });
  add('l_a3', [{ s: 'X', u: 'p1' }], { av: T, by: 'local' });
  add('l_not_available', [{ s: 'X', u: 'p8' }], { av: ['ttt'], ex: ['c4'], by: 'local' });
  add('host_o', [{ s: 'X', u: 'guest' }, { s: 'O', u: 'p2' }], { av: T, ex: ['c4'], by: 'O' }, 'friend');
  add('host_x', [{ s: 'X', u: 'p4' }, { s: 'O', u: 'other' }], { av: T, by: 'X' }, 'daily');
  add('unknown_host', [{ s: 'X', u: 'p5' }, { s: 'O', u: 'p6' }], { av: T, ex: ['c4'] }, 'friend');
  add('automatic', [{ s: 'X', u: 'p7' }, { s: 'O', u: 'p9' }], { av: T, by: 'none' }, 'match');
  add('missing_offer', [{ s: 'X', u: 'p10' }], { ex: ['c4'], by: 'local' });
  add('owner', [{ s: 'X', u: 'boss' }], { av: T, ex: ['c4'], by: 'local' }, 'cpu', true);
  const M = X.build({ matches }, NOW), quality = f => Object.fromEntries(X.gameQuality(X.scope(M, { range: '7', ...f })).map(r => [r.t, r]));
  const q = quality({});
  assert.deepEqual([q.c4.exCount, q.c4.exOf, q.c4.exclusion], [2, 3, 2 / 3], 'a repeat exclusion on another device is still one player; joining a host is not choosing');
  assert.deepEqual([q.ttt.exCount, q.ttt.exOf, q.ttt.exclusion], [0, 4, 0], 'a player offered only ttt is not in the c4 denominator');
  assert.equal(q.c4.exUnknown, 1, 'the old online host is unknown, not two alleged excluders');
  assert.deepEqual([quality({ mine: true }).c4.exCount, quality({ mine: true }).c4.exOf], [3, 4], 'owner filter still applies');
  assert.deepEqual([quality({ platform: 'ios' }).c4.exCount, quality({ platform: 'ios' }).c4.exOf], [1, 1], 'platform filter applies before unique-player counting');
  assert.equal(quality({ pos: 'center' }).c4.exclusion, q.c4.exclusion, 'board positions do not change setup exclusions');
});

test('game turns median uses only completed mini-games, including completed squares in an abandoned match', () => {
  const plays = [
    { t: 'ttt', end: 'open', X: 1, O: 0 }, { t: 'ttt', end: 'open', X: 50, O: 50 },
    { t: 'ttt', end: 'won', w: 'X', X: 6, O: 4 }, { t: 'ttt', end: 'draw', X: 5, O: 3 },
    { t: 'ttt', end: 'won', w: 'O', X: 6, O: 6 },
    { t: 'ttt', end: 'won', w: 'O', X: 0, O: 0 },
    { t: 'c4', end: 'open', X: 1, O: 1 }
  ];
  const raw = { t0: day(1), t1: day(1) + 60000, end: 'left', m: 'cpu', sq: JSON.stringify(plays), who: [{ s: 'X', u: 'p1' }] };
  const q = Object.fromEntries(X.gameQuality(X.scope(X.build({ matches: { [day(1)]: { test: raw } } }, NOW), { range: '7' })).map(r => [r.t, r]));
  assert.deepEqual([q.ttt.turns, q.ttt.turnsOf], [10, 3], 'won/drawn plays count; short/long unfinished and missing zero counts do not');
  assert.deepEqual([q.c4.turns, q.c4.turnsOf], [null, 0], 'never completed means no median, not its few abandoned turns');
});

test('the "Create an account" prompt: shown, Not now, tapped, accounts made after a tap, and its conversion', () => {
  const w = world(), a = H('a'), c = H('c');
  Object.assign(w.logs[a], { s1: { t: day(2), ev: 'act', act: 'acct-shown' }, s2: { t: day(2), ev: 'act', act: 'acct-no' }, s3: { t: day(1), ev: 'act', act: 'acct-shown' }, s4: { t: day(1), ev: 'act', act: 'acct-tap' }, s5: { t: day(1), ev: 'act', act: 'acct-made', ch: 'prompt' } });
  Object.assign(w.logs[c], { s6: { t: day(1), ev: 'act', act: 'acct-shown' }, s7: { t: day(1), ev: 'act', act: 'acct-made', ch: 'other' } });
  const S = X.scope(X.build(w, NOW), { range: '30' });
  assert.deepEqual(['askShown', 'askNo', 'askTap', 'askMade', 'madeOther'].map(id => val(S, id)), [3, 1, 1, 1, 1]);
  const conv = X.metric(S, 'askConv');
  assert.deepEqual([conv.n, conv.of], [1, 3]); assert.equal(conv.v, 1 / 3);
  for (const id of ['askShown', 'askNo', 'askTap', 'askMade', 'askConv', 'madeOther']) assert.ok(X.label(id) && X.tip(id), id + ': labelled and defined');
});

test('Learn to play taps in matches and the vote\'s Playtest: who used them, by player and by mini-game', () => {
  const w = world(), a = H('a'), b = H('b'), c = H('c'), d = H('d');
  const rows = Object.values(w.matches).flatMap(x => Object.entries(x)), tap = (id, i, o) => { const r = rows.find(([k]) => k === id)[1], sq = JSON.parse(r.sq); Object.assign(sq[i], o); r.sq = JSON.stringify(sq); };
  tap('l_a1', 0, { hX: 2 }); tap('l_a1', 1, { hX: 1 });         // a guest, against the computer (a row with no sides)
  tap('g1', 0, { hO: 1 });                                       // device c's side in a friend match, given up part way
  tap('l_d1', 0, { hX: 5 });                                     // mine
  const act = (t, act, ch, gt) => Object.assign({ t, ev: 'act', act }, ch ? { ch } : {}, gt ? { gt } : {});
  Object.assign(w.logs[a], { v1: act(day(1), 'vote-open'), v2: act(day(1), 'vote-try', 'ask', 'pig') });
  Object.assign(w.logs[b], { v1: act(day(1), 'vote-open'), v2: act(day(1), 'vote-try', 'play', 'c4'), v3: act(day(1), 'vote-try', 'play', 'c4') });
  Object.assign(w.logs[c], { v1: act(day(1), 'vote-open') });
  Object.assign(w.logs[d], { v1: act(day(0), 'vote-try', 'play', 'c4') });
  const M = X.build(w, NOW), S = X.scope(M, { range: '30' }), share = id => { const m = X.metric(S, id); return [m.n, m.of]; };
  assert.deepEqual(share('learnPeople'), [2, 3]); assert.deepEqual(X.metric(S, 'learnPeople').rows.map(p => p.id).sort(), ['d:' + a, 'd:' + c]);
  assert.deepEqual(share('learnMatches'), [2, 3], 'of the ended matches');
  assert.equal(val(S, 'voteOpeners'), 3); assert.deepEqual(share('voteTriers'), [2, 3]);
  assert.deepEqual([val(S, 'votePlays'), val(S, 'voteAsks')], [2, 1]);
  const by = Object.fromEntries(X.helpRows(S).map(r => [r.t, [r.plays, r.tapped.length, r.taps, r.people.length, r.tries.length, r.asks.length]]));
  assert.deepEqual(by, { ttt: [3, 2, 3, 2, 0, 0], c4: [1, 1, 1, 1, 2, 0], pig: [1, 0, 0, 0, 0, 1] });
  assert.equal(val(X.scope(M, { range: '30', mine: true }), 'votePlays'), 3, 'mine only when asked for');
});
