import test from 'node:test';
import assert from 'node:assert/strict';
import { ourTree, jaworTree } from './helpers/families.js';
import { cleanTree } from '../js/data/tree-format.js';
import { HEAD } from '../js/sheet/columns.js';
import { fromGrids } from '../js/sheet/read.js';
import { toGrids } from '../js/sheet/write.js';
import { start, load } from './helpers/fake-files.js';
import { drive, H, who, T } from './helpers/google.js';
import { save } from './helpers/save.js';

const PIC = `data:image/jpeg;base64,${'A'.repeat(100000)}`;
const facts = (t) => ({
  ...t,
  people: [...t.people].sort((a, b) => (a.id < b.id ? -1 : 1)),
  parentChild: t.parentChild.map((l) => `${l.parent_id}>${l.child_id}`).sort(),
  partnerships: t.partnerships.map((l) => `${[l.a_id, l.b_id].sort()} ${l.kind}`).sort(),
  accounts: t.accounts.map((a) => `${a.email} ${a.person}`).sort(),
});

test('a tree is the same after being saved to a sheet and read back', () => {
  for (const make of [ourTree, jaworTree]) {
    const t = cleanTree(make());
    t.people[0].photo = PIC;
    t.people[1].grave_photo = PIC;
    t.people[2].bio = '=1+1\n"quote"';
    const g = toGrids(t);
    const { data, issues, keep } = fromGrids(g, 'f1', t.name);
    assert.deepEqual(issues, []);
    const now = JSON.parse(
      t.people.reduce((x, p, i) => x.replaceAll(JSON.stringify(p.id), `"n${i + 1}-f1"`), JSON.stringify(t)),
    );
    assert.deepEqual(facts(cleanTree(data)), facts({ ...now, last: t.people.length }));
    assert.deepEqual(
      { ...toGrids(cleanTree(data), keep), site: 0 },
      { ...g, site: 0 },
      'a second save changes nothing',
    );
  }
});

test('manual corrections in the sheet: new people, sorting and errors', () => {
  const g = toGrids(
    T(['j|Jan|Nowak|1908-01-01|M', 'h|Helena|Nowak|1912-01-01|F', 'm|Maria|Lis|1936-01-01|F'], 'j>m h>m'),
  );
  const row = (o) => g.people[0].map((h) => o[h] ?? '');
  assert.deepEqual(g.people[0], HEAD.people, 'all columns are there from the start, even empty ones');
  assert.deepEqual(g.rels, [
    HEAD.rels,
    ['1', 'parent', '3', 'biological'],
    ['2', 'parent', '3', 'biological'],
  ]);
  g.people.push(
    row({ first_name: 'Ewa', last_name: 'Lis', birth_date: '12.05.1960', death_date: '?', sex: 'female' }),
    row({ id: '3', first_name: 'Adam', last_name: 'Lis', sex: 'x' }),
  );
  g.people = [g.people[0], ...g.people.slice(1).reverse()];
  g.people[2][0] = '10'; // Ewa with a number of her own
  g.rels.push(
    ['3', 'parent', '10'],
    ['3', 'Parent', '10', 'biological'],
    ['1', 'parent', '10', 'step'],
    ['1', 'rodzic', '10'],
    ['2', 'parent', '10', 'adoptive'],
    ['87', 'parent', '1'],
    ['1', 'cousin', '2'],
    ['2', 'couple', '1', 'marriage', 'uwaga'],
  );
  const { data, issues, keep } = fromGrids(g, 'file', 'X');
  const t = cleanTree(data);
  const ewa = t.people.find((p) => p.first_name === 'Ewa');
  assert.deepEqual([ewa.birth_date, ewa.death_date, ewa.deceased, ewa.sex], ['1960-05-12', '', true, 'F']);
  assert.deepEqual(
    t.parentChild.filter((l) => l.child_id === ewa.id).map((l) => `${l.parent_id} ${l.kind}`),
    ['n3-file biological', 'n1-file step', 'n2-file adoptive'],
    'many parents, and a repeated relationship counts once',
  );
  assert.equal(new Set(t.people.map((p) => p.id)).size, 5);
  assert.ok(
    issues.some((i) => /the id 87/.test(i.text)) &&
      issues.some((i) => /cousin/.test(i.text)) &&
      issues.some((i) => /the sex/.test(i.text)) &&
      issues.some((i) => /already used/.test(i.text)),
  );
  const out = toGrids(t, keep);
  assert.equal(
    out.people.find((r) => r[H('first_name')] === 'Adam')[H('sex')],
    'x',
    'an entry that is not understood stays',
  );
  assert.ok(
    out.rels.some((r) => r.join() === '87,parent,1') &&
      out.rels.some((r) => r[1] === 'cousin') &&
      out.rels.some((r) => r[1] === 'couple' && r[4] === 'uwaga'),
  );
  assert.equal(
    fromGrids(g, 'file', 'X').data.people.find((p) => p.first_name === 'Ewa').id,
    ewa.id,
    'IDs are stable between reads',
  );
});

test('saving from the site does not erase columns and entries added in the sheet', async () => {
  const { s, tab } = await drive();
  const id = await s.drive.create(cleanTree(ourTree()));
  const people = tab(id, 'people');
  const mates = tab(id, 'relationships');
  const row = (f, nr) => tab(f, 'people').find((r) => r[0] === nr);
  const numberIn = (f) =>
    tab(f, 'people').find((r) => r[H('first_name')] === 'Józef' && r[H('last_name')] === 'Klonowski')?.[0];
  const W = people[0].length;
  people[0].push('job');
  people.forEach((r, i) => {
    if (i) r.push(`job ${r[0]}`, `loose ${r[0]}`);
  });
  mates[0][4] = 'since';
  mates[1][4] = '1950-05-01';
  mates.push(['999', 'couple', '1', 'marriage', 'who is it?']);
  const was = numberIn(id);
  await s.open(id);
  const jozef = await who(s, 'Józef', 'Klonowski');
  assert.equal((await s.load()).files[0].issues.length, 1);
  await save(s, jozef, { patch: { bio: 'new' } });
  assert.deepEqual(
    [row(id, was)[people[0].indexOf('note')], row(id, was)[W], row(id, was)[W + 1]],
    ['new', `job ${was}`, `loose ${was}`],
  );
  assert.deepEqual([tab(id, 'relationships')[0][4], tab(id, 'relationships')[1][4]], ['since', '1950-05-01']);
  assert.ok(tab(id, 'relationships').some((r) => r[0] === '999' && r[4] === 'who is it?'));
});

test('a new sheet has all columns from the start, and an added person does not inherit the data of a removed one', async () => {
  const { s, tab } = await drive();
  const id = await s.create('X');
  await s.open(id);
  await s.addFirst({ first_name: 'Ala', last_name: 'Lis' });
  const me = (await s.load()).access.me;
  assert.deepEqual(tab(id, 'people')[0].filter(Boolean), HEAD.people);
  assert.equal((await s.load()).access.accounts[me], 'me@x.pl', 'the account is in the email column');
  await save(s, me, { patch: { grave_lat: 51.1, grave_lng: 17.25, photo: PIC } });
  const [head, row] = tab(id, 'people');
  assert.deepEqual(
    [head[head.indexOf('burial_place') + 1], row[head.indexOf('grave_gps')]],
    ['grave_gps', '51.1, 17.25'],
  );
  tab(id, 'people')[1] = ['', '', 'Ewa', 'Kot'];
  await s.open(id);
  const [ewa] = (await s.load()).people;
  assert.deepEqual([ewa.first_name, ewa.photo, ewa.id === me], ['Ewa', '', false]);
});

test('several parents: a kind can be added and changed, and there is one biological mother and one father', async () => {
  const s = await start();
  const kinds = async (id) => {
    const { ix } = await load(s);
    return ix.parents(id).map((p) => `${ix.byId.get(p).first_name} ${ix.parentKind(p, id)}`);
  };
  await save(s, 'maja', {
    ops: [
      {
        op: 'add',
        relation: 'parent',
        person: { first_name: 'Olga', last_name: 'X' },
        parentKind: 'adoptive',
      },
      { op: 'add', relation: 'parent', existing: 'renata', parentKind: 'step' },
    ],
  });
  assert.deepEqual(await kinds('maja'), [
    'Józef biological',
    'Sylwia biological',
    'Olga adoptive',
    'Renata step',
  ]);
  await assert.rejects(
    save(s, 'maja', {
      ops: [{ op: 'parentKind', relation: 'parent', x: 'renata', kind: 'biological' }],
    }),
    /already has a biological mother/,
  );
  await save(s, 'maja', {
    ops: [{ op: 'parentKind', relation: 'parent', x: 'sylwia', kind: 'foster' }],
  });
  assert.ok((await kinds('maja')).includes('Sylwia foster'));
  await save(s, 'sylwia', {
    ops: [
      {
        op: 'add',
        relation: 'child',
        person: { first_name: 'Bolek', last_name: '' },
        parentKind: 'step',
        other: 'jozef',
      },
    ],
  });
  const { d } = await load(s);
  const b = d.people.find((p) => p.first_name === 'Bolek').id;
  assert.deepEqual(await kinds(b), ['Józef biological', 'Sylwia step']);
  const child = { op: 'add', relation: 'child', parentKind: 'adoptive', other: 'jozef' };
  await save(s, 'sylwia', {
    ops: [{ ...child, otherKind: 'biological', person: { first_name: 'Hania', last_name: '' } }],
  });
  const hania = (await load(s)).d.people.find((p) => p.first_name === 'Hania').id;
  assert.deepEqual(
    await kinds(hania),
    ['Józef biological', 'Sylwia adoptive'],
    'each parent has their own kind',
  );
});

test('a record without the kind of parent means a biological parent', async () => {
  const s = await start();
  const f = s.drive.files.ours;
  const link = { parent_id: 'renata', child_id: 'maja' };
  f.data.parentChild = f.data.parentChild.filter((l) => l.child_id !== 'maja').concat(link);
  assert.equal((await load(s)).ix.parentKind('renata', 'maja'), 'biological');
});

test('the signed-in person is recognised by the email column', () => {
  const t = (rows) => {
    const { data, issues } = fromGrids({ people: rows }, 'f', 'n');
    return [
      data.accounts.map((a) => `${a.email} ${a.person}`),
      issues.filter((i) => i.tab === 'people').map((i) => i.row),
    ];
  };
  const full = [...HEAD.people];
  const row = (n, mail) =>
    full.map((h) => ({ id: n, first_name: 'A', last_name: 'B', email: mail })[h] || '');
  assert.deepEqual(t([full, row('1', ' Me@X.pl '), row('2', 'me@x.pl'), row('3', 'missing')]), [
    ['me@x.pl n1-f'],
    [3, 4],
  ]);
  const bad = fromGrids({ people: [full, row('1', 'missing')] }, 'f', 'n');
  assert.equal(
    toGrids(cleanTree(bad.data), bad.keep).people[1][full.indexOf('email')],
    'missing',
    'an entry that is not understood stays',
  );
});

test('a long note from the sheet is not cut when somebody else is changed', async () => {
  const { s, tab } = await drive();
  const id = await s.drive.create(T(['a|Jan|Lis|1950', 'b|Ola|Lis|1955']));
  const note = 'x'.repeat(9000);
  tab(id, 'people')[1][H('note')] = note;
  await s.open(id);
  await save(s, await who(s, 'Ola'), { patch: { address: 'Opole' } });
  assert.equal(tab(id, 'people')[1][H('note')], note);
});

test('a damaged counter of numbers loses nobody', () => {
  const row = (first_name) => HEAD.people.map((name) => ({ first_name, last_name: 'Lis' })[name] ?? '');
  for (const last of [1e16, -5, 2.5, 'x', null]) {
    const site = [HEAD.site, ['settings', '1', JSON.stringify({ last })]];
    const { data } = fromGrids({ people: [HEAD.people, row('Jan'), row('Ola'), row('Ewa')], site }, 'f', 'X');
    assert.equal(cleanTree(data).people.length, 3, `last: ${last}`);
  }
});

test('photos that are not understood stay in the sheet and are reported', async () => {
  const { s, tab } = await drive();
  const id = await s.drive.create(T(['a|Jan|Lis|1950', 'b|Ola|Lis|1955']));
  const gif = ['1', 'person', '1', 'data:image/gif;base64,AAAA'];
  const orphan = ['77', 'person', '1', 'data:image/png;base64,AAAA'];
  const house = ['2', 'house', '1', 'data:image/png;base64,BBBB'];
  tab(id, 'photos').splice(0, 9, [...HEAD.photos], gif, orphan, house);
  const rows = () =>
    tab(id, 'photos')
      .slice(1)
      .map((row) => row.join())
      .filter((row) => /\w/.test(row));
  await s.open(id);
  const { files, people } = await s.load();
  assert.deepEqual(
    files[0].issues.map(({ tab: name, row }) => [name, row]),
    [
      ['photos', 2],
      ['photos', 3],
      ['photos', 4],
    ],
  );
  assert.ok(people.every(({ photo }) => !photo));
  await save(s, await who(s, 'Ola'), { patch: { bio: 'x' } });
  assert.deepEqual(rows(), [gif, orphan, house].map(String));
  await save(s, await who(s, 'Jan'), { patch: { photo: PIC } });
  assert.ok(!rows().includes(String(gif)) && rows().includes(String(orphan)), 'a new photo replaces it');
  const ola = await who(s, 'Ola');
  await save(s, ola, { onlyRemove: true, out: [id] });
  assert.ok(!rows().includes(String(house)), 'photos go away with the person');
});
