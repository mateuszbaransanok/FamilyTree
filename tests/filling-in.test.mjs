// What the form suggests: names from the family, the surname after the father and dates from the calendar.
import test from 'node:test';
import assert from 'node:assert/strict';
import { surnameAfterFather, surnameFor } from '../js/family/surnames.js';
import { birthNameFor, nameHints, surnameAfterSpouse } from '../js/person/name-hints.js';
import { calendarChoices, daysBefore } from '../js/person/date-field.js';

test('a surname follows the sex', () => {
  assert.equal(surnameFor('Zamojski', 'F'), 'Zamojska');
  assert.equal(surnameFor('Górecka-Zawadzka', 'M'), 'Górecki-Zawadzki');
  assert.equal(surnameFor('Skała', 'M'), 'Skała');
  assert.equal(surnameFor('Zamojski', ''), 'Zamojski');
});

test('the birth surname is after the father, and unknown without him', () => {
  const father = { sex: 'M', last_name: 'Zamojski' };
  const mother = { sex: 'F', last_name: 'Lis', birth_name: 'Kot' };
  assert.equal(surnameAfterFather([mother, father], 'F'), 'Zamojska');
  assert.equal(surnameAfterFather([mother], 'F'), '');
  assert.equal(surnameAfterFather([{ sex: 'M' }, mother], 'M'), '', 'the surname of the father is unknown');
  assert.equal(surnameAfterFather([{ sex: 'M', last_name: 'Laska' }], 'M'), 'Laska', 'the same for a son');
  assert.equal(surnameAfterFather([], 'F'), '');
});

test('a birth surname is filled in only when the surname of a woman changes, and only after her father', () => {
  const father = { sex: 'M', last_name: 'Zamojski' };
  const mother = { sex: 'F', last_name: 'Lis' };
  const birthName = (last_name, before, parents = []) =>
    birthNameFor({ last_name, sex: 'F' }, parents, before);
  assert.equal(birthName('Kot', 'Nowak'), '', 'no parents');
  assert.equal(birthName('Kot', 'Lis', [mother]), '', 'no father');
  assert.equal(birthName('Kot', 'Nowak', [mother, father]), 'Zamojska', 'the father, not the one before');
  assert.equal(birthName('Zamojska', 'Kot', [father]), '', 'back to the surname of the father');
  assert.equal(birthName('Nowak', 'Nowak', [father]), '', 'not changed');
  assert.equal(birthName('Zamojska', 'Zamojski'), '', 'the same surname in the other form');
  assert.equal(birthName('Kot', '', [father]), '', 'typed for the first time');
  assert.equal(birthName(' ', 'Nowak', [father]), '', 'removed');
  assert.equal(birthNameFor({ last_name: 'Kot', sex: 'M' }, [father], 'Nowak'), '', 'only for women');
});

test('a wife gets the surname of her husband, and a husband only the one his wife has after him', () => {
  const jan = { sex: 'M', last_name: 'Zamojski' };
  const ewa = (last_name, birth_name = '') => ({ sex: 'F', last_name, birth_name });
  assert.equal(surnameAfterSpouse(jan, ''), 'Zamojska');
  assert.equal(surnameAfterSpouse(jan, 'F'), 'Zamojska');
  assert.equal(surnameAfterSpouse(jan, 'M'), '');
  assert.equal(surnameAfterSpouse(ewa('Zamojska', 'Lis'), ''), 'Zamojski');
  assert.equal(surnameAfterSpouse(ewa('Lis-Zamojska', 'Lis'), 'M'), 'Zamojski', 'the part added to her own');
  assert.equal(surnameAfterSpouse(ewa('Lis', 'Lis'), 'M'), '', 'her maiden name');
  assert.equal(surnameAfterSpouse(ewa('Lis'), 'M'), '', 'it may be her maiden name');
  assert.equal(
    surnameAfterSpouse(ewa('Zamojska', 'Lis'), 'M', { partners: [jan] }),
    '',
    'after an earlier husband',
  );
  const [father, mother] = [
    { sex: 'M', last_name: 'Lis' },
    { sex: 'F', last_name: 'Kot' },
  ];
  const afterParents = (last_name, ...parents) => surnameAfterSpouse(ewa(last_name), 'M', { parents });
  assert.equal(afterParents('Zamojska', father, mother), 'Zamojski', 'not after her parents');
  assert.equal(afterParents('Lis', father, mother), '', 'after her father');
  assert.equal(afterParents('Kot', father, mother), '', 'after her mother');
  assert.equal(afterParents('Zamojska', mother), '', 'no father, so her maiden name is not known');
  assert.equal(afterParents('Zamojska', { sex: 'M', last_name: 'Zamojski' }), '', 'the other form');
  assert.equal(afterParents('Zamojska', { sex: 'M', last_name: '' }), '', 'his surname is unknown');
  assert.equal(surnameAfterSpouse({ sex: '', last_name: 'Lis' }, ''), '');
});

test('names from the family are suggested, the most frequent first', () => {
  const people = [
    { first_name: 'Anna', last_name: 'Zamojska', sex: 'F' },
    { first_name: 'Andrzej', last_name: 'Zamojski', sex: 'M' },
    { first_name: 'Anna', last_name: 'Lis', birth_name: 'Załuska', sex: 'F' },
  ];
  assert.deepEqual(nameHints(people, 'first_name', 'an'), ['Anna', 'Andrzej']);
  assert.deepEqual(nameHints(people, 'first_name', 'an', 'M'), ['Andrzej']);
  assert.deepEqual(nameHints(people, 'last_name', 'za', 'M'), ['Zamojski', 'Załuski']);
  assert.deepEqual(nameHints(people, 'first_name', 'Anna'), [], 'nothing new to suggest');
  const double = [{ first_name: 'Ewa', last_name: 'Kowalska-Nowak', sex: 'F' }];
  assert.deepEqual(nameHints(double, 'last_name', 'nowak', 'F'), ['Kowalska-Nowak']);
  assert.deepEqual(nameHints(people, 'first_name', ''), []);
});

test('the calendar goes from decades to days', () => {
  const today = '2026-12-28';
  const decades = calendarChoices('decades', { firstYear: 1996 }, today);
  assert.deepEqual(
    decades.map(([year]) => year),
    ['1990', '2000', '2010', '2020'],
  );
  assert.equal(calendarChoices('years', { decade: 1940 }, today).at(-1)[0], '1949');
  assert.equal(calendarChoices('months', { date: '1943' }, today)[4][0], '1943-05');
  assert.equal(calendarChoices('days', { date: '1944-02' }, today).length, 29);
  assert.equal(daysBefore('2001-01'), 0, 'a Monday');
  assert.equal(daysBefore('1943-05-12'), 5, 'a Saturday');
});
