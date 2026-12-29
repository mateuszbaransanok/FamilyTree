import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanTree } from '../js/data/tree-format.js';
import { T, drive, pairs, who } from './helpers/google.js';
import { load } from './helpers/fake-files.js';
import { save } from './helpers/save.js';

/** Couples as 'a+b', next to the parents and children of T. */
const F = (people, links = '', couples = '') =>
  cleanTree({
    ...T(people, links),
    partnerships: couples
      .split(' ')
      .filter(Boolean)
      .map((pair) => ({ a_id: pair.split('+')[0], b_id: pair.split('+')[1], kind: 'marriage' })),
  });

test('a parent of the same child is the same person, also without a name', () => {
  const ola = '|Ola|Lis|1980|F';
  const mothers = (a, b) =>
    pairs(F([`o${ola}`, `m|${a}`], 'm>o'), F([`O${ola}`, `M|${b}`], 'M>O')).includes('m=M');
  assert.ok(mothers('|||F', '|||F'), 'nothing is known about either');
  assert.ok(mothers('NN|||F', 'Anna|Kos|1950|F'), 'one of them has a name');
  assert.ok(mothers('Anna|Lis||F', 'Anna Maria|Lis|1950|F'));
  assert.ok(!mothers('Anna|||F', 'Maria|||F'), 'another name');
  assert.ok(!mothers('Anna||1950|F', 'Anna||1951|F'), 'another year');
  assert.ok(!mothers('Anna|Lis||F', 'Anna|Kos||F'), 'another surname');
  assert.ok(!mothers('Anna|||F', 'Jan|||M'), 'a mother and a father');
  assert.ok(mothers('Anna|||', 'Anna|||'), 'without the sex the same name is enough');
  assert.ok(!mothers('|||', '|||'), 'without the sex it could be the other parent');
});

test('a parent without the sex is recognised once the other parent is the same', () => {
  const file = (o, m, f) => F([`${o}|Ola|Lis|1980`, `${m}|||`, `${f}|Jan|Lis|1950|M`], `${m}>${o} ${f}>${o}`);
  assert.deepEqual(pairs(file('o', 'm', 'f'), file('O', 'M', 'F')), ['f=F', 'm=M', 'o=O']);
});

test('other children and partners of an unknown parent only add up', () => {
  const a = F(['o|Ola|Lis|1980', 'm||||F', 'x|Iga|Lis|1982', 'p|Jan|Lis|1950|M'], 'm>o m>x', 'm+p');
  const b = F(['O|Ola|Lis|1980', 'M||||F', 'Y|Leon|Kot|1990', 'Q|Adam|Kot|1955|M'], 'M>O M>Y', 'M+Q');
  assert.deepEqual(pairs(a, b), ['m=M', 'o=O']);
});

test('recognised people lead to their relatives, generation after generation', () => {
  const file = (n) =>
    F(
      [`o${n}|Ola|Lis|1980`, `m${n}||||F`, `g${n}||||F`, `h${n}||||M`],
      `m${n}>o${n} g${n}>m${n} h${n}>m${n}`,
    );
  assert.deepEqual(pairs(file(1), file(2)), ['g1=g2', 'h1=h2', 'm1=m2', 'o1=o2']);
  assert.deepEqual(pairs(file(1), file(2), file(3)).length, 4, 'three files too');
});

test('a partner or a child needs the same first name, and only one like that on each side', () => {
  const jan = '|Jan|Lis|1950|M';
  const partners = (a, b) =>
    pairs(F([`j${jan}`, `p|${a}`], '', 'j+p'), F([`J${jan}`, `P|${b}`], '', 'J+P')).includes('p=P');
  assert.ok(partners('Ewa|||F', 'Ewa|Kos|1952|F'));
  assert.ok(!partners('|||F', '|||F'), 'there may be many partners');
  assert.ok(!partners('Ewa|Kos||F', 'Ewa|Lis||F'));

  const children = (ours, theirs) => {
    const file = (id, list) =>
      F(
        [`${id}${jan}`, ...list.map((name, i) => `${id}${i}|${name}`)],
        list.map((_, i) => `${id}>${id}${i}`).join(' '),
      );
    return pairs(file('j', ours), file('J', theirs)).filter((pair) => pair !== 'j=J');
  };
  assert.deepEqual(children(['Ola'], ['Ola']), ['j0=J0']);
  assert.deepEqual(children(['Ola|Lis|1970', 'Ola|Lis|1980'], ['Ola|Lis']), [], 'two daughters named Ola');
});

test('children of different mothers are different people', () => {
  const file = (n, mother) =>
    F(
      [`j${n}|Jan|Lis|1950|M`, `m${n}|${mother}|Lis||F`, `o${n}|Ola|Lis||F`],
      `j${n}>o${n} m${n}>o${n}`,
      `j${n}+m${n}`,
    );
  assert.deepEqual(pairs(file(1, 'Anna'), file(2, 'Maria')), ['j1=j2']);
  assert.deepEqual(pairs(file(1, 'Anna'), file(2, 'Anna')), ['j1=j2', 'm1=m2', 'o1=o2']);
});

test('an adoptive parent is not told by the child', () => {
  const file = (n) => {
    const tree = F([`o${n}|Ola|Lis|1980`, `m${n}||||F`], `m${n}>o${n}`);
    tree.parentChild[0].kind = 'adoptive';
    return tree;
  };
  assert.deepEqual(pairs(file(1), file(2)), ['o1=o2']);
});

test('nothing about joining is written to the files, and changing the data in one of them separates', async () => {
  const { s } = await drive();
  const ids = [];
  for (const name of ['A', 'B'])
    ids.push(await s.drive.create({ ...T(['o|Ola|Lis|1980|F', 'm|Anna|||F', 'k|Leon|Kot'], 'm>o'), name }));
  await s.open(ids);
  const peopleNamed = async (name) => (await load(s)).d.people.filter((p) => p.first_name === name);
  const [leon, other] = await peopleNamed('Leon');
  assert.ok(other, 'the same name and nothing more');
  const link = (data) => save(s, leon.id, { files: ids, link: { id: other.id, data: { ...leon, ...data } } });
  await assert.rejects(link({}), /year of birth or death/);
  s.discardEdits();
  await link({ birth_date: '1950' });
  assert.equal((await peopleNamed('Leon')).length, 1);

  const anna = await who(s, 'Anna');
  assert.equal((await peopleNamed('Anna')).length, 1);
  await save(s, anna, { patch: { first_name: 'Maria' }, files: [ids[1]] });
  assert.deepEqual([(await peopleNamed('Anna')).length, (await peopleNamed('Maria')).length], [1, 1]);
  const { tree } = await s.readFile(ids[1]);
  assert.ok(!('same' in tree) && !('apart' in tree));
});
