import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanTree } from '../js/data/tree-format.js';
import { buildIndex } from '../js/family/family-index.js';
import { commitDraft, draftChange } from '../js/person/commit.js';
import { canSplit, splitChoices, startSplit, stillOne } from '../js/person/link.js';
import { drive, T } from './helpers/google.js';

/** Jan Lis in two files, with his card open while separating the entry in the second one. */
async function separating(files = [['a|Jan|Lis|1950|M'], ['b|Jan|Lis|1950|M', 'c|Ewa|Kos|1952|F']]) {
  const x = await drive();
  const ids = [];
  for (const people of files)
    ids.push(await x.s.drive.create(cleanTree({ ...T(people), name: `F${ids.length}` })));
  await x.s.open(ids);
  const app = { store: x.s, draft: null, panel: {}, leaving: (fn) => fn() };
  app.reload = async ({ onRead } = {}) => {
    app.data = await x.s.load();
    app.access = app.data.access;
    app.ix = buildIndex(app.data);
    onRead?.();
  };
  await app.reload();
  const jan = app.data.people.find((p) => p.first_name === 'Jan');
  app.selected = jan.id;
  const save = async () => {
    commitDraft(app);
    await x.s.saveEdits();
    await x.s.open(ids);
    return x.s.load();
  };
  return { app, jan, ids, save };
}

test('an entry of one file gets other data and becomes someone else', async () => {
  const { app, jan, ids, save } = await separating();
  assert.ok(canSplit(app.data, jan));
  const choices = splitChoices(app.data, jan);
  assert.deepEqual(
    choices.map(({ file }) => file),
    ids,
  );
  assert.deepEqual(
    choices.map(({ number }) => number),
    [undefined, undefined],
  );
  await startSplit(app, choices[1]);
  app.draft.values.birth_date = '1960';
  assert.equal(stillOne(app, draftChange(app).card), null);
  const { people } = await save();
  const lis = people.filter((p) => p.last_name === 'Lis').map((p) => [p.birth_date, p.sources.length]);
  assert.deepEqual(lis.sort(), [
    ['1950', 1],
    ['1960', 1],
  ]);
});

test('data that still match keep them one person', async () => {
  const { app, jan } = await separating();
  await startSplit(app, splitChoices(app.data, jan)[1]);
  app.draft.values.birth_place = 'Lesko';
  const together = stillOne(app, draftChange(app).card);
  assert.ok(together);
  assert.equal(together.person.sources.length, 2);
});

test('of two entries in one file only the chosen one changes', async () => {
  const { app, jan, save } = await separating([['a|Jan|Lis|1950|M', 'b|Jan|Lis|1950|M']]);
  const choices = splitChoices(app.data, jan);
  assert.equal(choices.length, 2);
  assert.equal(new Set(choices.map(({ file }) => file)).size, 1);
  assert.deepEqual(
    choices.map(({ number }) => number),
    [1, 2],
  );
  await startSplit(app, choices[1]);
  assert.equal(app.draft.split.row, choices[1].row);
  app.draft.values.birth_date = '1961';
  assert.equal(stillOne(app, draftChange(app).card), null);
  const { people } = await save();
  assert.deepEqual(people.map((p) => p.birth_date).sort(), ['1950', '1961']);
});
