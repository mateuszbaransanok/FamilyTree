import test from 'node:test';
import assert from 'node:assert/strict';
import { buildIndex } from '../js/family/family-index.js';
import { ageWarnings, wrongAges } from '../js/person/age-check.js';

const family = (fatherBorn, kind = 'biological') =>
  buildIndex({
    people: [
      { id: 'father', first_name: 'Janusz', birth_date: fatherBorn },
      { id: 'son', first_name: 'Krzysztof', birth_date: '1985-04-02' },
      { id: 'baby', first_name: 'Ola', birth_date: '' },
    ],
    parentChild: [
      { parent_id: 'father', child_id: 'son', kind },
      { parent_id: 'father', child_id: 'baby', kind: 'biological' },
    ],
    partnerships: [],
  });

test('a parent who is not older than their child is pointed out on both cards', () => {
  for (const date of ['2024', '1985', '1985-01-01']) {
    assert.deepEqual(wrongAges(family(date), 'father', 'child'), ['son'], date);
    assert.deepEqual(wrongAges(family(date), 'son', 'parent'), ['father'], date);
  }
  assert.match(String(ageWarnings(family('2024'), 'father')), /Krzysztof/);
  for (const date of ['1958', '']) assert.equal(ageWarnings(family(date), 'father').length, 0);
  assert.equal(ageWarnings(family('2024', 'step'), 'father').length, 0, 'a step-parent may be younger');
});

test('while editing the warning follows the date and the relations on the open card', () => {
  const ix = family('2024');
  const draft = { values: { birth_date: '2024' }, removedRelations: new Set(), changedKinds: new Map() };
  const isWarned = (changes) => ageWarnings(ix, 'father', { ...draft, ...changes }).length > 0;
  assert.ok(isWarned({}));
  assert.ok(!isWarned({ values: { birth_date: '05.1958' } }));
  assert.ok(!isWarned({ values: { birth_date: '19' } }), 'a half-typed date');
  assert.ok(!isWarned({ removedRelations: new Set(['child son']) }));
  assert.ok(!isWarned({ changedKinds: new Map([['child son', 'step']]) }));
});
