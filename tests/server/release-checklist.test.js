'use strict';
// The release checklist's data: IDs are never reused or lost, and every item is either in Jared's
// short list or says how it was checked. An item with no `who` is new and shows in the short list by itself.
const test = require('node:test');
const assert = require('node:assert');
const data = require('../../docs/release-checklist.json');

const items = data.groups.flatMap(g => g.items.map(i => ({ ...i, optional: !!g.optional })));
const short = data.short.flatMap(g => g.items);

test('every ID is unique across both lists and safe to store', () => {
  const ids = [...items, ...short].map(i => i.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const id of ids) assert.match(id, /^[a-z][a-z0-9-]*$/);
  for (const i of short) assert.match(i.id, /^your-/);
});

test('the short list covers exactly the items marked as Jared\'s, each once', () => {
  const covers = short.flatMap(i => i.covers);
  assert.equal(new Set(covers).size, covers.length);
  assert.deepEqual([...covers].sort(), items.filter(i => i.who === 'you').map(i => i.id).sort());
});

test('an item off the short list says how it was checked', () => {
  for (const i of items.filter(x => x.who === 'claude')) {
    assert.ok(['checked', 'partial', 'replaced'].includes(i.verified?.status), i.id);
    assert.match(i.verified.on, /^\d{4}-\d\d-\d\d$/);
    assert.ok(i.verified.how, i.id);
    if (i.verified.by) assert.ok([...items, ...short].some(x => x.id === i.verified.by), i.id);
  }
  for (const i of items) if (i.who) assert.ok(['you', 'claude'].includes(i.who), i.id);
});

test('games not in rotation yet stay in one later group, at the end of the short list', () => {
  const later = data.short.filter(g => g.later);
  assert.equal(later.length, 1);
  assert.equal(data.short.at(-1), later[0]);
});
