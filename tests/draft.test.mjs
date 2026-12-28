import test from 'node:test';
import assert from 'node:assert/strict';
import { buildIndex } from '../js/family/family-index.js';
import {
  copyDraft,
  createDraft,
  isDirty,
  isLeaving,
  isTouched,
  removeEverywhere,
  restoreEverywhere,
  sameDraft,
} from '../js/person/draft.js';
import { T, drive } from './helpers/google.js';

/** Jan in two files. */
async function open() {
  const { s } = await drive();
  const ids = [];
  for (const name of ['First', 'Second'])
    ids.push(await s.drive.create({ ...T(['a|Jan|Lis|1950|M', 'b|Ola|Lis|1980|F'], 'a>b'), name }));
  await s.open(ids);
  const data = await s.load();
  const app = { data, access: data.access, ix: buildIndex(data) };
  app.draft = createDraft(
    app,
    data.people.find((p) => p.first_name === 'Jan'),
  );
  return { app, ids };
}

test('every kind of choice in the card counts as a change and is copied for undoing', async () => {
  const { app } = await open();
  const start = app.draft;
  const choices = Object.keys(start).filter(
    (key) => (start[key] instanceof Set || start[key] instanceof Map) && !start[key].size,
  );
  assert.ok(choices.length >= 6);
  assert.deepEqual([isDirty(app), isTouched(start)], [false, false]);
  for (const key of choices) {
    app.draft = copyDraft(start);
    if (app.draft[key] instanceof Map) app.draft[key].set('x', 'y');
    else app.draft[key].add('x');
    assert.deepEqual([isDirty(app), isTouched(app.draft)], [true, true], key);
    assert.ok(!sameDraft(start, app.draft), `${key} is compared`);
    assert.equal(start[key].size, 0, `${key} is copied`);
  }
});

test('removing a person takes them out of every file, and restoring brings the ticks back', async () => {
  const { app, ids } = await open();
  const { draft, data } = app;
  removeEverywhere(data, draft);
  assert.deepEqual([[...draft.removeFrom], draft.saveTo.size, isLeaving(data, draft)], [ids, 0, true]);
  restoreEverywhere(draft);
  assert.deepEqual([[...draft.saveTo], isDirty(app), isLeaving(data, draft)], [ids, false, false]);
});
