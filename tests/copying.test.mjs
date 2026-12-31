import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanTree } from '../js/data/tree-format.js';
import { conflictCounts } from '../js/person/conflicts.js';
import { drive, T } from './helpers/google.js';

test('copying people to a file: together with relationships, and they stay in the old one', async () => {
  const x = await drive();
  const { s } = x;
  const make = (name, t) => s.drive.create(cleanTree({ ...t, name }));
  const a = await make(
    'A',
    T(['a|Jan|Lis|1950-01-01', 'b|Ewa|Lis|1980-01-01', 'c|Ola|Lis|2005-01-01', 'd|Bez|Roku'], 'a>b b>c'),
  );
  const b = await make('B', T(['a|Jan|Lis|1950-01-01']));
  await s.open([a, b]);
  const was = JSON.stringify((await s.readFile(a)).tree);
  await s.load();
  await s.transfer({ ids: [`n2-${a}`, `n3-${a}`], to: [b], order: [a] });
  await s.open([a, b]);
  const d = await s.load();
  assert.deepEqual(
    [
      d.people.map((p) => p.sources.length),
      conflictCounts(d).size,
      JSON.stringify((await s.readFile(a)).tree) === was,
    ],
    [[2, 2, 2, 1], 0, true],
  );
  await s.open([b]);
  assert.deepEqual((await s.load()).parentChild.length, 2, 'file B alone already knows the whole family');
});
