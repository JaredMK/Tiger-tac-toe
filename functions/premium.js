'use strict';
// premium/{uid} is written in ONE transaction per change. sources holds independent grants,
// while on/via/at/until stay readable by older apps, the vote server and the accessories rule.
// Only the effective expiry (or true for lifetime) is public, in pro/{uid}.
const admin = require('firebase-admin');
const SALE = 'config/premiumSale';   // when paid Premium opened (ms), the admin's switch; no value: nothing is for sale
const realAccount = user => !!user?.providerData?.some(p => p.providerId && p.providerId !== 'anonymous');
function earlyGrant(user, saleAt = null) {
  // Firebase Auth, never the app's profile, joined timestamp, request payload or device clock.
  if (!realAccount(user)) return null;
  // An account that tests purchases (App Review's, the sandbox testers') must still see the prices.
  if (user.customClaims?.premiumTester === true) return null;
  const at = Date.parse(user.metadata?.creationTime);
  return at > 0 && !(saleAt && at >= saleAt) ? { at } : null;
}

const premiumOn = (v, t = Date.now()) => !!(v && !v.suspended && v.on === true && (v.until == null || v.until > t));
function sourcesOf(v) {
  if (v?.sources) return { ...v.sources };
  if (!v?.on) return {};
  // Migrate the previous single-source format on its first change.
  const { on, via = 'admin', ...grant } = v;
  return { [via]: grant };
}
function effective(sources, t, suspended) {
  // Keep recording grants while suspended. Only resuming can make them effective again.
  if (suspended) return { on: false, suspended: true, sources };
  // An Apple renewal/revocation must not replace an independent lifetime grant.
  for (const via of ['early', 'admin', 'apple']) {
    const g = sources[via];
    if (!g || g.on === false || (g.until != null && !(g.until > t))) continue;
    const v = { on: true, via, at: g.at ?? 0, sources };
    if (g.until != null) v.until = g.until;
    return v;
  }
  // Keep Apple's revision even after expiry or refund so a late transaction cannot reactivate it.
  return Object.keys(sources).length ? { on: false, sources } : null;
}
function change(cur, key, update, t) {
  const sources = sourcesOf(cur);
  const grant = update(sources[key] || null);
  if (grant === undefined) return cur;
  if (grant === null) delete sources[key];
  else sources[key] = grant;
  return effective(sources, t, cur?.suspended);
}

function memberInfo(v, t = Date.now()) {
  const sources = sourcesOf(v), suspended = v.suspended === true;
  // Show what would resume today, even when a subscription expired during suspension.
  const grant = suspended ? effective(sources, t) : v;
  return { suspended, admin: !!sources.admin, via: grant?.on ? grant.via || 'admin' : null,
    at: grant?.at || 0, until: grant?.until || null };
}

// Read current state (triggers can arrive out of order). A write that overlapped a renewal
// must leave the latest badge visible. Keep the look for renewal; the rules hide it meanwhile.
async function syncPro(db, uid) {
  const read = async () => {
    const v = (await db.ref('premium/' + uid).get()).val();
    return premiumOn(v) ? v.until ?? true : null;
  };
  let tag = await read();
  for (let i = 0; i < 4; i++) {
    await db.ref('pro/' + uid).set(tag);
    const latest = await read();
    if (latest === tag) return;
    tag = latest;
  }
}
async function write(db, uid, apply) {
  const ref = db.ref('premium/' + uid);
  const tx = await ref.transaction(cur => apply(cur, Date.now()), undefined, false);
  const v = tx.snapshot.val();
  if (v) {
    // The account may have been deleted during a backfill or a purchase notification.
    try { await admin.auth().getUser(uid); }
    catch (e) {
      if (e.code !== 'auth/user-not-found') throw e;
      await ref.remove();
      await syncPro(db, uid);
      return null;
    }
  }
  await syncPro(db, uid);
  return v;
}
const updateApple = (db, uid, update) => write(db, uid, (cur, t) => change(cur, 'apple', update, t));
const updateAdmin = (db, uid, grant) => write(db, uid, (cur, t) => change(cur, 'admin', () => grant, t));
const setSuspended = (db, uid, suspended) => write(db, uid, (cur, t) => effective(sourcesOf(cur), t, suspended));
// Founding members (Jared, December 2026): every account made before paid Premium opens has Premium for life,
// while the admin's switch is on (admin/config/premium/early). Off: nothing is granted, grants already made stay.
const earlyOn = async db => (await db.ref('admin/config/premium/early').get()).val() === true;
const saleAt = async db => { const v = (await db.ref(SALE).get()).val(); return v > 0 ? v : null; };
async function syncEarly(db, uid) {
  const user = await admin.auth().getUser(uid);
  if (!realAccount(user)) throw Object.assign(new Error('A real account is required.'), { code: 'auth/invalid-provider-id' });
  const grant = earlyGrant(user, await saleAt(db));
  const v = (await db.ref('premium/' + uid).get()).val();
  if (!grant || v?.sources?.early || !await earlyOn(db)) return v;
  return write(db, uid, (cur, t) => change(cur, 'early', () => grant, t));
}
async function expire(db, t) {
  // Server and rules check until immediately. Sweep the badge in bounded batches.
  const due = await db.ref('premium').orderByChild('until').startAt(1).endAt(t).limitToFirst(50).get();
  await Promise.all(Object.keys(due.val() || {}).map(async uid => {
    await db.ref('premium/' + uid).transaction(cur => effective(sourcesOf(cur), t, cur?.suspended), undefined, false);
    await syncPro(db, uid);
  }));
}

module.exports = { earlyGrant, earlyOn, saleAt, premiumOn, sourcesOf, change, memberInfo, syncPro, syncEarly, updateApple, updateAdmin, setSuspended, expire };
