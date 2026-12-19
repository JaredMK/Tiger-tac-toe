const STORAGE = 'ttc.release-checklist.1.46.0';
const byId = id => document.getElementById(id);
const groups = byId('groups');
const rows = [];
let storageFailed = false;

function read(suffix = '') {
  if (storageFailed) return null;
  try {
    const data = JSON.parse(localStorage.getItem(STORAGE + suffix));
    if (Array.isArray(data)) return new Set(data.filter(value => typeof value === 'string'));
    return new Set();
  } catch {
    return null;
  }
}

let checked = read() || new Set();
let tracks = read('.tracks') || new Set();
function save(values, suffix = '') {
  try {
    localStorage.setItem(STORAGE + suffix, JSON.stringify([...values]));
    if (!suffix) {
      storageFailed = false;
      byId('storage-status').textContent = '';
    }
  } catch {
    storageFailed = true;
    byId('storage-status').textContent = 'This browser could not save your progress. Copy a backup before closing the page.';
  }
}

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function renderProgress() {
  let total = 0, done = 0;
  for (const { section, optional, title, items, counter } of rows) {
    const selected = !optional || tracks.has(title);
    let groupDone = 0;
    for (const { id, row, input } of items) {
      input.checked = checked.has(id);
      row.hidden = byId('remaining').checked && input.checked;
      if (input.checked) groupDone++;
    }
    counter.textContent = `${groupDone}/${items.length}`;
    section.hidden = !selected || (byId('remaining').checked && groupDone === items.length);
    if (selected) {
      total += items.length;
      done += groupDone;
    }
  }
  byId('progress').textContent = `${done} of ${total} checked`;
  byId('all-done').hidden = !total || done !== total || !byId('remaining').checked;
}

function addItem(list, { id, title, steps, platform, url }) {
  const row = element('li', '', 'todo');
  row.id = `check-${id}`;
  const label = element('label');
  const input = element('input');
  input.type = 'checkbox';
  input.setAttribute('aria-label', title);
  input.setAttribute('aria-describedby', `steps-${id}`);
  input.addEventListener('change', () => {
    checked = read() || checked;
    if (input.checked) checked.add(id);
    else checked.delete(id);
    save(checked);
    renderProgress();
  });
  const copy = element('span');
  copy.append(element('strong', title));
  if (platform) copy.append(element('span', platform, 'platform'));
  const directions = element('span', steps, 'steps');
  directions.id = `steps-${id}`;
  copy.append(directions);
  label.append(input, copy);
  row.append(label);
  if (url?.startsWith('https://')) {
    const link = element('a', 'Reference');
    link.href = url;
    row.append(link);
  }
  list.append(row);
  return { id, row, input };
}

function addGroup({ title, optional, items }, first) {
  const section = element('details', '', 'group');
  section.open = first || (optional && tracks.has(title));
  const summary = element('summary');
  const counter = element('small');
  summary.append(element('span', title), counter);
  const list = element('ul');
  section.append(summary, list);
  groups.append(section);
  rows.push({ section, title, optional, counter, items: items.map(item => addItem(list, item)) });
  if (!optional) return;
  const toggle = element('input');
  toggle.type = 'checkbox';
  toggle.checked = tracks.has(title);
  toggle.addEventListener('change', () => {
    if (toggle.checked) { tracks.add(title); section.open = true; }
    else tracks.delete(title);
    save(tracks, '.tracks');
    renderProgress();
  });
  const label = element('label');
  label.append(toggle, document.createTextNode(`Include ${title.toLowerCase()}`));
  byId('tracks').append(label);
}

function renderChecklist(data) {
  const ids = data.groups.flatMap(group => group.items.map(item => item.id));
  if (!ids.length || ids.some(id => typeof id !== 'string' || !/^[a-z][a-z0-9-]*$/.test(id)) || new Set(ids).size !== ids.length) {
    throw new Error('The checklist needs a unique ID for every item.');
  }
  groups.replaceChildren();
  data.groups.forEach((group, index) => addGroup(group, index === 0));
  const empty = element('p', 'All visible items are checked.');
  empty.id = 'all-done';
  groups.append(empty);
  groups.setAttribute('aria-busy', 'false');
  byId('tools').hidden = false;
  byId('backup').hidden = false;
  renderProgress();
}

byId('remaining').addEventListener('change', renderProgress);
window.addEventListener('storage', event => {
  if (event.key !== STORAGE || !rows.length) return;
  checked = read() || checked;
  renderProgress();
});

byId('copy').addEventListener('click', async () => {
  const field = byId('progress-data');
  field.value = JSON.stringify({ checklist: STORAGE, checked: [...(read() || checked)].sort() }, null, 2);
  try {
    await navigator.clipboard.writeText(field.value);
    byId('backup-status').textContent = 'Progress copied.';
  } catch {
    field.focus();
    field.select();
    byId('backup-status').textContent = 'Copy the selected text to keep your backup.';
  }
});

byId('merge').addEventListener('click', () => {
  try {
    const backup = JSON.parse(byId('progress-data').value);
    if (backup.checklist !== STORAGE || !Array.isArray(backup.checked)) throw new Error();
    checked = read() || checked;
    for (const id of backup.checked) if (typeof id === 'string') checked.add(id);
    save(checked);
    renderProgress();
    byId('backup-status').textContent = 'Imported checkmarks were added to your progress.';
  } catch {
    byId('backup-status').textContent = 'Paste a backup from this release checklist.';
  }
});

fetch('./release-checklist.json', { cache: 'no-cache' }).then(response => {
  if (!response.ok) throw new Error();
  return response.json();
}).then(renderChecklist).catch(() => {
  groups.setAttribute('aria-busy', 'false');
  groups.replaceChildren(element('p', 'Could not load the checklist. Refresh to try again.', 'error'));
});
