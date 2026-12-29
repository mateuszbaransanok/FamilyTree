// What users see by default: Polish, with its inflected names of relatives.
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.localStorage = { getItem: () => null };
const { lang, template, tr } = await import('../js/i18n/i18n.js');
const { childWord, parentWord } = await import('../js/family/kinds.js');
const { showDate } = await import('../js/family/dates.js');
const { relations } = await import('../js/family/kin.js');
const { kinOf } = await import('../js/i18n/kin-of.js');
const { kinFamily } = await import('./helpers/kin-family.js');

test('without a chosen language the site is in Polish', () => {
  assert.equal(lang, 'pl');
  assert.equal(tr`Sign in`, 'Zaloguj');
  assert.deepEqual(template(['<b title="Sign out">Sign in</b>']).parts, ['<b title="Wyloguj">Zaloguj</b>']);
});

test('Polish dates', () => {
  assert.deepEqual(['1943-05-12', '1943-05', '1943', 'ok. 1890'].map(showDate), [
    '12.05.1943',
    '05.1943',
    '1943',
    'ok. 1890',
  ]);
});

test('Polish names of relatives', () => {
  assert.deepEqual(
    [1, 2, 3, 4].map((depth) => childWord('F', depth)),
    ['córka', 'wnuczka', 'prawnuczka', 'praprawnuczka'],
  );
  assert.deepEqual(
    [parentWord('F', 'step'), parentWord('M', 'adoptive'), childWord('M', 1, 'step')],
    ['macocha', 'ojciec adopcyjny', 'pasierb'],
  );
});

test('Polish captions', () => {
  const family = kinFamily();
  assert.deepEqual(Object.fromEntries(relations(family, 'me')), {
    grandfather: 'dziadek',
    grandmother: 'babcia',
    father: 'ojciec',
    mother: 'matka',
    uncle: 'wujek',
    aunt: 'ciocia',
    cousin: 'kuzynka',
    brother: 'brat',
    brothersWife: 'bratowa',
    brothersFatherInLaw: 'ojciec bratowej',
    niece: 'bratanica',
    wife: 'żona',
    fatherInLaw: 'teść',
    wifesSister: 'szwagierka',
    exWife: 'była żona',
    daughter: 'córka',
    sonInLaw: 'zięć',
    grandson: 'wnuk',
    grandsonsWife: 'żona wnuka',
    cousinsPartner: 'partnerka kuzynki',
    halfSister: 'siostra przyrodnia',
    fathersPartner: 'matka siostry przyrodniej',
    greatGrandson: 'prawnuk',
    wifesGrandfather: 'dziadek żony',
  });
  assert.deepEqual(
    ['me', 'wife', 'exWife', 'greatGrandson', 'halfSister'].map((id) =>
      relations(family, 'grandfather').get(id),
    ),
    ['wnuk', 'żona wnuka', 'była żona wnuka', 'prapraprawnuk', 'wnuczka'],
  );
  assert.equal(relations(family, 'exWife').get('brother'), 'brat byłego męża');
});

test('two-word names of relatives are inflected in Polish', () => {
  const cases = {
    'siostra przyrodnia': 'siostry przyrodniej',
    'brat przyrodni': 'brata przyrodniego',
    'rodzeństwo przyrodnie': 'rodzeństwa przyrodniego',
    'dziecko adopcyjne': 'dziecka adopcyjnego',
    'matka zastępcza': 'matki zastępczej',
    'ojciec zastępczy': 'ojca zastępczego',
    'babcia cioteczna': 'babci ciotecznej',
    'była żona': 'byłej żony',
    'były mąż': 'byłego męża',
  };
  for (const [whose, inflected] of Object.entries(cases))
    assert.equal(kinOf('partner', whose), `partner ${inflected}`);
});
