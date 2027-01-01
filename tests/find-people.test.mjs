import test from 'node:test';
import assert from 'node:assert/strict';
import { ourTree } from './helpers/families.js';
import { cleanPerson } from '../js/data/tree-format.js';
import { buildIndex } from '../js/family/family-index.js';
import { findAlike } from '../js/data/alike.js';
import { findPeople, likelyFirst, sameRelatives } from '../js/person/find-people.js';
import { familyLine } from '../js/person/entry.js';

const ix = buildIndex(ourTree());
const everyone = [...ix.byId.values()];
const found = (query) => findPeople(ix, everyone, query).map(({ id }) => id);

test('people are found by name, birth surname, year, relatives and last by place', () => {
  assert.equal(found('jan')[0], 'jan');
  assert.deepEqual(found('lipowska'), ['helena']);
  assert.ok(found('1936').includes('maria'));
  assert.ok(found('sandomierz').includes('jan'));
  assert.ok(found('helena').indexOf('helena') < found('helena').indexOf('stefan'));
  assert.ok(found('helena').includes('stefan'));
  assert.deepEqual(found('zzzz'), []);
  assert.equal(found('').length, everyone.length);
  const byName = (query) => findPeople(ix, everyone, query, { isByName: true }).map(({ id }) => id);
  assert.deepEqual(
    [byName('sandomierz'), byName('helena'), byName('lipowska')],
    [[], ['helena'], ['helena']],
  );
});

test('the name in use comes before the birth surname', () => {
  const ewa = { ...ix.byId.get('zofia'), first_name: 'Ewa', last_name: 'Nowak', birth_name: 'Lipowska' };
  const lipowska = { ...ix.byId.get('maria'), first_name: 'Anna', last_name: 'Lipowska', birth_name: '' };
  assert.deepEqual(
    findPeople(ix, [ewa, lipowska], 'lipowska').map(({ first_name }) => first_name),
    ['Anna', 'Ewa'],
  );
});

test('someone whose name fits is above those found by a place', () => {
  const zofia = { ...ix.byId.get('zofia'), birth_place: 'Helenów' };
  const people = [zofia, ix.byId.get('helena')];
  assert.deepEqual(
    findPeople(ix, people, 'helen').map(({ id }) => id),
    ['helena', 'zofia'],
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

test('people of the same name are told apart by their parents and birth surname', () => {
  assert.equal(familyLine(ix, ix.byId.get('stefan')), 'son: Jan and Helena');
  assert.match(familyLine(ix, ix.byId.get('helena')), /^wife: Jan, born Lipowska$/);
});

test('someone being added is a person with the same data and a date, or with the same name and the same relative', () => {
  const add = (id, first_name, last_name, birth_date = '', sex = '') =>
    cleanPerson({ id, first_name, last_name, birth_date, sex });
  const link = (parent_id, child_id) => ({ parent_id, child_id, kind: 'biological' });
  const family = [
    add('gran', 'Anna', 'Lis', '', 'F'),
    add('mum', 'Ewa', 'Lis', '1950', 'F'),
    add('dad', 'Jan', 'Lis', '1948', 'M'),
    add('kid', 'Ola', 'Lis'),
    add('piotr', 'Piotr', 'Mazur', '1983-04-02'),
    add('nobody', '', 'Lis'),
  ];
  const data = {
    people: family.map((p) => ({ ...p, sources: [0] })),
    files: [{ canEdit: true }],
    parentChild: [link('gran', 'mum'), link('mum', 'kid'), link('mum', 'nobody')],
    partnerships: [{ a_id: 'mum', b_id: 'dad', kind: 'marriage' }],
  };
  const tree = buildIndex(data);
  const like = (relative, ...about) =>
    findAlike(data, add('new', ...about), {
      sources: [0],
      related: sameRelatives(tree, relative && tree.byId.get('mum'), relative || {}),
    });
  const idsOf = (people) => people.map(({ id }) => id);
  const same = (...about) => idsOf(like(...about).same);
  const alike = (...about) => idsOf(like(...about).alike);
  const child = { relation: 'child' };
  assert.deepEqual(same(child, 'Anna', 'Lis'), [], 'a granddaughter called like her grandmother');
  assert.deepEqual(same({ relation: 'parent' }, 'Anna', 'Lis'), ['gran'], 'the mother is there already');
  assert.deepEqual(same({ relation: 'parent' }, 'Anna', 'Lis', '', 'M'), [], 'the sex differs');
  assert.deepEqual(same(child, 'Ola', 'Lis'), ['kid']);
  assert.deepEqual(alike({ relation: 'partner' }, 'Jan', 'Lis'), ['dad'], 'the year is missing');
  assert.deepEqual(same({ relation: 'parent', children: ['kid'] }, 'Ewa', 'Lis', '1950'), ['mum']);
  assert.deepEqual(same(child, 'Piotr', 'Mazur'), [], 'only the name is the same');
  assert.deepEqual(same(child, 'piotr', 'mazur', '1983-04-02'), ['piotr']);
  assert.deepEqual(
    [same(child, 'Piotr', 'Mazur', '1983'), alike(child, 'Piotr', 'Mazur', '1983')],
    [[], ['piotr']],
  );
  assert.deepEqual(alike(child, 'Piotr Jan', 'Mazur', '1983'), ['piotr'], 'less exact');
  assert.deepEqual(alike(child, 'Piotr', 'Mazur', '2015'), []);
  assert.deepEqual(same(null, 'Piotr', 'Mazur'), [], 'without relatives only the data tells');
  assert.deepEqual(same(child, '', 'Lis'), [], 'people without a first name are not alike');
});
