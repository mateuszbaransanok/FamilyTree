import test from 'node:test';
import assert from 'node:assert/strict';
import { ourTree } from './helpers/families.js';
import { buildIndex } from '../js/family/family-index.js';
import { aboutPerson, findPeople, likelyFirst, namesakes, reasonsFor } from '../js/person/find-people.js';

const ix = buildIndex(ourTree());
const everyone = [...ix.byId.values()];
const found = (query) => findPeople(ix, everyone, query).map(({ id }) => id);

test('people are found by name, birth surname, year, place and relatives', () => {
  assert.equal(found('jan')[0], 'jan');
  assert.deepEqual(found('lipowska'), ['helena']);
  assert.ok(found('1936').includes('maria'));
  assert.ok(found('sandomierz').includes('jan'));
  assert.ok(found('helena').indexOf('helena') < found('helena').indexOf('stefan'));
  assert.deepEqual(found('zzzz'), []);
  assert.equal(found('').length, everyone.length);
});

test('someone found by a relative or a place says so, and on the map only names count', () => {
  const reasons = (id, query) => reasonsFor(ix, ix.byId.get(id), query);
  assert.deepEqual(reasons('helena', 'helena'), []);
  assert.match(reasons('stefan', 'helena').join(), /parents: Jan, Helena/);
  assert.deepEqual(reasons('jan', 'sandomierz'), ['Sandomierz']);
  assert.match(reasons('helena', 'lipowska').join(), /born Lipowska/);
  const byName = (query) => findPeople(ix, everyone, query, { isByName: true }).map(({ id }) => id);
  assert.deepEqual(
    [byName('sandomierz'), byName('helena'), byName('lipowska')],
    [[], ['helena'], ['helena']],
  );
});

test('those whose age fits the relation come first', () => {
  const maria = ix.byId.get('maria'); // born in 1936
  const others = everyone.filter((p) => p !== maria);
  const first = (relation) => Number(likelyFirst(others, maria, relation)[0].birth_date.slice(0, 4));
  assert.ok(first('parent') <= 1924);
  assert.ok(first('child') >= 1948);
  assert.ok(Math.abs(first('partner') - 1936) <= 30);
  assert.equal(likelyFirst(others, null, undefined).length, others.length);
});

test('people of the same name are told apart by their closest relatives', () => {
  assert.match(aboutPerson(ix, ix.byId.get('stefan')), /parents: Jan, Helena/);
  assert.match(aboutPerson(ix, ix.byId.get('helena')), /^born Lipowska/);
});

test('someone being added is compared with people of the same name whose dates do not say otherwise', () => {
  const person = (first_name, last_name, birth_date = '', birth_name = '') => ({
    first_name,
    last_name,
    birth_name,
    birth_date,
    death_date: '',
  });
  const people = [
    person('Piotr', 'Mazur', '1983-04-02'),
    person('Piotr', 'Mazur', '1920'),
    person('Anna', 'Kowalska', '1980', 'Mazur'),
    person('', 'Mazur'),
  ];
  const same = (...about) => namesakes(people, person(...about)).map((p) => people.indexOf(p));
  assert.deepEqual(same('Piotr', 'Mazur'), [0, 1], 'without a date it may be either');
  assert.deepEqual(same('piotr', 'mazur', '1983'), [0]);
  assert.deepEqual(same('Piotr', 'Mazur', '2015'), []);
  assert.deepEqual(same('Anna', 'Mazur'), [2], 'before the wedding');
  assert.deepEqual(same('', 'Mazur'), [], 'people without a first name are not alike');
});
