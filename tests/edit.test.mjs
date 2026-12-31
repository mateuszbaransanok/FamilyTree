import test from 'node:test';
import assert from 'node:assert/strict';
import { buildIndex } from '../js/family/family-index.js';
import { gravePinOf, gravePinPatch } from '../js/data/fields.js';
import { pairKey } from '../js/family/links.js';
import { newPersonLines } from '../js/person/changes.js';
import { newlySame } from '../js/person/alike-note.js';
import { blankPerson, createDraft } from '../js/person/draft.js';
import { addedPhotos, readPersonForm } from '../js/person/validate.js';
import { saveNote } from '../js/person/save-notes.js';
import { mergeLines } from '../js/person/summary.js';
import { load } from './helpers/fake-files.js';
import { H, who, chain, readOnly, cell } from './helpers/google.js';
import { remove, save } from './helpers/save.js';

test('changing the data in one file separates the person, and the same data joins them again', async () => {
  const x = await chain();
  const { s, mine, cousin } = x;
  const adam = `n2-${mine}`;
  const adams = async () => {
    await s.open(x.all);
    const d = await s.load();
    return d.people.filter((p) => p.first_name === 'Adam').map((p) => p.sources);
  };
  await s.load();
  await save(s, adam, { patch: { birth_date: '1951-01-01' }, files: [cousin] });
  assert.deepEqual(
    [await adams(), cell(x, mine, 2, 'birth_date'), cell(x, cousin, 1, 'birth_date')],
    [[[0], [1]], '1950-01-01', '1951-01-01'],
  );
  const { d, ix } = await load(s);
  const other = d.people.find((p) => p.birth_date === '1951-01-01');
  assert.deepEqual(
    [ix.children(adam), ix.children(other.id).map((id) => d.byId.get(id).first_name)],
    [[`n1-${mine}`], ['Ola']],
    'each keeps the family of their own file',
  );
  await save(s, other.id, { patch: { birth_date: '1950-01-01' }, files: [cousin] });
  assert.deepEqual(await adams(), [[0, 1]]);
});

test('the change knows whom the new data will join', async () => {
  const x = await chain();
  const { s, mine } = x;
  const data = await s.load();
  const ja = data.byId.get(`n1-${mine}`);
  const patch = { first_name: 'Ola', last_name: 'Kos', birth_date: '1980-01-01' };
  const app = { data, ix: buildIndex(data), access: data.access, store: s };
  const draft = createDraft(app, ja);
  assert.deepEqual(newlySame(app, draft), []);
  Object.assign(draft.values, patch);
  assert.deepEqual(
    newlySame(app, draft).map((p) => p.first_name),
    ['Ola'],
  );
  assert.equal(saveNote({ data }, ja, { bio: 'x' }, [mine]).toString().trim(), '');
});

test('someone from another file with only a rough year of birth is not connected, or else they would be there twice', async () => {
  const x = await chain();
  const { s, mine, wife, tab } = x;
  tab(wife, 'people')[1][H('birth_date')] = 'ok. 1920';
  await s.open([mine, wife]);
  const ewa = await who(s, 'Ewa');
  assert.deepEqual((await s.load()).files[1].issues, []);
  await assert.rejects(
    save(s, `n2-${mine}`, { ops: [{ op: 'add', relation: 'child', existing: ewa }], files: [mine] }),
    /Ewa Kos: too little is known/,
  );
});

test('a person only in a view-only file cannot be changed, but a relative from there can be connected', async () => {
  const x = await chain();
  const { s, mine, cousin, wife, tab } = x;
  readOnly(x, cousin);
  readOnly(x, wife);
  await s.open(x.all);
  const before = structuredClone([tab(cousin, 'people'), tab(wife, 'people')]);
  const ola = await who(s, 'Ola');
  assert.ok(!(await s.load()).access.editable.has(ola));
  await assert.rejects(save(s, ola, { patch: { bio: 'x' } }), /only view/);
  s.discardEdits();
  await save(s, `n1-${mine}`, { ops: [{ op: 'add', relation: 'partner', existing: ola, kind: 'marriage' }] });
  await s.open(x.all);
  const { d, ix } = await load(s);
  assert.deepEqual(
    [ix.partners(`n1-${mine}`), d.byId.get(`n3-${mine}`).sources],
    [[`n3-${mine}`], [0, 1, 2]],
  );
  assert.deepEqual([tab(cousin, 'people'), tab(wife, 'people')], before);
  const ewa = await who(s, 'Ewa');
  await assert.rejects(
    save(s, `n3-${mine}`, { ops: [{ op: 'parentKind', relation: 'parent', x: ewa, kind: 'step' }] }),
    /Ask its owner/,
  );
});

test('removal from one file leaves the person in the other, and from both removes them completely', async () => {
  const x = await chain();
  const { s, mine, cousin } = x;
  const adam = `n2-${mine}`;
  await remove(s, adam, [mine]);
  await s.open(x.all);
  const d = await s.load();
  assert.deepEqual(
    [
      cell(x, mine, 2, 'first_name'),
      cell(x, cousin, 1, 'first_name'),
      d.people.some((p) => p.first_name === 'Adam'),
      d.files[0].issues,
    ],
    ['', 'Adam', true, []],
  );
  const y = await chain();
  await remove(y.s, `n2-${y.mine}`, [y.mine, y.cousin]);
  await y.s.open(y.all);
  assert.ok(!(await y.s.load()).people.some((p) => p.first_name === 'Adam'));
});

test('removing the middle entry does not break the others apart', async () => {
  const x = await chain();
  const { s, mine, cousin, wife, tab } = x;
  tab(mine, 'people').push(
    Object.assign(Array(H('birth_place')).fill(''), {
      0: '3',
      2: 'Ola',
      3: 'Kos',
      6: '1980-01-01',
      [H('birth_place')]: 'Sanok',
    }),
  );
  await s.open(x.all);
  await remove(s, await who(s, 'Ola'), [cousin]);
  await s.open(x.all);
  const now = await s.load();
  const all = now.people.filter((p) => p.first_name === 'Ola');
  assert.deepEqual(
    [all.length, all[0].sources.map((i) => now.files[i].id), now.files[0].issues],
    [1, [mine, wife], []],
  );
});

test('a new person needs no relationships, and keeps their later changes and coordinates after the save', async () => {
  const x = await chain();
  const { s, mine, cousin, wife, tab } = x;
  readOnly(x, wife);
  await s.open(x.all);
  const before = (await s.load()).people.length;
  const create = { first_name: 'Nowa', last_name: 'Osoba', sex: 'F', birth_date: '1990-01-01' };
  assert.throws(() => s.edit(null, { create, files: [wife] }, {}), /only view/);
  const id = s.edit(null, { create, files: [cousin] }, {});
  s.edit(
    id,
    { patch: { deceased: true, cemetery: 'Lesko', grave_lat: 49.47, grave_lng: 22.33 }, files: [cousin] },
    {},
  );
  const untouched = structuredClone(tab(mine, 'people'));
  await s.saveEdits();
  await s.open(x.all);
  const { d, ix } = await load(s);
  const added = d.people.find((p) => p.first_name === 'Nowa');
  assert.deepEqual([d.people.length, ix.parents(added.id), ix.partners(added.id)], [before + 1, [], []]);
  assert.deepEqual([added.cemetery, added.grave_lat, added.grave_lng], ['Lesko', 49.47, 22.33]);
  assert.equal(tab(cousin, 'people').at(-1)[H('grave_gps')], '49.47, 22.33');
  assert.deepEqual(tab(mine, 'people'), untouched);
});

test('a new relative keeps everything typed in the form, also the account, in every ticked file', async () => {
  const x = await chain();
  const { s, mine, cousin } = x;
  const person = { first_name: 'Ewa', last_name: 'Nowak', birth_name: 'Lis', address: 'Lesko', bio: 'n' };
  const op = {
    op: 'add',
    relation: 'child',
    parentKind: 'biological',
    person: { ...person, account: 'ewa@x.pl' },
  };
  await save(s, `n2-${mine}`, { ops: [op], files: [mine, cousin] });
  await s.open(x.all);
  const { d } = await load(s);
  const ewa = d.byId.get(d.accounts.get('ewa@x.pl'));
  assert.deepEqual(Object.fromEntries(Object.keys(person).map((key) => [key, ewa[key]])), person);
  assert.equal(ewa.sources.length, 2, 'the address is enough to recognise her in the other file');
});

test('summary: several changes of one field are one line, and a change taken back disappears', () => {
  const line = (label, from, to) => ({ label, from, to });
  assert.deepEqual(
    mergeLines([
      line('Surname', 'A', 'B'),
      line('Note', '', 'x'),
      { text: 'Relation removed', sign: 'minus' },
      line('Surname', 'B', 'C'),
      line('Note', 'x', ''),
      { label: 'Place', to: 'Sanok' },
      line('Place', 'Sanok', 'Lesko'),
    ]),
    [line('Surname', 'A', 'C'), { text: 'Relation removed', sign: 'minus' }, { label: 'Place', to: 'Lesko' }],
  );
});

test('someone new can have the same data as an edited person: the pin of the grave, photos and an account', async () => {
  const { s, mine } = await chain();
  const photo = 'data:image/png;base64,AAAA';
  const { values } = blankPerson({ last_name: 'Nowak' });
  Object.assign(values, { first_name: 'Ewa', birth_date: '1920-01-01', cemetery: 'Lesko', address: 'Sanok' });
  Object.assign(values, gravePinPatch([49.5, 22.3]));

  const living = readPersonForm(values);
  assert.deepEqual([living.cemetery, gravePinOf(living)], ['', null], 'the living have no grave');
  assert.deepEqual(Object.keys(addedPhotos({ photo, grave_photo: photo }, living)), ['photo']);

  const dead = readPersonForm({ ...values, deceased: true });
  const person = { ...dead, ...addedPhotos({ photo, grave_photo: photo }, dead) };
  const id = await save(s, `n2-${mine}`, {
    ops: [{ op: 'add', relation: 'parent', parentKind: 'biological', person }],
    files: [mine],
  });
  const { d } = await load(s);
  const ewa = d.people.find((p) => p.first_name === 'Ewa');
  assert.ok(id);
  assert.deepEqual(
    [gravePinOf(ewa), ewa.address, ewa.photo, ewa.grave_photo, ewa.cemetery],
    [[49.5, 22.3], 'Sanok', photo, photo, 'Lesko'],
  );
  assert.equal(
    newPersonLines(person).filter((line) => /Coordinates|photo/i.test(line.label || line.text)).length,
    3,
  );
});

test('a second parent becomes a couple with the first one, in every ticked file', async () => {
  const x = await chain();
  const { s, mine, cousin } = x;
  const child = { first_name: 'Iga', last_name: 'Lis', birth_date: '1999-01-01' };
  const father = { first_name: 'Jan', last_name: 'Lis', birth_date: '1950-02-03', sex: 'M' };
  const files = [mine, cousin];
  await save(s, `n2-${mine}`, { ops: [{ op: 'add', relation: 'child', person: child }], files });
  const { d: before, ix } = await load(s);
  const { id } = before.people.find((p) => p.first_name === 'Iga');
  const [first] = ix.parents(id);
  await save(s, id, {
    ops: [{ op: 'add', relation: 'parent', person: father, spouse: first, kind: 'marriage' }],
    files,
  });
  const { d, ix: after } = await load(s);
  const jan = d.people.find((p) => p.first_name === 'Jan').id;
  assert.equal(after.kind(first, jan), 'marriage');
  assert.equal(d.holders.get(pairKey(first, jan)).length, 2);
});

test('a new person goes to the chosen files, and to many only when the site can recognise them there', async () => {
  const { s, mine, cousin, wife, all } = await chain();
  await s.open(all);
  await s.load();
  const filesOf = async (name) => {
    const d = await s.load();
    return d.people.find((p) => p.first_name === name).sources.map((i) => d.files[i].id);
  };
  const add = (person, files) => s.edit(null, { create: person, files }, { person: {} });
  add({ first_name: 'Iga', last_name: 'Nowa', birth_date: '1990', birth_place: 'Sanok' }, [mine, wife]);
  assert.throws(() => add({ first_name: 'Bez' }, [mine, wife]), /^Error: Bez: too little is known/);
  add({ first_name: 'Bez' }, [mine]);
  await s.saveEdits();
  assert.deepEqual([await filesOf('Iga'), await filesOf('Bez')], [[mine, wife], [mine]]);

  const person = { first_name: 'Ala', last_name: 'Nowa', birth_date: '1991' };
  const iga = await who(s, 'Iga');
  await save(s, iga, { ops: [{ op: 'add', relation: 'child', person }], files: [cousin] });
  assert.deepEqual([await filesOf('Ala'), (await filesOf('Iga')).length], [[cousin], 3]);
});

test('parents written into another file with their new child come there as a couple', async () => {
  const { s, cousin, wife, all } = await chain();
  await s.open(all);
  await s.load();
  const person = (first_name) => ({
    first_name,
    last_name: 'Nowy',
    birth_date: '1960',
    birth_place: 'Sanok',
  });
  s.edit(null, { create: person('Leon'), files: [wife] }, { person: {} });
  await s.saveEdits();
  const leon = await who(s, 'Leon');
  await save(s, leon, {
    ops: [{ op: 'add', relation: 'partner', person: person('Lidia'), kind: 'marriage' }],
    files: [wife],
  });
  const child = { op: 'add', relation: 'child', person: person('Lena'), other: await who(s, 'Lidia') };
  await save(s, await who(s, 'Leon'), { ops: [child], files: [cousin] });
  const d = await s.load();
  assert.deepEqual([d.relationGaps, d.partnerships.length], [[], 1]);
});

test('a death before the birth cannot be saved', () => {
  const values = { ...blankPerson().values, first_name: 'Jan', birth_date: '1950', deceased: true };
  assert.throws(() => readPersonForm({ ...values, death_date: '1900' }), /earlier than the date of birth/);
  assert.throws(() => readPersonForm({ ...values, birth_date: '1950-05-02', death_date: '1950-05-01' }));
  assert.equal(
    readPersonForm({ ...values, death_date: '1950' }).death_date,
    '1950',
    'the same year may be fine',
  );
  assert.equal(
    readPersonForm({ ...values, death_date: '1950-03' }).death_date,
    '1950-03',
    'a year alone tells nothing',
  );
});
