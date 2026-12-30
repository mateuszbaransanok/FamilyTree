import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanTree } from '../js/data/tree-format.js';
import { readRelations } from '../js/sheet/read-relations.js';
import { ourTree } from './helpers/families.js';
import { kinFamily } from './helpers/kin-family.js';
import { buildIndex, defaultRoot } from '../js/family/family-index.js';
import { parseDate, readDate, showDate } from '../js/family/dates.js';
import { guessSex } from '../js/family/guess-sex.js';
import { fullName } from '../js/family/names.js';
import { cannotBe } from '../js/person/relations.js';
import { captionsFor, relations } from '../js/family/kin.js';
import { blankPerson } from '../js/person/draft.js';
import { readPersonForm } from '../js/person/validate.js';
import { childWord, parentWord, partnerWord } from '../js/family/kinds.js';

const ix = buildIndex(ourTree());

test('names of relatives', () => {
  assert.deepEqual(
    [0, 1, 2, 3, 4].map((d) => childWord('F', d)),
    ['', 'daughter', 'granddaughter', 'great-granddaughter', 'great-great-granddaughter'],
  );
  assert.deepEqual(
    ['M', 'F', ''].map((s) => parentWord(s)),
    ['father', 'mother', 'parent'],
  );
  assert.deepEqual(
    [
      parentWord('F', 'step'),
      parentWord('M', 'adoptive'),
      childWord('M', 1, 'step'),
      childWord('M', 2, 'step'),
    ],
    ['stepmother', 'adoptive father', 'stepson', 'grandson'],
  );
  assert.equal(partnerWord('F', ix.kind('henryk', 'lucyna')), 'ex-wife');
  assert.equal(partnerWord('F', ix.kind('robert', 'barbara')), 'partner');
  assert.equal(defaultRoot(ix), 'jan');
});

test('the sex is suggested from the family, the first name and the surname', () => {
  const sexOf = (first_name, last_name = '', people = []) => guessSex({ first_name, last_name }, people);
  for (const name of ['Anna', 'Maria Zofia', 'Noemi', 'karmen']) assert.equal(sexOf(name), 'F', name);
  for (const name of ['Jan', 'Jerzy', 'Kuba', 'Mikołaj', 'Bruno', 'Barnaba'])
    assert.equal(sexOf(name), 'M', name);
  assert.deepEqual([sexOf(''), sexOf('Jo'), sexOf('Simone')], ['', '', '']);
  assert.deepEqual([sexOf('Simone', 'Kowalska'), sexOf('Simone', 'Zawadzki')], ['F', 'M']);
  const family = [
    { first_name: 'Maja', sex: 'F' },
    { first_name: 'Gwen', sex: 'F' },
    { first_name: 'Ola', sex: 'M' },
    { first_name: 'Ola', sex: 'F' },
  ];
  assert.deepEqual([sexOf('Gwen', '', family), sexOf('Ola', '', family)], ['F', 'F']);
});

test('dates', () => {
  for (const [typed, saved] of [
    ['12.05.1943', '1943-05-12'],
    ['12-05-1943', '1943-05-12'],
    ['1943-05-12', '1943-05-12'],
    ['05-1943', '1943-05'],
    ['12.5.1943', '1943-05-12'],
    ['1943-5-2', '1943-05-02'],
    ['1943', '1943'],
    ['5.1943', '1943-05'],
    ['1943-5', '1943-05'],
    ['', ''],
  ])
    assert.equal(parseDate(typed), saved);
  const bad = ['13.1943', '1943-00', '43', 'ca. 1890', '31.02.1950', '1.13.1943', 'long ago'];
  for (const text of [...bad, '12.05-1943', '12/05/1943', '1943.05.12'])
    assert.equal(parseDate(text), null, text);
  for (const text of ['ca. 1890', 'ok. 1890', 'OK 1890', 'około 1890', 'c1890', 'about 1890', '~1890'])
    assert.equal(readDate(text), 'ca. 1890', text);
  for (const text of bad.filter((x) => x !== 'ca. 1890')) assert.equal(readDate(text), null, text);
  assert.deepEqual(['5.1943', ''].map(readDate), ['1943-05', '']);
  assert.equal(showDate('ok. 1890'), 'ca. 1890');
  assert.equal(showDate('1943-05-12'), '1943-05-12');
  assert.equal(showDate('1943-05'), '1943-05');
  assert.equal(showDate('1890'), '1890');
});

test('captions say who everyone is to the selected person', () => {
  const family = kinFamily();
  assert.deepEqual(Object.fromEntries(relations(family, 'me')), {
    grandfather: 'grandfather',
    grandmother: 'grandmother',
    father: 'father',
    mother: 'mother',
    uncle: 'uncle',
    aunt: 'aunt',
    cousin: 'cousin',
    brother: 'brother',
    brothersWife: 'sister-in-law',
    brothersFatherInLaw: 'sister-in-law’s father',
    niece: 'niece',
    wife: 'wife',
    fatherInLaw: 'father-in-law',
    wifesSister: 'sister-in-law',
    exWife: 'ex-wife',
    daughter: 'daughter',
    sonInLaw: 'son-in-law',
    grandson: 'grandson',
    grandsonsWife: 'grandson’s wife',
    cousinsPartner: 'cousin’s partner',
    halfSister: 'half-sister',
    fathersPartner: 'half-sister’s mother',
    greatGrandson: 'great-grandson',
    wifesGrandfather: 'wife’s grandfather',
  });
  assert.equal(relations(family, 'exWife').get('brother'), 'ex-husband’s brother');
  assert.equal(relations(family, null).size, 0);
  assert.equal(captionsFor(family, 'me').get('me'), 'me');
  assert.equal(captionsFor(family, null).size, 0);
  for (const id of ix.byId.keys())
    for (const word of relations(ix, id).values()) assert.ok(!/undefined|null/.test(word), word);
});

test('someone without a name is shown by what is known, and only a completely empty person is refused', () => {
  assert.deepEqual(
    [{ first_name: 'Anna' }, { last_name: 'Lis' }, { birth_name: 'Kot' }, { sex: 'F' }, {}].map(fullName),
    ['Anna', 'Lis', 'born Kot', 'Unknown', 'Unknown person'],
  );
  const { values } = blankPerson({});
  assert.throws(() => readPersonForm(values), /at least one field/);
  assert.throws(
    () => readPersonForm({ ...values, cemetery: 'Lesko' }),
    /at least one/,
    'hidden for the living',
  );
  for (const known of [{ bio: 'x' }, { sex: 'M' }, { deceased: true }, { account: 'a@example.com' }])
    readPersonForm({ ...values, ...known });
  readPersonForm(values, { newPhotos: { photo: 'data:image/png;base64,AAAA' } });
});

test('when one of a married couple has died the other is a widow or widower, and in-laws stay in-laws', () => {
  const words = (jan, ewa) => {
    const pair = buildIndex({
      people: [
        { id: 'jan', sex: 'M', ...jan },
        { id: 'ewa', sex: 'F', ...ewa },
        { id: 'mother', sex: 'F' },
      ],
      parentChild: [{ parent_id: 'mother', child_id: 'jan' }],
      partnerships: [{ a_id: 'ewa', b_id: 'jan', kind: 'marriage' }],
    });
    assert.equal(relations(pair, 'ewa').get('mother'), 'mother-in-law');
    return [relations(pair, 'ewa').get('jan'), relations(pair, 'jan').get('ewa')];
  };
  const died = (death_date) => ({ death_date });
  assert.deepEqual(words(died('?'), {}), ['late husband', 'widow']);
  assert.deepEqual(words({}, died('1950')), ['widower', 'late wife']);
  for (const [jan, ewa] of [
    [died('1950-05'), died('1971')],
    [died('?'), died('1950')],
    [{}, {}],
  ])
    assert.deepEqual(words(jan, ewa), ['husband', 'wife'], 'both have died, or neither');
});

test('a child together does not make people partners, but it seats them together', () => {
  const people = [
    { id: 'jan', sex: 'M' },
    { id: 'ewa', sex: 'F' },
    { id: 'ola', sex: 'F' },
    { id: 'kid', sex: 'F' },
  ];
  const parentChild = ['jan', 'ewa'].map((parent_id) => ({ parent_id, child_id: 'kid' }));
  const partnerships = [{ a_id: 'jan', b_id: 'ola', kind: 'marriage' }];
  const pair = buildIndex({ people, parentChild, partnerships });
  assert.deepEqual([pair.partners('jan'), pair.partners('ewa')], [['ola'], []]);
  assert.deepEqual([pair.mates('jan'), pair.mates('ewa')], [['ewa', 'ola'], ['jan']]);
  assert.equal(relations(pair, 'jan').get('ewa'), 'child’s mother');
  assert.equal(relations(pair, 'ewa').get('jan'), 'child’s father');
  assert.equal(pair.otherParent('jan', 'kid'), 'ewa');
});

test('a widowed couple from an older sheet is read as a marriage', () => {
  const people = [{ id: 'a' }, { id: 'b' }];
  const tree = cleanTree({ people, partnerships: [{ a_id: 'a', b_id: 'b', kind: 'widowed' }] });
  assert.equal(tree.partnerships[0].kind, 'marriage');
  const { partnerships } = readRelations([[], ['1', 'couple', '2', 'widowed']], (x) => x, assert.fail);
  assert.equal(partnerships[0].kind, 'marriage');
});

test('any relative can be chosen as a partner, but nobody can become their own ancestor', () => {
  const people = ['dad', 'mum', 'girl', 'son'].map((id) => ({ id }));
  const parentChild = [
    { parent_id: 'dad', child_id: 'girl' },
    { parent_id: 'girl', child_id: 'son' },
  ];
  const partnerships = [{ a_id: 'dad', b_id: 'mum', kind: 'marriage' }];
  const kin = buildIndex({ people, parentChild, partnerships });
  const blocked = (id, relation) => [...cannotBe(kin, id, relation)].sort();
  assert.deepEqual(blocked('girl', 'partner'), ['girl'], 'a father can be a partner of his daughter');
  assert.deepEqual(blocked('dad', 'partner'), ['dad', 'mum'], 'already a partner');
  assert.deepEqual(blocked('girl', 'parent'), ['dad', 'girl', 'son']);
  assert.deepEqual(blocked('girl', 'child'), ['dad', 'girl', 'son']);
});
