// What the form suggests: names from the family, the surname after a parent and dates from the calendar.
import test from 'node:test';
import assert from 'node:assert/strict';
import { surnameAfter, surnameFor } from '../js/family/surnames.js';
import { birthSurnameHint, nameHints } from '../js/person/name-hints.js';
import { calendarChoices, daysBefore } from '../js/person/date-field.js';

test('a surname follows the sex', () => {
  assert.equal(surnameFor('Zamojski', 'F'), 'Zamojska');
  assert.equal(surnameFor('Górecka-Zawadzka', 'M'), 'Górecki-Zawadzki');
  assert.equal(surnameFor('Skała', 'M'), 'Skała');
  assert.equal(surnameFor('Zamojski', ''), 'Zamojski');
});

test('the birth surname is after the father, or after the mother without him', () => {
  const father = { sex: 'M', last_name: 'Zamojski' };
  const mother = { sex: 'F', last_name: 'Lis', birth_name: 'Kot' };
  assert.equal(surnameAfter([mother, father], 'F').surname, 'Zamojska');
  assert.equal(surnameAfter([mother], 'F').surname, 'Lis');
  assert.equal(
    surnameAfter([{ sex: 'M' }, mother], 'M').surname,
    'Lis',
    'the surname of the father is unknown',
  );
  const laska = { sex: 'M', last_name: 'Laska' };
  assert.equal(surnameAfter([laska], 'M').surname, 'Laska', 'the same sex, so the surname is the same');
  assert.equal(surnameAfter([], 'F'), null);
});

test('a birth surname is suggested only when the usual one differs from that of the parent', () => {
  const father = { sex: 'M', last_name: 'Zamojski' };
  const mother = { sex: 'F', last_name: 'Lis' };
  const hint = (last_name, parents) => birthSurnameHint({ last_name, sex: 'F' }, parents)?.surname;
  assert.equal(hint('Kot', [mother, father]), 'Zamojska');
  assert.equal(hint('Zamojska', [mother, father]), undefined, 'the same surname in the other form');
  assert.equal(hint('Lis', [mother, father]), 'Zamojska', 'the father goes first');
  assert.equal(hint('Kot', [mother]), 'Lis');
  assert.equal(hint('Lis', [mother]), undefined);
  assert.equal(hint(' ', [father]), undefined, 'no surname yet');
  assert.equal(hint('Kot', []), undefined);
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
