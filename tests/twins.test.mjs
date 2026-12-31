import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanTree } from '../js/data/tree-format.js';
import { findTwins, peopleTwice, twinsOf } from '../js/data/twins.js';
import { conflictCounts } from '../js/person/conflicts.js';
import { checkTwins } from '../js/person/twins.js';
import { createDraft, linkedDraft } from '../js/person/draft.js';
import { commitAccount, commitDraft, filesSplitOff, typedLeft } from '../js/person/commit.js';
import { typedDraft } from '../js/person/typed-data.js';
import { buildIndex } from '../js/family/family-index.js';
import { drive, T, readOnly } from './helpers/google.js';

/** Opens files, each with the given people. */
async function open(...files) {
  const x = await drive();
  const ids = [];
  for (const people of files)
    ids.push(await x.s.drive.create(cleanTree({ ...T(people), name: `F${ids.length}` })));
  const load = async () => {
    await x.s.open(ids);
    return x.s.load();
  };
  return { ...x, ids, load, data: await load() };
}

/** What the card needs of the site. */
function appWith({ s, data }) {
  return { store: s, data, ix: buildIndex(data), access: data.access };
}
const twins = (data, id) => twinsOf(data, data.byId.get(id), data.byId.get(id).sources).map((p) => p.id);

test('people with the same data in one file are found and marked', async () => {
  const { data, ids } = await open(['a|Jan|Lis|1950-05-05', 'b|Jan|Lis|1950', 'c|Jan|Lis|1951', 'd|Jan|Lis']);
  const [first, second] = [1, 2].map((n) => `n${n}-${ids[0]}`);
  assert.deepEqual(peopleTwice(data), [first, second]);
  assert.deepEqual([...conflictCounts(data).keys()], [first, second]);
  assert.deepEqual(twins(data, first), [second]);
});

test('a year alone that fits two different days tells nothing', async () => {
  const { data } = await open(['a|Jan|Lis|1950', 'b|Jan|Lis|1950-05-05', 'c|Jan|Lis|1950-07-01']);
  assert.deepEqual(peopleTwice(data), []);
  const { twins: fitting, isClear } = findTwins(data, data.people[0], [0]);
  assert.deepEqual(
    [fitting.map((p) => p.birth_date), isClear],
    [['1950-05-05', '1950-07-01'], false],
    'someone has to choose',
  );
});

test('two entries in a file that can only be viewed are left to its owner', async () => {
  const x = await open(['a|Jan|Lis|1950', 'b|Jan|Lis|1950'], ['a|Ewa|Lis|1950']);
  readOnly(x, x.ids[0]);
  assert.deepEqual(peopleTwice(await x.load()), []);
});

test('two entries in one file go first, and then the one from another file joins on its own', async () => {
  const x = await open(['a|Jan|Lis|1950', 'b|Jan|Lis|1950'], ['a|Jan|Lis|1950']);
  const [a, b] = x.ids;
  assert.deepEqual(twins(x.data, `n1-${a}`), [`n2-${a}`]);
  assert.deepEqual(twins(x.data, `n1-${b}`), [], 'nobody knows which of the two it is');
});

test('joining waits until the differences are settled, and then the older entry goes', async () => {
  const x = await drive();
  const tree = T(['a|Jan|Lis|1950-05-05', 'b|Jan|Lis|1950-05-05', 'c|Ola|Lis|1980'], 'a>c');
  Object.assign(tree.people[0], { address: 'Sanok', birth_place: 'Lesko' });
  Object.assign(tree.people[1], { address: 'Krosno', birth_place: '' });
  const file = await x.s.drive.create(cleanTree({ ...tree, name: 'A' }));
  await x.s.open([file]);
  const app = appWith({ s: x.s, data: await x.s.load() });
  const [older, newer, child] = [1, 2, 3].map((n) => `n${n}-${file}`);
  app.draft = linkedDraft(app, createDraft(app, app.data.byId.get(older)), app.data.byId.get(newer));
  assert.deepEqual(app.draft.link.toSettle, ['address'], 'an empty place is just filled in');
  assert.throws(
    () => commitDraft(app),
    (error) => error.field === 'address',
  );
  app.draft.values.address = 'Krosno';
  app.draft.resolved.add('address');
  commitDraft(app);
  assert.equal(app.selected, newer);
  await x.s.saveEdits();
  await x.s.open([file]);
  const { people, parentChild } = await x.s.load();
  assert.deepEqual(
    people.map((p) => [p.id, p.address, p.birth_place]),
    [
      [newer, 'Krosno', 'Lesko'],
      [child, '', 'Sanok'],
    ],
  );
  assert.deepEqual(
    parentChild.map((l) => [l.parent_id, l.child_id]),
    [[newer, child]],
  );
});

test('data changed into those of someone else have to be joined or changed', async () => {
  for (const files of [[['a|Jan|Lis|1950', 'b|Jan|Lis|1951']], [['a|Jan|Lis|1950'], ['a|Jan|Lis|1951']]]) {
    const x = await open(...files);
    const app = appWith(x);
    const [p, twin] = x.data.people;
    const draft = createDraft(app, p);
    checkTwins(app, draft);
    draft.values.birth_date = '1951';
    assert.throws(() => checkTwins(app, draft), /already in the tree/);
    draft.values.first_name = 'Adam';
    checkTwins(app, draft);
    draft.values.first_name = 'Jan';
    app.draft = linkedDraft(app, draft, twin);
    assert.ok(commitDraft(app));
    await x.s.saveEdits();
    assert.deepEqual(
      (await x.load()).people.map((one) => [one.first_name, one.birth_date]),
      [['Jan', '1951']],
    );
  }
});

test('people already in the tree twice can still be corrected before they are joined', async () => {
  const x = await open(['a|Jan|Lis|1950', 'b|Jan|Lis|1950']);
  const app = appWith(x);
  const draft = createDraft(app, x.data.people[0]);
  draft.values.address = 'Sanok';
  checkTwins(app, draft);
});

test('one relative in common is enough when the names and dates do not contradict each other', async () => {
  const x = await drive();
  const make = async (people, links) => {
    const file = await x.s.drive.create(cleanTree({ ...T(people, links), name: 'A' }));
    await x.s.open([file]);
    const data = await x.s.load();
    return peopleTwice(data).map((id) => Number(id.match(/\d+/)[0]));
  };
  const parent = 'm|Maria|Lis|1920';
  assert.deepEqual(await make([parent, 'a|Jan|Lis', 'b|Jan|Lis|1950'], 'm>a m>b'), [2, 3]);
  assert.deepEqual(
    await make([parent, 'a|Jan|Lis', 'b|Jan|'], 'm>a m>b'),
    [2, 3],
    'a surname may be missing',
  );
  assert.deepEqual(await make([parent, 'a|Jan|Lis', 'b|Jan|Lis|1950'], 'm>a'), [], 'no relative in common');
  assert.deepEqual(await make([parent, 'a|Jan|Lis|1948', 'b|Jan|Lis|1950'], 'm>a m>b'), []);
  assert.deepEqual(await make([parent, 'a|Jan|Lis', 'b|Ewa|Lis'], 'm>a m>b'), []);
  assert.deepEqual(await make([parent, 'a||Lis', 'b|Ewa|Lis'], 'm>a m>b'), [], 'an unknown child is not Ewa');
  const three = [parent, 'a|Jan|Lis', 'b|Jan|Lis|1950', 'c|Jan|Lis|1960'];
  assert.deepEqual(await make(three, 'm>a m>b m>c'), [], 'nobody knows which of the two it is');
});

test('the address of someone else means the same person, also with other data', async () => {
  for (const files of [
    [['a|Jan|Lis|1950', 'b|Piotr|Kos|1951']],
    [['a|Jan|Lis|1950'], ['a|Piotr|Kos|1951']],
  ]) {
    const x = await open(...files);
    const app = appWith(x);
    const [p, other] = x.data.people;
    commitAccount(app, other, 'jan@example.com');
    app.data = await x.s.load();
    app.ix = buildIndex(app.data);
    app.access = app.data.access;
    const draft = createDraft(app, app.data.byId.get(p.id));
    checkTwins(app, draft);
    draft.values.account = 'Jan@example.com';
    assert.throws(() => checkTwins(app, draft), /already in the tree/);
    app.draft = linkedDraft(app, draft, app.data.byId.get(other.id));
    for (const field of app.draft.link.toSettle) app.draft.resolved.add(field);
    assert.ok(commitDraft(app));
    await x.s.saveEdits();
    const { people, accounts } = await x.load();
    assert.deepEqual(
      [people.length, people[0].first_name, [...accounts.keys()]],
      [1, 'Jan', ['jan@example.com']],
    );
  }
});

test('what was typed about someone already in the tree fills in their card, and only real differences wait', async () => {
  const x = await drive();
  const tree = T(['a|Jan|Lis|1950-05-05']);
  Object.assign(tree.people[0], { address: 'Sanok', birth_place: '', bio: 'Stolarz' });
  const file = await x.s.drive.create(cleanTree({ ...tree, name: 'A' }));
  await x.s.open([file]);
  const app = appWith({ s: x.s, data: await x.s.load() });
  const [jan] = app.data.people;
  const typed = (more) => ({
    person: { first_name: 'Jan', last_name: 'Lis', birth_date: '1950', account: '', ...more },
  });
  const quiet = typedDraft(app, jan, typed({ birth_place: 'Lesko', bio: 'Grał na skrzypcach' }));
  assert.deepEqual([...quiet.typed], [], 'a year against a full day is not a difference');
  assert.equal(quiet.values.birth_date, quiet.initial.birth_date);
  assert.deepEqual([quiet.values.birth_place, quiet.values.address], ['Lesko', 'Sanok']);
  assert.equal(quiet.values.bio, 'Stolarz\n\nGrał na skrzypcach');

  app.draft = typedDraft(app, jan, typed({ address: 'Krosno', birth_place: 'Lesko' }));
  assert.deepEqual(
    app.draft.typed.get('address').map(({ value, isTyped }) => [value, !!isTyped]),
    [
      ['Sanok', false],
      ['Krosno', true],
    ],
  );
  assert.deepEqual(typedLeft(app), ['address'], 'it may stay as it was');
  app.draft.values.address = 'Krosno';
  app.draft.resolved.add('address');
  assert.ok(commitDraft(app));
  const saved = (await x.s.load()).people;
  assert.deepEqual(
    saved.map((p) => [p.address, p.birth_place]),
    [['Krosno', 'Lesko']],
  );
});

test('a new name while a view-only file keeps the old one makes two people, and that is asked about', async () => {
  const x = await open(['a|Jan|Lis|1950'], ['a|Jan|Lis|1950']);
  readOnly(x, x.ids[1]);
  const app = appWith({ s: x.s, data: await x.load() });
  const [jan] = app.data.people;
  const splitAfter = (values) => {
    app.draft = createDraft(app, jan);
    Object.assign(app.draft.values, values);
    return filesSplitOff(app);
  };
  assert.equal(splitAfter({ first_name: 'Piotr' }), 'F1');
  assert.equal(splitAfter({ birth_date: '1951' }), 'F1');
  assert.equal(splitAfter({ birth_date: '1950-05-05' }), '', 'only more exact');
  assert.equal(splitAfter({ address: 'Sanok' }), '', 'tells nothing about who it is');
  assert.equal(splitAfter({}), '');
});
