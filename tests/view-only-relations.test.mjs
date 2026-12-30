import test from 'node:test';
import assert from 'node:assert/strict';
import { buildIndex } from '../js/family/family-index.js';
import { conflictCounts, conflictsOf } from '../js/person/conflicts.js';
import { createDraft, linkedDraft } from '../js/person/draft.js';
import { filesWithOtherKind, keptValues } from '../js/person/kept-values.js';
import { relationEditor } from '../js/person/edit-relations.js';
import { saveNote } from '../js/person/save-notes.js';
import { T, drive, readOnly } from './helpers/google.js';
import { save } from './helpers/save.js';

/** Two files with these trees, the second one view-only. `emails`: of the first person in each. */
async function twoFiles(trees, emails = []) {
  const x = await drive();
  const { s } = x;
  const ids = [];
  for (const [i, tree] of trees.entries()) {
    const accounts = emails[i] ? [{ email: emails[i], person: tree.people[0].id }] : [];
    ids.push(await s.drive.create({ ...tree, accounts, name: i ? 'Theirs' : 'Mine' }));
  }
  readOnly(x, ids[1]);
  const see = async () => {
    await s.open(ids);
    const data = await s.load();
    return { data, ix: buildIndex(data), access: data.access, store: s };
  };
  return { s, see, mine: ids[0] };
}
const byName = ({ data }, name) => data.people.find((p) => p.first_name === name);
const JAN = 'j|Jan|Lis|1980-01-01|M';
const EWA = 'e|Ewa|Lis|1950-01-01|F';

test('an address is changed also when a view-only file keeps the old one, which is then a conflict', async () => {
  const { s, see, mine } = await twoFiles([T([JAN]), T([JAN])], ['old@x.pl', 'old@x.pl']);
  const before = await see();
  const jan = byName(before, 'Jan');
  assert.match(saveNote(before, jan, {}, [mine], 'new@x.pl').toString(), /not be saved in: Theirs/);
  await save(s, jan.id, { account: 'new@x.pl', files: [mine] });
  const after = await see();
  assert.deepEqual(
    conflictsOf(after.data, jan.id)
      .get('account')
      .map(({ value, files }) => [value, files]),
    [
      ['new@x.pl', [0]],
      ['old@x.pl', [1]],
    ],
  );
  assert.equal(conflictCounts(after.data).get(jan.id), 1);
});

test('an address missing in one of the files is not a conflict', async () => {
  const app = await (await twoFiles([T([JAN]), T([JAN])], ['a@x.pl'])).see();
  assert.equal(conflictCounts(app.data).size, 0);
});

test('someone recognised only by the address will be two people after it changes', async () => {
  const trees = [T(['j|Jan|Lis']), T(['j|Jan|Lis'])];
  const { see, mine } = await twoFiles(trees, ['old@x.pl', 'old@x.pl']);
  const app = await see();
  assert.equal(app.data.people.length, 1);
  const note = saveNote(app, byName(app, 'Jan'), {}, [mine], 'new@x.pl').toString();
  assert.match(note, /two separate people/);
});

test('another kind of a relationship warns about the view-only file that keeps the old one, and removing it is not possible there', async () => {
  const tree = T([JAN, EWA], 'e>j');
  const app = await (await twoFiles([tree, tree])).see();
  const [jan, ewa] = ['Jan', 'Ewa'].map((name) => byName(app, name));
  app.store.steps = [];
  const draft = createDraft(app, jan);
  assert.deepEqual(filesWithOtherKind(app, draft, 'parent', ewa.id), []);
  draft.changedKinds.set(`parent ${ewa.id}`, 'step');
  assert.deepEqual(filesWithOtherKind(app, draft, 'parent', ewa.id), [1]);
  const shown = relationEditor(app, draft, 'parent').toString();
  assert.match(shown, /not be saved in: Theirs/);
  assert.match(shown, /data-locked-relation="Theirs"/);
  assert.doesNotMatch(shown, /data-toggle-relation/);
});

test('a linked entry in a view-only file is told about too', async () => {
  const app = await (await twoFiles([T([JAN]), T(['j|Janek|Lis|1980-01-01|M'])])).see();
  app.store.steps = [];
  const draft = linkedDraft(app, createDraft(app, byName(app, 'Jan')), byName(app, 'Janek'));
  assert.deepEqual(keptValues(app.data, draft, 'bio'), []);
  draft.values.bio = 'A note';
  assert.deepEqual(keptValues(app.data, draft, 'bio'), [{ file: 1, value: '' }]);
});

test('joining two entries never gives two biological mothers', async () => {
  const { s } = await drive();
  const people = [JAN, 'k|Jan|Lis|1980-01-01|M', EWA, 'o|Ola|Bak|1952-01-01|F'];
  const id = await s.drive.create({ ...T(people, 'e>j o>k'), name: 'Mine' });
  await s.open([id]);
  const [a, b] = (await s.load()).people.filter((p) => p.first_name === 'Jan');
  await assert.rejects(
    save(s, a.id, { link: { id: b.id, data: a }, files: [id] }),
    /two biological mothers|dwie biologiczne matki/,
  );
});
