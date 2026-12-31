import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanTree } from '../js/data/tree-format.js';
import { buildIndex } from '../js/family/family-index.js';
import { alikeWarning, alikeNote, newlyAlike, othersLike, peopleAlike } from '../js/person/alike-note.js';
import { commitDraft, draftChange, filesSplitOff } from '../js/person/commit.js';
import { conflictCounts, conflictsOf, deathQuestions } from '../js/person/conflicts.js';
import { createDraft } from '../js/person/draft.js';
import { filesSection } from '../js/person/files-section.js';
import { drive, T, readOnly } from './helpers/google.js';

/** Opens files, each a tree or the list of its people. */
async function open(...files) {
  const x = await drive();
  const ids = [];
  for (const file of files) {
    const tree = Array.isArray(file) ? T(file) : file;
    ids.push(await x.s.drive.create(cleanTree({ ...tree, name: `F${ids.length}` })));
  }
  const load = async () => {
    await x.s.open(ids);
    return x.s.load();
  };
  return { ...x, ids, load, data: await load() };
}

/** What the card needs of the site, with the card of the first person called `name` open. */
function appWith({ s, data }, name) {
  const app = { store: s, data, ix: buildIndex(data), access: data.access };
  app.draft = createDraft(
    app,
    data.people.find((p) => p.first_name === name),
  );
  return app;
}
const withData = (tree, ...changes) => {
  changes.forEach((change, i) => Object.assign(tree.people[i], change));
  return tree;
};

test('two entries in one file are one person, and what differs in them is a conflict', async () => {
  const tree = withData(
    T(['a|Jan|Lis|1950', 'b|Jan|Lis|1950', 'c|Ola|Lis|1980', 'd|Ewa|Lis|1920'], 'a>c d>b'),
    { address: 'Sanok', cemetery: 'Lesko', deceased: true },
    { address: 'Krosno', deceased: true },
  );
  const { data, ids } = await open(tree);
  const jan = data.people.find((p) => p.first_name === 'Jan');
  const ix = buildIndex(data);
  assert.equal(data.people.length, 3);
  assert.deepEqual([ix.children(jan.id).length, ix.parents(jan.id).length], [1, 1], 'relatives of both');
  const conflicts = conflictsOf(data, jan.id);
  assert.deepEqual([...conflicts.keys()], ['address'], 'an empty place says nothing');
  assert.deepEqual(
    conflicts.get('address').map(({ value, spots }) => [value, spots]),
    [
      ['Sanok', ['F0, id 1']],
      ['Krosno', ['F0, id 2']],
    ],
  );
  assert.deepEqual([...conflictCounts(data)], [[jan.id, 1]]);
  assert.match(String(filesSection({ data }, { base: jan })), /entered more than once in: F0/);
  assert.equal(jan.id, `n1-${ids[0]}`);
});

test('the older entry goes only with the save after which nothing differs', async () => {
  const tree = withData(
    T(['a|Jan|Lis|1950', 'b|Jan|Lis|1950', 'c|Ola|Lis|1980'], 'a>c'),
    { address: 'Sanok', cemetery: 'Lesko', deceased: true },
    { address: 'Krosno', deceased: true },
  );
  const x = await open(tree);
  const [older, newer, child] = [1, 2, 3].map((n) => `n${n}-${x.ids[0]}`);
  const rows = async () => (await x.s.readFile(x.ids[0])).tree.people.map((p) => [p.id, p.address, p.bio]);
  let app = appWith(x, 'Jan');
  app.draft.values.bio = 'A note';
  commitDraft(app);
  await x.s.saveEdits();
  assert.deepEqual(await rows(), [
    [older, 'Sanok', 'A note'],
    [newer, 'Krosno', 'A note'],
    [child, '', ''],
  ]);

  app = appWith({ ...x, data: await x.load() }, 'Jan');
  app.draft.values.address = 'Krosno';
  app.draft.resolved.add('address');
  commitDraft(app);
  assert.equal(app.selected, newer);
  await x.s.saveEdits();
  assert.deepEqual(await rows(), [
    [newer, 'Krosno', 'A note'],
    [child, '', ''],
  ]);
  const { parentChild, people } = await x.load();
  assert.deepEqual(
    parentChild.map((l) => [l.parent_id, l.child_id]),
    [[newer, child]],
  );
  assert.equal(people[0].cemetery, 'Lesko', 'what only the older one knew');
});

test('someone alive in one entry and deceased in the other is a conflict, also in one file', async () => {
  for (const death of [{ deceased: true }, { death_date: '2001' }]) {
    const x = await open(withData(T(['a|Jan|Lis|1950', 'b|Jan|Lis|1950']), {}, death));
    const conflicts = conflictsOf(x.data, x.data.people[0].id);
    const { isLifeUnclear, isDateUnclear } = deathQuestions(conflicts);
    assert.deepEqual([[...conflicts.keys()], isLifeUnclear, isDateUnclear], [['death'], true, false]);

    let app = appWith(x, 'Jan');
    app.draft.values.bio = 'A note';
    commitDraft(app);
    await x.s.saveEdits();
    const data = await x.load();
    assert.equal(data.differences.length, 1, 'both entries stay until someone chooses');

    app = appWith({ ...x, data }, 'Jan');
    Object.assign(app.draft.values, { deceased: false, death_date: '' });
    app.draft.resolved.add('death');
    commitDraft(app);
    await x.s.saveEdits();
    const { people } = (await x.s.readFile(x.ids[0])).tree;
    assert.deepEqual(
      people.map((p) => [p.deceased, p.death_date]),
      [[false, '']],
    );
  }
});

test('two entries that differ in a relationship stay until it is settled', async () => {
  const tree = T(['a|Jan|Lis|1950', 'b|Jan|Lis|1950', 'c|Ola|Lis|1980'], 'a>c b>c');
  tree.parentChild[1].kind = 'step';
  const x = await open(tree);
  const change = async (more) => {
    const app = appWith({ ...x, data: await x.load() }, 'Jan');
    more(app.draft, app);
    commitDraft(app);
    await x.s.saveEdits();
    return (await x.s.readFile(x.ids[0])).tree;
  };
  assert.equal(x.data.kindDiffs.length, 1);
  assert.equal((await change((draft) => (draft.values.bio = 'A note'))).people.length, 3);
  const after = await change((draft, app) =>
    draft.changedKinds.set(`child ${app.ix.children(draft.id)[0]}`, 'step'),
  );
  assert.deepEqual([after.people.length, after.parentChild.map((l) => l.kind)], [2, ['step']]);
});

test('entries that would give two biological mothers stay in the file', async () => {
  const people = ['a|Jan|Lis|1950', 'b|Jan|Lis|1950', 'c|Ewa|Lis|1920|F', 'd|Ola|Kos|1921|F'];
  const x = await open(T(people, 'c>a d>b'));
  const app = appWith(x, 'Jan');
  app.draft.values.bio = 'A note';
  commitDraft(app);
  await x.s.saveEdits();
  assert.equal((await x.s.readFile(x.ids[0])).tree.people.length, 4);
  assert.ok(conflictCounts(await x.load()).size > 0);
});

test('data changed into those of someone else make one person, in one file and in two', async () => {
  for (const files of [[['a|Jan|Lis|1950', 'b|Jan|Lis|1951']], [['a|Jan|Lis|1950'], ['a|Jan|Lis|1951']]]) {
    const x = await open(...files);
    const app = appWith(x, 'Jan');
    app.draft.values.birth_date = '1951';
    assert.equal(draftChange(app).info.linked.length, 2);
    commitDraft(app);
    await x.s.saveEdits();
    assert.deepEqual(
      (await x.load()).people.map((p) => p.birth_date),
      ['1951'],
    );
  }
});

test('someone cannot become the same as their own parent', async () => {
  const app = appWith(await open(T(['a|Jan|Lis|1950', 'b|Jan|Lis|1980'], 'a>b')), 'Jan');
  app.draft.values.birth_date = '1980';
  assert.throws(() => commitDraft(app), /cannot have this relation/);
});

test('similar people are only named on the card, unless they are close relatives', async () => {
  const x = await open(
    T(['a|Jan|Lis|1950', 'b|Jan Adam|Lis|1950', 'c|Jan|Lis|1950-03-04', 'd|Jan|Lis|1951', 'e|Jan|Lis']),
  );
  const app = appWith(x, 'Jan');
  const { same, alike } = othersLike(app, app.draft.base);
  assert.deepEqual([same.length, alike.map((p) => p.id.slice(0, 2))], [0, ['n2', 'n3']]);
  assert.match(String(alikeNote(app, { alike })), /Similar people.*data-link="n2-/s);
  assert.doesNotMatch(String(alikeWarning({ alike }, true)), /data-link|Jan/, 'only that there are some');
  const marked = (data) => [...peopleAlike(data, buildIndex(data))].map((id) => id.slice(0, 2)).sort();
  for (const p of x.data.people) {
    const isMarked = marked(x.data).includes(p.id.slice(0, 2));
    assert.equal(isMarked, othersLike(app, p).alike.length > 0, 'a mark in the tree for each warning');
  }
  assert.deepEqual(marked(x.data), ['n1', 'n2', 'n3']);

  const family = appWith(await open(T(['a|Jan|Lis|1950', 'b|Jan Adam|Lis|1950'], 'a>b')), 'Jan');
  assert.deepEqual(othersLike(family, family.draft.base).alike, []);
  assert.deepEqual(marked(family.data), []);
});

test('leaving the card asks only about those who were not similar before', async () => {
  const x = await open(T(['a|Jan|Lis|1950', 'b|Jan Adam|Lis|1950', 'c|Jan Piotr|Lis|1960']));
  const app = appWith(x, 'Jan');
  const names = () => newlyAlike(app, app.draft).map((p) => p.first_name);
  app.draft.values.address = 'Sanok';
  assert.deepEqual(names(), []);
  app.draft.values.birth_date = '1960';
  assert.deepEqual(names(), ['Jan Piotr']);
});

test('two entries in a file that can only be viewed are one person too', async () => {
  const x = await open(['a|Jan|Lis|1950', 'b|Jan|Lis|1950']);
  readOnly(x, x.ids[0]);
  assert.equal((await x.load()).people.length, 1);
});

test('a new name while a view-only file keeps the old one makes two people, and that is asked about', async () => {
  const x = await open(['a|Jan|Lis|1950'], ['a|Jan|Lis|1950']);
  readOnly(x, x.ids[1]);
  const app = appWith({ s: x.s, data: await x.load() }, 'Jan');
  const splitAfter = (values) => {
    app.draft = createDraft(app, app.data.people[0]);
    Object.assign(app.draft.values, values);
    return filesSplitOff(app);
  };
  assert.equal(splitAfter({ first_name: 'Piotr' }), 'F1');
  assert.equal(splitAfter({ birth_date: '1951' }), 'F1');
  assert.equal(splitAfter({ birth_date: '1950-05-05' }), 'F1', 'also a more exact one');
  assert.equal(splitAfter({ address: 'Sanok' }), '', 'tells nothing about who it is');
  assert.equal(splitAfter({}), '');
});
