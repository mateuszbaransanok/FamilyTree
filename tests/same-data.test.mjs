import test from 'node:test';
import assert from 'node:assert/strict';
import { T, pairs } from './helpers/google.js';

test('next to a year a missing sex does not matter, but a man and a woman are two people', () => {
  const m = (a, b) => pairs(T([`a|Maria|Lis|1950|${a}`]), T([`A|Maria|Lis|1950|${b}`]));
  assert.deepEqual(m('F', 'F'), ['a=A']);
  assert.deepEqual(m('F', ''), ['a=A']);
  assert.deepEqual(m('', ''), ['a=A']);
  assert.deepEqual(m('F', 'M'), []);
});

test('next to a year and next to a relative the same data decides in the same way', () => {
  const base = {
    first_name: 'Anna',
    last_name: 'Lis',
    birth_name: '',
    birth_date: '1950',
    death_date: '',
    sex: 'F',
  };
  const joined = (more, theirs, link) => {
    const files = [more, theirs].map((data, i) => {
      const tree = T([`o${i}|Ola|Lis|1980|F`, `m${i}|x`], link ? `m${i}>o${i}` : '');
      Object.assign(tree.people[1], base, data);
      return tree;
    });
    return pairs(...files).includes('m0=m1');
  };
  const cases = [
    [{}, {}, true],
    [{ death_date: '1990' }, {}, true],
    [{ death_date: '1990' }, { death_date: '1995' }, false],
    [{ death_date: '1990' }, { death_date: 'ca. 1985' }, true],
    [{ death_date: 'ca. 1990' }, { death_date: 'ca. 1985' }, true],
    [{ first_name: 'Anna Maria' }, {}, false],
    [{ first_name: 'Maria' }, {}, false],
    [{ birth_name: 'Kos' }, {}, false],
    [{ birth_name: 'Kos' }, { birth_name: 'Bór' }, false],
    [{ birth_date: '1951' }, {}, false],
    [{ sex: 'M' }, {}, false],
    [{ sex: '' }, {}, true],
    [{ birth_place: 'Sanok' }, { birth_place: 'Krosno' }, true],
  ];
  for (const [more, theirs, expected] of cases)
    for (const link of [false, true])
      assert.equal(joined(more, theirs, link), expected, JSON.stringify([more, theirs, link]));
});
