// Thumbs up or down on a mini-game (29 December 2026, Jared: to help pick each week's vote). Players rate the games in
// rotation from the Game lineup (src/ui/rate.js, src/net/ratings.js); the server keeps one rating a player a game at
// gameRates/{uid}/{type} (functions/index.js rateGame):
//   { v: 1 | -1, at, why (a thumbs down's reasons: RATE_WHY ids, comma separated), note, h (the device's hash), g (a guest), own (the owner's) }
// The admin's Schedule & votes counts them (rateTally). Pure: shared by the page, the server and the admin's page.
export const RATE_NOTE = 140;
export const RATE_WHY = [['luck', 'Too much luck'], ['hard', 'Too hard'], ['long', 'Takes too long'], ['confusing', 'Confusing'], ['controls', 'Hard to control'], ['boring', 'Boring']];
const WHY_IDS = RATE_WHY.map(w => w[0]);
export const whyWords = why => String(why || '').split(',').map(id => (RATE_WHY.find(w => w[0] === id) || [])[1]).filter(Boolean);

// What a phone sends, held to its shape (null: refused): { type, v: 1 | -1 | 0 (taken back), why, note }. why and note only
// with a thumbs down, and undefined where the phone sent neither (the details already kept stay).
export function checkRating(d, types) {
  if (!d || typeof d !== 'object' || !types.includes(d.type) || ![1, -1, 0].includes(d.v)) return null;
  const out = { type: d.type, v: d.v };
  if (d.v === -1 && (d.why !== undefined || d.note !== undefined)) {
    out.why = Array.isArray(d.why) ? WHY_IDS.filter(id => d.why.includes(id)).join(',') : '';
    out.note = typeof d.note === 'string' ? d.note.replace(/\s+/g, ' ').trim().slice(0, RATE_NOTE) : '';
  }
  return out;
}

// Every player's ratings counted: { [type]: { up, down, why: { id: n }, by: [{ uid, g, h, at, v, why, note }]
// who gave each one, thumbs down first, then newest first } }.
// The owner's own are left out unless mine; a guest's rating gives way to one for the same game by an account on the same
// device (someone who rated, then made an account and rated again, counts once).
export function rateTally(rates, { mine = false } = {}) {
  const rows = [], held = new Set();
  for (const [uid, by] of Object.entries(rates || {})) for (const [type, r] of Object.entries(by || {})) {
    if (!r || (r.v !== 1 && r.v !== -1) || (r.own && !mine)) continue;
    rows.push({ uid, type, r });
    if (!r.g && r.h) held.add(r.h + '|' + type);
  }
  const out = {};
  for (const { uid, type, r } of rows) {
    if (r.g && r.h && held.has(r.h + '|' + type)) continue;
    const x = out[type] = out[type] || { up: 0, down: 0, why: {}, by: [] };
    x.by.push({ uid, g: !!r.g, h: r.h || '', at: Number(r.at) || 0, v: r.v, why: r.why || '', note: r.note || '' });
    if (r.v === 1) { x.up++; continue; }
    x.down++;
    for (const id of String(r.why || '').split(',')) if (WHY_IDS.includes(id)) x.why[id] = (x.why[id] || 0) + 1;
  }
  for (const x of Object.values(out)) x.by.sort((a, b) => a.v - b.v || b.at - a.at);
  return out;
}
