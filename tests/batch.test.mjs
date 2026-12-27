import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './helpers/fake-files.js';
import { cell, chain, who } from './helpers/google.js';
import { changeCount, changeMarks } from '../js/person/commit.js';

/** Records how many times the site sent each file. */
function countWrites(s) {
  const written = [];
  const write = s.drive.write.bind(s.drive);
  s.drive.write = (id, tree) => {
    written.push(id);
    return write(id, tree);
  };
  return written;
}

const child = (first_name, more) => ({ op: 'add', relation: 'child', person: { first_name }, ...more });
const byName = (d, name) => d.people.find((p) => p.first_name === name);

test('changes to many people show right away, and each file is saved once', async () => {
  const x = await chain();
  const { s, mine, cousin } = x;
  const written = countWrites(s);
  const adam = `n2-${mine}`;
  await s.load();
  s.edit(adam, { patch: { address: 'Opole' }, files: [mine, cousin] }, {});
  s.edit(adam, { files: [mine], ops: [child('Leon')] }, {});
  let d = await s.load();
  const leon = byName(d, 'Leon').id;
  s.edit(leon, { patch: { address: 'Nysa' } }, {});
  s.edit(leon, { ops: [child('Iga')] }, {});
  d = await s.load();
  assert.deepEqual([d.byId.get(adam).address, d.byId.get(leon).address], ['Opole', 'Nysa']);
  assert.deepEqual([written, cell(x, mine, 2, 'residence')], [[], ''], 'nothing has changed on Drive yet');

  await s.saveEdits();
  assert.deepEqual(written, [mine, cousin]);
  await s.open(x.all);
  const { ix } = await load(s);
  assert.deepEqual(ix.children(leon), [await who(s, 'Iga')]);
  assert.deepEqual([cell(x, mine, 2, 'residence'), cell(x, cousin, 1, 'residence')], ['Opole', 'Opole']);
});

test('discarding takes back all changes', async () => {
  const { s, mine } = await chain();
  const written = countWrites(s);
  const adam = `n2-${mine}`;
  const address = async () => (await s.load()).byId.get(adam).address;
  const before = await address();
  s.edit(adam, { patch: { address: 'Opole' }, files: [mine] }, {});
  s.edit(adam, { patch: { address: 'Nysa' }, files: [mine] }, {});
  assert.equal(await address(), 'Nysa');
  s.discardEdits();
  assert.deepEqual([await address(), s.steps, written], [before, [], []]);
});

test('a new person counts as a change at once and is marked differently from edited ones', async () => {
  const { s, mine } = await chain();
  const adam = `n2-${mine}`;
  const app = { store: s, data: await s.load(), draft: null };
  s.edit(adam, { files: [mine], ops: [child('Leon')] }, { touched: [] });
  app.data = await s.load();
  const leon = byName(app.data, 'Leon').id;
  assert.deepEqual([changeCount(app), [...changeMarks(app)]], [1, [[leon, 'new']]]);
  s.edit(adam, { patch: { address: 'Nysa' }, files: [mine] }, {});
  app.data = await s.load();
  assert.deepEqual([changeCount(app), changeMarks(app).get(app.data.canon(adam))], [2, 'edited']);
  s.discardEdits();
  app.data = await s.load();
  assert.deepEqual([changeCount(app), changeMarks(app).size], [0, 0]);
});

test('a new person gets a different number when someone added theirs in the meantime', async () => {
  const x = await chain();
  const { s, mine } = x;
  const adam = `n2-${mine}`;
  await s.load();
  s.edit(adam, { files: [mine], ops: [child('Leon')] }, {});
  const leon = byName(await s.load(), 'Leon').id;
  s.edit(leon, { ops: [child('Iga')] }, {});

  const { Store } = await import('../js/data/store.js');
  const other = new Store(s.drive);
  await other.open(mine);
  await other.load();
  other.edit(adam, { files: [mine], ops: [child('Other')] }, {});
  await other.saveEdits();

  const renamed = await s.saveEdits();
  assert.notEqual(renamed.get(leon), leon);
  await s.open(x.all);
  const { d, ix } = await load(s);
  assert.equal(byName(d, 'Other').id, leon);
  assert.deepEqual(ix.children(leon), [], 'the child goes to the right person');
  assert.deepEqual(ix.children(renamed.get(leon)), [byName(d, 'Iga').id]);
});

test('a change that cannot be repeated saves nothing and can be skipped', async () => {
  const x = await chain();
  const { s, mine, cousin } = x;
  const written = countWrites(s);
  const [me, adam] = [`n1-${mine}`, `n2-${mine}`];
  await s.load();
  s.edit(me, { patch: { address: 'Opole' }, files: [mine] }, {});
  s.edit(adam, { patch: { address: 'Nysa' }, files: [mine] }, {});

  const { Store } = await import('../js/data/store.js');
  const other = new Store(s.drive);
  await other.open([mine, cousin]);
  await other.load();
  other.edit(adam, { onlyRemove: true, out: [mine, cousin] }, {});
  await other.saveEdits();
  written.length = 0;

  let failed;
  await assert.rejects(s.saveEdits(), (error) => {
    failed = error.step;
    return failed === s.steps[1];
  });
  assert.deepEqual([written, s.steps.length], [[], 2]);
  await s.saveEdits({ skipped: new Set([failed]) });
  assert.deepEqual([written, cell(x, mine, 1, 'residence')], [[mine], 'Opole']);
});
