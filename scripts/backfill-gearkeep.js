'use strict';
// Once, just before every accessory got a challenge (28 December 2026, src/ui/gearlocks.js): what each player is wearing
// at that moment is theirs for good (gearKeep/{uid}/{piece}: true), challenge done or not. The deploy workflow runs it
// before deploying (both environments), so nobody meets a lock on a piece they have on; it does nothing once done
// (--force runs it again: it only ever adds). It prints only counts.
// Again the same day, once (MARK2), as the challenges about one mini-game went (Jared: a game can be voted out of the
// lineup): a member who had done one of those (OLD), or has that piece on, keeps the piece for good.
//
//   node scripts/backfill-gearkeep.js [--force]      (GOOGLE_APPLICATION_CREDENTIALS: a service-account key)
const path = require('node:path');

const MARK = 'meta/backfill/gearKeep1';
// Every look as { 'gearKeep/<uid>/<piece>': true } (pure).
function keepOf(gear) {
  const up = {};
  for (const [uid, look] of Object.entries(gear || {}))
    for (const id of Object.values(look && typeof look === 'object' ? look : {})) if (typeof id === 'string' && /^[a-z]{2,20}$/.test(id)) up[`gearKeep/${uid}/${id}`] = true;
  return up;
}
const MARK2 = 'meta/backfill/gearKeep2';
const OLD = { monocle: ['mastermind', 20], goggles: ['bs', 25], browline: ['wordle', 20], visor: ['bullseye', 25], scarf: ['snakes', 20], collar: ['war', 25], bolo: ['hilo', 20], mitts: ['candy', 20],
  gloves: ['rps', 25], fingerless: ['pig', 25], driving: ['rl', 20], boots: ['plinko', 20], slippers: ['hangman', 20], hightops: ['c4', 25] };
// The pieces members had earned or have on, of those whose challenge changed (pure).
function keepOld(gear, premium, users, local) {
  const up = {}, won = (o, t) => Number(o && o.minis && o.minis[t] && o.minis[t].won) || 0;
  for (const uid of Object.keys(premium || {})) {
    if (!premium[uid] || !premium[uid].on || !(users || {})[uid]) continue;
    for (const [id, [t, goal]] of Object.entries(OLD)) if (won(users[uid], t) + won((local || {})[uid], t) >= goal) up[`gearKeep/${uid}/${id}`] = true;
  }
  for (const k of Object.keys(keepOf(gear))) if (OLD[k.split('/')[2]]) up[k] = true;
  return up;
}
module.exports = { keepOf, keepOld, MARK, MARK2 };

if (require.main === module) (async () => {
  const admin = require(path.join(__dirname, '..', 'functions', 'node_modules', 'firebase-admin'));
  const PROJECT = process.env.TTC_PROJECT || 'tic-tac-chaos';
  admin.initializeApp({ projectId: PROJECT, databaseURL: `https://${PROJECT}-default-rtdb.firebaseio.com` });
  const db = admin.database();
  const read = async p => (await db.ref(p).get()).val(), force = process.argv.includes('--force');
  const keep = async (mark, up, more) => {
    const pieces = Object.keys(up).length, players = new Set(Object.keys(up).map(k => k.split('/')[1])).size;
    await db.ref().update({ ...up, ...more, [mark]: { at: Date.now(), players, pieces } });
    return `${pieces} piece${pieces === 1 ? '' : 's'} for ${players} player${players === 1 ? '' : 's'}`;
  };
  if (force || !await read(MARK)) console.log(`Kept what is worn: ${await keep(MARK, keepOf(await read('gear')), { 'config/gearLocks': null })}.`);   // (config/gearLocks: the first version's list, read by nothing now)
  else console.log('Worn accessories were kept already: nothing to do.');
  if (force || !await read(MARK2)) console.log(`Kept from the challenges that went: ${await keep(MARK2, keepOld(...await Promise.all(['gear', 'premium', 'users', 'localStats'].map(read))), {})}.`);
  else console.log('Pieces earned by the old challenges were kept already: nothing to do.');
  await admin.app().delete();
})().catch(e => { console.log('::error::' + e.message); process.exit(1); });
