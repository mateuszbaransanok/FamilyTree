import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chain } from './helpers/google.js';
import { packSteps, unpack } from '../js/app/unsaved.js';
import { Store } from '../js/data/store.js';
import { buildIndex } from '../js/family/family-index.js';
import { commitDraft, commitNewPerson } from '../js/person/commit.js';
import { createDraft, draftOf } from '../js/person/draft.js';
import { newDraft } from '../js/person/new-draft.js';

/** The app without the screen. */
async function opened(store) {
  const app = { store, draft: null };
  app.reload = async () => {
    app.data = await store.load();
    app.access = app.data.access;
    app.ix = buildIndex(app.data);
  };
  await app.reload();
  return app;
}

/** What comes back from the browser after the page was closed. */
const closed = ({ store, draft }) => structuredClone({ steps: packSteps(store.steps), draft });

/** The page opened again: everything is read anew. */
async function reopened(s) {
  const store = new Store(s.drive);
  await store.open(s.ids);
  return opened(store);
}

async function start() {
  const { s, mine } = await chain();
  const app = await opened(s);
  const change = async (id, values) => {
    Object.assign(draftOf(app, id).values, values);
    commitDraft(app);
    await app.reload();
  };
  return { s, app, mine, adam: `n2-${mine}`, child: `n1-${mine}`, change };
}

const restore = ({ store }, kept) => {
  const result = unpack(store.shown, kept);
  store.restore(result.steps, result.files);
  return result;
};

test('changes from before the page was closed come back and can be saved', async () => {
  const { s, app, mine, adam, change } = await start();
  await change(adam, { address: 'Opole' });
  const person = { first_name: 'Ola', last_name: 'Nowa', birth_date: '1990' };
  const id = commitNewPerson(app, person, [mine], {});
  await app.reload();
  await change(id, { bio: 'later' });
  const again = await reopened(s);
  assert.equal(again.ix.byId.get(adam).address, '');
  const { lost, steps } = restore(again, closed(app));
  assert.deepEqual([lost, steps.length], [0, 3]);
  await again.store.saveEdits();
  const { ix } = await reopened(s);
  assert.equal(ix.byId.get(adam).address, 'Opole');
  assert.equal(ix.byId.get(id).bio, 'later');
});

test('the open card comes back with what was typed', async () => {
  const { s, app, adam } = await start();
  const draft = draftOf(app, adam);
  draft.values.address = 'Opole';
  draft.newPhotos.photo = 'data:image/png;base64,AA==';
  const again = await reopened(s);
  const back = restore(again, closed(app));
  assert.equal(back.lost, 0);
  again.draft = back.draft;
  assert.equal(commitDraft(again), true);
  assert.equal(again.store.steps[0].card.patch.address, 'Opole');
  assert.match(again.store.steps[0].card.patch.photo, /^data:/);
});

test('the card of someone new gets its own number', async () => {
  const { s, app } = await start();
  app.draft = newDraft(app);
  app.draft.values.first_name = 'Ola';
  const { draft } = restore(await reopened(s), closed(app));
  assert.equal(draft.values.first_name, 'Ola');
  assert.notEqual(draft.id, app.draft.id);
  assert.ok(draft.files instanceof Set);
});

test('what someone else has changed since is asked about on save, not lost', async () => {
  const { s, app, adam, change } = await start();
  await change(adam, { address: 'Opole' });
  const other = await reopened(s);
  Object.assign(draftOf(other, adam).values, { address: 'Lublin' });
  commitDraft(other);
  await other.store.saveEdits();
  const again = await reopened(s);
  assert.equal(restore(again, closed(app)).lost, 0);
  assert.equal((await again.store.load()).byId.get(adam).address, 'Opole');
  await assert.rejects(again.store.saveEdits(), (error) => error.clashes?.length === 1);
});

test('a new person whose save got through is not added again', async () => {
  const { s, app, mine } = await start();
  commitNewPerson(app, { first_name: 'Ola', last_name: 'Nowa', birth_date: '1990' }, [mine], {});
  const kept = closed(app);
  await s.saveEdits();
  const again = await reopened(s);
  const { steps, lost } = restore(again, kept);
  assert.deepEqual([steps.length, lost], [0, 1]);
});

test('changes to someone who is gone are left out, the rest comes back', async () => {
  const { s, app, adam, child, change } = await start();
  await change(adam, { address: 'Opole' });
  await change(child, { address: 'Radom' });
  app.draft = createDraft(app, app.ix.byId.get(adam));
  app.draft.values.bio = 'typed';
  const other = await reopened(s);
  other.store.edit(adam, { onlyRemove: true, out: s.ids }, { person: {}, lines: [] });
  await other.store.saveEdits();
  const { steps, draft, lost } = restore(await reopened(s), closed(app));
  assert.deepEqual([steps.map((step) => step.id), draft, lost], [[child], null, 2]);
});

test('the note about a change is still HTML', async () => {
  const { s, app, adam, change } = await start();
  await change(adam, { address: 'Opole' });
  app.store.steps[0].info.note = Object.assign(Object.create({ toString: () => '<p>x</p>' }), {});
  const { steps } = restore(await reopened(s), closed(app));
  assert.equal(steps[0].info.note.markup, '<p>x</p>');
});
