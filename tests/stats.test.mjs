import test from 'node:test';
import assert from 'node:assert/strict';
import { buildIndex } from '../js/family/family-index.js';
import { generationScale, peopleIn } from '../js/person/scope.js';
import { COMPARISONS, groupsFor, peopleByGroup, isPossible } from '../js/stats/groups.js';
import { birthYear, birthday, living, missing, periods, toCheck, topNames } from '../js/stats/counts.js';
import { MEASURES, entriesOf, ranges, summary, yearsBetween } from '../js/stats/measures.js';

const person = (id, sex, birth_date, more = {}) => ({
  id,
  first_name: id,
  last_name: '',
  sex,
  birth_date,
  ...more,
});
const child = (child_id, ...parents) => parents.map((parent_id) => ({ parent_id, child_id }));

const people = [
  person('Jan', 'M', '1900-05-10', { last_name: 'Zamojski', death_date: '1980-05-09', deceased: true }),
  person('Ewa', 'F', '1908', {
    last_name: 'Zamojska',
    birth_name: 'Lis',
    death_date: '1970',
    deceased: true,
  }),
  person('Adam', 'M', '1930-02-01', { last_name: 'Zamojski' }),
  person('Ola', 'F', '1934-08-01', { last_name: 'Kot', birth_name: 'Zamojska' }),
  person('Iga', 'F', '1932', { last_name: 'Zamojska', birth_name: 'Wilk' }),
  person('Leon', 'M', '1960-01-15', { last_name: 'Zamojski' }),
  person('Nina', 'F', '', { last_name: 'Zamojska' }),
];
const ix = buildIndex({
  people,
  parentChild: [
    ...child('Adam', 'Jan', 'Ewa'),
    ...child('Ola', 'Jan', 'Ewa'),
    ...child('Leon', 'Adam', 'Iga'),
    ...child('Nina', 'Leon'),
  ],
  partnerships: [
    { a_id: 'Jan', b_id: 'Ewa', kind: 'marriage' },
    { a_id: 'Adam', b_id: 'Iga', kind: 'marriage' },
  ],
});
const valuesOf = (key) =>
  MEASURES[key]
    .read(ix)
    .map(({ value }) => value)
    .sort((a, b) => a - b);

test('years between dates are exact when the months are known', () => {
  assert.equal(Math.floor(yearsBetween('1900-05-10', '1980-05-09')), 79);
  assert.equal(Math.floor(yearsBetween('1900-05-10', '1980-05-10')), 80);
  assert.equal(yearsBetween('1900', '1980-05-10'), 80);
  assert.equal(yearsBetween('', '1980'), null);
});

test('measures use only the dates that are known', () => {
  assert.deepEqual(valuesOf('life'), [62, 79]);
  assert.deepEqual(valuesOf('coupleGap'), [2, 8]);
  assert.deepEqual(valuesOf('siblingGap'), [5]); // four and a half
  assert.deepEqual(valuesOf('firstChild'), [22, 28, 29, 29]);
  assert.deepEqual(valuesOf('childCount'), [1, 1, 1, 2, 2]);
  assert.deepEqual(valuesOf('grandchildCount'), [1, 1, 1, 1]);
  assert.deepEqual(valuesOf('partnerCount'), [1, 1, 1, 1]);
  assert.deepEqual(valuesOf('siblingSpan'), []);
});

test('ages count only full years, gaps go to the nearest one, and averages come from exact values', () => {
  const kids = [
    person('a', 'M', '2000-01-01'),
    person('b', 'F', '2001-12-01'),
    person('c', 'F', '2003-02-01'),
  ];
  const parents = [person('m', 'F', '1970-02-01'), person('n', 'F', '1980-01-01')];
  const family = buildIndex({
    people: [...parents, ...kids, person('d', 'M', '2009-07-01')],
    parentChild: [...kids.flatMap(({ id }) => child(id, 'm')), ...child('d', 'n')],
    partnerships: [],
  });
  const read = (key) => MEASURES[key].read(family);
  assert.deepEqual(
    read('siblingGap').map(({ value }) => value),
    [2, 1],
  );
  assert.deepEqual(
    read('firstChild').map(({ value }) => value),
    [29, 29],
  );
  assert.equal(summary(read('siblingGap')).average.toFixed(2), '1.54');
  assert.equal(summary(read('firstChild')).average, 29); // not above what is shown for the two people
});

test('impossible values stay, so that the mistakes in dates can be found and corrected', () => {
  const wrong = [
    person('a', 'M', '1950', { death_date: '1900', deceased: true }),
    person('b', 'M', '1700', { death_date: '1950', deceased: true }),
  ];
  const entries = MEASURES.life.read(buildIndex({ people: wrong, parentChild: [], partnerships: [] }));
  assert.deepEqual(
    entries.map(({ value }) => value).sort((a, b) => a - b),
    [-50, 250],
  );
  const bins = ranges(entries);
  assert.equal(bins.flatMap((bin) => bin.entries).length, 2);
  bins.slice(1).forEach((bin, i) => assert.equal(bin.from, bins[i].to + 1));
});

test('a couple counts when one of the two is among the chosen people', () => {
  const all = MEASURES.coupleGap.read(ix);
  assert.equal(entriesOf(all, new Set(['Ewa']), MEASURES.coupleGap).length, 1);
  assert.equal(entriesOf(MEASURES.life.read(ix), new Set(['Ewa']), MEASURES.life).length, 1);
});

test('ranges have round limits, no gaps, and hold every entry once', () => {
  const entries = [3, 17, 18, 44, 95].map((value) => ({ value }));
  const bins = ranges(entries);
  assert.equal(bins.flatMap((bin) => bin.entries).length, entries.length);
  bins.slice(1).forEach((bin, i) => assert.equal(bin.from, bins[i].to + 1));
  assert.ok(bins.every(({ from }) => from % 10 === 0));
  assert.deepEqual(ranges([]), []);
  assert.deepEqual(summary(entries), { count: 5, least: 3, most: 95, median: 18, average: 35.4 });
});

test('whom to count: ancestors, descendants, both, all relatives', () => {
  const ids = (chosen, scope) => [...peopleIn(ix, { chosen, scope })].sort();
  assert.deepEqual(ids(['Leon'], 'ancestors'), ['Adam', 'Ewa', 'Iga', 'Jan']);
  assert.deepEqual(ids(['Adam'], 'descendants'), ['Leon', 'Nina']);
  assert.deepEqual(ids(['Adam'], 'line'), ['Adam', 'Ewa', 'Iga', 'Jan', 'Leon', 'Nina']); // with his wife
  assert.deepEqual(ids(['Ola'], 'relatives'), ['Adam', 'Ewa', 'Jan', 'Leon', 'Nina', 'Ola']);
  assert.deepEqual(ids(['Ola'], 'closest'), ['Ewa', 'Jan', 'Ola'], 'no siblings, as on the card');
  assert.deepEqual(ids(['Adam'], 'closest'), ['Adam', 'Ewa', 'Iga', 'Jan', 'Leon']);
  assert.deepEqual(ids(['Ola'], 'family'), ['Adam', 'Ewa', 'Iga', 'Jan', 'Leon', 'Nina', 'Ola']); // with the wife of Adam
  assert.ok(!ids(['Iga'], 'family').includes('Jan'), 'no family of a partner');
  assert.equal(ids([], 'relatives').length, people.length);
  assert.equal(ids(['Ola'], null).length, people.length);
  // The chart also shows the chosen person, whom the scope leaves out.
  const shown = (chosen, scope) => [...peopleIn(ix, { chosen, scope }, { isShown: true })].sort();
  assert.deepEqual(shown(['Adam'], 'descendants'), ['Adam', 'Leon', 'Nina']);
  // The family of origin: parents, siblings and their kin with partners, without the person, partners and children.
  assert.deepEqual([ids(['Adam'], 'origin'), ids(['Iga'], 'origin')], [['Ewa', 'Jan', 'Ola'], []]);
});

test('groups to compare', () => {
  const all = peopleIn(ix, { chosen: [], scope: 'relatives' });
  const groups = (compare, chosen = []) =>
    groupsFor(ix, all, { compare, chosen, scope: 'relatives' })?.map(({ name, ids }) => [name, ids.size]);
  assert.equal(groups('none'), undefined);
  assert.deepEqual(groups('sex'), [
    ['Women', 4],
    ['Men', 3],
  ]);
  const withoutJoiners = ([name, size]) => [name.replaceAll('\u2060', ''), size];
  assert.deepEqual(groups('generation').map(withoutJoiners), [
    ['Generation 1 (1900–1908)', 2],
    ['Generation 2 (1930–1934)', 3],
    ['Generation 3 (1960)', 1],
    ['Generation 4', 1],
  ]);
  // Zamojski and Zamojska are one family; a wife without a birth surname would not count.
  assert.deepEqual(groups('family')[0], ['Zamojski', 5]);
  assert.equal(isPossible('chosen', { chosen: ['Jan'], scope: 'line' }), false);
  assert.equal(isPossible('chosen', { chosen: ['Jan', 'Ola'], scope: 'line' }), true);
});

test('a comparison is only about the generations shown, and they keep their numbers', () => {
  const { levels } = generationScale(ix, { chosen: [], scope: null });
  const ids = peopleIn(ix, { chosen: [], scope: null, range: { from: levels[1], to: levels[2] } });
  const names = groupsFor(ix, ids, { compare: 'generation', chosen: [] }).map(({ name }) =>
    name.slice(0, 12),
  );
  assert.deepEqual(names, ['Generation 2', 'Generation 3']);
  const chosen = { compare: 'chosen', chosen: ['Jan', 'Adam', 'Nina'], scope: 'descendants' };
  assert.deepEqual(
    groupsFor(ix, ids, chosen).map(({ key, ids: group }) => [key, [...group].sort()]),
    [
      ['Jan', ['Adam', 'Leon', 'Ola']],
      ['Adam', ['Leon']],
    ],
  );
});

test('counts of births and names', () => {
  assert.deepEqual(
    periods(people).map(({ label, people: ids }) => [label, ids.length]),
    [[1900, 2], [1910, 0], [1920, 0], [1930, 3], [1940, 0], [1950, 0], [1960, 1]], // prettier-ignore
  );
  const long = periods(['1700', '1990'].map((birth_date, id) => ({ id, birth_date })));
  assert.ok(long.length <= 10);
  const names = ['Anna Maria', 'anna', 'Piotr', ''].map((first_name, id) => ({ id, first_name }));
  assert.deepEqual(topNames(names)[0].people, [0, 1]);
  // The oldest first, and people with the same birthday next to each other.
  assert.ok(birthYear({ birth_date: '1900' }).value > birthYear({ birth_date: '1950' }).value);
  const [a, b] = ['1900-05-10', '1980-05-10'].map((birth_date) => birthday({ birth_date }, 'en'));
  assert.deepEqual(a, b);
  assert.equal(a.text, 'May 10');
  assert.equal(birthday({ birth_date: '1980-05' }, 'en').text, '');
});

test('each comparison has charts that tell something, and knows its own names', () => {
  const known = Object.keys(COMPARISONS).filter((key) => key !== 'none');
  for (const { by } of Object.values(MEASURES)) assert.ok(by.every((key) => known.includes(key)));
  for (const key of known) assert.ok(Object.values(MEASURES).some(({ by }) => by.includes(key)));
  assert.ok(!MEASURES.coupleGap.by.includes('sex'));
});

test('people outside every group are counted too', () => {
  const women = [{ name: 'Women', ids: new Set(['a']) }];
  const rows = (compare) => peopleByGroup(new Set(['a', 'b']), women, compare);
  assert.deepEqual(rows('sex').map((row) => row.people), [['a'], ['b']]); // prettier-ignore
  assert.notEqual(rows('sex')[1].name, rows('family')[1].name);
  assert.equal(peopleByGroup(new Set(['a']), women, 'sex').length, 1);
});

test('who lived in a given year', () => {
  const lives = [
    person('a', 'M', '1900', { death_date: '1950' }),
    person('b', 'F', '1945-03-01'),
    person('c', 'F', '1910', { deceased: true }), // nobody knows until when
    person('d', 'M', '1890'), // very old, but nobody said that he died
    person('f', 'M', '0194'), // mistyped
    person('e', 'M', '2026-01-01'),
  ];
  const rows = living(lives, 2026).map(({ name, people: ids }) => [name, ids.join('')]);
  assert.deepEqual([rows[0], rows.at(-1)], [['1900', 'ad'], ['2026', 'bde']]); // prettier-ignore
  assert.deepEqual(Object.fromEntries(rows)['1960'], 'bd');
  assert.ok(rows.length <= 8);
  assert.equal(living([person('x', 'M', '2026')], 2026).length, 1);
  assert.deepEqual(living([person('x', 'M', '')], 2026), []);
});

test('what is missing, without the things nobody lacks', () => {
  const list = [
    person('a', 'M', '1900', { deceased: true, photo: 'x', birth_place: 'Sanok', cemetery: 'Sanok' }),
    person('b', 'F', '', { photo: 'x', birth_place: 'Sanok' }),
    person('c', '', '1950-03', { first_name: '', death_date: '1990-05-01', grave_lat: 1, grave_lng: 2 }),
  ];
  const links = {
    parents: (id) => (id === 'a' ? [] : ['a']),
    partners: (id) => (id === 'b' ? ['a'] : []),
  };
  assert.deepEqual(
    missing(list, links).map(({ name, people: ids }) => [name, ids.join('')]),
    [
      ['First name', 'c'],
      ['Surname', 'abc'],
      ['Birth surname', 'b'],
      ['Sex', 'c'],
      ['Date of birth', 'b'],
      ['Month of birth', 'a'],
      ['Day of birth', 'c'],
      ['Place of birth', 'c'],
      ['Parents', 'a'],
      ['Photo', 'c'],
      ['Place of residence', 'b'],
      ['Date of death', 'a'],
      ['Coordinates of the grave', 'a'],
      ['Photo of the grave', 'ac'],
    ],
  );
});

test('rough years are listed as uncertain dates, not as a missing month', () => {
  const list = [
    person('a', 'M', 'ca. 1890', { death_date: 'ca. 1950' }),
    person('b', 'F', '1890', { death_date: '1950' }),
  ];
  const rows = missing(list, { parents: () => [], partners: () => [] });
  const listed = (name) => rows.find((row) => row.name === name)?.people.join('');
  assert.deepEqual(
    ['Uncertain date of birth', 'Month of birth', 'Uncertain date of death', 'Month of death'].map(listed),
    ['a', 'b', 'a', 'b'],
  );
  assert.equal(listed('Date of birth'), undefined);
});

test('grandparents: age at the first grandchild and the years together', () => {
  const family = buildIndex({
    people: [
      person('old', 'M', '1900', { death_date: '1970' }),
      person('early', 'F', '1902', { death_date: '1940' }),
      person('unknown', 'F', '1905', { deceased: true }),
      person('m', 'F', '1930'),
      person('n', 'M', '1931'),
      person('first', 'M', '1955'),
      person('second', 'F', '1960', { death_date: '1965' }),
    ],
    parentChild: [
      ...child('m', 'old', 'early'),
      ...child('n', 'unknown'),
      ...child('first', 'm', 'n'),
      ...child('second', 'm', 'n'),
    ],
    partnerships: [],
  });
  const read = (key) => MEASURES[key].read(family).map(({ value, people: ids }) => [...ids, value]);
  assert.deepEqual(read('firstGrandchild'), [['old', 'first', 55]]);
  assert.deepEqual(read('timeTogether'), [
    ['old', 'first', 15],
    ['old', 'second', 5],
    ['early', 'first', 0],
    ['early', 'second', 0],
  ]);
});

test('compared people with the same name are told apart', () => {
  const namesakes = buildIndex({
    people: [
      person('a', 'M', '1900', { first_name: 'Jan' }),
      person('b', 'M', '1930', { first_name: 'Jan' }),
    ],
    parentChild: child('b', 'a'),
    partnerships: [],
  });
  const ids = new Set(['a', 'b']);
  const choice = { chosen: ['a', 'b'], scope: 'line', compare: 'chosen' };
  const rows = peopleByGroup(ids, groupsFor(namesakes, ids, choice), 'chosen');
  assert.deepEqual(
    rows.map(({ key, name }) => [key, name]),
    [
      ['a', 'Jan (b. 1900)'],
      ['b', 'Jan (b. 1930)'],
    ],
  );
});

test('to check: living and over 100, but not at 100, and not once the death is entered', () => {
  const family = buildIndex({
    people: [
      person('a', 'M', '1850'),
      person('b', 'F', '1926'),
      person('c', 'F', '1926-06-01'),
      person('d', 'M', 'ca. 1900'),
      person('e', 'M', '1850', { deceased: true, death_date: '' }),
      person('f', 'M', '0194'),
      person('g', 'M', ''),
      person('h', 'F', '1926-12-31'),
    ],
    parentChild: [],
    partnerships: [],
  });
  const old = (today) =>
    toCheck([...family.byId.values()], family, new Map(), today)
      .find(({ name }) => name === 'Living and over 100 years old')
      .people.join('');
  assert.equal(old('2026-12-30'), 'acd');
  assert.equal(old('2027-01-02'), 'abcdh');
  assert.ok(MEASURES.age.read(family).some(({ who }) => who === 'a')); // still in the chart of ages
});

test('to check: conflicting files, a parent not older than a child, and a year hard to believe', () => {
  const family = buildIndex({
    people: [
      { id: 'p', first_name: 'P', birth_date: '1990' },
      { id: 'c', first_name: 'C', birth_date: '1980' },
      { id: 'o', first_name: 'O', birth_date: '0194' },
      { id: 'x', first_name: 'X', birth_date: '1950' },
    ],
    parentChild: [{ parent_id: 'p', child_id: 'c' }],
    partnerships: [],
  });
  const rows = toCheck([...family.byId.values()], family, new Map([['x', 2]]));
  assert.deepEqual(
    rows.map(({ name, people: ids }) => [name, ids.join('')]),
    [
      ['Conflicting data in files', 'x'],
      ['Parent not older than a child', 'p'],
      ['Year to check', 'o'],
    ],
  );
  assert.deepEqual(toCheck([family.byId.get('x')], family, new Map()), []);
});
