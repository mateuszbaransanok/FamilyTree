import test from 'node:test';
import assert from 'node:assert/strict';
import { conflictsOf } from '../js/person/conflicts.js';
import { keptValues } from '../js/person/kept-values.js';
import { saveNote } from '../js/person/save-notes.js';
import { H, chain, readOnly } from './helpers/google.js';
import { save } from './helpers/save.js';

/** Zofia in three files with a place of birth in each, the third one view-only. */
async function zofiaIn(...towns) {
  const x = await chain();
  const { s, mine, cousin, wife, tab } = x;
  const place = (file, row) => tab(file, 'people')[row];
  for (const [i, file] of [mine, cousin, wife].entries()) {
    const row = Array(place(file, 0).length).fill('');
    const data = {
      id: 90,
      first_name: 'Zofia',
      last_name: 'Wrona',
      birth_date: '1950',
      birth_place: towns[i],
    };
    for (const [key, value] of Object.entries(data)) row[H(key)] = value;
    tab(file, 'people').push(row);
  }
  readOnly(x, wife);
  await s.open([mine, cousin, wife]);
  const see = async () => {
    const data = await s.load();
    return { data, p: data.people.find(({ first_name: name }) => name === 'Zofia') };
  };
  return { s, see, own: [mine, cousin] };
}

const draftOf = (p, values, resolved = []) => ({
  base: p,
  initial: { ...p },
  values: { ...p, ...values },
  newPhotos: {},
  resolved: new Set(resolved),
});

test('with three files, one of them view-only, the value of the second one goes to the first, and the third stays different', async () => {
  const { s, see, own } = await zofiaIn('Sanok', 'Krosno', 'Lesko');
  const groups = ({ data, p }) =>
    conflictsOf(data, p.id)
      .get('birth_place')
      .map(({ value, files }) => [value, files]);
  const before = await see();
  assert.deepEqual(groups(before), [
    ['Sanok', [0]],
    ['Krosno', [1]],
    ['Lesko', [2]],
  ]);
  const { data, p } = before;
  const kept = (values, resolved) =>
    keptValues(data, draftOf(p, values, resolved), conflictsOf(data, p.id), 'birth_place');
  assert.deepEqual(kept({}), [], 'nothing is chosen yet');
  assert.deepEqual(kept({ birth_place: 'Krosno' }), [{ file: 2, value: 'Lesko' }]);
  assert.deepEqual(kept({}, ['birth_place']), [{ file: 2, value: 'Lesko' }], 'the one shown now, clicked');
  assert.deepEqual(kept({ birth_place: 'Lesko' }), [], 'the same as in the view-only file');

  const patch = { birth_place: 'Krosno' };
  assert.match(saveNote({ data }, p, patch, own).toString(), /not be saved in: .*no rights/s);
  await save(s, p.id, { patch, files: own });
  const after = await see();
  assert.equal(after.p.birth_place, 'Krosno');
  assert.deepEqual(groups(after), [
    ['Krosno', [0, 1]],
    ['Lesko', [2]],
  ]);
});

test('changing what the files agree on warns too, when one of them is view-only', async () => {
  const { see, own } = await zofiaIn('Sanok', 'Sanok', 'Sanok');
  const { data, p } = await see();
  const none = new Map();
  assert.deepEqual(keptValues(data, draftOf(p, {}), none, 'birth_place'), []);
  assert.deepEqual(keptValues(data, draftOf(p, { birth_place: 'Lesko' }), none, 'birth_place'), [
    { file: 2, value: 'Sanok' },
  ]);
  assert.match(saveNote({ data }, p, { birth_place: 'Lesko' }, own).toString(), /not be saved in: /);
});

test('a death turned on and off again changes nothing, and one without a date still differs from a file without it', async () => {
  const { see } = await zofiaIn('Sanok', 'Sanok', 'Sanok');
  const { data, p } = await see();
  const kept = (values) =>
    keptValues(data, draftOf({ ...p, deceased: false }, values), new Map(), 'death').map(({ file }) => file);
  assert.deepEqual(kept({ deceased: false, death_date: '1999' }), []);
  assert.deepEqual(kept({ deceased: true }), [2]);
  assert.deepEqual(kept({ deceased: true, death_date: '1999' }), [2]);
});
