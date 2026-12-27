import test from 'node:test';
import assert from 'node:assert/strict';
import { chain } from './helpers/google.js';
import { dataWithDraft } from '../js/app/live-tree.js';
import { buildIndex } from '../js/family/family-index.js';
import { draftOf } from '../js/person/draft.js';

test('the tree shows the changes in the open card, and the files stay as they were', async () => {
  const { s, mine } = await chain();
  const [me, father] = [`n1-${mine}`, `n2-${mine}`];
  const data = await s.load();
  const app = { store: s, data, access: data.access, ix: buildIndex(data), draft: null };
  assert.equal(dataWithDraft(app), data, 'without a draft nothing is counted again');
  const draft = draftOf(app, me);
  const files = s.shown;

  draft.values.first_name = 'Leon';
  assert.deepEqual(app.ix.parents(me), [father]);
  draft.removedRelations.add(`parent ${father}`);
  const live = dataWithDraft(app);
  assert.equal(live.byId.get(live.canon(me)).first_name, 'Leon');
  assert.deepEqual(buildIndex(live).parents(live.canon(me)), []);

  draft.values.birth_date = '19';
  assert.equal(dataWithDraft(app), null, 'a half-typed date is not ready to be shown');

  assert.deepEqual([s.steps.length, s.shown === files], [0, true]);
  assert.notEqual(data.byId.get(me).first_name, 'Leon');
});
