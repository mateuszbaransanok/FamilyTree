import test from 'node:test';
import assert from 'node:assert/strict';
import { buildIndex } from '../js/family/family-index.js';
import {
  ageWarnings,
  dateWarnings,
  lateBirths,
  peopleWithWrongDates,
  wrongAges,
  yearWarnings,
} from '../js/person/age-check.js';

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

test('a year that is hardly possible is pointed out', () => {
  const next = String(new Date().getFullYear() + 1);
  const warned = (values) => yearWarnings(values).map(String);
  for (const birth_date of ['0194', '12.05.0943', next])
    assert.equal(warned({ birth_date }).length, 1, birth_date);
  for (const birth_date of ['', '19', '1500', '1943-05-12', 'ca. 1890'])
    assert.deepEqual(warned({ birth_date }), []);
  assert.match(warned({ birth_date: '1943', death_date: '0198', deceased: true })[0], /death.*0198/);
  assert.deepEqual(warned({ death_date: '0198', deceased: false }), [], 'the date is not saved then');
});

test('a death before the birth and a date the site cannot read are pointed out', () => {
  const warned = (values) => dateWarnings(values).map(String);
  assert.equal(warned({ birth_date: '1994-02-20', death_date: '1994-02-19', deceased: true }).length, 1);
  assert.equal(
    warned({ birth_date: '1994-02', death_date: '1994', deceased: true }).length,
    0,
    'not certain',
  );
  assert.equal(warned({ birth_date: 'wiosna 1950' }).length, 1);
  assert.equal(warned({ birth_date: 'ca. 1950', death_date: 'x', deceased: false }).length, 0);
});

test('a child born after a parent died: the mother at once, the father after more than a year', () => {
  const ix = buildIndex({
    people: [
      { id: 'mum', sex: 'F', birth_date: '1950', death_date: '1980' },
      { id: 'dad', sex: 'M', birth_date: '1950', death_date: '1980' },
      { id: 'late', birth_date: '1981' },
      { id: 'later', birth_date: '1982' },
    ],
    parentChild: ['late', 'later'].flatMap((child) => [
      { parent_id: 'mum', child_id: child },
      { parent_id: 'dad', child_id: child },
    ]),
    partnerships: [],
  });
  assert.deepEqual(lateBirths(ix, 'late', 'parent'), ['mum']);
  assert.deepEqual(lateBirths(ix, 'later', 'parent').sort(), ['dad', 'mum']);
  assert.deepEqual(lateBirths(ix, 'dad', 'child'), ['later']);
  assert.equal(ageWarnings(ix, 'mum').length, 1);
});

test('everyone with a date that cannot be right is marked, by any check', () => {
  const ix = buildIndex({
    people: [
      { id: 'ok', birth_date: '1950', death_date: '2000' },
      { id: 'early', birth_date: '1994-02-20', death_date: '1994-02-19' },
      { id: 'odd', birth_date: 'wiosna 1950' },
      { id: 'old', birth_date: '0194' },
      { id: 'young', birth_date: '1990' },
      { id: 'kid', birth_date: '1980' },
    ],
    parentChild: [{ parent_id: 'young', child_id: 'kid' }],
    partnerships: [],
  });
  assert.deepEqual([...peopleWithWrongDates(ix)].sort(), ['early', 'kid', 'odd', 'old', 'young']);
});
