const KEY = 'ttc.minigame-audit.2026-12';
const $ = id => document.getElementById(id);
const node = (tag, text, cls) => { const n = document.createElement(tag); if (text) n.textContent = text; if (cls) n.className = cls; return n; };
let choices = {}, report;
try { choices = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { /* use unsaved choices */ }
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(choices)); }
  catch { $('copy-status').textContent = 'This browser cannot save choices. Copy them before closing the page.'; }
}
const rows = [];
function finding(f, game) {
  const el = node('article', '', 'finding');
  el.id = 'finding-' + f.key;
  el.append(node('p', `${f.priority.toUpperCase()} · ${f.confidence} · ${f.kind}${f.needsDecision ? ' · Product decision' : ''}`, 'meta priority-' + f.priority), node('h3', f.title));
  for (const [label, text] of [['Finding', f.problem], ['Recommendation', f.recommendation], ['How to verify', f.verification]]) {
    const p = node('p'); p.append(node('strong', label + ' '), document.createTextNode(text)); el.append(p);
  }
  const refs = node('p', '', 'evidence');
  for (const [i, ref] of f.evidence.entries()) {
    if (i) refs.append(document.createTextNode(' · '));
    const match = ref.match(/^([^: ]+):(\d+)/);
    if (match && !match[1].includes('..') && !match[1].startsWith('/')) {
      const a = node('a', ref); a.href = `https://github.com/JaredMK/Tiger-tac-toe/blob/${report.baseline}/${match[1]}#L${match[2]}`; refs.append(a);
    } else refs.append(document.createTextNode(ref));
  }
  el.append(refs);
  const controls = node('div', '', 'decision');
  const label = node('label', 'My choice'); const pick = node('select');
  for (const [value, text] of [['', 'Not reviewed'], ['approve', 'Approve recommendation'], ['discuss', 'Discuss / revise'], ['keep', 'Keep current']]) {
    const opt = node('option', text); opt.value = value; pick.append(opt);
  }
  pick.value = choices[f.key]?.choice || '';
  const noteLabel = node('label', 'My reply'); const note = node('textarea'); note.value = choices[f.key]?.reply || ''; note.placeholder = 'Your feedback';
  const changed = () => { choices[f.key] = { game: game.id, title: f.title, choice: pick.value, reply: note.value }; save(); };
  pick.addEventListener('change', changed); note.addEventListener('input', changed);
  label.append(pick); noteLabel.append(note); controls.append(label, noteLabel); el.append(controls);
  return el;
}
function refresh() {
  if (!report) return;
  const query = $('search').value.trim().toLowerCase(), filter = $('filter').value;
  let shown = 0;
  for (const { el, game } of rows) {
    const fs = game.findings;
    const matches = !query || JSON.stringify(game).toLowerCase().includes(query);
    const selected = filter === 'all' || (filter === 'high' && fs.some(f => f.priority === 'high')) ||
      (filter === 'confirmed' && fs.some(f => f.confidence === 'confirmed')) ||
      (filter === 'decision' && fs.some(f => f.needsDecision)) || (filter === 'keep' && game.verdict === 'keep');
    el.hidden = !matches || !selected;
    if (!el.hidden) { shown++; if (query) el.open = true; }
  }
  $('counts').textContent = `${shown} of ${rows.length} games shown · ${report.games.reduce((n, g) => n + g.findings.length, 0)} findings`;
}
fetch('./minigame-audit.json', { cache: 'no-cache' }).then(r => { if (!r.ok) throw Error(); return r.json(); }).then(data => {
  report = data;
  $('baseline').textContent = `Reviewed staging ${data.baseline.slice(0, 8)} · ${data.reviewedAt} · ${data.model}`;
  for (const p of data.scope) $('scope').append(node('p', p));
  for (const f of data.priorities) {
    const p = node('p'); const a = node('a', f.title); a.href = '#finding-' + f.key;
    a.addEventListener('click', () => { $('filter').value = 'all'; $('search').value = ''; refresh(); const el = $('finding-' + f.key); if (el) el.closest('details').open = true; });
    p.append(a); $('priorities').append(p);
  }
  $('games').replaceChildren();
  for (const game of data.games) {
    const el = node('details'); el.id = 'game-' + game.id;
    const s = node('summary'); s.append(node('strong', game.name), node('span', ` · ${game.verdict} · ${game.findings.length} findings`, 'meta')); el.append(s);
    el.append(node('p', `Code default ${game.defaultRelease} · ${game.retired ? 'retained for older matches' : 'current registry'} · ${game.id}`, 'meta'), node('p', game.summary));
    const checked = node('ul'); for (const v of game.verified) checked.append(node('li', v)); el.append(checked);
    for (const f of game.findings) el.append(finding(f, game));
    rows.push({ el, game }); $('games').append(el);
  }
  $('games').setAttribute('aria-busy', 'false'); refresh();
}).catch(() => { $('games').textContent = 'The review could not load. Refresh to try again.'; $('games').setAttribute('aria-busy', 'false'); });
for (const id of ['search', 'filter']) $(id).addEventListener('input', refresh);
$('copy').addEventListener('click', async () => {
  const selected = Object.fromEntries(Object.entries(choices).filter(([, c]) => c.choice || c.reply));
  const text = JSON.stringify({ review: KEY, baseline: report?.baseline, choices: selected }, null, 2);
  try { await navigator.clipboard.writeText(text); $('copy-status').textContent = 'Choices copied. Paste them into chat.'; }
  catch { const area = $('export'); area.hidden = false; area.value = text; area.focus(); area.select(); $('copy-status').textContent = 'Copy the selected text and paste it into chat.'; }
});
