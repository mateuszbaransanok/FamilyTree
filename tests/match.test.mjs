import test from 'node:test';
import assert from 'node:assert/strict';
import { buildIndex } from '../js/family/family-index.js';
import { isMoreExact } from '../js/data/fields.js';
import { samePerson } from '../js/data/match.js';
import { mergeTrees } from '../js/data/merge.js';
import { cleanTree } from '../js/data/tree-format.js';
import { saveNote } from '../js/person/save-notes.js';
import { drive, T, pairs } from './helpers/google.js';
import { save } from './helpers/save.js';

test('without an e-mail address only the first name, birth surname and year of birth or death decide that it is the same person', () => {
  const P = (...list) => {
    const t = T(list.map((x) => x[0]));
    return cleanTree({
      ...t,
      people: t.people.map((p, i) => ({
        ...p,
        birth_name: list[i][1] || '',
        birth_place: list[i][2] ?? p.birth_place,
      })),
    });
  };
  const m = (a, b) => pairs(P(a), P(b));
  assert.deepEqual(m(['a|Jan|Nowak|1900-05-02'], ['A|jan|NOWAK|1900-05-02']), ['a=A']);
  assert.deepEqual(m(['a|Jan|Nowak|1900'], ['A|Jan|Nowak|1900']), ['a=A'], 'a year alone is enough');
  assert.deepEqual(m(['a|Jan|Nowak|1900'], ['A|Jan|Nowak|1900-05-02']), ['a=A']);
  assert.deepEqual(m(['a|Jan|Nowak|1900-05'], ['A|Jan|Nowak|1900-05-02']), ['a=A']);
  assert.deepEqual(m(['a|Jan|Nowak|1900-06'], ['A|Jan|Nowak|1900-05-02']), [], 'a different month');
  assert.deepEqual(m(['a|Jan|Nowak|1901'], ['A|Jan|Nowak|1900-05-02']), []);
  assert.deepEqual(
    m(['a|Jan|Nowak|ca. 1900'], ['A|Jan|Nowak|1900']),
    [],
    'a rough year is not the same as a sure one',
  );
  assert.deepEqual(
    m(['a|Jan|Nowak|ca. 1900'], ['A|Jan|Nowak|ok. 1900']),
    [],
    'a rough year tells too little',
  );
  assert.deepEqual(m(['a|Jan|Nowak|ca. 1900'], ['A|Jan|Nowak|ca. 1901']), []);
  assert.deepEqual(
    m(['a|Jan|Nowak|spring 1900'], ['A|Jan|Nowak|spring 1900']),
    [],
    'an unclear date joins nobody',
  );
  assert.deepEqual(
    pairs(P(['a|Jan|Nowak|1900']), P(['b|Jan|Nowak|1900-05-02']), P(['c|Jan|Nowak|1900-06-02'])),
    [],
    'the year alone matches two different days, so it joins neither',
  );
  assert.deepEqual(m(['a|Jan|Nowak|1900-05-02'], ['A|Jan|Nowak|1900-05-03']), [], 'two different days');
  assert.deepEqual(m(['a|Jan|Nowak|1900-01-01'], ['A|Jan|Nowak|1901-01-01']), []);
  assert.deepEqual(m(['a|Jan|Nowak'], ['A|Jan|Nowak']), [], 'without a date of birth nobody is joined');
  assert.deepEqual(
    m(['a|Jan|Nowak|1900'], ['A|Jan Adam|Nowak|1900']),
    ['a=A'],
    'the second name may be missing',
  );
  assert.deepEqual(m(['a|Anna-Maria|Nowak|1900'], ['A|Anna Maria|Nowak|1900']), ['a=A']);
  assert.deepEqual(
    m(['a|Jan Piotr|Nowak|1900'], ['A|Jan Adam|Nowak|1900']),
    [],
    'two different second names',
  );
  assert.deepEqual(m(['a|Jan|Nowak|1900'], ['A|Janusz|Nowak|1900']), [], 'only whole names count');
  assert.deepEqual(m(['a|Adam|Nowak|1900'], ['A|Jan Adam|Nowak|1900']), [], 'the second name alone');
  assert.deepEqual(
    pairs(P(['a|Jan|Nowak|1900']), P(['b|Jan Adam|Nowak|1900']), P(['c|Jan Piotr|Nowak|1900'])),
    [],
    'one name matches two different people, so it joins neither',
  );
  assert.deepEqual(
    m(['a|Ewa|Kos|1960-01-01'], ['A|Ewa|Lis|1960-01-01', 'Kos']),
    ['a=A'],
    'no birth surname, so the usual one counts',
  );
  assert.deepEqual(
    m(['a|Ewa|Lis|1960-01-01', 'Kos'], ['A|Ewa|Wrona|1960-01-01', 'Kos']),
    ['a=A'],
    'a second marriage does not matter',
  );
  assert.deepEqual(
    m(['a|Anna|Kowalska|1960-01-01'], ['A|Anna|Zięba|1960-01-01', 'Kowalski']),
    [],
    'Kowalska and Kowalski are different surnames',
  );
  assert.deepEqual(m(['a|Anna|Kowalska|1960-01-01'], ['A|Anna|Zięba|1960-01-01', 'Kowalska']), ['a=A']);
  assert.deepEqual(
    m(['a|Ewa|Lis|1960-01-01'], ['A|Ewa|Lis|1960-01-01', 'Kos']),
    ['a=A'],
    'the same usual surname is enough when one birth surname is missing',
  );
  assert.deepEqual(
    m(['a|Ewa|Lis|1960-01-01', 'Wrona'], ['A|Ewa|Lis|1960-01-01', 'Kos']),
    [],
    'but not when the birth ones differ',
  );
  assert.deepEqual(
    m(['a|Jan|Nowak|1900-01-01', '', 'Sanok'], ['A|Jan|Nowak|1900-01-01', '', 'Gdańsk']),
    ['a=A'],
    'the place of birth does not count',
  );
  assert.deepEqual(
    pairs(
      P(['a|Jan|Nowak|1900-01-01'], ['b|Jan|Nowak|1900-01-01']),
      P(['c|Jan|Nowak|1900-01-01']),
      P(['d|Jan|Nowak|1900-01-01']),
    ),
    ['c=d'],
    'two identical ones in one file: no guessing',
  );
  assert.ok(
    samePerson(
      { first_name: 'Ala', last_name: 'Lis', birth_date: '1950-01-01', birth_place: 'Sanok' },
      {
        first_name: 'Ala',
        last_name: 'Kot',
        birth_name: 'Lis',
        birth_date: '1950-01-01',
        birth_place: 'Sanok',
      },
    ),
  );
});

test('the year of death is enough when a date of birth is missing', () => {
  const P = (id, birth_date, death_date) => {
    const tree = T([`${id}|Jan|Lis|${birth_date}`]);
    return cleanTree({ ...tree, people: tree.people.map((p) => ({ ...p, death_date })) });
  };
  assert.deepEqual(pairs(P('a', '', '1980'), P('b', '', '1980-05-01')), ['a=b']);
  assert.deepEqual(pairs(P('a', '1900', '1980'), P('b', '', '1980')), ['a=b']);
  assert.deepEqual(pairs(P('a', '', '1980'), P('b', '', '1981')), []);
  assert.deepEqual(pairs(P('a', '1900', ''), P('b', '', '1980')), [], 'no year to compare');
  assert.deepEqual(pairs(P('a', '1901', '1980'), P('b', '1900', '1980')), [], 'other years of birth');
  assert.deepEqual(pairs(P('a', '1900', '1980'), P('b', '1900', '1981')), [], 'other years of death');
  assert.deepEqual(pairs(P('a', '1900', '1980'), P('b', '1900', '1980-05-12')), ['a=b'], 'a more exact one');
  assert.deepEqual(pairs(P('a', '1900', '1980'), P('b', '1900', '')), ['a=b'], 'a missing one');
  assert.deepEqual(pairs(P('a', '1900', '1980'), P('b', '1900', ''), P('c', '1900', '1981')), [], 'unclear');
  assert.deepEqual(pairs(P('a', '1900', ''), P('b', '1900', '1980'), P('c', '', '1980')), ['a=b=c']);
  assert.deepEqual(pairs(P('a', '1901', '1980'), P('b', '1900', '1980'), P('c', '', '1980')), [], 'unclear');
});

test('the same e-mail address joins a person despite different data', async () => {
  const P = (list, mails = {}) =>
    cleanTree({
      ...T(list),
      accounts: Object.entries(mails).map(([person, email]) => ({ person, email })),
    });
  const e = 'e@x.pl';
  assert.deepEqual(pairs(P(['a|Ewa|Lis|1960-01-01'], { a: e }), P(['A|Ewunia|Kos'], { A: 'E@x.pl' })), [
    'a=A',
  ]);
  assert.deepEqual(
    pairs(P(['a|Ewa|Lis|1960-01-01'], { a: e }), P(['A|Ewa|Lis|1960-01-01'], { A: 'inny@x.pl' })),
    ['a=A'],
    'different addresses do not separate',
  );
  assert.deepEqual(
    pairs(P(['a|Ewa|Lis|1960-01-01'], { a: e }), P(['A|Ewunia|Kos', 'B|Ewa|Lis|1960-01-01'], { A: e })),
    ['a=A'],
    'the address matters more than the data',
  );
  assert.deepEqual(
    pairs(
      P(['a|Ewa|Lis|1960-01-01'], { a: e }),
      P(['A|Ewunia|Kos|1961-01-01'], { A: e }),
      P(['c|Ewunia|Kos|1961-01-01']),
    ),
    ['a=A=c'],
    'data and address together',
  );

  const { s } = await drive();
  const make = (name, t) => s.drive.create(cleanTree({ ...t, name }));
  const a = await make('A', P(['n1|Ewa|Lis', 'n2|Jan|Lis|1950-01-01'], { n1: e }));
  const b = await make('B', P(['n1|Ola|Kos|1980-01-01', 'n2|Ewunia|Lis']));
  const see = async () => {
    await s.open([a, b]);
    return s.load();
  };
  await see();
  await s.transfer({ ids: [`n1-${a}`], to: [b], order: [a] });
  let d = await see();
  assert.deepEqual(
    [d.byId.get(`n1-${a}`).sources, d.emailIn(`n1-${a}`, 1), d.people.length],
    [[0, 1], e, 4],
    'without a year of birth the address makes copying possible',
  );
  await assert.rejects(
    save(s, `n2-${b}`, { account: e, files: [b] }),
    /already belongs to Ewa Lis in the file “B”/,
  );
  await save(s, `n1-${a}`, { account: 'new@x.pl', files: [a] });
  d = await see();
  assert.deepEqual(
    [d.emailIn(`n1-${a}`, 0), d.emailIn(`n3-${b}`, 1), d.people.length],
    ['new@x.pl', e, 5],
    'an unticked file stays unchanged',
  );
  const note = saveNote({ data: d }, d.byId.get(`n1-${b}`), {}, [b], 'new@x.pl').toString();
  assert.match(note, /the same e-mail address.*Ewa Lis/s);
  await save(s, `n1-${b}`, { account: 'new@x.pl', files: [b] });
  assert.deepEqual(
    (await see()).byId.get(`n1-${a}`).sources,
    [0, 1],
    'entering the address joins people from two files',
  );
});

test('the family of a joined person adds up, but relatives join only by their own data', () => {
  const a = T(
    ['m|Maria|Nowak|1936-01-01', 'j|Jan|Nowak|1900-01-01', 'e|Ewa|Nowak|1960-01-01', 'p|Piotr|Nowak'],
    'j>m m>e m>p',
  );
  const b = T(
    ['M|Maria|Nowak|1936-01-01', 'J|Jan|Nowak|1902-01-01', 'E|Ewa|Nowak|1960-01-01', 'O|Olga|Nowak'],
    'J>M M>E M>O',
  );
  const m = mergeTrees([{ tree: a }, { tree: b }]);
  const ix = buildIndex(m);
  assert.deepEqual(
    [ix.children('m').sort(), ix.parents('m').sort(), m.people.length],
    [['O', 'e', 'p'], ['J', 'j'], 6],
  );
});

test('the place of birth does not decide who is who, and the full name of a town is more exact', () => {
  const file = (id, place) => {
    const t = T([`${id}|Jan|Nowak|1900-01-01`]);
    return cleanTree({ ...t, people: t.people.map((p) => ({ ...p, birth_place: place })) });
  };
  const full = 'Nowa Wieś, powiat rzeszowski, podkarpackie';
  assert.deepEqual(pairs(file('a', 'Nowa Wieś, powiat elbląski'), file('A', full)), ['a=A']);
  assert.ok(isMoreExact('birth_place', full, 'Nowa Wieś') && !isMoreExact('birth_place', 'Nowa Wieś', full));
});

test('one relative in common is enough when the names and dates are the same or missing', () => {
  const ola = '|Ola|Lis|1980|F';
  const mothers = (a, b, more = {}, theirs = {}) => {
    const [x, y] = [T([`o${ola}`, `m|${a}`], 'm>o'), T([`O${ola}`, `M|${b}`], 'M>O')];
    Object.assign(x.people[1], more);
    Object.assign(y.people[1], theirs);
    return pairs(x, y).includes('m=M');
  };
  assert.ok(mothers('Anna|Lis||F', 'Anna|Lis||F'));
  assert.ok(mothers('Anna|Lis||F', 'Anna Maria|Lis|1950|F'));
  assert.ok(mothers('|||F', 'Anna|Lis|1950|F'), 'nothing is known in one file');
  assert.ok(mothers('Anna|||', '|Lis||F'));
  assert.ok(!mothers('NN|Lis||F', 'Anna|Lis||F'), 'NN is a name like any other');
  assert.ok(!mothers('Anna|Lis|1950|F', 'Anna|Lis|1953|F'), 'two mothers, an error to correct');
  assert.ok(!mothers('Anna|Lis||F', 'Anna|Kos||F'), 'another surname');
  assert.ok(!mothers('Anna|Lis||F', 'Maria|Lis||F'), 'another first name');
  assert.ok(!mothers('|||F', '|||M'), 'a mother and a father');
  assert.ok(
    !mothers('Anna|||F', 'Anna|||F', { death_date: '1990' }, { death_date: '1995' }),
    'another death',
  );
  assert.ok(mothers('Anna|||F', 'Anna|||F', { death_date: '1990' }), 'one death is missing');
  assert.ok(
    mothers('Anna|||F', 'Anna|||F', { address: 'Sanok' }, { address: 'Krosno' }),
    'places do not count',
  );
  assert.ok(
    mothers('Anna|||F', 'Anna|||F', { birth_date: 'ca. 1925' }, { birth_date: '1930' }),
    'a rough year',
  );
});

for (const [how, year, link] of [
  ['a relative', '', true],
  ['a year', '1950', false],
])
  test(`next to ${how} birth surnames count, or the usual ones when one is missing`, () => {
    const mothers = (a, b) => {
      const files = ['1', '2'].map((n) =>
        T([`o${n}|Ola|Lis|1980|F`, `m${n}|Anna||${year}|F`], link ? `m${n}>o${n}` : ''),
      );
      [a, b].forEach(([last_name, birth_name = ''], i) =>
        Object.assign(files[i].people[1], { last_name, birth_name }),
      );
      return pairs(...files).includes('m1=m2');
    };
    assert.ok(mothers(['Nowak-Kowalska', 'Nowak'], ['Kowalska', 'Nowak']));
    assert.ok(mothers(['Kowalska', 'Nowak'], ['Nowak']));
    assert.ok(mothers(['Nowak-Kowalska'], ['Nowak Kowalska']));
    assert.ok(!mothers(['Nowak-Kowalska'], ['Kowalska']), 'the whole surname counts');
    assert.ok(mothers(['Kowalska', 'Nowak'], ['Kowalska']), 'one birth surname is missing');
    assert.ok(!mothers(['Kowalska', 'NN'], ['Kowalska', 'Nowak']), 'NN is a surname like any other');
    assert.ok(!mothers(['Kowalska', 'Nowak'], ['Kowalska', 'Lis']));
    assert.ok(!mothers(['Kowalska', 'Nowak'], ['Lis']));
  });

test('a woman without a birth surname is not joined with one of two who differ in it', () => {
  const file = (id, last_name, birth_name = '') => {
    const tree = T([`${id}|Anna||1950|F`]);
    Object.assign(tree.people[0], { last_name, birth_name });
    return tree;
  };
  assert.deepEqual(
    pairs(file('a', 'Kowalska', 'Nowak'), file('b', 'Kowalska'), file('c', 'Kowalska', 'Lis')),
    [],
  );
  assert.deepEqual(
    pairs(file('a', 'Kowalska', 'Nowak'), file('b', 'Kowalska'), file('c', 'Nowak')),
    ['a=c'],
    'the birth surname tells more',
  );
});

test('someone without data does not join two people who differ', () => {
  const file = (n, mother) => T([`o${n}|Ola|Lis|1980|F`, `m${n}|${mother}||F`], `m${n}>o${n}`);
  const all = pairs(file(1, '|'), file(2, 'Anna|Lis'), file(3, 'Maria|Kos'));
  assert.deepEqual(all, ['m1=m2', 'o1=o2=o3']);
});

test('it goes on from relative to relative, but never guesses between two of one name', () => {
  const line = (n) =>
    T([`o${n}|Ola|Lis|1980|F`, `m${n}|Anna|Lis||F`, `g${n}|Ewa|Kos||F`], `m${n}>o${n} g${n}>m${n}`);
  assert.deepEqual(pairs(line(1), line(2)), ['g1=g2', 'm1=m2', 'o1=o2']);
  assert.equal(pairs(line(1), line(2), line(3)).length, 3);

  const jan = '|Jan|Lis|1950|M';
  const ours = T([`j${jan}`, 'a|Ola|Lis|1970|F', 'b|Ola|Lis|1980|F'], 'j>a j>b');
  assert.deepEqual(pairs(ours, T([`J${jan}`, 'O|Ola|Lis||F'], 'J>O')), ['j=J']);
});
