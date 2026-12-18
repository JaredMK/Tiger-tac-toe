'use strict';

const crypto = require('node:crypto');
const { tokenOk, TOKENS_MAX } = require('./socialRules.js');
const hash = value => crypto.createHash('sha256').update(value).digest('hex');
const path = token => 'pushOwners/' + hash(token);
const generation = () => crypto.randomUUID();

// The old app sends just a token. New installs also send a random secret and a persistent counter. Its hash and
// counter survive revocation (no account or token), so late registrations can't undo a logout or account switch.
const validStamp = d => typeof d.install === 'string' && /^[a-f0-9]{32}$/.test(d.install) && Number.isSafeInteger(d.seq) && d.seq > 0;
const stamp = d => validStamp(d) ? { device: hash(d.install), seq: d.seq } : {};
const retired = row => row?.device ? { device: row.device, seq: row.seq } : { revoked: true };

function store(db) {
  const read = ref => ref.get().then(s => s.val());
  // An RTDB transaction can first see an empty local cache. Return the current value for a no-op so the server
  // still checks it. Never abort a conditional removal solely because the first callback saw null.
  const change = (token, update) => db.ref(path(token)).transaction(update, undefined, false);

  // The only writers now use pushOwners. Migrate old rows on first use, including accounts that never reopen
  // the app. Look for duplicates BEFORE applying any preference, platform filter, or account deletion. Even a
  // newer legacy timestamp doesn't prove ownership. A fresh registration always beats migration.
  async function migrate(uid) {
    if (uid && !await read(db.ref('pushTokens/' + uid))) return;
    const old = await read(db.ref('pushTokens'));
    if (!old) return;
    const wanted = uid && new Set(Object.values(old[uid] || {}).map(v => v?.t));
    const rows = new Map();
    for (const [owner, list] of Object.entries(old)) {
      for (const [key, v] of Object.entries(list)) {
        if (!tokenOk(v?.t) || (wanted && !wanted.has(v.t))) continue;
        if (!rows.has(v.t)) rows.set(v.t, []);
        rows.get(v.t).push({ uid: owner, p: v.p === 'ios' ? 'ios' : 'other', at: v.at || 0, key });
      }
    }
    const entries = [...rows];
    for (let i = 0; i < entries.length; i += 50) {
      const remove = {};
      await Promise.all(entries.slice(i, i + 50).map(async ([t, copies]) => {
        const { uid, p, at } = copies.sort((a, b) => b.at - a.at)[0];
        const row = copies.every(v => v.uid === uid) ? { uid, t, p, at, gen: generation() } : retired();
        await change(t, cur => cur || row);
        for (const c of copies) remove['pushTokens/' + c.uid + '/' + c.key] = null;
      }));
      await db.ref().update(remove);
    }
  }

  async function list(uid, platform) {
    await migrate(uid);
    const ref = db.ref('pushOwners').orderByChild('uid');
    const values = await read(uid ? ref.equalTo(uid) : ref.startAt(''));
    return Object.entries(values || {}).filter(([key, v]) =>
      v?.uid && (!platform || v.p === platform) && tokenOk(v.t) && hash(v.t) === key).map(([, v]) => v);
  }
  async function newsTargets() {
    const all = await list();
    const uids = [...new Set(all.map(row => row.uid))];
    const prefs = await Promise.all(uids.map(uid => read(db.ref(`prefs/${uid}/notify/news`))));
    const allowed = new Set(uids.filter((_, i) => prefs[i] !== false));
    return all.filter(row => allowed.has(row.uid));
  }
  const discard = row => change(row.t, cur => cur?.gen === row.gen && cur.uid === row.uid ? retired(cur) : cur);
  async function register(uid, d) {
    const row = { uid, t: d.token, p: d.p === 'ios' ? 'ios' : 'other', at: Date.now(), gen: generation(), ...stamp(d) };
    const tx = await change(row.t, cur => {
      // Older builds can transfer an unversioned token. Once upgraded, a delayed legacy request cannot
      // take it back. A reinstall with a new secret can claim the phone even if its counter restarted.
      if (cur?.device && (!row.device || (cur.device === row.device && cur.seq >= row.seq))) return cur;
      return row;
    });
    if (tx.snapshot.val()?.gen !== row.gen) return false;
    const mine = await list(uid);
    const extra = mine.sort((a, b) => b.at - a.at || b.gen.localeCompare(a.gen)).slice(TOKENS_MAX);
    await Promise.all(extra.map(discard));
    return true;
  }

  async function unregister(uid, d) {
    await migrate(uid);
    const s = stamp(d);
    await change(d.token, cur => {
      // A retry under an anonymous/new login must prove it came from this installation. An old app can
      // unregister only its own unversioned row. An out-of-order logout may arrive before its registration.
      if (!s.device) return cur?.uid === uid && !cur.device ? retired(cur) : cur;
      if (cur?.device ? cur.device !== s.device || cur.seq > s.seq : cur?.uid && cur.uid !== uid) return cur;
      return retired(s);
    });
  }

  async function failures(sent, results) {
    await Promise.all(results.map((x, i) => !x.success && /not-registered|invalid-registration|invalid-argument/.test(x.error?.code) ? discard(sent[i]) : null));
  }
  // Re-check ownership just before each send, including each news batch after loading preferences.
  async function current(rows) {
    const matches = await Promise.all(rows.map(async row => (await read(db.ref(path(row.t))))?.gen === row.gen));
    return rows.filter((_, i) => matches[i]);
  }
  return { register, unregister, list, newsTargets, current, discard, failures, removeAccount: async uid => Promise.all((await list(uid)).map(discard)) };
}

module.exports = { store, validStamp };
