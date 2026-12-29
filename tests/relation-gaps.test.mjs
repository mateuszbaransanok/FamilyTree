import test from 'node:test';
import assert from 'node:assert/strict';
import { collectChanges } from '../js/person/changes.js';
import { conflictCounts } from '../js/person/conflicts.js';
import { createDraft } from '../js/person/draft.js';
import { cleanTree } from '../js/data/tree-format.js';
import { load } from './helpers/fake-files.js';
import { T, drive, who } from './helpers/google.js';
import { save } from './helpers/save.js';

const PEOPLE = ['a|Jan|Lis|1950|M', 'b|Ola|Lis|1980|F', 'c|Piotr|Lis|1920|M'];

/** Each file is [people, links]. */
async function open(...trees) {
  const { s } = await drive();
  const ids = [];
  for (const [i, tree] of trees.entries())
    ids.push(await s.drive.create(cleanTree({ ...T(...tree), name: `File ${i + 1}` })));
  await s.open(ids);
  return { s, ids };
}
const gaps = async (s) => {
  const d = await s.load();
  const name = (id) => d.byId.get(id).first_name;
  return d.relationGaps.map((gap) => [name(gap.a), name(gap.b), gap.files]);
};

test('a relation that only one of the files has is shown and marked on both people', async () => {
  const { s } = await open([PEOPLE, 'a>b c>a'], [PEOPLE.slice(0, 2)]);
  const { d, ix } = await load(s);
  const [jan, ola] = [await who(s, 'Jan'), await who(s, 'Ola')];
  assert.deepEqual(ix.children(jan), [ola], 'by default the relations of all files add up');
  assert.deepEqual(
    await gaps(s),
    [['Jan', 'Ola', [1]]],
    'Piotr is not in the other file, so nothing is missing there',
  );
  assert.deepEqual(
    [...conflictCounts(d)].sort(),
    [
      [jan, 1],
      [ola, 1],
    ].sort(),
  );
});

test('keeping writes the relation to every file, and removing takes it out', async () => {
  const kept = await open([PEOPLE, 'a>b'], [PEOPLE]);
  const jan = await who(kept.s, 'Jan');
  const ola = await who(kept.s, 'Ola');
  const { d, ix } = await load(kept.s);
  const app = { store: kept.s, data: d, ix, access: d.access };
  const draft = createDraft(app, d.byId.get(jan));
  draft.keptRelations.add(`child ${ola}`);
  const { card, lines } = collectChanges(app, draft);
  assert.deepEqual([card.ops, lines.length], [[{ op: 'keep', relation: 'child', x: ola }], 1]);
  await save(kept.s, jan, card);
  assert.deepEqual([await gaps(kept.s), (await load(kept.s)).ix.children(jan)], [[], [ola]]);

  const removed = await open([PEOPLE, 'a>b'], [PEOPLE]);
  const id = await who(removed.s, 'Jan');
  const x = await who(removed.s, 'Ola');
  await save(removed.s, id, { files: removed.ids, ops: [{ op: 'unlink', relation: 'child', x }] });
  assert.deepEqual([await gaps(removed.s), (await load(removed.s)).ix.children(id)], [[], []]);
});

test('after a change of the name in one file each entry has the family of its own file', async () => {
  const { s, ids } = await open([[...PEOPLE, 'd|Bez|Lis'], 'a>b c>a a>d'], [PEOPLE.slice(0, 2), 'a>b']);
  const jan = await who(s, 'Jan');
  await save(s, jan, { patch: { first_name: 'Janusz' }, files: [ids[1]] });
  const names = ({ d, ix }, id) =>
    [ix.children(id), ix.parents(id)].map((list) => list.map((x) => d.byId.get(x).first_name));
  const now = await load(s);
  const janusz = await who(s, 'Janusz');
  assert.deepEqual(names(now, jan), [['Ola', 'Bez'], ['Piotr']]);
  assert.deepEqual(names(now, janusz), [['Ola'], []]);
});

test('a person copied to another file and then renamed in both stays one person', async () => {
  const { s, ids } = await open([PEOPLE, 'a>b c>a'], [['z|Ewa|Kot|1900|F']]);
  const jan = await who(s, 'Jan');
  s.edit(jan, { patch: {}, ops: [], files: ids }, {});
  s.edit(jan, { patch: { first_name: 'Janusz' }, ops: [], files: ids }, {});
  await s.saveEdits();
  await s.open(ids);
  const { d, ix } = await load(s);
  assert.deepEqual([d.people.length, d.byId.get(d.canon(jan)).sources], [4, [0, 1]]);
  assert.deepEqual([ix.parents(jan).length, ix.children(jan).length], [1, 1]);
});
