import test from 'node:test';
import assert from 'node:assert/strict';
import { buildIndex } from '../js/family/family-index.js';
import { drawLines } from '../js/tree/timeline-lines.js';
import { timeline } from '../js/tree/timeline.js';
import { birthYears } from '../js/tree/timeline-years.js';

/** `people`: { id: [year of birth, ...parents] }, `couples`: pairs of ids. */
const familyOf = (people, couples) =>
  buildIndex({
    people: Object.entries(people).map(([id, [year]]) => ({ id, birth_date: String(year) })),
    parentChild: Object.entries(people).flatMap(([id, [, ...parents]]) =>
      parents.map((parent) => ({ parent_id: parent, child_id: id })),
    ),
    partnerships: couples.map(([a, b]) => ({ a_id: a, b_id: b, kind: 'marriage' })),
  });

/** The second son has a wife of nearly the age of his parents. */
const withOldWife = () =>
  familyOf(
    {
      father: [1905],
      mother: [1905],
      first: [1931, 'father', 'mother'],
      firstWife: [1929],
      second: [1932, 'father', 'mother'],
      secondWife: [1922],
      third: [1935, 'father', 'mother'],
      thirdWife: [1938],
      grandchild: [1955, 'first', 'firstWife'],
    },
    [
      ['father', 'mother'],
      ['first', 'firstWife'],
      ['second', 'secondWife'],
      ['third', 'thirdWife'],
    ],
  );

test('parents stand close to each other under many children, also with a much older daughter-in-law', () => {
  const ix = withOldWife();
  for (const home of ix.byId.keys()) {
    const { nodes } = timeline(ix, home);
    const placeOf = (id) => nodes.find((node) => node.id === id).x;
    assert.ok(Math.abs(placeOf('mother') - placeOf('father')) < 2 * nodes[0].cw, home);
  }
});

test('partners stand together also when each of them has brothers and sisters, and many grandchildren are above', () => {
  const people = {
    ...{ grandpa1: [1905], grandma1: [1905], grandpa2: [1905], grandma2: [1905] },
    ...{ uncle: [1931, 'grandpa1', 'grandma1'], aunt: [1929] },
    ...{ father: [1935, 'grandpa1', 'grandma1'], mother: [1938, 'grandpa2', 'grandma2'] },
    otherUncle: [1941, 'grandpa2', 'grandma2'],
  };
  const couples = [
    ...[['grandpa1', 'grandma1'], ['grandpa2', 'grandma2']], // prettier-ignore
    ...[['uncle', 'aunt'], ['father', 'mother']], // prettier-ignore
  ];
  const addFamilies = (count, ...parents) => {
    for (let i = 0; i < count; i++) {
      const [kid, partner] = [`${parents[0]}${i}`, `${parents[0]}Partner${i}`];
      Object.assign(people, { [kid]: [1957 + i * 3, ...parents], [partner]: [1958 + i * 3] });
      couples.push([kid, partner]);
      for (let k = 0; k < 3; k++) people[`${kid}-${k}`] = [1985 + i * 3 + k * 3, kid, partner];
    }
  };
  addFamilies(3, 'uncle', 'aunt');
  addFamilies(5, 'father', 'mother');
  const { nodes } = timeline(familyOf(people, couples), 'grandpa1');
  const placeOf = (id) => nodes.find((node) => node.id === id).x;
  assert.ok(Math.abs(placeOf('mother') - placeOf('father')) < 2 * nodes[0].cw);
});

test('the line to the children goes below their partners when there is room, so it does not cross their lines', () => {
  const { nodes, links } = timeline(withOldWife(), 'father');
  const wife = nodes.find(({ id }) => id === 'secondWife');
  const isToKids = ({ people, look }) => look === '' && people.includes('father');
  const bent = links.filter((link) => link.people && isToKids(link) && link.d.includes('Q'));
  assert.ok(bent.length > 0);
  for (const { d } of bent) {
    const heights = [...d.matchAll(/Q\S+ (\S+)/g)].map(([, y]) => Number(y));
    assert.ok(Math.max(...heights) > wife.y + wife.h, d);
  }
});

test('a missing year is the one of the partners, or without them of the siblings, or else a generation from the parents', () => {
  const people = {
    father: [1900],
    sister: [1940, 'father'],
    brother: [1950, 'father'],
    married: ['', 'father'],
    husband: [1936],
    single: ['', 'father'],
    other: [1870],
    onlyChild: ['', 'other'],
  };
  const years = birthYears(familyOf(people, [['married', 'husband']]));
  assert.equal(years.get('married'), 1936);
  assert.equal(years.get('single'), 1945);
  assert.equal(years.get('onlyChild'), 1898);
});

test('the lines of two families cross once when they have to, and not again and again', () => {
  const card = (id, x, y) => ({ id, x, y, cw: 144, h: 186 });
  const nodes = [
    card('only', 90, -186),
    ...[530, 745, 958].map((x, i) => card(`kid${i}`, x, -186)),
    card('youngest', 1700, -143), // because of it the others have their line lower
    ...[card('father1', 740, 500), card('mother1', 920, 500)],
    ...[card('father2', 520, 300), card('mother2', 700, 300)],
  ];
  const family = (net, ids, ...kids) => ({ net, ids, kids: kids.map((id) => ({ id, entry: 0 })) });
  const families = [
    family('a', ['father1', 'mother1'], 'only'),
    family('b', ['father2', 'mother2'], 'kid0', 'kid1', 'kid2', 'youngest'),
  ];
  const links = drawLines(nodes, families, families);
  const piecesOf = (net) => {
    const lines = links.filter((link) => link.net === net && link.look === '');
    const pieces = lines.flatMap(({ d }) => {
      const numbers = d.match(/-?[\d.]+/g).map(Number);
      const points = numbers.flatMap((x, i) => (i % 2 ? [] : [[x, numbers[i + 1]]]));
      return points.slice(1).map((point, i) => [points[i], point]);
    });
    return [...new Map(pieces.map((piece) => [String(piece), piece])).values()];
  };
  const side = ([a, b], c) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
  const isCrossing = (p, q) => side(p, q[0]) * side(p, q[1]) < 0 && side(q, p[0]) * side(q, p[1]) < 0;
  const places = piecesOf('a').flatMap((p) => piecesOf('b').filter((q) => isCrossing(p, q)));
  const xs = new Set(places.map(([[x]]) => x)); // the shared trunk is drawn from several children
  assert.equal(xs.size, 1);
});
