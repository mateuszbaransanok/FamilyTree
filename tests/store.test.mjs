import test from 'node:test';
import assert from 'node:assert/strict';
import { ourTree, jaworTree } from './helpers/families.js';
import { mergeTrees } from '../js/data/merge.js';
import { Store } from '../js/data/store.js';
import { cleanTree, emptyTree } from '../js/data/tree-format.js';
import { lineage } from '../js/tree/lineage.js';
import { start, load, raw } from './helpers/fake-files.js';
import { remove, save } from './helpers/save.js';

test('cleaning a file drops rubbish and dangerous entries', () => {
  const t = cleanTree({
    people: [
      { id: 'a', first_name: 5, photo: 'javascript:alert(1)', sex: 'X', grave_lat: 500, grave_lng: 1 },
      { id: 'a b' },
      null,
      { id: 'b', photo: 'data:image/svg+xml;base64,AAAA' },
    ],
    parentChild: [{ parent_id: 'a', child_id: 'missing' }],
    partnerships: [{ a_id: 'a', b_id: 'b', kind: 'constructor' }],
    accounts: 'x',
  });
  assert.deepEqual(
    t.people.map((p) => [p.id, p.first_name, p.photo, p.sex, p.grave_lat]),
    [
      ['a', '', '', '', null],
      ['b', '', '', '', null],
    ],
  );
  assert.deepEqual([t.parentChild, t.partnerships, t.accounts], [[], [], []]);
  assert.deepEqual(cleanTree(cleanTree(ourTree())), cleanTree(ourTree()));
});

test('two files are joined through a shared person', async () => {
  const s = await start();
  s.add(['jawor']);
  const { d, ix } = await load(s);
  assert.equal(d.people.length, 46 + 6);
  assert.deepEqual(ix.parents('halina'), ['j-edward', 'j-wanda']);
  assert.ok(ix.partners('halina').includes('henryk') && ix.descendants('j-edward').has('paulina'));
  const h = ix.byId.get('halina');
  assert.deepEqual(
    [h.birth_date, h.birth_place, h.sources, d.differences.filter((x) => x.theirs)],
    ['1953-04-18', 'Świdnica', [0, 1], []],
  );
  lineage(ix, 'j-edward');
  assert.deepEqual(await raw(s, 'jawor'), jaworTree(), 'the attached file stays untouched');
  s.close('jawor');
  const alone = await s.load();
  assert.deepEqual(
    [alone.people.length, alone.lost.map((f) => f.id)],
    [46, []],
    'a closed file disappears from the screen',
  );
  s.add(['jawor']);
  assert.equal((await s.load()).people.length, 46 + 6);
});

test('a change goes to the file the person comes from', async () => {
  let s = await start();
  s.add(['jawor']);
  await assert.rejects(save(s, 'j-leszek', { patch: { address: 'Opole' } }), /only view/);
  s.discardEdits();
  const { d } = await load(s);
  assert.deepEqual([d.access.editable.has('halina'), d.access.editable.has('j-leszek')], [true, false]);
  s = await start('writer');
  s.add(['jawor']);
  await save(s, 'j-leszek', {
    patch: { address: 'Opole' },
    ops: [{ op: 'add', relation: 'child', person: { first_name: 'Iga' } }],
  });
  assert.equal((await raw(s, 'jawor')).people.length, 8);
  assert.equal((await raw(s, 'ours')).people.length, 46);
  await save(s, 'halina', { patch: { address: 'Legnica' } });
  assert.equal((await raw(s, 'ours')).people.find((p) => p.id === 'halina').address, 'Legnica');
  assert.equal((await raw(s, 'jawor')).people.find((p) => p.id === 'j-halina').address, '');
});

test('a relationship with a person from another file writes the data the site will recognise them by', async () => {
  const s = await start();
  s.add(['jawor']);
  await save(s, 'teresa', {
    ops: [{ op: 'add', relation: 'partner', existing: 'j-filip', kind: 'marriage' }],
  });
  let { d, ix } = await load(s);
  const [filip] = ix.partners('teresa');
  const f = ix.byId.get(filip);
  assert.deepEqual(
    [f.first_name, f.sources, d.people.length, ix.parents(filip).length],
    ['Filip', [0, 1], 52, 2],
  );
  s.drive.files.jawor.perms = { 'halina@przyklad.pl': 'owner' }; // we lose access
  ({ d, ix } = await load(s));
  assert.deepEqual(
    [d.lost.map((x) => x.id), d.people.length, ix.byId.get(filip).birth_date],
    [['jawor'], 47, f.birth_date],
  );
  await save(s, 'teresa', { ops: [{ op: 'unlink', relation: 'partner', x: filip }] });
  assert.deepEqual((await load(s)).ix.partners('teresa'), []);
});

test('contradictory relationships from the other file are skipped', () => {
  const F = (people, pc) => ({
    tree: {
      ...emptyTree('x'),
      people: cleanTree({ people: people.map((id) => ({ id })) }).people,
      parentChild: pc.map(([p, c]) => ({ parent_id: p, child_id: c, kind: 'biological' })),
    },
    canEdit: true,
  });
  const m = mergeTrees(
    [
      F(
        ['m', 'o', 'd'],
        [
          ['m', 'd'],
          ['o', 'd'],
        ],
      ),
      F(
        ['D', 'X', 'W'],
        [
          ['X', 'D'],
          ['D', 'W'],
        ],
      ),
    ],
    [
      ['d', 'D'],
      ['o', 'W'],
    ],
  );
  assert.equal(m.parentChild.length, 2);
  assert.deepEqual(
    m.skipped.map((x) => [x.parent, x.child]),
    [
      ['X', 'd'],
      ['d', 'o'],
    ],
    'a third parent and a loop',
  );
});

test('saves by two people combine, and the same field needs a decision', async () => {
  const a = await start('writer');
  const b = new Store(a.drive);
  await b.open('ours');
  const base = (await b.load()).byId.get('zofia');
  b.edit('zofia', { patch: { bio: 'New' }, base }, {});
  await save(a, 'zofia', { patch: { address: 'Opole' } });
  await b.saveEdits();
  await a.readAll();
  const z = (await load(a)).ix.byId.get('zofia');
  assert.deepEqual([z.address, z.bio], ['Opole', 'New']);

  const before = (await b.load()).byId.get('zofia');
  b.edit('zofia', { patch: { address: 'Nysa' }, base: before }, {});
  await save(a, 'zofia', { patch: { address: 'Brzeg' } });
  let step;
  await assert.rejects(b.saveEdits(), (e) => {
    [{ step }] = e.clashes;
    return (
      e.clashes.length === 1 &&
      e.clashes[0].clash.join() === 'address' &&
      e.clashes[0].now.address === 'Brzeg'
    );
  });
  assert.equal((await b.load()).byId.get('zofia').address, 'Nysa', 'the change still waits on screen');
  await b.saveEdits({ decided: new Map([[step, new Set()]]) });
  await a.readAll();
  assert.equal((await load(a)).ix.byId.get('zofia').address, 'Nysa');
});

test('every clash is told at once, and each field keeps the version chosen for it', async () => {
  const a = await start('writer');
  const b = new Store(a.drive);
  await b.open('ours');
  const zofia = (await b.load()).byId.get('zofia');
  b.edit('zofia', { patch: { address: 'Nysa', bio: 'Mine' }, base: zofia }, {});
  const teresa = (await b.load()).byId.get('teresa');
  b.edit('teresa', { patch: { address: 'Opole' }, base: teresa }, {});
  await save(a, 'zofia', { patch: { address: 'Brzeg', bio: 'Theirs' } });
  await save(a, 'teresa', { patch: { address: 'Kłodzko' } });
  let clashes;
  await assert.rejects(b.saveEdits(), (e) => ({ clashes } = e).clashes.length === 2);
  assert.deepEqual(
    clashes.map(({ clash }) => clash.sort().join()),
    ['address,bio', 'address'],
  );
  const [first, second] = clashes.map(({ step }) => step);
  await b.saveEdits({
    decided: new Map([
      [first, new Set(['bio'])],
      [second, new Set(['address'])],
    ]),
  });
  await a.readAll();
  const { ix } = await load(a);
  assert.deepEqual([ix.byId.get('zofia').address, ix.byId.get('zofia').bio], ['Nysa', 'Theirs']);
  assert.equal(ix.byId.get('teresa').address, 'Kłodzko', 'their version stays');
});

test(`a person's card is saved whole or not at all`, async () => {
  const s = await start();
  await save(s, 'teresa', {
    patch: { address: 'Opole' },
    account: ' Teresa@X.pl ',
    ops: [
      {
        op: 'add',
        relation: 'partner',
        person: { first_name: 'Karol', last_name: '' },
        kind: 'marriage',
      },
    ],
  });
  let { d, ix } = await load(s);
  const [karol] = ix.partners('teresa');
  await save(s, 'teresa', {
    ops: [{ op: 'add', relation: 'child', person: { first_name: 'Iga', last_name: '' }, other: karol }],
  });
  ({ d, ix } = await load(s));
  const [iga] = ix.children('teresa');
  assert.equal(ix.kind('teresa', karol), 'marriage');
  assert.deepEqual(new Set(ix.parents(iga)), new Set(['teresa', karol]));

  assert.equal(d.access.accounts.teresa, 'teresa@x.pl');
  await assert.rejects(
    save(s, 'zofia', { patch: { address: 'X' }, account: 'teresa@x.pl' }),
    /already belongs to Teresa Klonowska/,
  );
  await assert.rejects(
    save(s, 'zofia', {
      patch: { address: 'X' },
      ops: [{ op: 'add', relation: 'child', existing: 'jan' }],
    }),
    /own ancestor/,
  );
  await save(s, 'teresa', {
    account: '',
    ops: [
      { op: 'unlink', relation: 'partner', x: karol },
      { op: 'unlink', relation: 'child', x: iga },
    ],
  });
  ({ d, ix } = await load(s));
  assert.equal(ix.byId.get('zofia').address, '');
  assert.deepEqual(
    [ix.partners('teresa'), ix.children('teresa'), d.access.accounts.teresa],
    [[], [], undefined],
  );
});

test('a new tree starts with me and saves my account', async () => {
  const s = await start();
  await s.open(await s.create('Nowi'));
  await s.addFirst({ first_name: 'Ala', last_name: 'Nowa' });
  const { d } = await load(s);
  assert.equal(d.access.me, d.people[0].id);
});

test('someone who only views is recognised by their address and changes nothing', async () => {
  const s = await start();
  await save(s, 'ola', { account: 'new@example.com' });
  s.drive.email = 'new@example.com';
  s.drive.files.ours.perms['new@example.com'] = 'reader';
  await s.open('ours');
  const { access } = await s.load();
  assert.deepEqual([access.me, access.canEdit, access.editable.size], ['ola', false, 0]);
  await assert.rejects(remove(s, 'ola'), /only view/);
});

test('an expired sign-in stops the opening instead of looking like a file without access', async () => {
  const s = await start();
  const { drive } = s;
  const read = drive.read.bind(drive);
  const expired = Object.assign(new Error('Sign in again.'), { signedOut: true });
  drive.read = (id, ...rest) => (id === 'jawor' ? Promise.reject(expired) : read(id, ...rest));
  await assert.rejects(s.open(['ours', 'jawor']), expired);
});
