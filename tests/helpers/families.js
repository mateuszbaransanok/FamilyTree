import { buildIndex } from '../../js/family/family-index.js';

// An invented family. Any resemblance of names is accidental.
const P = (id, first_name, last_name, sex, birth_date, death_date, more = {}) => ({
  id,
  first_name,
  last_name,
  sex,
  birth_date,
  death_date: death_date || '',
  deceased: !!death_date,
  birth_name: '',
  birth_place: '',
  address: '',
  bio: '',
  photo: '',
  cemetery: '',
  grave_lat: null,
  grave_lng: null,
  grave_photo: '',
  ...more,
});
const pow = {
  cemetery: 'Cmentarz Powązkowski, Warszawa',
  grave_lat: 52.2531,
  grave_lng: 20.9739,
};
const rak = {
  cemetery: 'Cmentarz Rakowicki, Kraków',
  grave_lat: 50.0753,
  grave_lng: 19.9535,
};
const oso = { cemetery: 'Cmentarz Osobowicki, Wrocław', grave_lat: 51.1397, grave_lng: 17.0096 };

const people = [
  P('jan', 'Jan', 'Jarzębski', 'M', '1908-03-14', '1981-01-01', {
    birth_place: 'Sandomierz',
    bio: 'A carpenter. Built the house by the market square with his own hands.',
    ...pow,
  }),
  P('helena', 'Helena', 'Jarzębska', 'F', '1912-01-01', '1994-11-02', {
    birth_name: 'Lipowska',
    bio: 'We still have her gingerbread recipe.',
    ...pow,
  }),
  P('stefan', 'Stefan', 'Jarzębski', 'M', '1934-01-01', '2009-01-01', rak),
  P('irena', 'Irena', 'Jarzębska', 'F', '1937-01-01', '2018-01-01', { birth_name: 'Wierzba', ...rak }),
  P('maria', 'Maria', 'Klonowska', 'F', '1936-08-15', '2020-01-01', { birth_name: 'Jarzębska', ...oso }),
  P('tadeusz', 'Tadeusz', 'Klonowski', 'M', '1931-01-01', '1999-01-01', oso),
  P('zofia', 'Zofia', 'Jarzębska', 'F', '1941-01-01', '', { bio: 'Remembers every date. Ask over tea.' }),
  P('henryk', 'Henryk', 'Jarzębski', 'M', '1945-01-01', '2015-01-01', pow),
  P('barbara', 'Barbara', 'Jarzębska', 'F', '1958-01-01', '', { birth_name: 'Sosna' }),
  P('lucyna', 'Lucyna', 'Brzoza', 'F', '1947-01-01', ''),
  P('wladek', 'Władysław', 'Wierzba', 'M', '1905-01-01', '1970-01-01', rak),
  P('aniela', 'Aniela', 'Wierzba', 'F', '1910-01-01', '1988-01-01', rak),
  P('andrzej', 'Andrzej', 'Jarzębski', 'M', '1959-01-01', ''),
  P('ewa', 'Ewa', 'Jarzębska', 'F', '1961-01-01', '', { birth_name: 'Dąbek' }),
  P('krystyna', 'Krystyna', 'Leszczyna', 'F', '1962-01-01', '', { birth_name: 'Jarzębska' }),
  P('piotr', 'Piotr', 'Leszczyna', 'M', '1960-01-01', ''),
  P('marek', 'Marek', 'Klonowski', 'M', '1957-01-01', ''),
  P('grazyna', 'Grażyna', 'Klonowska', 'F', '1960-01-01', ''),
  P('danuta', 'Danuta', 'Olcha', 'F', '1960-01-01', '', {
    birth_name: 'Klonowska',
    birth_place: 'Wrocław',
    address: 'Wrocław',
  }),
  P('jozef', 'Józef', 'Klonowski', 'M', '1964-05-19', '', {
    birth_place: 'Wrocław',
    address: 'ul. Lipowa 7, Wrocław',
  }),
  P('renata', 'Renata', 'Modrzew', 'F', '1965-01-01', ''),
  P('iwona', 'Iwona', 'Głóg', 'F', '1969-01-01', ''),
  P('sylwia', 'Sylwia', 'Klonowska', 'F', '1974-01-01', '', { birth_name: 'Cis' }),
  P('oskar', 'Oskar', 'Klonowski', 'M', '1989-01-01', ''),
  P('nina', 'Nina', 'Głóg', 'F', '1997-01-01', ''),
  P('adam', 'Adam', 'Głóg', 'M', '2000-01-01', ''),
  P('maja', 'Maja', 'Klonowska', 'F', '2008-01-01', ''),
  P('teresa', 'Teresa', 'Klonowska', 'F', '1967-01-01', ''),
  P('halina', 'Halina', 'Jarzębska', 'F', '1953-04-18', '', {
    birth_name: 'Jawor',
    birth_place: 'Świdnica',
  }),
  P('paulina', 'Paulina', 'Jarzębska', 'F', '1987-01-01', ''),
  P('robert', 'Robert', 'Jarzębski', 'M', '1971-01-01', ''),
  P('monika', 'Monika', 'Jarzębska', 'F', '1979-01-01', ''),
  P('igor', 'Igor', 'Jarzębski', 'M', '1994-01-01', ''),
  P('lena', 'Lena', 'Jarzębska', 'F', '1997-01-01', ''),
  P('ola', 'Aleksandra', 'Jarzębska', 'F', '1986-01-01', ''),
  P('michal', 'Michał', 'Jarzębski', 'M', '1989-01-01', ''),
  P('kasia', 'Katarzyna', 'Jarzębska', 'F', '1990-01-01', ''),
  P('tomek', 'Tomasz', 'Leszczyna', 'M', '1988-01-01', ''),
  P('magda', 'Magdalena', 'Klonowska', 'F', '1983-01-01', ''),
  P('pawel', 'Paweł', 'Klonowski', 'M', '1985-01-01', ''),
  P('agnieszka', 'Agnieszka', 'Klonowska', 'F', '1987-01-01', ''),
  P('lukasz', 'Łukasz', 'Klonowski', 'M', '1991-01-01', ''),
  P('kuba', 'Jakub', 'Olcha', 'M', '1992-01-01', ''),
  P('hania', 'Hanna', 'Jarzębska', 'F', '2016-01-01', ''),
  P('franek', 'Franciszek', 'Jarzębski', 'M', '2019-01-01', ''),
  P('zosia', 'Zofia', 'Klonowska', 'F', '2014-01-01', ''),
];
const fam = [
  ['jan', 'helena', 'stefan maria zofia henryk'],
  ['wladek', 'aniela', 'irena'],
  ['stefan', 'irena', 'andrzej krystyna'],
  ['tadeusz', 'maria', 'marek danuta jozef teresa'],
  ['henryk', 'lucyna', 'robert'],
  ['henryk', 'barbara', 'monika'],
  ['henryk', 'halina', 'paulina'],
  ['andrzej', 'ewa', 'ola michal'],
  ['piotr', 'krystyna', 'tomek'],
  ['marek', 'grazyna', 'magda pawel agnieszka lukasz'],
  // Józef: three relationships.
  ['jozef', 'renata', 'oskar'],
  ['jozef', 'iwona', 'nina adam'],
  ['jozef', 'sylwia', 'maja'],
  // Barbara: first with Henryk, then with his son Robert.
  ['robert', 'barbara', 'igor lena'],
  [null, 'danuta', 'kuba'],
  ['michal', 'kasia', 'hania franek'],
  ['pawel', null, 'zosia'],
];
const links = (rows, kinds = {}) => ({
  parentChild: rows.flatMap(([a, b, ks]) =>
    ks
      .split(' ')
      .filter(Boolean)
      .flatMap((k) => [a, b].filter(Boolean).map((p) => ({ parent_id: p, child_id: k }))),
  ),
  partnerships: rows
    .filter(([a, b]) => a && b)
    .map(([a, b]) => ({ a_id: a < b ? a : b, b_id: a < b ? b : a, kind: kinds[`${a} ${b}`] || 'marriage' })),
});
const file = (name, who, me, rel) => ({
  name,
  people: structuredClone(who),
  ...rel,
  accounts: Object.entries(me).map(([email, person]) => ({ email, person })),
});

const withStep = (rel) => ({
  ...rel,
  parentChild: [...rel.parentChild, { parent_id: 'sylwia', child_id: 'oskar', kind: 'step' }],
}); // Sylwia is Oskar's stepmother
export const ourTree = () =>
  file(
    'Our tree',
    people,
    { 'me@example.com': 'jozef', 'danuta@przyklad.pl': 'danuta', 'cousin@przyklad.pl': 'tomek' },
    withStep(
      links(fam, {
        'henryk lucyna': 'divorced',
        'henryk barbara': 'separated',
        'robert barbara': 'partner',
        'jozef renata': 'divorced',
        'jozef iwona': 'separated',
      }),
    ),
  );

// A separate file of another family. Halina is in both trees, so they can be joined through her.
const jaworowie = [
  P('j-edward', 'Edward', 'Jawor', 'M', '1924-01-01', '1990-01-01', {
    birth_place: 'Świdnica',
    cemetery: 'Cmentarz komunalny, Świdnica',
  }),
  P('j-wanda', 'Wanda', 'Jawor', 'F', '1928-01-01', '2011-01-01', { birth_name: 'Wierzba' }),
  P('j-halina', 'Halina', 'Jarzębska', 'F', '1953-04-18', '', {
    birth_name: 'Jawor',
    birth_place: 'Świdnica',
  }),
  P('j-leszek', 'Leszek', 'Jawor', 'M', '1956-01-01', ''),
  P('j-beata', 'Beata', 'Jawor', 'F', '1960-01-01', ''),
  P('j-marta', 'Marta', 'Jawor', 'F', '1984-01-01', ''),
  P('j-filip', 'Filip', 'Jawor', 'M', '1988-01-01', '', { birth_place: 'Świdnica' }),
];
export const jaworTree = () =>
  file(
    'The Jawor family',
    jaworowie,
    { 'halina@przyklad.pl': 'j-halina' },
    links([
      ['j-edward', 'j-wanda', 'j-halina j-leszek'],
      ['j-leszek', 'j-beata', 'j-marta j-filip'],
    ]),
  );

export const sampleFiles = () => ({
  ours: {
    data: ourTree(),
    perms: { 'me@example.com': 'owner', 'danuta@przyklad.pl': 'writer', 'cousin@przyklad.pl': 'reader' },
  },
  jawor: { data: jaworTree(), perms: { 'halina@przyklad.pl': 'owner', 'me@example.com': 'reader' } },
});

/** An invented family like a real one: two partners, both with ancestors, siblings, aunts and their families. */
export function twoLineages(seed) {
  const MANY = 170;
  let state = seed * 7919 + 13;
  const random = (n) => (state = (state * 16807) % 2147483647) % n;
  const family = { people: [], parentChild: [], partnerships: [] };
  const add = (year) => {
    const id = `p${family.people.length}`;
    family.people.push({ id, first_name: id, birth_date: random(4) ? String(year) : '' });
    return id;
  };
  const marry = (a, b) => family.partnerships.push({ a_id: a, b_id: b, kind: 'marriage' });
  const born = (child, ...parents) =>
    parents.forEach((parent) => family.parentChild.push({ parent_id: parent, child_id: child }));

  const addChildren = (id, year, depth) => {
    if (depth <= 0 || !random(4) || family.people.length > MANY) return;
    const partner = add(year + random(8) - 4);
    marry(id, partner);
    for (let left = random(3) + 1; left > 0; left--) {
      const childYear = year + 22 + random(12);
      const child = add(childYear);
      born(child, id, partner);
      addChildren(child, childYear, depth - 1);
    }
  };
  const addAncestors = (id, year, depth) => {
    if (depth <= 0 || family.people.length > MANY) return;
    const [fatherYear, motherYear] = [year - 24 - random(8), year - 22 - random(8)];
    const [father, mother] = [add(fatherYear), add(motherYear)];
    marry(father, mother);
    born(id, father, mother);
    for (let left = random(4); left > 0; left--) {
      const siblingYear = year - 8 + random(16);
      const sibling = add(siblingYear);
      born(sibling, father, mother);
      addChildren(sibling, siblingYear, 2);
    }
    addAncestors(father, fatherYear, depth - 1);
    addAncestors(mother, motherYear, depth - 1);
  };

  const [me, partner] = [add(1997), add(1998)];
  marry(me, partner);
  addAncestors(me, 1997, 4);
  addAncestors(partner, 1998, 3);
  born(add(2024), me, partner);
  return family;
}

/** Three generations or more of couples who marry across families. */
export function bigFamily(size) {
  const all = [];
  const parentChild = [];
  const partnerships = [];
  let seed = 7;
  const random = (n) => (seed = (seed * 16807) % 2147483647) % n;
  const add = (year) => {
    const id = `p${all.length}`;
    all.push({ id, first_name: id, birth_date: random(8) ? String(year) : '' });
    return id;
  };
  let parents = Array.from({ length: 10 }, () => add(1880 + random(12)));
  for (let year = 1905; all.length < size; year += 26) {
    const next = [];
    for (let i = 0; i + 1 < parents.length; i += 2) {
      const [a, b] = [parents[i], parents[i + 1]];
      partnerships.push({ a_id: a, b_id: b, kind: 'marriage' });
      for (let k = 0; k < 1 + random(4); k++) {
        const child = add(year + random(16));
        next.push(child);
        parentChild.push({ parent_id: a, child_id: child }, { parent_id: b, child_id: child });
      }
    }
    parents = next.sort(() => random(3) - 1);
  }
  return buildIndex({ people: all, parentChild, partnerships });
}
