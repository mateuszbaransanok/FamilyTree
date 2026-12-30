// What the site suggests about relatives, and what it says before a removal.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildIndex } from '../js/family/family-index.js';
import { removalLines } from '../js/person/changes.js';
import { draftChange } from '../js/person/commit.js';
import { conflictCounts, parentProblems } from '../js/person/conflicts.js';
import { createDraft, extraParents, removeEverywhere } from '../js/person/draft.js';
import { likelyShared } from '../js/person/relations.js';
import { T, drive } from './helpers/google.js';

async function open(...trees) {
  const { s } = await drive();
  const ids = [];
  for (const [name, tree] of trees) ids.push(await s.drive.create({ ...tree, name }));
  await s.open(ids);
  const data = await s.load();
  return { store: s, data, access: data.access, ix: buildIndex(data) };
}
const idOf = ({ data }, name) => data.people.find((p) => p.first_name === name).id;

test('a new parent is suggested only for siblings who share a biological parent', () => {
  const people = ['dorota', 'nina', 'lilka', 'ola'].map((id) => ({ id, first_name: id }));
  const link = (child_id, kind) => ({ parent_id: 'dorota', child_id, kind });
  const ix = buildIndex({
    people,
    parentChild: [link('nina', 'biological'), link('ola', 'biological'), link('lilka', 'adoptive')],
    partnerships: [],
  });
  assert.deepEqual(likelyShared(ix, 'lilka', 'parent', ['nina', 'ola']), [], 'an adopted child');
  assert.deepEqual(likelyShared(ix, 'nina', 'parent', ['ola']), ['ola']);
  assert.deepEqual(likelyShared(ix, 'dorota', 'partner', ['nina', 'ola']), [], 'a new partner');
});

test('a removal names every file the person disappears from', async () => {
  const tree = T(['a|Jan|Lis|1950|M', 'b|Ola|Lis|1980|F'], 'a>b');
  const app = await open(['Mine', tree], ['Uncle', tree]);
  app.draft = createDraft(app, app.ix.byId.get(idOf(app, 'Jan')));
  removeEverywhere(app.data, app.draft);
  const { info } = draftChange(app);
  assert.deepEqual(
    info.lines.map((line) => line.text),
    ['Person will be removed from file: Mine', 'Person will be removed from file: Uncle'],
  );
  assert.equal(info.files, 'Mine, Uncle');

  const single = await open(['Mine', tree]);
  const draft = createDraft(single, single.ix.byId.get(idOf(single, 'Jan')));
  removeEverywhere(single.data, draft);
  assert.deepEqual(
    removalLines(single, draft).map((line) => line.text),
    ['Person removed'],
  );
});

test('two mothers who differ are two people, and the child has an error', async () => {
  const tree = (year) => T(['a|Darek|Lis|1975|M', 'b|Marian|Lis|1948|M', `c|Gosia|Lis|${year}|F`], 'b>a c>a');
  const app = await open(['Mine', tree(1950)], ['Uncle', tree(1953)]);
  assert.equal(app.data.people.filter((p) => p.first_name === 'Gosia').length, 2);
  assert.deepEqual(parentProblems(app, idOf(app, 'Darek')), [
    { title: 'Two biological mothers', people: ['Mine: Gosia Lis (b. 1950)', 'Uncle: Gosia Lis (b. 1953)'] },
  ]);
});

test('two mothers are an error also without a father, and a second one cannot be added', async () => {
  const people = ['a|Darek|Lis|1975|M', 'b|Gosia|Lis|1950|F', 'c|Ewa|Lis|1951|F'];
  const app = await open(['Mine', T(people, 'b>a c>a')]);
  const darek = idOf(app, 'Darek');
  assert.deepEqual(parentProblems(app, darek), [
    { title: 'Two biological mothers', people: ['Gosia Lis (b. 1950)', 'Ewa Lis (b. 1951)'] },
  ]);
  assert.equal(conflictCounts(app.data).get(darek), 1);
  assert.deepEqual(
    parentProblems(app, darek, (parent) => parent !== idOf(app, 'Ewa')),
    [],
    'once one is removed in the card',
  );

  const draft = createDraft(app, app.ix.byId.get(darek));
  assert.equal(extraParents(app.ix, draft), 1);
  draft.changedKinds.set(`parent ${idOf(app, 'Ewa')}`, 'adoptive');
  assert.equal(extraParents(app.ix, draft), 0);

  const one = await open(['Mine', T(people, 'b>a')]);
  const add = (parentKind) =>
    one.store.edit(
      idOf(one, 'Darek'),
      {
        ops: [{ op: 'add', relation: 'parent', existing: idOf(one, 'Ewa'), parentKind }],
        files: [one.data.files[0].id],
      },
      {},
    );
  assert.throws(() => add('biological'), /Darek Lis already has a biological mother/);
  add('adoptive');
});
