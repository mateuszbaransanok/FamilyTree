import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './helpers/fake-files.js';
import { H, who, chain, cell } from './helpers/google.js';
import { remove, save } from './helpers/save.js';

const diffs = (d) => d.differences.map((x) => [d.byId.get(x.id).first_name, x.field, x.mine, x.theirs]);

test('sheets know nothing about each other, yet there is one tree', async () => {
  const x = await chain();
  const { s, files, mine, cousin, wife, all } = x;
  const { d, ix } = await load(s);
  assert.deepEqual(
    [d.files.map((f) => f.name), d.files.flatMap((f) => f.issues), d.lost, d.people.length],
    [['Mine', 'Cousin', 'Wife family'], [], [], 4],
  );
  const ola = await who(s, 'Ola');
  assert.deepEqual([ix.children(`n2-${mine}`).length, ola, ix.parents(ola).length], [2, `n2-${cousin}`, 2]);
  await save(s, ola, {
    patch: { bio: 'x' },
    files: [cousin, wife],
    ops: [{ op: 'add', relation: 'partner', existing: `n1-${mine}`, kind: 'partner' }],
  });
  for (const f of all) {
    const text = JSON.stringify(files.get(f).sheets.map((t) => t.cells));
    assert.ok(all.every((id) => !text.includes(id)) && !/Cousin|Mine/.test(text));
  }
  await s.open([cousin]);
  assert.deepEqual(
    [(await s.load()).files.length, (await s.load()).lost],
    [1, []],
    'only what was chosen opens',
  );
});

test('a new set starts with the file with my account, and a manual order stays', async () => {
  const { s, mine, cousin, all, tab } = await chain();
  const first = async () => (await s.load()).files[0].id;
  tab(cousin, 'people')[1][H('email')] = 'me@x.pl';
  await s.open(all);
  assert.equal(await first(), cousin);
  await s.open(all, { keepOrder: true });
  assert.equal(await first(), mine);
  s.reorder([cousin, mine]);
  assert.equal(await first(), cousin);
  s.close(cousin);
  assert.equal(await first(), mine);
  await s.open([cousin, 'no-such-file']);
  assert.deepEqual([await first(), (await s.load()).lost.map((f) => f.id)], [cousin, ['no-such-file']]);
});

test('a relationship with a person from another file adds them as an ordinary row and survives closing that file', async () => {
  const x = await chain();
  const { s, tab, mine, cousin, all } = x;
  await save(s, `n1-${mine}`, {
    ops: [{ op: 'add', relation: 'partner', existing: `n2-${cousin}`, kind: 'partner' }],
  });
  assert.deepEqual(
    [tab(mine, 'people')[3].filter(Boolean), tab(mine, 'relationships').at(-1).filter(Boolean)],
    [
      ['3', 'Ola', 'Kos', '1980-01-01', 'Sanok'],
      ['1', 'couple', '3', 'partner'],
    ],
  );
  await s.open(all);
  let { d, ix } = await load(s);
  const ola = `n3-${mine}`;
  assert.deepEqual(
    [d.people.length, ix.partners(`n1-${mine}`), d.byId.get(ola).sources],
    [4, [ola], [0, 1, 2]],
  );
  await s.open(mine);
  ({ d, ix } = await load(s));
  assert.deepEqual([d.people.length, ix.partners(`n1-${mine}`)], [3, [ola]]);
  await s.open(all);
  await save(s, `n1-${mine}`, {
    files: [mine],
    ops: [{ op: 'add', relation: 'partner', existing: await who(s, 'Ewa'), kind: 'partner' }],
  });
  ({ d } = await load(s));
  assert.deepEqual(d.byId.get(await who(s, 'Ewa')).sources, [0, 2], 'recognised by the child in both files');
});

test('a relationship with a number from another file goes to the notes and joins nothing', async () => {
  const { s, tab, mine, all } = await chain();
  tab(mine, 'relationships').push(['1', 'parent', 'cousin:2']);
  await s.open(all);
  const d = await s.load();
  assert.deepEqual([d.people.length, d.files[0].issues.length], [4, 1]);
  assert.match(d.files[0].issues[0].text, /no person with the id cousin:2/);
});

test('the number of a removed person does not return, and a copied sheet works', async () => {
  const { s, files, mine } = await chain();
  await save(s, `n1-${mine}`, {
    ops: [{ op: 'add', relation: 'child', person: { first_name: 'Iga' } }],
  });
  const iga = await who(s, 'Iga');
  assert.equal(iga, `n3-${mine}`);
  await remove(s, iga);
  await save(s, `n1-${mine}`, {
    ops: [{ op: 'add', relation: 'child', person: { first_name: 'Leon' } }],
  });
  assert.equal(await who(s, 'Leon'), `n4-${mine}`);
  files.set('copy', structuredClone(files.get(mine)));
  files.get(mine).trashed = true;
  await s.open('copy');
  const d = await s.load();
  assert.ok(['n1-copy', 'n4-copy'].every((id) => d.people.some((p) => p.id === id)));
});

test('a change is saved only in the ticked files', async () => {
  const x = await chain();
  const { s, mine, cousin } = x;
  const adam = `n2-${mine}`;
  await save(s, adam, { patch: { last_name: 'Lisowski', bio: 'my note' }, files: [mine, cousin] });
  await s.open(x.all);
  assert.deepEqual(
    (await s.load()).byId.get(adam).sources,
    [0, 1],
    'changing the surname in both files does not separate',
  );
  await save(s, adam, { patch: { bio: 'only mine now' }, files: [mine] });
  assert.deepEqual(
    [cell(x, mine, 2, 'last_name'), cell(x, cousin, 1, 'last_name'), cell(x, cousin, 1, 'note')],
    ['Lisowski', 'Lisowski', 'my note'],
  );
  assert.deepEqual(diffs(await s.load()), [['Adam', 'bio', 'only mine now', 'my note']]);
});

test('editing in several files: a new relative, a relationship, removal and adding a person to another file', async () => {
  const x = await chain();
  const { s, mine, cousin, wife, tab } = x;
  const adam = `n2-${mine}`;
  const files = [mine, cousin];
  await save(s, adam, {
    patch: { bio: 'x' },
    files,
    account: 'adam@x.pl',
    ops: [
      {
        op: 'add',
        relation: 'partner',
        person: { first_name: 'Iga', last_name: 'Kos', birth_date: '1952-01-01', sex: 'F' },
        kind: 'marriage',
      },
    ],
  });
  const iga = await who(s, 'Iga');
  await save(s, adam, {
    files,
    ops: [
      {
        op: 'add',
        relation: 'child',
        person: { first_name: 'Leon', last_name: 'Lis', birth_date: '1985-01-01' },
        other: iga,
      },
      {
        op: 'add',
        relation: 'child',
        person: { first_name: 'Bez', last_name: 'Daty' },
        other: iga,
      },
    ],
  });
  await s.open(x.all);
  let { d, ix } = await load(s);
  const id = (n) => d.people.find((p) => p.first_name === n).id;
  assert.deepEqual(
    [
      d.people.length,
      ['Iga', 'Leon'].map((n) => d.byId.get(id(n)).sources),
      ix.parents(id('Leon')).length,
      d.kindDiffs,
      d.differences,
      d.files.flatMap((f) => f.issues),
    ],
    [
      7,
      [
        [0, 1],
        [0, 1],
      ],
      2,
      [],
      [],
      [],
    ],
  );
  assert.deepEqual(
    [d.byId.get(id('Bez')).sources, ix.parents(id('Bez')).length],
    [[0, 1], 2],
    'a person without a date is one person in both files',
  );
  assert.deepEqual([cell(x, mine, 2, 'email'), cell(x, cousin, 1, 'email')], ['adam@x.pl', 'adam@x.pl']);
  for (const f of files) assert.equal(tab(f, 'relationships').filter((r) => r[1] === 'couple').length, 1);
  await save(s, adam, { files: [cousin], ops: [{ op: 'kind', x: id('Iga'), kind: 'divorced' }] });
  ({ d, ix } = await load(s));
  assert.deepEqual(
    [ix.kind(adam, id('Iga')), d.kindDiffs.map((k) => [k.relation, k.kind, k.file])],
    ['marriage', [['partner', 'divorced', 1]]],
  );
  await save(s, adam, { files, ops: [{ op: 'kind', x: id('Iga'), kind: 'divorced' }] });
  assert.deepEqual((await s.load()).kindDiffs, []);
  await save(s, adam, { files, ops: [{ op: 'unlink', relation: 'child', x: id('Leon') }] });
  assert.equal((await load(s)).ix.children(adam).includes(id('Leon')), false);
  await save(s, adam, { patch: { address: 'Sanok' }, files: [mine, wife] });
  await s.open(x.all);
  d = await s.load();
  assert.deepEqual(
    [
      d.byId.get(adam).sources,
      cell(x, cousin, 1, 'residence'),
      cell(x, wife, 3, 'residence'),
      cell(x, wife, 3, 'birth_date'),
    ],
    [[0, 1, 2], '', 'Sanok', '1950-01-01'],
  );
  await assert.rejects(save(s, adam, { patch: { bio: 'y' }, files: [] }), /at least one file/);
});

test('changing the list reads only new files, and a save always reads all of them again', async () => {
  const { s, mine, cousin, wife } = await chain();
  const reads = [];
  const read = s.drive.read.bind(s.drive);
  s.drive.read = (id, about) => {
    reads.push(id);
    return read(id, about);
  };
  const readDuring = async (fn) => {
    reads.length = 0;
    await fn();
    await s.load();
    return [...reads].sort();
  };
  assert.deepEqual(
    await readDuring(async () => s.open((await s.check([mine, cousin])).good)),
    [mine, cousin].sort(),
  );
  assert.deepEqual(await readDuring(() => s.reorder([cousin, mine])), []);
  assert.deepEqual(await readDuring(async () => s.add((await s.check([wife])).good)), [wife]);
  assert.deepEqual(await readDuring(() => s.close(cousin)), []);
  s.edit(`n1-${mine}`, { patch: { bio: 'x' } }, {});
  assert.deepEqual(await readDuring(() => s.saveEdits()), [mine, wife].sort());
});

test('a hidden file stays on the list, but the tree is made without it', async () => {
  const { s, mine, cousin, wife, all } = await chain();
  const seen = async () => {
    const d = await s.load();
    return [d.files.map((f) => f.id), d.hidden.map((f) => f.id), d.people.length];
  };
  const [, , everyone] = await seen();
  s.setHidden(wife, true);
  const [files, hidden, some] = await seen();
  assert.deepEqual([files, hidden, s.ids], [[mine, cousin], [wife], all]);
  assert.ok(some < everyone);
  assert.deepEqual(await seen(), [files, hidden, some], 'also after refreshing');

  await s.open(all, { keepOrder: true, hidden: [wife] });
  assert.deepEqual(await seen(), [files, hidden, some], 'also when opened again');
  s.setHidden(wife, false);
  s.setHidden(wife, true);
  s.setHidden(wife, false);
  assert.deepEqual(await seen(), [all, [], everyone]);
});

test('something is always visible, and changes are not saved to a hidden file', async () => {
  const { s, tab, mine, cousin, wife, all } = await chain();
  s.setHidden(mine, true);
  const before = JSON.stringify(tab(mine, 'people'));
  const id = (await s.load()).people[0].id;
  await save(s, id, { patch: { bio: 'new' } });
  assert.equal(JSON.stringify(tab(mine, 'people')), before);

  await s.open(all, { keepOrder: true, hidden: [cousin, wife] });
  s.close(mine);
  const d = await s.load();
  assert.deepEqual([d.files.map((f) => f.id), d.hidden], [[cousin, wife], []]);
  await s.open([cousin, 'no-such-file'], { keepOrder: true, hidden: [cousin] });
  assert.deepEqual((await s.load()).files.map((f) => f.id), [cousin]); // prettier-ignore
});
