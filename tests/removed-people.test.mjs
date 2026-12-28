import test from 'node:test';
import assert from 'node:assert/strict';
import { drive, T } from './helpers/google.js';
import { buildIndex } from '../js/family/family-index.js';
import { changeMarks, commitDraft } from '../js/person/commit.js';
import { draftOf, isDirty } from '../js/person/draft.js';
import {
  removalDraft,
  removedPeople,
  removedRelatives,
  withDraftRemoval,
  withRemovedPeople,
} from '../js/person/removed-people.js';

/** Me, my parents Adam and Ewa, and Adam's father Jan. */
async function family() {
  const { s } = await drive();
  const file = await s.drive.create({
    ...T(
      [
        'a|Ja|Lis|1979-01-01|M',
        'b|Adam|Lis|1950-01-01|M',
        'c|Ewa|Lis|1952-01-01|F',
        'd|Jan|Lis|1920-01-01|M',
      ],
      'b>a c>a d>b',
    ),
    name: 'Mine',
  });
  await s.open([file]);
  const app = { store: s, draft: null };
  const reload = async () => {
    app.data = await s.load();
    app.access = app.data.access;
    app.ix = buildIndex(app.data);
    app.removed = removedPeople(s, app.data);
  };
  await reload();
  const [me, adam, ewa, jan] = [1, 2, 3, 4].map((n) => `n${n}-${file}`);
  const commit = async () => {
    commitDraft(app);
    await reload();
  };
  const remove = async (id) => {
    app.draft = removalDraft(app, id, [file]);
    await commit();
  };
  const drawn = (data = app.data) => withRemovedPeople(data, withDraftRemoval(app, data));
  return { app, s, file, reload, commit, remove, drawn, me, adam, ewa, jan };
}
const shapeOf = ({ people, parentChild }) => [
  people.map((p) => p.id),
  parentChild.map((l) => `${l.parent_id}>${l.child_id}`).sort(),
];

test('a removed person stays in the drawn tree in the same place, and only there', async () => {
  const { app, s, file, remove, drawn, me, adam, jan } = await family();
  const before = shapeOf(app.data);
  assert.equal(drawn(), app.data, 'with nobody removed nothing is counted again');

  app.draft = removalDraft(app, adam, [file]);
  const live = s.preview(adam, { onlyRemove: true, out: [file] });
  assert.deepEqual(shapeOf(drawn(live)), before, 'while the card is still open');
  app.draft = null;

  await remove(adam);
  await remove(jan);
  assert.deepEqual(shapeOf(drawn()), before, 'also when two relatives are removed');
  assert.deepEqual([app.data.people.length, app.ix.byId.has(adam)], [2, false]);
  assert.deepEqual(
    removedRelatives(app, me, 'parent').map((p) => p.id),
    [adam],
  );
  assert.equal(changeMarks(app).has(adam), false);
});

test('a removed person opens again taken out of its files, and the later changes stay', async () => {
  const { app, s, file, reload, commit, remove, me, adam, ewa, jan } = await family();
  await remove(adam);
  draftOf(app, ewa).values.address = 'Opole';
  await commit();
  s.takeBack(app.removed.get(adam).step);
  await reload();
  app.draft = removalDraft(app, adam, [file]);
  assert.deepEqual([app.removed.size, s.steps.length, isDirty(app)], [0, 1, true]);
  assert.equal(app.data.byId.get(ewa).address, 'Opole');
  assert.deepEqual([app.ix.parents(me), app.ix.parents(adam)], [[adam, ewa], [jan]]);

  app.draft.removeFrom.delete(file);
  app.draft.saveTo.add(file);
  assert.equal(isDirty(app), false, 'restoring leaves nothing to save');
  await s.saveEdits();
  assert.equal((await s.load()).people.length, 4);
});

test('someone new never gets the ID of a removed person', async () => {
  const { app, s, file, reload, remove, drawn, me, jan } = await family();
  await remove(jan);
  const id = s.edit(
    me,
    { ops: [{ op: 'add', relation: 'child', person: { first_name: 'Ola' } }], files: [file] },
    {
      person: {},
    },
  );
  await reload();
  assert.equal(id, me);
  assert.deepEqual([app.removed.has(jan), drawn().people.length], [true, 5]);
});

test('a removed person whose place someone else has taken cannot come back, and nothing changes', async () => {
  const { app, s, file, reload, remove, drawn, me, adam, ewa } = await family();
  await remove(adam);
  const person = { first_name: 'Piotr', last_name: 'Kos' };
  s.edit(me, { ops: [{ op: 'add', relation: 'parent', person }], files: [file] }, { person: {} });
  await reload();
  const steps = [...s.steps];
  assert.throws(() => s.takeBack(app.removed.get(adam).step), /two biological parents|dwoje/);
  assert.deepEqual(s.steps, steps);
  const ix = buildIndex(drawn());
  assert.ok(ix.byId.has(adam));
  assert.equal(ix.parents(me).length, 2);
  assert.ok(!ix.parents(me).includes(adam) && ix.parents(me).includes(ewa));
});
