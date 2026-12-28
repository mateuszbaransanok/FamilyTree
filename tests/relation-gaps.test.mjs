import test from 'node:test';
import assert from 'node:assert/strict';
import { collectChanges } from '../js/person/changes.js';
import { conflictCounts } from '../js/person/conflicts.js';
import { createDraft } from '../js/person/draft.js';
import { saveNote } from '../js/person/save-notes.js';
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

test('keeping writes the relation to the ticked files, and removing takes it out', async () => {
  const kept = await open([PEOPLE, 'a>b'], [PEOPLE]);
  const jan = await who(kept.s, 'Jan');
  const ola = await who(kept.s, 'Ola');
  const { d, ix } = await load(kept.s);
  const app = { data: d, ix, access: d.access };
  const draft = createDraft(app, d.byId.get(jan));
  draft.keptRelations.add(`child ${ola}`);
  const { card, lines } = collectChanges(app, draft);
  assert.deepEqual([card.ops, lines.length], [[{ op: 'keep', relation: 'child', x: ola }], 1]);
  draft.saveTo.delete(kept.ids[1]);
  assert.deepEqual(collectChanges(app, draft).card.ops, [], 'the file without the relation is not ticked');
  await save(kept.s, jan, card);
  assert.deepEqual([await gaps(kept.s), (await load(kept.s)).ix.children(jan)], [[], [ola]]);

  const removed = await open([PEOPLE, 'a>b'], [PEOPLE]);
  const id = await who(removed.s, 'Jan');
  const x = await who(removed.s, 'Ola');
  await save(removed.s, id, { files: removed.ids, ops: [{ op: 'unlink', relation: 'child', x }] });
  assert.deepEqual([await gaps(removed.s), (await load(removed.s)).ix.children(id)], [[], []]);
});

test('an entry that separates after a change of the name keeps parents and children', async () => {
  const { s, ids } = await open([[...PEOPLE, 'd|Bez|Lis'], 'a>b c>a a>d'], [PEOPLE.slice(0, 1)]);
  const jan = await who(s, 'Jan');
  const before = await s.load();
  const note = saveNote(
    { data: before, access: before.access },
    before.byId.get(jan),
    { first_name: 'Janusz' },
    { saveTo: new Set([ids[1]]), removeFrom: new Set() },
  ).toString();
  assert.match(note, /two separate people.*Only one of them will keep: Bez Lis/s);
  const saved = await save(s, jan, { patch: { first_name: 'Janusz' }, files: [ids[1]] });
  const { d, ix } = await load(s);
  const names = (list) => list.map((personId) => d.byId.get(personId).first_name);
  assert.equal(d.byId.get(d.canon(saved)).first_name, 'Janusz', 'the changed entry stays open');
  assert.deepEqual([names(ix.children(saved)), names(ix.parents(saved))], [['Ola'], ['Piotr']]);
  assert.deepEqual([names(ix.children(jan)), names(ix.parents(jan))], [['Ola', 'Bez'], ['Piotr']]);
  assert.deepEqual(await gaps(s), []);
});

test('a person copied to another file and then renamed in the first one keeps the family in both', async () => {
  const { s, ids } = await open([PEOPLE, 'a>b c>a'], [['z|Ewa|Kot|1900|F']]);
  const jan = await who(s, 'Jan');
  s.edit(jan, { patch: {}, ops: [], files: ids }, {});
  const d = await s.load();
  const files = { saveTo: new Set([ids[0]]), removeFrom: new Set() };
  const note = saveNote({ data: d, access: d.access }, d.byId.get(jan), { first_name: 'Janusz' }, files);
  assert.match(note.toString(), /also be added to: File 2/);
  s.edit(jan, { patch: { first_name: 'Janusz' }, ops: [], files: [ids[0]] }, {});
  await s.saveEdits();
  const now = await load(s);
  const names = (list) => list.map((id) => now.d.byId.get(id).first_name);
  for (const name of ['Jan', 'Janusz']) {
    const id = await who(s, name);
    assert.deepEqual([names(now.ix.parents(id)), names(now.ix.children(id))], [['Piotr'], ['Ola']], name);
  }
  await s.open([ids[1]]);
  const alone = await load(s);
  assert.equal(alone.ix.children(await who(s, 'Jan')).length, 1, 'also when that file is open alone');
});

test('the confirmation lists children who would get a third biological parent', async () => {
  const { s, ids } = await open([[...PEOPLE, 'd|Ewa|Lis|1952|F'], 'a>b d>b'], [PEOPLE.slice(0, 1)]);
  const d = await s.load();
  const jan = d.byId.get(await who(s, 'Jan'));
  const files = { saveTo: new Set([ids[1]]), removeFrom: new Set() };
  assert.match(
    saveNote({ data: d, access: d.access }, jan, { first_name: 'Janusz' }, files).toString(),
    /only with one of them: Ola Lis/,
  );
});

test('a relation removed in the same save does not come back, and an entry that joins someone else brings no family', async () => {
  const first = await open([PEOPLE, 'a>b c>a'], [PEOPLE.slice(0, 1)]);
  const jan = await who(first.s, 'Jan');
  const x = await who(first.s, 'Ola');
  const patch = { first_name: 'Janusz' };
  const ops = [{ op: 'unlink', relation: 'child', x }];
  const saved = await save(first.s, jan, { patch, files: [first.ids[1]], ops });
  const { ix } = await load(first.s);
  assert.deepEqual([ix.children(saved), ix.children(jan)], [[], [x]]);

  const second = await open([PEOPLE, 'a>b'], [PEOPLE.slice(0, 1)], [['a|Janusz|Lis|1950|M']]);
  await save(second.s, await who(second.s, 'Jan'), { patch, files: [second.ids[1]] });
  const now = await load(second.s);
  const janusz = await who(second.s, 'Janusz');
  assert.deepEqual([now.d.byId.get(janusz).sources, now.ix.children(janusz)], [[1, 2], []]);
});
