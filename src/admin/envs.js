// Compare environments (November 2026): the admin page's #envs. The admin's settings on staging and production side by
// side (read by the server, functions/index.js envCompare: never a key in the page), the differences by default (Show
// all for every setting), grouped by game and section; the differences checked and applied together in one direction
// (envApply), after one confirm that lists every change with what the target holds now and what it will hold. Release switches are marked: they change
// what live players are dealt. Pure: HTML from the data and the page's state (admin.js draws it and handles the taps).
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const flatten = (v, at, out = {}) => {
  if (v && typeof v === 'object') { for (const k of Object.keys(v)) flatten(v[k], `${at}/${k}`, out); return out; }
  if (v !== null && v !== undefined) out[at] = v;
  return out;
};
export const same = (a, b) => JSON.stringify(a === undefined ? null : a) === JSON.stringify(b === undefined ? null : b);
const CARD_GAME = { wheels: 'wheels', pig: 'pig', bulls: 'bullseye', plinko: 'plinko', oddone: 'oddone', headcount: 'headcount', flash: 'flash', snapshot: 'snapshot', skyhop: 'skyhop', scoop: 'scoop', pinball: 'pinball', roads: 'roads', bowling: 'bowling' };
const SECTION = { features: 'Find Match, leaderboard and match chat', 'config/ai': 'Computer difficulty', 'config/anim': 'Pace', 'config/timer': 'Timer', 'config/run': 'Runners (Dash, Lane Rush, Flap, Chopper)', 'admin/config': 'Bots and alerts' };
const REL_WORD = { platform: 'Off on', soon: 'Coming soon', leaving: 'Leaving soon', retire: 'Remove from rotation', depri: 'Deprioritized', ready: 'Ready for release' };
// A setting's place: { group (a game's id or a section's name), game, label, release }.
export function placeOf(path, games) {
  const p = path.split('/');
  if (p[0] === 'releases') {
    if (p[1] === 'superchaos') return { group: 'Classic / Super Chaos', label: 'Super Chaos switch', release: true };
    if (games[p[1]] && p.length === 2) return { group: p[1], game: p[1], label: 'Released', release: true };
    if (p[1] === 'platform') return { group: games[p[3]] ? p[3] : 'Releases', game: games[p[3]] ? p[3] : null, label: `Released on ${p[2] === 'ios' ? 'iOS' : p[2]}`, release: true };
    if (p[1] === 'retire') return { group: games[p[3]] ? p[3] : 'Releases', game: games[p[3]] ? p[3] : null, label: `${REL_WORD.retire} (${p[2] === 'all' ? 'all platforms' : p[2] === 'ios' ? 'iOS' : p[2]})`, release: true };
    if (REL_WORD[p[1]] && games[p[2]]) return { group: p[2], game: p[2], label: REL_WORD[p[1]] + (p.length > 3 ? ' · ' + p.slice(3).join(' · ') : ''), release: true };
    return { group: 'Releases', label: p.slice(1).join(' · '), release: true };
  }
  if (p[0] === 'config' && (p[1] === 'tune' || p[1] === 'lineup' || p[1] === 'text') && games[p[2]]) return { group: p[2], game: p[2], label: (p[1] === 'lineup' ? 'Lineup card · ' : p[1] === 'text' ? 'Game text · ' : '') + p.slice(3).join(' · '), key: p[1] === 'tune' ? p[3] : null };
  if (p[0] === 'config' && CARD_GAME[p[1]]) return { group: CARD_GAME[p[1]], game: CARD_GAME[p[1]], label: 'Tuning card · ' + p.slice(2).join(' · ') };
  const root = SECTION[p[0]] ? p[0] : p.slice(0, 2).join('/');
  return { group: SECTION[root] || root, label: p.slice(root.split('/').length).join(' · ') || root };
}
// Every setting either side has, as rows: { path, group, game, label, release, stage, prod, diff, tStage, tProd }.
export function envRows(data, games) {
  const side = env => (data.here.env === env ? data.here : data.peer.env === env ? data.peer : null);
  const S = side('staging') || data.peer, P = side('production') || data.here;
  const flat = v => { const out = {}; for (const r of data.roots) flatten(v && v.values ? v.values[r] : null, r, out); return out; };
  const fs = flat(S), fp = flat(P);
  const lastOf = (t, path, game) => {
    let at = game && t && t.tune ? t.tune[game] || null : null;
    for (const e of (t && t.log) || []) if (e && e.path === path && (!at || e.at > at)) at = e.at;
    return at;
  };
  return Array.from(new Set(Object.keys(fs).concat(Object.keys(fp)))).sort().map(path => {
    const pl = placeOf(path, games), tg = path.startsWith('config/tune/') ? pl.game : null;
    return Object.assign({ path, stage: fs[path], prod: fp[path], diff: !same(fs[path], fp[path]), tStage: lastOf(S.times, path, tg), tProd: lastOf(P.times, path, tg) }, pl);
  });
}
const show = v => (v === undefined || v === null ? '<i class="dim">not set</i>' : `<code>${esc(JSON.stringify(v))}</code>`);
const when = t => (t ? new Date(t).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '–');
// The page: c { data, err, all, msg, busy, names (games), gameIcon, label(game, key), sel (a Set of paths checked), to
// ('production' | 'staging': where the checked settings go), confirm (the confirm open), applying, result }. Each differing
// setting has a checkbox (data-envsel), each section and the page a select all (data-envsec, data-envselall); checking is
// the page's alone (admin.js keeps the Set, no network) and survives Show all and Read again for the settings that still
// differ. The bar at the foot counts them and applies them all at once (envApply: one request, one atomic update).
export function envsPage(c) {
  const sel = c.sel || new Set(), to = c.to === 'staging' ? 'staging' : 'production', from = to === 'production' ? 'staging' : 'production';
  const dir = `<div class="envdir" role="radiogroup" aria-label="Direction"><span>Copy the checked settings</span>
    <label class="chkl"><input type="radio" name="envdir" data-envdir="production"${to === 'production' ? ' checked' : ''}> Staging → Production</label>
    <label class="chkl"><input type="radio" name="envdir" data-envdir="staging"${to === 'staging' ? ' checked' : ''}> Production → Staging</label></div>`;
  const top = `<div class="card ctl"><h2>Compare environments</h2><p class="note">Staging and production's admin settings side by side. Check the settings to copy, pick the direction, then Apply: one confirm, one request, and they all land together or none do (each change logged on both). Release switches (marked <b class="relmark">LIVE</b>) change what players are dealt.</p>
    ${dir}<div class="row"><label class="chkl"><input type="checkbox" data-envall${c.all ? ' checked' : ''}> Show all settings (not only differences)</label><button class="btn sm" data-envload${c.busy ? ' disabled' : ''}>${c.busy ? 'Reading…' : 'Read again'}</button></div>${c.msg ? `<p class="note" role="status">${esc(c.msg)}</p>` : ''}</div>`;
  const res = c.result ? resultCard(c.result) : '';
  if (c.err) return top + res + setupCard(c.err);
  if (!c.data) return top + res + '<div class="card"><p>Reading both environments…</p></div>';
  const rows = envRows(c.data, c.names), shown = rows.filter(r => c.all || r.diff);
  const diffs = rows.filter(r => r.diff), rel = diffs.filter(r => r.release).length;
  const groups = new Map();
  for (const r of shown) { if (!groups.has(r.group)) groups.set(r.group, []); groups.get(r.group).push(r); }
  const gname = g => (c.names[g] ? `${c.gameIcon ? c.gameIcon(g) : ''}${esc(c.names[g])}` : esc(g));
  const order = Array.from(groups.keys()).sort((a, b) => (groups.get(b).some(r => r.release && r.diff) - groups.get(a).some(r => r.release && r.diff)) || String(c.names[a] || a).localeCompare(String(c.names[b] || b)));
  const lbl = r => esc(r.key && c.label ? c.label(r.game, r.key) || r.label : r.label);
  const tri = list => { const d = list.filter(r => r.diff), n = d.filter(r => sel.has(r.path)).length; return { all: d.length > 0 && n === d.length, some: n > 0 && n < d.length, none: !d.length }; };
  const box = (attr, t, label) => `<input type="checkbox" ${attr}${t.all ? ' checked' : ''}${t.some ? ' data-mixed' : ''}${t.none ? ' disabled' : ''} aria-label="${esc(label)}">`;
  const row = r => `<tr class="${r.diff ? 'envdiff' : ''}${r.release ? ' envrel' : ''}${sel.has(r.path) ? ' envon' : ''}" data-envrow="${esc(r.path)}"><td class="envck">${r.diff ? `<input type="checkbox" data-envsel="${esc(r.path)}"${sel.has(r.path) ? ' checked' : ''} aria-label="Select ${esc(r.path)}">` : ''}</td><td style="text-align:left">${r.release ? '<b class="relmark" title="A release switch: live players">LIVE</b> ' : ''}${lbl(r)}<br><small class="dim">${esc(r.path)}</small></td>
    <td style="text-align:left">${show(r.stage)}</td><td style="text-align:left">${show(r.prod)}</td><td style="text-align:left;white-space:nowrap"><small>S ${when(r.tStage)}<br>P ${when(r.tProd)}</small></td></tr>`;
  const body = shown.length ? order.map(g => { const list = groups.get(g); return `<div class="card" data-envgroup="${esc(g)}"><h3><label class="chkl envsecl">${box(`data-envsec="${esc(g)}"`, tri(list), `Select every difference in ${String(c.names[g] || g)}`)} ${gname(g)}</label>${list.some(r => r.release && r.diff) ? ' <b class="relmark">LIVE</b>' : ''}</h3><div class="tbl"><table><thead><tr><th></th><th style="text-align:left">Setting</th><th style="text-align:left">Staging</th><th style="text-align:left">Production</th><th style="text-align:left">Last changed</th></tr></thead><tbody>${list.map(row).join('')}</tbody></table></div></div>`; }).join('')
    : '<div class="card"><p>No differences: staging and production hold the same settings.</p></div>';
  const n = diffs.filter(r => sel.has(r.path)).length;
  const head = `<div class="card"><p><label class="chkl">${box('data-envselall', tri(diffs), 'Select every difference')} <b>${diffs.length}</b> setting${diffs.length === 1 ? '' : 's'} differ${diffs.length === 1 ? 's' : ''}</label>${rel ? `, <b class="relwarn">${rel} of them release switch${rel === 1 ? '' : 'es'}</b>` : ''} · ${rows.length} settings in all. You are on ${esc(c.data.here.env)}.</p></div>`;
  const bar = `<div class="envbar"><span data-envcount>${n} selected</span><span class="dim">${esc(from)} → ${esc(to)}</span><button class="btn go" data-envapply${n ? '' : ' disabled'}>Apply ${n} change${n === 1 ? '' : 's'}</button></div>`;
  return top + res + head + body + bar + (c.confirm ? confirmCard(envPicked(c.data, c.names, sel, to), to, from, c.applying, c.label, c.names) : '');
}
// The checked settings that still differ, as the apply sends them: { path, from (the source's value shown), was (the
// target's), release, group, label }, grouped as the page shows them.
export function envPicked(data, games, sel, to) {
  const toProd = to !== 'staging';
  return envRows(data, games).filter(r => r.diff && sel.has(r.path)).map(r => ({ path: r.path, from: toProd ? r.stage : r.prod, was: toProd ? r.prod : r.stage, release: !!r.release, group: r.group, game: r.game, key: r.key, label: r.label }));
}
// One game's push to production (December 2026, a game's page on staging): the paths of that game's settings that differ,
// its settings, its tuning card, its lineup card and its words. Never a release switch: whether production deals the game
// is set there.
const RUNNERS = ['dash', 'lane', 'flap', 'chopper'];
export function gamePaths(data, games, t) {
  const run = RUNNERS.includes(t) ? `config/run/${t}/` : null;
  return new Set(envRows(data, games).filter(r => r.diff && !r.release && (r.game === t || (run && r.path.startsWith(run)))).map(r => r.path));
}
// What the game's page shows for it: c { t, busy, err, data, applying, result, names, label }.
export function pushCard(c) {
  if (c.busy) return '<p class="note" role="status">Reading staging and production…</p>';
  if (c.err) return setupCard(c.err);
  if (c.result) return resultCard(c.result);
  if (!c.data) return '';
  const items = envPicked(c.data, c.names, gamePaths(c.data, c.names, c.t), 'production');
  if (!items.length) return `<div class="card envres ok" role="status"><b>Nothing to push.</b> Production already has ${esc(c.names[c.t] || c.t)}'s settings.</div>`;
  return confirmCard(items, 'production', 'staging', c.applying, c.label, c.names, `Only ${esc(c.names[c.t] || c.t)}. Its release switches are not touched. "Not set" means the game's default.`);
}
// The one confirm: every change, grouped by section, the target's value now and after; release switches first and marked.
function confirmCard(items, to, from, busy, label, names, note) {
  const gn = g => (names && names[g]) || g;
  const groups = new Map();
  for (const it of items) { if (!groups.has(it.group)) groups.set(it.group, []); groups.get(it.group).push(it); }
  const rel = items.filter(i => i.release).length;
  const order = Array.from(groups.keys()).sort((a, b) => (groups.get(b).some(i => i.release) - groups.get(a).some(i => i.release)) || String(gn(a)).localeCompare(String(gn(b))));
  const lbl = it => esc(it.key && label ? label(it.game, it.key) || it.label : it.label);
  const list = order.map(g => `<h3>${esc(gn(g))}</h3><table class="envba"><thead><tr><th>Setting</th><th>${esc(to)} now</th><th>${esc(to)} after</th></tr></thead><tbody>${groups.get(g).map(it => `<tr class="${it.release ? 'envrel' : ''}"><td>${it.release ? '<b class="relmark">LIVE</b> ' : ''}${lbl(it)}<br><small class="dim">${esc(it.path)}</small></td><td>${show(it.was)}</td><td>${show(it.from)}</td></tr>`).join('')}</tbody></table>`).join('');
  return `<div class="envask" role="dialog" aria-modal="true" aria-label="Apply these changes?"><div class="card envconf"><h2>Copy ${items.length} setting${items.length === 1 ? '' : 's'} from ${esc(from)} to ${esc(to)}?</h2>
    ${rel ? `<p class="relwarn"><b class="relmark">LIVE</b> ${rel} release switch${rel === 1 ? '' : 'es'}: what ${esc(to)}'s players are dealt changes at once.</p>` : ''}
    ${note ? `<p class="note">${note}</p>` : ''}
    <p class="note">All of them are written together in one update, or none are. If either side changed since this page read it, nothing is written.</p>
    <div class="envlist">${list}</div>
    <div class="row"><button class="btn" data-envno${busy ? ' disabled' : ''}>Cancel</button><button class="btn go${rel ? ' warn' : ''}" data-envgo${busy || !items.length ? ' disabled' : ''}>${busy ? 'Applying…' : `Apply ${items.length} change${items.length === 1 ? '' : 's'} to ${esc(to)}`}</button></div></div></div>`;
}
// After an apply: what came of it (the comparison is read again at once).
function resultCard(r) {
  if (r.ok) return `<div class="card envres ok" role="status"><b>Applied ${r.applied} change${r.applied === 1 ? '' : 's'} to ${esc(r.to)}.</b>${r.same ? ` ${r.same} already matched.` : ''}${r.versions && Object.keys(r.versions).length ? ` New settings versions: ${Object.entries(r.versions).map(([g, v]) => `${esc(g)} v${v}`).join(', ')}.` : ''}</div>`;
  if (r.changed) return `<div class="card envres no" role="status"><b>Nothing applied.</b> ${r.changed.length} setting${r.changed.length === 1 ? '' : 's'} changed on one side since the page read ${r.changed.length === 1 ? 'it' : 'them'}: ${r.changed.map(p => `<code>${esc(p)}</code>`).join(', ')}. The comparison has been read again; check them and apply again.</div>`;
  return `<div class="card envres no" role="status"><b>Nothing applied.</b> ${esc(r.error || 'The request failed.')}</div>`;
}
function setupCard(err) {
  const d = err.details || {};
  if (!d.setup) return `<div class="card"><p class="err">${esc(err.message || 'Could not read the environments.')}</p></div>`;
  return `<div class="card"><h3>One-time setup</h3><p>This environment's server can't read ${esc(d.peer || 'the other project')} yet. Give its service account access to the other project's database (once per direction), then read again:</p>
    <pre>gcloud projects add-iam-policy-binding ${esc(d.peer || '&lt;other project&gt;')} \\\n  --member=serviceAccount:${esc(d.account || '&lt;this project\'s functions service account&gt;')} \\\n  --role=${esc(d.role || 'roles/firebasedatabase.admin')}</pre>
    <p class="note">Or in the Google Cloud console: ${esc(d.peer || 'the other project')} → IAM → Grant access → that account → Firebase Realtime Database Admin. Nothing secret is stored or sent to this page.</p></div>`;
}
