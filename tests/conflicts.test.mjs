import test from 'node:test';
import assert from 'node:assert/strict';
import {
  conflictCounts,
  conflictsOf,
  differOnlyInDetail,
  deathQuestions,
  inOrder,
} from '../js/person/conflicts.js';
import { readPersonForm } from '../js/person/validate.js';
import { chain, readOnly, cell, H } from './helpers/google.js';
import { save } from './helpers/save.js';
import { isUnsettled } from '../js/person/draft.js';

const diffs = (d) => d.differences.map((x) => [d.byId.get(x.id).first_name, x.field, x.mine, x.theirs]);

test('the order of files decides what is shown, and the chosen value goes everywhere', async () => {
  const x = await chain();
  const { s, mine, cousin, wife } = x;
  const adam = `n2-${mine}`;
  const see = async () => {
    const d = await s.load();
    return d.people.find((p) => p.first_name === 'Adam');
  };
  await save(s, adam, { patch: { birth_place: 'Krosno', address: 'Sanok' }, files: [mine] });
  await save(s, adam, { patch: { birth_place: 'Opole' }, files: [cousin] });
  assert.equal((await see()).birth_place, 'Krosno');
  assert.equal(conflictCounts(await s.load()).size, 1);
  s.reorder([cousin, mine, wife]);
  const p = await see();
  assert.deepEqual([p.id, p.birth_place, p.address], [`n1-${cousin}`, 'Opole', 'Sanok']);
  await save(s, p.id, {
    patch: { birth_place: 'Krosno' },
    files: [mine, cousin],
  });
  assert.deepEqual(
    [
      cell(x, mine, 2, 'birth_place'),
      cell(x, cousin, 1, 'birth_place'),
      (await s.load()).differences.filter((y) => y.theirs),
    ],
    ['Krosno', 'Krosno', []],
  );
});

test('a difference with a view-only file stays visible, because only its owner can correct it', async () => {
  const x = await chain();
  const { s, mine, cousin } = x;
  const adam = `n2-${mine}`;
  await save(s, adam, { patch: { address: 'Opole' }, files: [cousin] });
  readOnly(x, cousin);
  await save(s, adam, { patch: { address: 'Sanok' }, files: [mine] });
  const d = await s.load();
  assert.deepEqual(
    [d.byId.get(adam).address, diffs(d).filter((y) => y[3]), cell(x, cousin, 1, 'residence')],
    ['Sanok', [['Adam', 'address', 'Sanok', 'Opole']], 'Opole'],
  );
});

test('an unclear date stays in the sheet and is reported, but joins nobody and blocks no other change', async () => {
  const x = await chain();
  const { s, mine, cousin, tab } = x;
  tab(mine, 'people')[2][H('birth_date')] = 'spring 1950';
  tab(cousin, 'people')[1][H('birth_date')] = 'spring 1950';
  await s.open([mine, cousin]);
  const d = await s.load();
  assert.equal(d.people.filter((p) => p.first_name === 'Adam').length, 2);
  assert.match(d.files[0].issues[0].text, /“spring 1950” in birth_date is not clear/);

  const base = d.byId.get(`n2-${mine}`);
  assert.equal(readPersonForm({ ...base, bio: 'x' }, { base }).birth_date, 'spring 1950');
  assert.throws(() => readPersonForm({ ...base, birth_date: 'spring 1951' }, { base }), /enter e\.g\./);
  await save(s, base.id, { patch: { bio: 'x' }, files: [mine] });
  assert.deepEqual([cell(x, mine, 2, 'birth_date'), cell(x, mine, 2, 'note')], ['spring 1950', 'x']);
});

test('a year joins a full date, the full one is shown and the difference is reported until the files agree', async () => {
  const x = await chain();
  const { s, mine, cousin, tab } = x;
  const adam = `n2-${mine}`;
  tab(mine, 'people')[2][H('birth_date')] = '1950';
  tab(cousin, 'people')[1][H('birth_date')] = '1950-03-04';
  await s.open([mine, cousin]);
  const d = await s.load();
  assert.deepEqual([d.byId.get(adam).birth_date, d.byId.get(adam).sources], ['1950-03-04', [0, 1]]);
  assert.deepEqual(diffs(d), [['Adam', 'birth_date', '1950-03-04', '1950']]);
  assert.equal(conflictCounts(d).get(adam), 1);
  assert.ok(differOnlyInDetail(conflictsOf(d, adam)));

  await save(s, adam, { patch: { birth_date: '1950-03-04' }, files: [mine, cousin] });
  assert.equal(cell(x, mine, 2, 'birth_date'), '1950-03-04');
  assert.equal(conflictCounts(await s.load()).size, 0);
});

test('one first name joins two, both are shown and the difference is reported until the files agree', async () => {
  const x = await chain();
  const { s, mine, cousin, tab } = x;
  const adam = `n2-${mine}`;
  tab(cousin, 'people')[1][H('first_name')] = 'Adam Jan';
  await s.open([mine, cousin]);
  const d = await s.load();
  assert.deepEqual([d.byId.get(adam).first_name, d.byId.get(adam).sources], ['Adam Jan', [0, 1]]);
  assert.deepEqual(diffs(d), [['Adam Jan', 'first_name', 'Adam Jan', 'Adam']]);
  assert.ok(differOnlyInDetail(conflictsOf(d, adam)));

  await save(s, adam, { patch: { first_name: 'Adam Jan' }, files: [mine, cousin] });
  assert.equal(cell(x, mine, 2, 'first_name'), 'Adam Jan');
  assert.equal(conflictCounts(await s.load()).size, 0);
});

test('every conflict gives a mark in the tree, including a note and a photo', async () => {
  const x = await chain();
  const { s, mine, cousin } = x;
  const adam = `n2-${mine}`;
  const pic = (c) => `data:image/png;base64,${c.repeat(8)}`;
  for (const [f, a, b] of [
    ['bio', 'One', 'Two'],
    ['photo', pic('A'), pic('B')],
  ]) {
    await save(s, adam, { patch: { [f]: a }, files: [mine] });
    await save(s, adam, { patch: { [f]: b }, files: [cousin] });
    assert.deepEqual([...conflictCounts(await s.load()).entries()], [[adam, 1]], f);
    await save(s, adam, { patch: { [f]: b }, files: [mine, cousin] });
    assert.equal(conflictCounts(await s.load()).size, 0, f);
  }
});

test('a birth surname in the other file is a conflict too: entries have to be the same', async () => {
  const x = await chain();
  const { s, mine } = x;
  const adam = `n2-${mine}`;
  await save(s, adam, { patch: { last_name: 'Wrona', birth_name: 'Lis' }, files: [mine] });
  const d = await s.load();
  assert.deepEqual(
    diffs(d).filter((y) => y[1] === 'last_name'),
    [['Adam', 'last_name', 'Wrona', 'Lis']],
  );
});

test('a field that differs waits until someone clicks or types a value', () => {
  const draft = (more = {}) => ({
    initial: { birth_place: 'Sanok', deceased: true, death_date: '1990' },
    values: { birth_place: 'Sanok', deceased: true, death_date: '1990' },
    newPhotos: {},
    resolved: new Set(),
    ...more,
  });
  assert.ok(isUnsettled(draft(), 'birth_place'));
  assert.ok(isUnsettled(draft(), 'death'));
  assert.ok(!isUnsettled(draft({ resolved: new Set(['birth_place']) }), 'birth_place'), 'clicked');
  assert.ok(!isUnsettled(draft({ values: { birth_place: 'Krosno' } }), 'birth_place'), 'typed');
  assert.ok(!isUnsettled(draft({ newPhotos: { photo: 'data:' } }), 'photo'), 'a new photo');
});

test('the values to choose from go by the number of the entry, and the one just typed goes last', () => {
  const group = (value, numbers, files, more) => ({ value, numbers, files, ...more });
  const order = (...groups) =>
    inOrder(new Map([['address', groups]]))
      .get('address')
      .map(({ value }) => value)
      .join();
  assert.equal(order(group('c', [12], [0]), group('a', [7, 2], [1]), group('b', [3], [0])), 'a,b,c');
  assert.equal(order(group('b', [2], [1]), group('a', [2], [0])), 'a,b', 'the same number in two files');
  assert.equal(order(group('b', [9], [0]), group('typed', undefined, [], { isTyped: true })), 'b,typed');
  assert.equal(order(group('typed', undefined, []), group('b', [undefined, 4], [0])), 'b,typed');
});

test('whether someone is alive and when they died are two separate questions', () => {
  const ask = (...values) => {
    const { isLifeUnclear, isDateUnclear } = deathQuestions(
      new Map(values.length ? [['death', values.map((value) => ({ value }))]] : []),
    );
    return [isLifeUnclear, isDateUnclear];
  };
  assert.deepEqual(ask(), [false, false]);
  assert.deepEqual(ask('', '?'), [true, false]);
  assert.deepEqual(ask('2010', ''), [true, false], 'one date needs no choosing');
  assert.deepEqual(ask('?', '2010'), [false, true]);
  assert.deepEqual(ask('', '2010', '2011'), [true, true]);
});
