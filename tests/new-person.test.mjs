import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanPerson } from '../js/data/tree-format.js';
import { chain } from './helpers/google.js';
import { buildIndex } from '../js/family/family-index.js';
import { copyDraft, isChanged, sameDraft } from '../js/person/draft.js';
import { acceptNew, newChange, likeNew, newDraft } from '../js/person/new-draft.js';
import { groupSteps, linkSummary } from '../js/person/link-summary.js';
import { newRelatives } from '../js/person/new-card.js';
import { firstAnswers, relationTo, relativeFrom, takeAnswer } from '../js/person/relation-fields.js';

/** The app without the screen, with the card of someone new open. */
async function adding(relation, change = {}, others = []) {
  const { s, mine } = await chain();
  const app = { store: s, draft: null };
  app.reload = async () => {
    app.data = await s.load();
    app.access = app.data.access;
    app.ix = buildIndex(app.data);
  };
  await app.reload();
  for (const person of others)
    s.edit(null, { create: { ...cleanPerson({}), ...person }, files: [mine] }, { person: {} });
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

test('someone who is already in the tree gets the relation, and no second entry stays', async () => {
  const iza = { first_name: 'Iza', last_name: 'Kos', birth_date: '1952-01-01', sex: 'F', address: 'Sanok' };
  const { app, anchor } = await adding('partner', {}, [iza]);
  const other = app.data.people.find((p) => p.first_name === 'Iza');
  const before = app.data.people.length;
  Object.assign(app.draft.values, {
    first_name: other.first_name,
    last_name: other.last_name,
    birth_name: other.birth_name,
    birth_date: other.birth_date,
    sex: other.sex,
  });
  assert.deepEqual(
    likeNew(app, app.draft).same.map((p) => p.id),
    [other.id],
  );
  await acceptNew(app);
  assert.equal(app.data.people.length, before);
  const { store } = app;
  assert.ok(store.steps.at(-1).info.linked.includes(other.id));
  const { person, names } = linkSummary(store, groupSteps(store.steps).at(-1));
  assert.deepEqual([person.first_name, names.length], ['Iza', 2], 'without the relative');
  assert.ok(app.ix.partners(app.selected).includes(app.data.canon(anchor.id)));
  assert.equal(app.data.differences.length, 0, 'what was not typed comes from the other entry');
});

test('an ancestor cannot be added as a child', async () => {
  const { app, anchor } = await adding('parent');
  const [child] = app.ix.children(anchor.id).map((id) => app.ix.byId.get(id));
  Object.assign(app.draft.values, {
    first_name: child.first_name,
    last_name: child.last_name,
    birth_name: child.birth_name,
    birth_date: child.birth_date,
    sex: child.sex,
  });
  await assert.rejects(acceptNew(app), /cannot have this relation/);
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

test('the card of someone new has the relatives they will get', async () => {
  for (const relation of ['child', 'partner', 'parent']) {
    const { app, anchor, about, answers } = await adding(relation);
    const lists = newRelatives(app, app.draft);
    const selected = relativeFrom(app, about, answers);
    const opposite = { child: 'parent', partner: 'partner', parent: 'child' }[relation];
    assert.equal(lists[opposite][0][0], anchor.id);
    const all = [anchor.id, selected.other, selected.spouse, ...selected.children].filter(Boolean);
    assert.deepEqual(
      Object.values(lists)
        .flat()
        .map(([id]) => id)
        .sort(),
      all.sort(),
    );
  }
  assert.deepEqual(newRelatives({}, {}), { child: [], partner: [], parent: [] });
});
