import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanTree } from '../js/data/tree-format.js';
import { buildIndex } from '../js/family/family-index.js';
import { commitDraft } from '../js/person/commit.js';
import { conflictsOf, inOrder } from '../js/person/conflicts.js';
import { relationEditor } from '../js/person/edit-relations.js';
import { groupSteps, linkSummary } from '../js/person/link-summary.js';
import { changesSummary, linkedParts } from '../js/person/summary.js';
import { sameDraft } from '../js/person/draft.js';
import { cancelLink, linkWith } from '../js/person/link.js';
import { drive, T, readOnly } from './helpers/google.js';

/** The app without the screen: files, each a list of people or a tree, with the card of the first person linked with the second one. */
async function linking(files, { locked } = {}) {
  const x = await drive();
  const ids = [];
  for (const file of files) {
    const tree = Array.isArray(file) ? T(file) : file;
    ids.push(await x.s.drive.create(cleanTree({ ...tree, name: `F${ids.length}` })));
  }
  if (locked !== undefined) readOnly(x, ids[locked]);
  await x.s.open(ids);
  const app = { store: x.s, draft: null, panel: {}, leaving: (fn) => fn() };
  app.current = (id) => app.data.canon(id);
  app.reload = async ({ onRead } = {}) => {
    app.data = await x.s.load({ linked: app.draft?.link?.ids });
    app.access = app.data.access;
    app.ix = buildIndex(app.data);
    onRead?.();
  };
  await app.reload();
  const [first, second] = app.data.people;
  app.selected = first.id;
  await linkWith(app, second.id);
  const settle = (values) => {
    Object.assign(app.draft.values, values);
    Object.keys(values).forEach((field) => app.draft.resolved.add(field));
  };
  const save = async () => {
    commitDraft(app);
    await x.s.saveEdits();
    await x.s.open(ids);
    return x.s.load();
  };
  return { app, settle, save, first, second };
}

const JAN = 'a|Jan|Lis|1950|M';
const PAWEL = 'b|Paweł|Kos|1951-02-03|M';

test('someone linked without choosing whether they are alive keeps both answers', async () => {
  const tree = T([JAN, 'b|Jan Adam|Lis|1950|M']);
  tree.people[1].death_date = '2001';
  const { app, settle, save } = await linking([tree]);
  assert.ok(conflictsOf(app.data, app.draft.id).has('death'));
  settle({ first_name: 'Jan Adam' });
  const { people, differences } = await save();
  assert.equal(people.length, 1);
  assert.deepEqual(
    differences.map(({ field, mine, theirs }) => [field, mine, theirs]),
    [['death', '2001', '']],
  );
});

test('a linked person shows as one, and asks for the data that differ', async () => {
  const { app } = await linking([[JAN, PAWEL]]);
  assert.equal(app.data.people.length, 1);
  const conflicts = conflictsOf(app.data, app.draft.id);
  assert.deepEqual(
    conflicts.get('first_name').map(({ value }) => value),
    ['Jan', 'Paweł'],
  );
  assert.deepEqual([...conflicts.keys()], ['first_name', 'last_name', 'birth_date']);
  assert.throws(
    () => commitDraft(app),
    (error) => error.field === 'first_name' && /both will have/.test(error.message),
  );
});

test('after choosing the common data they stay one person, in one file as one entry', async () => {
  for (const files of [[[JAN, PAWEL]], [[JAN], [PAWEL]]]) {
    const { settle, save, app } = await linking(files);
    settle({ first_name: 'Jan', last_name: 'Kos' });
    assert.throws(
      () => commitDraft(app),
      (error) => error.field === 'birth_date',
    );
    settle({ birth_date: '1951-02-03' });
    const { people, differences } = await save();
    assert.deepEqual(
      people.map((p) => [p.first_name, p.last_name, p.birth_date, p.sources.length]),
      [['Jan', 'Kos', '1951-02-03', files.length]],
    );
    assert.equal(differences.length, 0);
  }
});

test('the first value to choose is of the person it started from', async () => {
  const { app } = await linking([[JAN], [PAWEL]]);
  const { ids, rows } = app.draft.link;
  const order = (first) =>
    inOrder(conflictsOf(app.data, app.draft.id), first)
      .get('first_name')
      .map(({ value }) => value);
  assert.equal(ids[0], rows[0]);
  assert.deepEqual(order(rows), ['Jan', 'Paweł']);
  assert.deepEqual(order([ids[1]]), ['Paweł', 'Jan']);
});

test('someone already linked in other files brings the values from all of them', async () => {
  const at = (row, address) => {
    const tree = T([row]);
    tree.people[0].address = address;
    return tree;
  };
  const files = [at(JAN, 'Sanok'), at(PAWEL, 'Krosno'), at(PAWEL, 'Lesko'), at(JAN, 'Zagórz')];
  const { app, first, second } = await linking(files);
  assert.deepEqual([first.sources.length, second.sources.length], [2, 2]);
  const shown = (field) =>
    inOrder(conflictsOf(app.data, app.draft.id), app.draft.link.rows)
      .get(field)
      .map(({ value, files: from }) => [value, from]);
  assert.deepEqual(shown('first_name'), [
    ['Jan', [0, 3]],
    ['Paweł', [1, 2]],
  ]);
  assert.deepEqual(shown('address'), [
    ['Sanok', [0]],
    ['Zagórz', [3]],
    ['Krosno', [1]],
    ['Lesko', [2]],
  ]);
  await cancelLink(app);
  app.selected = second.id;
  await linkWith(app, first.id);
  assert.deepEqual(
    shown('address').map(([value]) => value),
    ['Krosno', 'Lesko', 'Sanok', 'Zagórz'],
  );
});

test('the kind of a relation from the person it started from is first too', async () => {
  const married = (row, kind) => ({
    ...T([row, 'o|Ola|Lis|1980-01-01|F']),
    partnerships: [{ a_id: row[0], b_id: 'o', kind }],
  });
  const { app, first } = await linking([
    married(JAN, 'marriage'),
    married('b|Jan Adam|Lis|1950|M', 'divorced'),
  ]);
  const kindsFrom = async (id, other) => {
    app.selected = id;
    await linkWith(app, other);
    const shown = String(relationEditor(app, app.draft, 'partner'));
    return [...shown.matchAll(/data-take-kind="\S+ \S+ (\w+)"/g)].map(([, kind]) => kind);
  };
  await cancelLink(app);
  const other = app.data.people.find((p) => p.first_name === 'Jan Adam').id;
  assert.equal(first.first_name, 'Jan');
  assert.deepEqual(await kindsFrom(first.id, other), ['marriage', 'divorced']);
  await cancelLink(app);
  assert.deepEqual(await kindsFrom(other, first.id), ['divorced', 'marriage']);
});

test('the summary has one position for linked people, with the changes in each file', async () => {
  const summaryOf = async (files) => {
    const { settle, app } = await linking(files);
    settle({ first_name: 'Jan', last_name: 'Kos', birth_date: '1951-02-03' });
    commitDraft(app);
    const { store } = app;
    const groups = groupSteps(store.steps);
    assert.equal(groups.length, 1);
    assert.match(String(changesSummary(store)), /Linked: Jan Lis.* (Paweł|Jan) Kos/s);
    return linkedParts(linkSummary(store, groups[0]), store.steps).map(({ title, lines }) => [
      title,
      lines.map(({ text, from, to }) => text ?? `${from} > ${to}`),
    ]);
  };
  assert.deepEqual(await summaryOf([[JAN], [PAWEL]]), [
    ['F0', ['Lis > Kos', '1950 > 1951-02-03']],
    ['F1', ['Paweł > Jan']],
  ]);
  assert.deepEqual(await summaryOf([[JAN, PAWEL]]), [
    ['F0', ['Paweł > Jan', 'Extra entry removed: Jan Lis (b. 1950), id 1']],
  ]);
  const settled = 'b|Jan|Kos|1951-02-03|M';
  assert.deepEqual(
    await summaryOf([[JAN], [settled]]),
    [['F0', ['Lis > Kos', '1950 > 1951-02-03']]],
    'without the file where nothing changes',
  );
});

test('relations of linked people are listed under the file they go to', () => {
  const step = (files, ...lines) => ({ info: { files, lines } });
  const parts = [{ title: 'A', lines: [{ text: 'data' }] }];
  const steps = [step('A', { text: 'x', isData: true }, { text: 'husband' }), step('A, B', { text: 'son' })];
  const listed = (...args) =>
    linkedParts(...args).map(({ title, lines }) => [title, lines.map(({ text }) => text)]);
  assert.deepEqual(listed({ parts }, steps), [
    ['A', ['husband', 'data']],
    ['A, B', ['son']],
  ]);
  assert.deepEqual(listed({ parts: [], fileName: 'Only' }, [step('', { text: 'son' })]), [['Only', ['son']]]);
});

test('what does not tell who someone is may stay different', async () => {
  const [a, b] = [JAN, 'b|Jan Adam|Lis|1950|M'].map((p) => T([p]));
  a.people[0].address = 'Sanok';
  b.people[0].address = 'Krosno';
  const { settle, save } = await linking([a, b]);
  settle({ first_name: 'Jan Adam' });
  const { people, differences } = await save();
  assert.deepEqual([people.length, differences.map((d) => d.field)], [1, ['address']]);
});

test('a date that only one row of the file has fills the other', async () => {
  const { settle, save } = await linking([['a|Jan|Lis||M', 'b|Jan Adam|Lis|1950|M']]);
  settle({ first_name: 'Jan' });
  const { people } = await save();
  assert.deepEqual(
    people.map((p) => [p.first_name, p.birth_date]),
    [['Jan', '1950']],
  );
});

test('a view-only file decides about the common data', async () => {
  const { settle, save, app } = await linking([[JAN], [PAWEL]], { locked: 1 });
  settle({ first_name: 'Jan', last_name: 'Kos', birth_date: '1951-02-03' });
  assert.throws(() => commitDraft(app), /only view the file “F1”/);
  settle({ first_name: 'Paweł' });
  assert.equal((await save()).people.length, 1);
});

test('too little is known without any date', async () => {
  const { settle, app } = await linking([['a|Jan|Lis'], ['b|Jan Adam|Lis']]);
  settle({ first_name: 'Jan' });
  assert.throws(() => commitDraft(app), /too little is known to link/);
});

test('a parent and a child cannot be linked', async () => {
  const { settle, app } = await linking([T([JAN, 'b|Jan|Lis|1980|M'], 'a>b')]);
  settle({ birth_date: '1950' });
  assert.throws(() => commitDraft(app), /cannot be one person/);
});

test('linking can be taken back, and is a change of its own', async () => {
  const { app } = await linking([[JAN, PAWEL]]);
  const { draft } = app;
  assert.ok(!sameDraft(draft, { ...draft, link: undefined }));
  await cancelLink(app);
  assert.deepEqual([app.data.people.length, app.draft, app.store.steps.length], [2, null, 0]);
});
