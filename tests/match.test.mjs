import test from 'node:test';
import assert from 'node:assert/strict';
import { buildIndex } from '../js/family/family-index.js';
import { branchOf } from '../js/data/branch.js';
import { isMoreExact } from '../js/data/fields.js';
import { samePerson } from '../js/data/match.js';
import { mergeTrees } from '../js/data/merge.js';
import { cleanTree } from '../js/data/tree-format.js';
import { saveNote } from '../js/person/save-notes.js';
import { drive, T, pairs } from './helpers/google.js';
import { save } from './helpers/save.js';

test('without an e-mail address only the first name, birth surname, date and place of birth decide that it is the same person', () => {
  const P = (...list) => {
    const t = T(list.map((x) => x[0]));
    return cleanTree({
      ...t,
      people: t.people.map((p, i) => ({
        ...p,
        birth_name: list[i][1] || '',
        birth_place: list[i][2] || '',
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
  assert.deepEqual(m(['a|Jan|Nowak|ca. 1900'], ['A|Jan|Nowak|1900']), [], 'an unclear date joins nobody');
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
  assert.deepEqual(m(['a|Anna|Kowalska|1960-01-01'], ['A|Anna|Zięba|1960-01-01', 'Kowalski']), ['a=A']);
  assert.deepEqual(
    m(['a|Ewa|Lis|1960-01-01'], ['A|Ewa|Lis|1960-01-01', 'Kos']),
    [],
    'the same usual surname is not enough when the birth one differs',
  );
  assert.deepEqual(m(['a|Jan|Nowak|1900-01-01', '', 'Sanok'], ['A|Jan|Nowak|1900-01-01', '', 'sanok']), [
    'a=A',
  ]);
  assert.deepEqual(m(['a|Jan|Nowak|1900-01-01', '', 'Sanok'], ['A|Jan|Nowak|1900-01-01', '', 'Gdańsk']), []);
  assert.deepEqual(
    m(['a|Jan|Nowak|1900-01-01', '', 'Sanok'], ['A|Jan|Nowak|1900-01-01']),
    ['a=A'],
    'an empty place contradicts nothing',
  );
  assert.deepEqual(
    m(
      ['a|Jan|Nowak|1900-01-01'],
      ['A|Jan|Nowak|1900-01-01', '', 'Sanok'],
      ['B|Jan|Nowak|1900-01-01', '', 'Gdańsk'],
    ),
    ['a=A'],
  );
  assert.deepEqual(m(['a|Jan|Nowak|1900-01-01', '', 'Sanok'], ['A|Jan|Nowak|1900-01-01', '', 'Sanok']), [
    'a=A',
  ]);
  assert.deepEqual(
    pairs(
      P(['a|Jan|Nowak|1900-01-01']),
      P(['b|Jan|Nowak|1900-01-01', '', 'Sanok']),
      P(['c|Jan|Nowak|1900-01-01', '', 'Gdańsk']),
    ),
    [],
    'two different places, so it is unclear which one the entry without a place belongs to',
  );
  assert.deepEqual(m(['a|Jan|Nowak|1900-01-01'], ['A|Jan|Nowak|1900-01-01', '', '']), ['a=A']);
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
      { first_name: 'Ala', last_name: 'Lis', birth_date: '1950-01-01' },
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
    await s.open([a, b], { keepOrder: true });
    return s.load();
  };
  await see();
  await s.copyPeople([`n1-${a}`], b);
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
  const note = saveNote(
    { data: d, access: d.access },
    d.byId.get(`n1-${b}`),
    {},
    { saveTo: new Set([b]), removeFrom: new Set() },
    'new@x.pl',
  ).toString();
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

test('a branch takes along those who would lose their connection without it', () => {
  const t = T(['g|G|G', 'd|D|D', 'z|Z|Z', 't|T|T', 'b|B|B', 'stranger|O|O'], 'g>d t>z t>b');
  t.partnerships.push({ a_id: 'd', b_id: 'z', kind: 'marriage' });
  assert.deepEqual([...branchOf(t, 'g')].sort(), ['b', 'd', 't', 'z']);
});

test('a town alone matches its full name, and the full one is shown', () => {
  const file = (id, place) => {
    const t = T([`${id}|Jan|Nowak|1900-01-01`]);
    return cleanTree({ ...t, people: t.people.map((p) => ({ ...p, birth_place: place })) });
  };
  const full = 'Nowa Wieś, powiat rzeszowski, podkarpackie';
  assert.deepEqual(pairs(file('a', 'nowa wieś'), file('A', full)), ['a=A']);
  assert.deepEqual(pairs(file('a', 'Nowa'), file('A', full)), [], 'only a whole name counts');
  assert.deepEqual(pairs(file('a', 'Nowa Wieś, powiat elbląski'), file('A', full)), []);
  assert.deepEqual(
    pairs(file('a', 'Nowa Wieś'), file('b', full), file('c', 'Nowa Wieś, powiat elbląski, mazowieckie')),
    [],
    'the name alone matches two different places, so it joins neither',
  );
  assert.ok(isMoreExact('birth_place', full, 'Nowa Wieś') && !isMoreExact('birth_place', 'Nowa Wieś', full));
});
