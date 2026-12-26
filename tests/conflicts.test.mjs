import test from 'node:test';
import assert from 'node:assert/strict';
import { conflictCounts } from '../js/person/conflicts.js';
import { readPersonForm } from '../js/person/validate.js';
import { chain, readOnly, cell, H } from './helpers/google.js';
import { save } from './helpers/save.js';

const diffs = (d) => d.differences.map((x) => [d.byId.get(x.id).first_name, x.field, x.mine, x.theirs]);

test('the order of files decides what is shown, and the chosen value goes everywhere', async () => {
  const x = await chain();
  const { s, mine, cousin, wife } = x;
  const adam = `n2-${mine}`;
  const see = async () => {
    const d = await s.load();
    return d.people.find((p) => p.first_name === 'Adam');
  };
  await save(s, adam, { patch: { death_date: '2001-01-01', address: 'Sanok' }, files: [mine] });
  await save(s, adam, { patch: { death_date: '2002-01-01' }, files: [cousin] });
  assert.equal((await see()).death_date, '2001-01-01');
  assert.equal(conflictCounts(await s.load()).size, 1);
  s.reorder([cousin, mine, wife]);
  const p = await see();
  assert.deepEqual([p.id, p.death_date, p.address], [`n1-${cousin}`, '2002-01-01', 'Sanok']);
  await save(s, p.id, {
    patch: { death_date: '2001-01-01', deceased: true },
    files: [mine, cousin],
  });
  assert.deepEqual(
    [
      cell(x, mine, 2, 'death_date'),
      cell(x, cousin, 1, 'death_date'),
      (await s.load()).differences.filter((y) => y.theirs),
    ],
    ['2001-01-01', '2001-01-01', []],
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

test('an incomplete date stays in the sheet and is reported, but joins nobody and blocks no other change', async () => {
  const x = await chain();
  const { s, mine, cousin, tab } = x;
  tab(mine, 'people')[2][H('birth_date')] = '1950';
  tab(cousin, 'people')[1][H('birth_date')] = '1950';
  await s.open([mine, cousin]);
  const d = await s.load();
  assert.equal(d.people.filter((p) => p.first_name === 'Adam').length, 2);
  assert.match(d.files[0].issues[0].text, /“1950” in birth_date needs a full day/);

  const base = d.byId.get(`n2-${mine}`);
  assert.equal(readPersonForm({ ...base, bio: 'x' }, base).birth_date, '1950');
  assert.throws(() => readPersonForm({ ...base, birth_date: '1951' }, base), /enter the full day/);
  await save(s, base.id, { patch: { bio: 'x' }, files: [mine] });
  assert.deepEqual([cell(x, mine, 2, 'birth_date'), cell(x, mine, 2, 'note')], ['1950', 'x']);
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

test('a birth surname in the other file is an outdated entry, not a conflict', async () => {
  const x = await chain();
  const { s, mine } = x;
  const adam = `n2-${mine}`;
  await save(s, adam, { patch: { last_name: 'Wrona', maiden_name: 'Lis' }, files: [mine] });
  const d = await s.load();
  assert.deepEqual(
    diffs(d).filter((y) => y[1] === 'last_name'),
    [['Adam', 'last_name', 'Wrona', '']],
  );
});
