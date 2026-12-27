import test from 'node:test';
import assert from 'node:assert/strict';
import { chain } from './helpers/google.js';
import { EditHistory } from '../js/app/edit-history.js';
import { commitDraft } from '../js/person/commit.js';
import { copyDraft, draftOf, isTouched } from '../js/person/draft.js';
import { buildIndex } from '../js/family/family-index.js';

/** The app without the screen: `act` changes the open card, `go` moves on to another card. */
async function editor() {
  const { s, mine } = await chain();
  const app = { store: s, draft: null };
  const reload = async () => {
    app.data = await s.load();
    app.access = app.data.access;
    app.ix = buildIndex(app.data);
  };
  await reload();
  const history = new EditHistory(s.shown);
  const record = (action) =>
    history.record(
      {
        steps: [...s.steps],
        files: s.shown,
        draft: isTouched(app.draft) ? copyDraft(app.draft) : null,
        about: [app.draft?.id ?? app.selected],
      },
      action,
    );
  const go = async (id) => {
    if (app.draft && commitDraft(app)) await reload();
    app.draft = null;
    record();
    app.selected = id;
    draftOf(app, id);
  };
  const act = (change, action = {}) => {
    change(app.draft);
    record(action);
  };
  const show = async ({ steps, files, draft, about }) => {
    s.restore(steps, files);
    app.draft = draft && copyDraft(draft);
    await reload();
    return [about[0], draft?.values.address, draft?.values.bio, steps.length];
  };
  return {
    app,
    history,
    go,
    act,
    adam: `n2-${mine}`,
    father: `n1-${mine}`,
    undo: () => show(history.undo()),
    redo: () => show(history.redo()),
  };
}
const type = (field, text) => (draft) => {
  draft.values[field] = text;
};

test('undo takes back one action at a time, also after moving on to another card', async () => {
  const { app, history, go, act, undo, redo, adam, father } = await editor();
  await go(adam);
  act(type('address', 'Opole'));
  act(type('bio', 'x'));
  await go(father);
  act(type('address', 'Nysa'));
  assert.equal(app.store.steps.length, 1);

  assert.deepEqual(await undo(), [father, undefined, undefined, 1]);
  assert.deepEqual((await undo()).slice(0, 4), [adam, 'Opole', '', 0], 'the card opens again');
  assert.deepEqual(await undo(), [adam, undefined, undefined, 0]);
  assert.equal(history.past.length, 0);

  assert.deepEqual(await redo(), [adam, 'Opole', '', 0]);
  assert.deepEqual(await redo(), [adam, undefined, undefined, 1]);
  assert.equal(app.data.byId.get(adam).bio, 'x');
  assert.deepEqual(await redo(), [father, 'Nysa', '', 1]);
  assert.equal(history.future.length, 0);
});

test('typing in one field is one action, and a new action ends redoing', async () => {
  const { history, go, act, undo, adam } = await editor();
  await go(adam);
  const typing = {};
  for (const text of ['O', 'Op', 'Opole']) act(type('address', text), typing);
  act(type('bio', 'x'));
  assert.equal(history.past.length, 2);
  assert.deepEqual(await undo(), [adam, 'Opole', '', 0]);
  await undo();
  assert.equal(history.future.length, 2);
});

test('typing that changes nothing in the end leaves nothing to undo', async () => {
  const { app, history, go, act, adam, father } = await editor();
  await go(adam);
  const typing = {};
  const { address } = app.draft.values;
  act(type('address', 'O'), typing);
  act(type('address', address), typing);
  assert.equal(history.past.length, 0);
  act((draft) => draft.saveTo.clear());
  assert.equal(history.past.length, 1, 'choosing files is an action too');
  await go(father);
  assert.equal(history.past.length, 0, 'without other changes it came to nothing');
});
