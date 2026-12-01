// Game text (December 2026): the admin page's #text. Every mini-game's player-facing words on one scrolling page,
// searchable, each field pre-filled with what players see now (the override, else the code's default), its character
// count, a "Reset to default" link and a mark on every game with an override. Plain text alone. Pure: HTML from the
// state (admin.js draws it, keeps the drafts, saves: the fields and their defaults are core/gametext.js gameTextFields).
import { gameTextFields, placeholders, textValue } from '../core/gametext.js';

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// A game's stored overrides: the lineup back from config/lineup/{t}/blurb, the rest from config/text/{t}.
export function storedText(t, text, lineup) {
  const out = Object.assign({}, (text && text[t]) || {});
  delete out.blurb;
  const b = lineup && lineup[t] && lineup[t].blurb;
  if (typeof b === 'string') out.blurb = b;
  return out;
}
// One field as the page shows it: { k, label, def, max, now (what players see), value (the draft or now), over (an
// override is stored), dirty (the draft differs from what is stored), bad (why it cannot be saved), ph (placeholders lost
// or added against the default) }.
export function fieldState(f, stored, draft) {
  const has = typeof stored[f.k] === 'string', now = has ? stored[f.k] : f.def;
  const value = draft && typeof draft[f.k] === 'string' ? draft[f.k] : now;
  const tidy = textValue(f, value), dirty = draft && typeof draft[f.k] === 'string' && (tidy === null || tidy !== now);
  const bad = tidy === null ? (/[<>]/.test(value) ? 'No < or > (plain text only)' : value.length > f.max ? `At most ${f.max} characters` : 'Write something, or Reset to default') : '';
  const pd = placeholders(f.def), pv = placeholders(value), lost = pd.filter(x => !pv.includes(x)), added = pv.filter(x => !pd.includes(x));
  return Object.assign({}, f, { now, value, over: has, dirty: !!dirty, bad, ph: lost.length || added.length ? { lost, added } : null });
}
// The page: c { types (games in order), names, meta (each game's meta.js), text (config/text), lineup (config/lineup), drafts
// ({ t: { k: value } }), query, msg, busy, gameIcon }.
export function textPage(c) {
  const q = String(c.query || '').trim().toLowerCase(), drafts = c.drafts || {};
  const games = c.types.map(t => {
    const stored = storedText(t, c.text, c.lineup), fs = gameTextFields(t, c.meta[t]).map(f => fieldState(f, stored, drafts[t]));
    return { t, fs, over: fs.some(f => f.over), dirty: fs.some(f => f.dirty) };
  }).filter(g => g.fs.length);
  const nOver = games.filter(g => g.over).length, nDirty = games.filter(g => g.dirty).length;
  const field = (t, f) => `<label class="tx-f${f.over ? ' over' : ''}${f.dirty ? ' dirty' : ''}${f.bad ? ' bad' : ''}" data-txf="${t}:${f.k}"><span class="tx-h"><b>${esc(f.label)}</b>
      <small class="tx-n" data-txn>${f.value.length} / ${f.max}</small>${f.over ? '<i class="tx-o">override</i>' : ''}<a href="#" class="tx-reset" data-txreset="${t}:${f.k}"${!f.over && !f.dirty ? ' hidden' : ''}>Reset to default</a></span>
      <textarea data-tx="${t}:${f.k}" rows="${Math.min(6, Math.max(2, Math.ceil(f.value.length / 70)))}" maxlength="${f.max + 50}" spellcheck="true">${esc(f.value)}</textarea>
      <small class="tx-err" data-txerr>${esc(f.bad || '')}</small><small class="tx-ph" data-txph>${f.ph ? esc(`Placeholders ${f.ph.lost.length ? 'missing: ' + f.ph.lost.join(' ') : ''}${f.ph.lost.length && f.ph.added.length ? '; ' : ''}${f.ph.added.length ? 'not known: ' + f.ph.added.join(' ') : ''} (the game fills {…} in from its settings)`) : ''}</small>
      ${f.over || f.dirty ? `<small class="tx-def">Default: ${esc(f.def)}</small>` : ''}</label>`;
  const hay = g => `${String(c.names[g.t] || g.t)} ${g.t} ${g.fs.map(f => f.value).join(' ')}`.toLowerCase();
  const card = g => `<div class="card tx-g${g.over ? ' over' : ''}${g.dirty ? ' dirty' : ''}" data-txg="${g.t}" data-hay="${esc(hay(g))}"${q && !hay(g).includes(q) ? ' hidden' : ''}>
    <div class="row"><h3>${c.gameIcon ? c.gameIcon(g.t) : ''}${esc(c.names[g.t] || g.t)}</h3>${g.over ? '<span class="badge chg">override</span>' : ''}<span class="badge tx-uns">unsaved</span><span class="sp"></span><small class="tx-st" data-txst="${g.t}"></small></div>
    ${g.fs.map(f => field(g.t, f)).join('')}</div>`;
  return `<div class="card ctl tx-top"><h2>Game text</h2><p class="note">Every game's words as players see them: its lineup card's back, How to play and How you win (the "?" card, the first-time rules card and How to Play), and its other rules lines. Edits save themselves a moment after you stop typing (or Save all now) and go live at once: the game reads them as it starts, keeps the last ones for the next visit, and shows the code's own words where there is no override or nothing can be read. Plain text only; {…} placeholders are filled in from the game's settings. Every change is logged.</p>
    <div class="row tx-bar"><input type="search" class="tx-q" data-txq placeholder="Search games and text" value="${esc(c.query || '')}" aria-label="Search games and text"><span class="dim">${games.length} games · <b data-txover>${nOver}</b> with overrides · <b data-txdirty>${nDirty}</b> unsaved</span>
    <button class="btn go" data-txsaveall${c.busy ? ' disabled' : ''}>${c.busy ? 'Saving…' : 'Save all'}</button></div>${c.msg ? `<p class="note tx-msg" role="status">${esc(c.msg)}</p>` : '<p class="note tx-msg" role="status"></p>'}</div>
    ${games.map(card).join('')}`;
}
