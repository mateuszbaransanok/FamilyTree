import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanTree, emptyTree } from '../js/data/tree-format.js';
import { linkPeople } from '../js/data/work-link.js';
import { conflictCounts } from '../js/person/conflicts.js';
import { pairUp } from '../js/person/pair-up.js';
import { drive, T, readOnly, cell } from './helpers/google.js';
import { save } from './helpers/save.js';

/** Just joining the entries, without the rest of the card. */
const link = (s, a, b, data, files) => s.change((w) => linkPeople(w, a, b, data, files));

test('linking aligns the data in the ticked files and leaves no reference behind', async () => {
  const mk = async () => {
    const x = await drive();
    const make = (name, ...p) => x.s.drive.create(cleanTree({ ...T(p), name }));
    const a = await make('A', 'a|Ja|Lis|1980-01-01', 'b|Ewa|Lis|1982-01-01');
    const b = await make('B', 'a|Ewunia|Kos|1982-03-04', 'b|Jan|Kos|1950-01-01');
    await x.s.open([a, b]);
    return { ...x, a, b, all: [a, b] };
  };
  let x = await mk();
  let { s, a, b } = x;
  const same = { first_name: 'Ewa', birth_name: 'Kos', birth_date: '1982-03-04', birth_place: '' };
  assert.equal(await link(s, `n2-${a}`, `n1-${b}`, same, [a, b]), `n2-${a}`);
  await s.open(x.all);
  const d = await s.load();
  assert.deepEqual(
    [d.people.length, d.byId.get(`n2-${a}`).sources, d.byId.get(`n2-${a}`).last_name],
    [3, [0, 1], 'Lis'],
  );
  assert.deepEqual(
    [
      cell(x, a, 2, 'birth_name'),
      cell(x, a, 2, 'birth_date'),
      cell(x, b, 1, 'first_name'),
      cell(x, b, 1, 'birth_name'),
    ],
    ['Kos', '1982-03-04', 'Ewa', ''],
  );
  assert.ok(
    ![...x.files.values()].some((f) => JSON.stringify(f.sheets.map((t) => t.cells)).includes('ARKUSZ')),
  );
  x = await mk();
  ({ s, a, b } = x);
  readOnly(x, b);
  await link(s, `n2-${a}`, `n1-${b}`, { ...same, first_name: 'Ewunia' }, [a]);
  await s.open(x.all);
  assert.deepEqual(
    [(await s.load()).people.length, cell(x, a, 2, 'first_name')],
    [3, 'Ewunia'],
    `with someone else's file only my data changes`,
  );
});

for (const [field, name, theirs, chosen] of [
  ['sex', 'sex', { sex: 'M' }, 'F'],
  ['death', 'death_date', { death_date: '1990', deceased: true }, '1995'],
])
  test(`linking entries with another ${name} settles it, or else they would come apart again`, async () => {
    const x = await drive();
    const { s } = x;
    const make = (more) => {
      const tree = T(['a|Maria|Lis|1950-01-01|F']);
      Object.assign(tree.people[0], { death_date: '1995', deceased: true }, more);
      return s.drive.create(cleanTree({ ...tree, name: 'A' }));
    };
    const [a, b] = [await make(theirs), await make({})];
    await s.open([a, b]);
    const before = await s.load();
    assert.equal(before.people.length, 2);
    const [p, q] = before.people;
    assert.ok(pairUp(before, {}, p, q).resolved.includes(field), 'it has to be chosen at once');
    const data = {
      first_name: 'Maria',
      last_name: 'Lis',
      birth_date: '1950-01-01',
      death_date: '1995',
      sex: 'F',
    };
    await link(s, p.id, q.id, data, [a, b]);
    await s.open([a, b]);
    const { people } = await s.load();
    assert.deepEqual(
      people.map((person) => [person.sources, person[name]]),
      [[[0, 1], chosen]],
    );
  });

test('linking merges two entries of one person in the same file', async () => {
  const x = await drive();
  const { s } = x;
  const P = (nr, line, more = {}) => ({ ...T([`n${nr}|${line}`]).people[0], id: `n${nr}`, ...more });
  const par = (a, b) => ({ parent_id: `n${a}`, child_id: `n${b}`, kind: 'biological' });
  const make = (links, mates = [], accounts = []) =>
    s.drive.create(
      cleanTree({
        ...emptyTree('A'),
        people: [
          P(1, 'Ewa|Lis|1982-01-01', { bio: 'Pierwsza', address: 'Sanok' }),
          P(2, 'Ewunia|Kos|', { bio: 'Druga', address: 'Krosno', cemetery: 'X' }),
          P(3, 'Jan|Kos|1950-01-01'),
          P(4, 'Ola|Lis|2010-01-01'),
          P(5, 'Adam|Lis|1980-01-01'),
          P(6, 'Iza|Kos|1952-01-01'),
          P(7, 'Piotr|Kos|1951-01-01'),
        ],
        parentChild: links.map(([a, b]) => par(a, b)),
        partnerships: mates.map(([a, b]) => ({ a_id: `n${a}`, b_id: `n${b}`, kind: 'marriage' })),
        accounts,
      }),
    );
  const same = { first_name: 'Ewa', birth_name: 'Kos', birth_date: '1982-01-01', birth_place: '' };
  let a = await make(
    [
      [1, 4],
      [2, 4],
      [3, 2],
    ],
    [
      [1, 5],
      [2, 5],
    ],
    [{ email: 'e@x.pl', person: 'n2' }],
  );
  await s.open(a);
  const id = (n) => `n${n}-${a}`;
  await assert.rejects(link(s, id(3), id(2), same, [a]), /an ancestor and a descendant/);
  assert.equal(
    await save(s, id(1), {
      patch: { address: 'Krosno' },
      files: [a],
      base: (await s.load()).byId.get(id(1)),
      link: { id: id(2), data: same },
    }),
    id(2),
    'the older entry goes',
  );
  await s.open(a);
  const d = await s.load();
  const p = d.byId.get(id(2));
  assert.deepEqual(
    [d.people.length, p.first_name, p.last_name, p.birth_name, p.birth_date, p.bio, p.address, p.cemetery],
    [6, 'Ewa', 'Lis', 'Kos', '1982-01-01', 'Pierwsza\n\nDruga', 'Krosno', 'X'],
  );
  assert.deepEqual(
    [
      d.parentChild.map((l) => `${l.parent_id}>${l.child_id}`).sort(),
      d.partnerships.length,
      d.accounts.get('e@x.pl'),
    ],
    [[`${id(2)}>${id(4)}`, `${id(3)}>${id(2)}`], 1, id(2)],
  );
  // People without a year of birth can be merged too, because within one file they need not be recognised.
  a = await make([
    [3, 1],
    [6, 1],
    [7, 2],
  ]);
  await s.open(a);
  await assert.rejects(link(s, id(1), id(2), same, [a]), /join them first/);
  a = await make([]);
  await s.open(a);
  await link(s, id(2), id(1), { first_name: 'Ewunia', birth_name: 'Kos', birth_date: '', birth_place: '' }, [
    a,
  ]);
  assert.deepEqual(
    [(await s.load()).people.length, (await s.load()).byId.get(id(2)).birth_date],
    [6, '1982-01-01'],
  );
  readOnly(x, a);
  await s.open(a);
  await assert.rejects(link(s, id(3), id(7), same, [a]));
});

test('linking while editing: differences show below the fields, and saving joins the entries and corrects the rest', async () => {
  const x = await drive();
  const { s } = x;
  const make = (name, p, more) => {
    const t = T([p]);
    Object.assign(t.people[0], more);
    return s.drive.create(cleanTree({ ...t, name }));
  };
  const a = await make('A', 'a|Ewa|Lis|1982', { address: 'Sanok' });
  const b = await make('B', 'a|Ewunia|Kos|1982-03-04', { address: 'Krosno', cemetery: 'X' });
  const ids = [`n1-${a}`, `n1-${b}`];
  await s.open([a, b]);
  const d = await s.load();
  const [p, q] = ids.map((id) => d.byId.get(id));
  const u = pairUp(d, {}, p, q);
  assert.deepEqual(
    [u.card.birth_date, u.card.cemetery, u.card.sources, u.sharedFiles],
    ['1982-03-04', 'X', [0, 1], []],
  );
  assert.deepEqual(
    [[...u.conflicts.keys()], u.resolved],
    [
      ['first_name', 'last_name', 'birth_date', 'address', 'cemetery'],
      ['first_name', 'last_name', 'birth_date'],
    ],
  );
  assert.deepEqual(
    u.conflicts.get('first_name').map((g) => [g.value, g.spots]),
    [
      ['Ewa', ['A, id 1']],
      ['Ewunia', ['B, id 1']],
    ],
  );
  const same = {
    first_name: 'Ewa',
    last_name: 'Kos',
    birth_name: '',
    birth_date: '1982-03-04',
    birth_place: 'Sanok',
  };
  await save(s, ids[0], {
    patch: { ...same, address: 'Krosno', cemetery: 'X' }, // an empty field in one file is a conflict too
    files: [a, b],
    base: p,
    link: { id: ids[1], data: same },
  });
  await s.open([a, b]);
  const now = await s.load();
  assert.deepEqual(
    [now.people.length, conflictCounts(now).size, now.people[0].last_name, now.people[0].address],
    [1, 0, 'Kos', 'Krosno'],
  );
});

test(`linking with an entry from someone else's file accepts its identifying data`, async () => {
  const x = await drive();
  const { s } = x;
  const make = (name, p) => s.drive.create(cleanTree({ ...T([p]), name }));
  const a = await make('A', 'a|Ewa|Lis|1982-01-01');
  const b = await make('B', 'a|Ewunia|Kos|1983-01-01');
  readOnly(x, b);
  await s.open([a, b]);
  const d = await s.load();
  const { card } = pairUp(d, {}, d.byId.get(`n1-${a}`), d.byId.get(`n1-${b}`));
  assert.deepEqual(
    [card.first_name, card.birth_name, card.birth_date, card.last_name],
    ['Ewunia', 'Kos', '1983-01-01', 'Lis'],
  );
});

test('copying people to a file: together with relationships, and they stay in the old one', async () => {
  const x = await drive();
  const { s } = x;
  const make = (name, t) => s.drive.create(cleanTree({ ...t, name }));
  const a = await make(
    'A',
    T(['a|Jan|Lis|1950-01-01', 'b|Ewa|Lis|1980-01-01', 'c|Ola|Lis|2005-01-01', 'd|Bez|Roku'], 'a>b b>c'),
  );
  const b = await make('B', T(['a|Jan|Lis|1950-01-01']));
  await s.open([a, b]);
  const was = JSON.stringify((await s.readFile(a)).tree);
  await s.load();
  await s.transfer({ ids: [`n2-${a}`, `n3-${a}`], to: [b], order: [a] });
  await s.open([a, b]);
  const d = await s.load();
  assert.deepEqual(
    [
      d.people.map((p) => p.sources.length),
      conflictCounts(d).size,
      JSON.stringify((await s.readFile(a)).tree) === was,
    ],
    [[2, 2, 2, 1], 0, true],
  );
  await s.open([b]);
  assert.deepEqual((await s.load()).parentChild.length, 2, 'file B alone already knows the whole family');
});

test('linking: a copy in my file and the same person in another join into one', async () => {
  const x = await drive();
  const { s } = x;
  const make = (name, ...p) => s.drive.create(cleanTree({ ...T(p), name }));
  const a = await make('A', 'a|Ewa|Kos|1982-01-01', 'b|Ewa|Kos|1982-01-01');
  const b = await make('B', 'a|Ewa|Kos|1982-01-01');
  await s.open([a, b]);
  assert.equal((await s.load()).people.length, 3, 'with two copies the site does not guess');
  await link(
    s,
    `n1-${a}`,
    `n2-${a}`,
    { first_name: 'Ewa', birth_name: 'Kos', birth_date: '1982-01-01', birth_place: '' },
    [a],
  );
  await s.open([a, b]);
  assert.deepEqual(
    (await s.load()).people.map((p) => p.sources),
    [[0, 1]],
  );
});
