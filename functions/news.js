'use strict';

const TITLE_MAX = 60, BODY_MAX = 600;
const KEEP_MS = 30 * 86400000;
const STATE = 'newsState';
const CURRENT = 'config/news';
const LOG = 'admin/newsLog';
const ARCHIVE = 'newsArchive';

const idOf = v => (typeof v === 'number' || (typeof v === 'string' && /^\d+$/.test(v))) && Number.isSafeInteger(Number(v)) && Number(v) > 0 ? Number(v) : null;
const plain = v => typeof v === 'string' ? v.replace(/\r\n?/g, '\n').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim() : '';
function copyOf(v) {
  const title = plain(v?.title), body = plain(v?.body);
  return title && title.length <= TITLE_MAX && body && body.length <= BODY_MAX && !/[<>]/.test(title + body) ? { title, body } : null;
}
// The publisher also checks the game's ID against the current registry. Historical entries
// keep their ID even if a later release retires a game.
function visualOf(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const keys = Object.keys(v).length;
  if (v.kind === 'premium-gift' && keys === 1) return { kind: v.kind };
  if (v.kind === 'game' && keys === 2 && typeof v.game === 'string' && /^[a-z0-9-]{2,16}$/.test(v.game)) return { kind: v.kind, game: v.game };
  return null;
}
function publication(v, key) {
  const id = idOf(v?.id ?? key), at = idOf(v?.at ?? id), copy = copyOf(v);
  if (!id || !at || !copy || v.clear) return null;
  const rotation = {};
  for (const field of ['incoming', 'outgoing']) {
    const type = v.rotation?.[field];
    if (typeof type === 'string' && /^[a-z0-9-]{2,16}$/.test(type)) rotation[field] = type;
  }
  const visual = visualOf(v.visual);
  return { id, at, ...copy, ...(Object.keys(rotation).length && { rotation }), ...(visual && { visual }) };
}

// A second Admin SDK connection acts as this server identity so the database checks the newsState revision rule.
// The staging claim passes the allowlist. The dedicated uid and writer claim grant news writes.
function writerApp(admin) {
  return admin.initializeApp({
    ...admin.app().options,
    databaseAuthVariableOverride: { uid: 'ttc-internal-news-writer', token: { staging: true, ttcNewsWriter: true } },
  }, 'ttc-news-writer');
}

function store(db, writer, time = Date.now) {
  const read = path => db.ref(path).get().then(s => s.val());
  const recent = (news, t) => news.at >= t - KEEP_MS;

  // Commit the public copies and private history together. A competing writer changes rev, so the rule refuses the
  // entire stale update and the caller reloads. Other app writes never contend on this news-only revision.
  async function change(prepare) {
    for (let i = 0; i < 12; i++) {
      const state = await read(STATE) || { rev: 0 };
      const { updates, result, statePatch } = await prepare(state, time());
      if (!updates) return result;
      try {
        await writer().ref().update({ ...updates, [STATE]: { ...state, ...statePatch, rev: state.rev + 1 } });
        return result;
      } catch (err) {
        if (!/permission[_ ]denied/i.test(err.code || err.message) || ((await read(STATE))?.rev ?? 0) === state.rev) throw err;
      }
    }
    throw new Error('The news changed repeatedly while saving. Try again.');
  }

  // Legacy entries use their timestamp as the key. On the first write, discover the last key to avoid reusing it.
  async function nextId(state, t) {
    if (state.lastId) return Math.max(t, state.lastId + 1);
    const [last, active] = await Promise.all([db.ref(LOG).orderByKey().limitToLast(1).get(), read(CURRENT)]);
    return Math.max(t, (idOf(Object.keys(last.val() || {})[0]) || 0) + 1, (idOf(active?.id) || 0) + 1);
  }

  function publish(actor, copy, push, event) {
    return change(async (state, t) => {
      // A sweep may retry after the publication committed but before the pending item was removed.
      // Keep its receipt in the same revision as the post, even if the post is later taken down.
      if (event && state.rotations?.[event.wk]) return { result: null };
      const at = event ? event.at : t, id = await nextId(state, at);
      const news = { id, at, ...copy, ...(event && { rotation: event.rotation }) };
      const updates = { [`${LOG}/${id}`]: { ...news, ...actor, push } };
      const statePatch = { lastId: id };
      if (event) statePatch.rotations = { ...state.rotations, [event.wk]: id };
      // A delayed rotation belongs in history, but must not replace a newer publish or undo a withdrawal.
      const latest = state.lastAt ?? id - 1;   // legacy IDs are publication timestamps
      if (!event || (at > latest && recent(news, t))) {
        updates[CURRENT] = news;
        statePatch.lastAt = at;
      }
      if (recent(news, t)) updates[`${ARCHIVE}/${id}`] = news;
      return { updates, statePatch, result: news };
    });
  }

  return {
    publish: (actor, copy, push) => publish(actor, copy, push),
    publishRotation: (wk, at, rotation, copy) => publish({ email: 'Weekly Vote', wk }, copy, false, { wk, at, rotation }),

    clear: actor => change(async (state, t) => {
      const [id, active] = await Promise.all([nextId(state, t), read(CURRENT)]);
      const newsId = idOf(active?.id);
      const updates = { [CURRENT]: null, [`${LOG}/${id}`]: { id, at: t, ...actor, clear: true, newsId } };
      if (newsId) updates[`${ARCHIVE}/${newsId}`] = null;
      return { updates, statePatch: { lastId: id, lastAt: t } };
    }),

    edit: (id, copy) => change(async (state, t) => {
      const key = `${LOG}/${id}`;
      const [entry, active, archived] = await Promise.all([read(key), read(CURRENT), read(`${ARCHIVE}/${id}`)]);
      const current = idOf(active?.id) === id;
      const original = publication(entry, id) || (current && publication(active));
      if (!original || original.id !== id) return { result: null };
      const news = { ...original, ...copy };
      const updates = entry ? { [`${key}/title`]: copy.title, [`${key}/body`]: copy.body } : { [key]: news };
      if (current) updates[CURRENT] = news;
      if (archived && recent(news, t)) updates[`${ARCHIVE}/${id}`] = news;
      return { updates, result: { news, current } };
    }),

    backfill: () => change(async (state, t) => {
      if (state.backfilledAt) return { result: null };
      const [log, active] = await Promise.all([read(LOG), read(CURRENT)]);
      const history = Object.entries(log || {}).sort(([a], [b]) => Number(a) - Number(b));
      const candidates = new Map();
      let currentId = null;
      for (const [key, entry] of history) {
        if (entry.clear) {
          // New clears name their withdrawn publication. Legacy clears acted on the preceding current item.
          candidates.delete(entry.id ? idOf(entry.newsId) : currentId);
          currentId = null;
          continue;
        }
        const news = publication(entry, key);
        if (!news) continue;
        currentId = news.id;
        if (recent(news, t)) candidates.set(news.id, news);
      }
      const current = publication(active);
      const updates = {};
      if (current && !log?.[current.id]) updates[`${LOG}/${current.id}`] = current;
      if (current && recent(current, t)) candidates.set(current.id, current);
      for (const [id, news] of candidates) updates[`${ARCHIVE}/${id}`] = news;
      const lastId = Math.max(state.lastId || 0, idOf(active?.id) || 0, idOf(history.at(-1)?.[0]) || 0);
      return { updates, statePatch: { backfilledAt: t, lastId }, result: candidates.size };
    }),

    prune: () => change(async (state, t) => {
      const old = await db.ref(ARCHIVE).orderByChild('at').endAt(t - KEEP_MS - 1).limitToFirst(100).get();
      const ids = Object.keys(old.val() || {});
      if (!ids.length) return { result: 0 };
      return { updates: Object.fromEntries(ids.map(id => [`${ARCHIVE}/${id}`, null])), result: ids.length };
    }),
  };
}

module.exports = { TITLE_MAX, BODY_MAX, KEEP_MS, idOf, copyOf, visualOf, store, writerApp };
