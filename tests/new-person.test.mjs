import test from 'node:test';
import assert from 'node:assert/strict';
import { chain } from './helpers/google.js';
import { buildIndex } from '../js/family/family-index.js';
import { copyDraft, isChanged, sameDraft } from '../js/person/draft.js';
import { acceptNew, newChange, newDraft, newTwins } from '../js/person/new-draft.js';
import { firstAnswers, relationTo, relativeFrom, takeAnswer } from '../js/person/relation-fields.js';

/** The app without the screen, with the card of someone new open. */
async function adding(relation, change = {}) {
  const { s, mine } = await chain();
  const app = { store: s, draft: null };
  app.reload = async () => {
    app.data = await s.load();
    app.access = app.data.access;
    app.ix = buildIndex(app.data);
  };
  await app.reload();
  const anchor = app.ix.byId.get(`n2-${mine}`);
  const about = relationTo(app, anchor, relation);
  const answers = { ...firstAnswers(app, about), ...change };
  app.draft = newDraft(app, about, answers);
  return { app, anchor, about, answers };
}

test('a new person joins the tree only once the card is left, as one change', async () => {
  const { app, anchor } = await adding('child');
  const before = app.data.people.length;
  assert.equal(isChanged(app.draft), false);
  assert.equal(newChange(app), null);
  app.draft.values.first_name = 'Zenobia';
  assert.equal(isChanged(app.draft), true);
  const { id, card } = newChange(app);
  assert.equal(app.store.preview(id, card).people.length, before + 1);
  assert.equal(app.store.steps.length, 0);

  await acceptNew(app);
  assert.deepEqual([app.draft, app.store.steps.length, app.data.people.length], [null, 1, before + 1]);
  assert.equal(app.ix.byId.get(app.selected).first_name, 'Zenobia');
  assert.ok(app.ix.parents(app.selected).includes(anchor.id));
});

test('someone who is already in the tree is not added again', async () => {
  const { app } = await adding('child');
  const { child } = { child: app.data.people.find((p) => p.birth_date && p.first_name && p.last_name) };
  Object.assign(app.draft.values, {
    first_name: child.first_name,
    last_name: child.last_name,
    birth_name: child.birth_name || '',
    birth_date: child.birth_date,
    sex: child.sex,
  });
  assert.deepEqual(
    newTwins(app, app.draft).twins.map((p) => p.id),
    [child.id],
  );
  assert.equal(newChange(app), null);
  await assert.rejects(acceptNew(app), /already in the tree/);
  assert.equal(app.store.steps.length, 0);
});

test('undoing brings back an earlier state of the card of someone new', async () => {
  const { app } = await adding('child');
  const earlier = copyDraft(app.draft);
  assert.ok(sameDraft(earlier, app.draft));
  app.draft.files.clear();
  assert.equal(sameDraft(earlier, app.draft), false);
  assert.ok(earlier.files.size > 0);
});

test('the answers about the relation: a step-parent is not a parent of the siblings, and the sex of a parent goes to the card', async () => {
  const { app, about, answers } = await adding('parent', { sex: 'M' });
  assert.equal(app.draft.values.sex, 'M');
  const siblings = { ...answers, children: 'x y' };
  assert.deepEqual(relativeFrom(app, about, siblings).children, ['x', 'y']);
  assert.deepEqual(relativeFrom(app, about, { ...siblings, parentKind: 'step' }).children, []);

  const child = { parentKind: 'biological', other: 'x', otherKind: '' };
  const kinds = (kind) => {
    takeAnswer(child, null, { name: 'parentKind', value: kind });
    return relativeFrom(app, { relation: 'child' }, { children: '', ...child }).otherKind;
  };
  assert.deepEqual(['biological', 'adoptive', 'step'].map(kinds), ['biological', 'adoptive', 'biological']);
});
