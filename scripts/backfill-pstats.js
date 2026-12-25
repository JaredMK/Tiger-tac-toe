#!/usr/bin/env node
'use strict';
// Back-fill every player's stats page (users/{uid}/ps, and pso vs Human, psl vs Computer: src/core/playerstats.js) from
// what is already kept, once per environment (the Deploy workflow runs it; meta/backfill/pstats5 marks it done: the second
// count, December 2026, split vs Human from vs Computer and counted a comeback only after the other side's match point; the
// third added shutouts, the fourth the winning lines, the fifth the mini-game opened first; the server keeps ps from then on, a match
// at a time: functions/index.js psAdd).
//   - The board heat map, the streaks and the match count: from every match in the player's game history (history/{uid},
//     online, and localHistory/{uid}, vs Computer, logged in): each keeps its final board. All time.
//   - The openers (the square and its mini-game), the first square won, comebacks and match point: these need the order the squares were played and won,
//     which no history entry kept before December 2026. They come from the admin's match rows (mfacts/{day}/{id}: each
//     play's square, pick number and end time, and who reached match point first), kept 90 days: so only the matches of
//     the last 90 days (and only since the plays were recorded in order) get them; each such entry gets its `pf` written.
//     Older matches can't be back-filled for these.
//   node scripts/backfill-pstats.js [--force]      (GOOGLE_APPLICATION_CREDENTIALS: a service-account key; TTC_PROJECT)
const path = require('node:path');
const admin = require(path.join(__dirname, '..', 'functions', 'node_modules', 'firebase-admin'));
const R = require(path.join(__dirname, '..', 'functions', 'serverRules.js'));

const PROJECT = process.env.TTC_PROJECT || 'tic-tac-chaos';
const MARK = 'meta/backfill/pstats5';
(async () => {
  const P = await import(path.join(__dirname, '..', 'src', 'core', 'playerstats.js'));
  admin.initializeApp({ projectId: PROJECT, databaseURL: `https://${PROJECT}-default-rtdb.firebaseio.com` });
  const db = admin.database();
  if ((await db.ref(MARK).get()).val() && !process.argv.includes('--force')) { console.log('Stats pages were back-filled already: nothing to do.'); await admin.app().delete(); return; }
  // every match row of the last 90 days, by its id (an online match's is its game id; a local match's l_<id>, as localHistory's key)
  const rows = new Map();
  const days = (await db.ref('mfacts').get()).val() || {};
  for (const day of Object.values(days)) for (const [id, r] of Object.entries(day || {})) {
    if (!r || typeof r.sq !== 'string') continue;
    let sq = null;
    try { sq = JSON.parse(r.sq); } catch (e) { sq = null; }
    if (Array.isArray(sq)) rows.set(id, { sq, mp: r.mp || null });
  }
  const bots = new Set(Object.keys((await db.ref('botGames').get()).val() || {}));   // (a match against a bot is no vs Human match)
  const users = (await db.ref('users').get()).val() || {};
  let done = 0, withOrder = 0, withGame = 0, entries = 0;
  let up = {};
  const flush = async () => { if (Object.keys(up).length) await db.ref().update(up); up = {}; };
  for (const [uid, u] of Object.entries(users)) {
    if (!u || !u.username) continue;
    const [hist, loc, lst] = await Promise.all([db.ref(`history/${uid}`).get(), db.ref(`localHistory/${uid}`).get(), db.ref(`localStats/${uid}`).get()]);
    const list = [], human = [], cpu = [];
    for (const [base, all] of [[`history/${uid}`, hist.val() || {}], [`localHistory/${uid}`, loc.val() || {}]]) {
      for (const [id, h] of Object.entries(all)) {
        let pf = P.cleanPf(h && h.pf);
        const row = rows.get(id);
        if (!pf && row) { pf = P.orderFacts(row.sq, row.mp, h && h.side); if (pf) { up[`${base}/${id}/pf`] = pf; withOrder++; } }
        else if (pf && !pf.g && row) {                             // (order facts from before the opener's mini-game was kept: that alone added)
          const f = P.orderFacts(row.sq, row.mp, h.side);
          if (f && f.g && f.o === pf.o) { pf = Object.assign({}, pf, { g: f.g }); up[`${base}/${id}/pf`] = pf; withGame++; }
        }
        const e = P.entryOf(h, pf);
        if (!e) continue;
        list.push(e);
        if (base.startsWith('local')) cpu.push(e); else if (!bots.has(id)) human.push(e);
      }
    }
    entries += list.length;
    const ps = P.statsFrom(list), pso = P.statsFrom(human), psl = P.statsFrom(cpu);
    Object.assign(up, { [`users/${uid}/ps`]: ps, [`users/${uid}/pso`]: pso, [`users/${uid}/psl`]: psl });
    const pub = R.publicProfile(Object.assign({}, u, { ps, pso, psl }), lst.val());
    if (pub) up[`profiles/${uid}`] = pub;
    done++;
    if (Object.keys(up).length > 300) await flush();
  }
  await flush();
  await db.ref(MARK).set({ at: Date.now(), players: done, matches: entries, ordered: withOrder, games: withGame });
  console.log(`Stats pages: ${done} player${done === 1 ? '' : 's'}, ${entries} matches counted; ${withOrder} matches given their order facts from the last 90 days' rows, ${withGame} more the mini-game opened first.`);
  await admin.app().delete();
})().catch(e => { console.log('::error::' + e.message); process.exit(1); });
