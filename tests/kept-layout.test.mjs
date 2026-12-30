import test from 'node:test';
import assert from 'node:assert/strict';
import { buildIndex } from '../js/family/family-index.js';
import { familyShape } from '../js/tree/kept-layout.js';
import { illustration } from '../js/tree/illustration.js';
import { lineage } from '../js/tree/lineage.js';
import { timeline } from '../js/tree/timeline.js';
import { ourTree } from './helpers/families.js';

/** The family with one thing changed in one person. */
const withChange = (id, change) => {
  const data = ourTree();
  return buildIndex({
    ...data,
    people: data.people.map((p) => (p.id === id ? { ...p, ...change } : p)),
  });
};
const chartsOf = (ix) =>
  [illustration, lineage, timeline].map((layoutOf) => {
    const { nodes, links, bounds } = layoutOf(ix, [...ix.byId.keys()][0]);
    return { nodes, links, bounds };
  });

test('people stay in their places only after a change that would not move them', () => {
  const before = buildIndex(ourTree());
  const [shape, charts] = [familyShape(before), chartsOf(before)];
  const changes = [
    { notes: 'A note' },
    { first_name: 'Aaa', last_name: 'Aaa' },
    { first_name: 'Żżż', last_name: 'Żżż' },
    { birth_date: '1801-01-01' },
    { birth_date: '' },
    { death_date: '2001', deceased: true },
    { sex: 'F' },
    { sex: 'M' },
  ];
  let kept = 0;
  for (const id of before.byId.keys())
    for (const change of changes) {
      const ix = withChange(id, change);
      if (familyShape(ix) !== shape) continue;
      kept += 1;
      assert.deepEqual(chartsOf(ix), charts, `${id} ${JSON.stringify(change)}`);
    }
  assert.ok(kept >= before.byId.size, 'a note moves nobody');
  const [id] = before.byId.keys();
  assert.notEqual(familyShape(withChange(id, { birth_date: '1801-01-01' })), shape);
});

test('a new tie moves people', () => {
  const data = ourTree();
  const fewer = buildIndex({ ...data, parentChild: data.parentChild.slice(1) });
  assert.notEqual(familyShape(fewer), familyShape(buildIndex(data)));
});

test('the charts read nothing about people that the comparison leaves out', () => {
  const read = new Set();
  const follow = (p) =>
    new Proxy(p, {
      get: (target, field) => {
        read.add(field);
        return target[field];
      },
    });
  const data = ourTree();
  const ix = buildIndex({ ...data, people: data.people.map(follow) });
  familyShape(ix);
  const compared = new Set(read); // with the names, which count through the order of people
  chartsOf(ix);
  assert.deepEqual(
    [...read].filter((field) => !compared.has(field)),
    [],
  );
});
