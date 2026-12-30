import test from 'node:test';
import assert from 'node:assert/strict';
import { bigFamily, ourTree, twoLineages } from './helpers/families.js';
import { buildIndex } from '../js/family/family-index.js';
import { birthYears } from '../js/tree/timeline-years.js';
import { ALL, rangeOf, rangeOnScale } from '../js/tree/generations.js';
import { SIZES, layoutOptions } from '../js/tree/look.js';
import { timeline } from '../js/tree/timeline.js';
import { VIEWS } from '../js/tree/views.js';
import { generationsOf } from '../js/tree/lineage-cards.js';
import { generationScale, peopleIn, rangeWith, scopeOf } from '../js/person/scope.js';
import { laneNet } from '../js/tree/timeline-lanes.js';
import { drawLines } from '../js/tree/timeline-lines.js';

/** All points of a path, also those inside the corners. */
function pointsOf(d) {
  const numbers = d
    .replace(/h0/, '')
    .match(/-?[\d.]+(e-?\d+)?/g)
    .map(Number);
  const points = [];
  for (let i = 0; i < numbers.length; i += 2) points.push([numbers[i], numbers[i + 1]]);
  return points;
}

function assertClear({ nodes, links }) {
  for (const a of nodes)
    for (const b of nodes)
      if (a !== b) assert.ok(Math.abs(a.x - b.x) >= a.cw || Math.abs(a.y - b.y) >= a.h, `${a.id} on ${b.id}`);
  for (const { d, people } of links.filter((link) => link.people)) {
    const points = pointsOf(d);
    for (let i = 1; i < points.length; i++) {
      const [[x0, y0], [x1, y1]] = [points[i - 1], points[i]];
      for (const node of nodes) {
        const isApart =
          Math.max(x0, x1) <= node.x - node.cw / 2 + 0.01 ||
          Math.min(x0, x1) >= node.x + node.cw / 2 - 0.01 ||
          Math.max(y0, y1) <= node.y + 0.01 ||
          Math.min(y0, y1) >= node.y + node.h - 0.01;
        assert.ok(isApart, `a line of ${people} goes over ${node.id}`);
      }
    }
  }
}

/** Lines of different couples may cross, but not run along one another. */
function assertApart({ links }) {
  const pieces = links
    .filter((link) => link.people && link.look !== 'knot')
    .flatMap(({ d, net }) => {
      const points = pointsOf(d);
      return points.slice(1).map((point, i) => ({ net, a: points[i], b: point }));
    });
  for (const axis of [0, 1]) {
    const along = 1 - axis;
    const straight = pieces.filter(
      ({ a, b }) => Math.abs(a[axis] - b[axis]) < 0.01 && Math.abs(a[along] - b[along]) > 1,
    );
    for (const p of straight)
      for (const q of straight) {
        if (p.net >= q.net || Math.abs(p.a[axis] - q.a[axis]) > 5) continue;
        const from = Math.max(Math.min(p.a[along], p.b[along]), Math.min(q.a[along], q.b[along]));
        const to = Math.min(Math.max(p.a[along], p.b[along]), Math.max(q.a[along], q.b[along]));
        assert.ok(to - from < 1, `${p.net} runs along ${q.net} for ${to - from}, axis ${axis}`);
      }
  }
}

test('on the timeline everyone stands once, and lines avoid cards and one another', () => {
  for (const ix of [buildIndex(ourTree()), bigFamily(60)]) {
    for (const options of [{}, ...SIZES.map((size) => layoutOptions(size, 'timeline'))]) {
      const chart = timeline(ix, [...ix.byId.keys()][0], options);
      assert.equal(chart.nodes.length, ix.byId.size);
      assertClear(chart);
      assertApart(chart);
    }
  }
});

test('in a large family married across all lines, no line goes over a card', () => {
  const ix = bigFamily(130);
  const chart = timeline(ix, [...ix.byId.keys()][0]);
  assert.equal(chart.nodes.length, ix.byId.size);
  assertClear(chart);
});

test('no line goes over a card in many invented families', () => {
  for (let seed = 1; seed <= 12; seed++) assertClear(timeline(buildIndex(twoLineages(seed)), 'p0'));
});

/** Ancestors of two partners, known one generation further on one side. */
function twoSides() {
  const people = [];
  const parentChild = [];
  const partnerships = [];
  const couple = (a, b, year, kids) => {
    people.push({ id: a, birth_date: String(year) }, { id: b, birth_date: String(year + 4) });
    partnerships.push({ a_id: a, b_id: b, kind: 'marriage' });
    for (const kid of kids)
      parentChild.push({ parent_id: a, child_id: kid }, { parent_id: b, child_id: kid });
  };
  people.push({ id: 'me', birth_date: '1997' }, { id: 'sister', birth_date: '1993' });
  couple('father', 'mother', 1965, ['sister', 'me']);
  couple('grandpa1', 'grandma1', 1936, ['father']);
  couple('grandpa2', 'grandma2', 1939, ['mother']);
  couple('old1', 'old2', 1906, ['grandpa1']);
  couple('old3', 'old4', 1909, ['grandma2']);
  couple('oldest1', 'oldest2', 1878, ['old4']);
  return buildIndex({ people, parentChild, partnerships });
}

test('parents are always one generation away, however far each side goes back', () => {
  const ix = twoSides();
  const generations = generationsOf(ix);
  for (const id of ix.byId.keys())
    for (const parent of ix.parents(id)) assert.equal(generations.get(parent), generations.get(id) - 1);
});

test('a line bends only when it has to', () => {
  const chart = timeline(twoSides(), 'me');
  assertClear(chart);
  assertApart(chart);
  const x = new Map(chart.nodes.map((node) => [node.id, node.x]));
  const knot = chart.links.find(({ look, people }) => look === 'knot' && people.includes('father'));
  const middle = (x.get('father') + x.get('mother')) / 2;
  assert.ok(Math.abs(pointsOf(knot.d)[0][0] - middle) < 5, 'the children stand in the middle');
  const isBent = (link) => link.people && link.look !== 'knot' && link.d.includes('Q');
  const bent = chart.links.filter(isBent).map(({ people }) => people.at(-1));
  assert.ok(bent.length <= 1 && bent.every((id) => ['me', 'sister'].includes(id)), `bent: ${bent}`);
});

test('the older, the lower, and a missing year comes from the relatives', () => {
  const ix = buildIndex({
    people: [
      { id: 'mother', birth_date: '1950' },
      { id: 'child', birth_date: '' },
      { id: 'grandchild', birth_date: '2006-05-01' },
      { id: 'partner', birth_date: '' },
    ],
    parentChild: [
      { parent_id: 'mother', child_id: 'child' },
      { parent_id: 'child', child_id: 'grandchild' },
    ],
    partnerships: [{ a_id: 'child', b_id: 'partner', kind: 'marriage' }],
  });
  assert.equal(Math.round(birthYears(ix).get('child')), 1978);
  assert.ok(birthYears(ix).get('partner'));
  const y = new Map(timeline(ix, 'child').nodes.map((node) => [node.id, node.y]));
  assert.ok(y.get('mother') > y.get('child') && y.get('child') > y.get('grandchild'));
});

test('the generations chosen on the slider keep their numbers, counted from the oldest one', () => {
  const everyone = new Map(Object.entries({ a: 70, b: 71, c: 72, d: 73 }));
  const levels = [70, 71, 72, 73];
  assert.deepEqual(rangeOnScale(levels, everyone, ALL), {
    levels,
    numbers: [1, 2, 3, 4],
    total: 4,
    from: 0,
    to: 3,
  });
  assert.deepEqual(rangeOnScale(levels, everyone, { from: 71, to: 72 }), {
    levels,
    numbers: [1, 2, 3, 4],
    total: 4,
    from: 1,
    to: 2,
  });
  assert.deepEqual(
    rangeOnScale([72, 73], everyone, ALL),
    { levels: [72, 73], numbers: [3, 4], total: 4, from: 0, to: 1 },
    'also in a scope',
  );
  assert.deepEqual(rangeOnScale(levels, everyone, { from: 5, to: 6 }).to, 3, 'everyone, like in the chart');
  assert.deepEqual(rangeOf(levels, 1, 2), { from: 71, to: 72 });
  assert.deepEqual(rangeOf(levels, 0, 2), { from: -Infinity, to: 72 }, 'the end of the scale is open');
  assert.deepEqual(rangeOf(levels, 0, 3), ALL);
});

test('hidden generations are gone with their lines in every view, and the others keep their numbers', () => {
  const ix = buildIndex(ourTree());
  const numbers = generationsOf(ix);
  const all = generationScale(ix, { chosen: [], scope: null, range: ALL });
  const range = rangeOf(all.levels, 1, 2);
  const only = peopleIn(ix, { chosen: [], scope: null, range });
  assert.deepEqual(
    [...only].sort(),
    [...ix.byId.keys()].filter((id) => all.levels.slice(1, 3).includes(numbers.get(id))).sort(),
  );
  for (const { layout } of Object.values(VIEWS)) {
    const part = layout(ix, 'jan', { only });
    const shown = part.nodes.flatMap(({ rows }) => rows.map(({ id }) => id));
    assert.deepEqual(shown.sort(), [...only].sort());
    for (const { people = [] } of part.links) assert.ok(people.every((id) => only.has(id)));
  }
  const { numbers: shownNumbers, from, to } = generationScale(ix, { chosen: [], scope: null, range });
  assert.deepEqual([shownNumbers[from], shownNumbers[to]], [2, 3]);
});

test('the generations are chosen together with the scope, and never leave nobody', () => {
  const ix = buildIndex(ourTree());
  const line = { chosen: ['andrzej'], scope: 'line' };
  const { levels, numbers } = generationScale(ix, line);
  const [oldest] = levels;
  const part = peopleIn(ix, { ...line, range: { from: -Infinity, to: oldest } });
  const whole = peopleIn(ix, line);
  assert.ok(part.size && part.size < whole.size && [...part].every((id) => whole.has(id)));
  assert.ok(numbers[0] >= 1);
  assert.deepEqual(peopleIn(ix, { ...line, range: { from: 9999, to: 9999 } }), whole);
});

test('hidden generations take their relations away before the relatives are counted', () => {
  const couple = (a, b, kids) =>
    kids.flatMap((kid) => [a, b].map((id) => ({ parent_id: id, child_id: kid })));
  const ids = ['grandpa', 'grandma', 'dad', 'mum', 'aunt', 'uncle', 'me', 'sister', 'cousin', 'son'];
  const pairs = [['grandpa', 'grandma'], ['dad', 'mum'], ['aunt', 'uncle']]; // prettier-ignore
  const ix = buildIndex({
    people: ids.map((id) => ({ id })),
    parentChild: [
      ...couple('grandpa', 'grandma', ['dad', 'aunt']),
      ...couple('dad', 'mum', ['me', 'sister']),
      ...couple('aunt', 'uncle', ['cousin']),
      { parent_id: 'me', child_id: 'son' },
    ],
    partnerships: pairs.map(([a_id, b_id]) => ({ a_id, b_id, kind: 'marriage' })),
  });
  const { levels } = generationScale(ix, { chosen: [], scope: null });
  const shown = (id, scope, from, to) =>
    [...peopleIn(ix, { chosen: [id], scope, range: rangeOf(levels, from, to) })].sort();
  assert.equal(shown('me', 'family', 0, 3).length, ids.length);
  assert.deepEqual(shown('me', 'family', 1, 3), ['dad', 'me', 'mum', 'sister', 'son'], 'no aunt, no cousin');
  assert.deepEqual(shown('me', 'family', 2, 3), ['me', 'son'], 'no parents, no sister');
  const parents = { from: levels[1], to: levels[1] };
  assert.deepEqual(rangeWith(ix, ['me'], parents), { from: levels[1], to: levels[2] }, 'marked people stay');
  assert.deepEqual(rangeWith(ix, [], parents), parents);
  assert.deepEqual(rangeWith(ix, ['me'], ALL), ALL);
  const marked = generationScale(ix, { chosen: ['me', 'dad'], scope: null, range: ALL });
  assert.deepEqual(marked.kept, { from: 1, to: 2 }, 'where the handles stop');
  const { from, to, numbers } = generationScale(ix, {
    ...{ chosen: ['me'], scope: 'family' },
    range: rangeOf(levels, 2, 3),
  });
  assert.deepEqual([numbers[from], numbers[to], numbers.length], [3, 4, 4], 'the rest can be brought back');
});

test('the timeline of the relatives of some people', () => {
  const ix = buildIndex(ourTree());
  const idsOf = (options) => new Set(timeline(ix, 'jan', options).nodes.map((node) => node.id));
  const generations = generationsOf(ix);
  assert.equal(generations.get('jan'), generations.get('helena'), 'partners share a generation');
  assert.ok(generations.get('stefan') > generations.get('jan'));
  const line = idsOf({ only: scopeOf(ix, ['andrzej'], 'line') });
  assert.ok(line.has('andrzej') && line.has('ewa'));
  for (const id of ix.ancestors('andrzej')) assert.ok(line.has(id));
  assert.ok(!line.has('danuta'));
  const both = idsOf({ only: scopeOf(ix, ['andrzej', 'danuta'], 'line') });
  assert.ok(both.has('danuta'));
  for (const id of line) assert.ok(both.has(id), 'the second person only adds');
  for (const scope of ['descendants', 'ancestors', 'relatives', 'family']) {
    const people = scopeOf(ix, ['andrzej'], scope);
    assert.deepEqual(idsOf({ only: people }), people, scope);
  }
});

test('the line to the children starts in the middle between their parents', () => {
  for (const ix of [buildIndex(ourTree()), bigFamily(60)]) {
    const { nodes, links } = timeline(ix, [...ix.byId.keys()][0]);
    const x = new Map(nodes.map((node) => [node.id, node.x]));
    for (const { d, net, people } of links.filter(({ look }) => look === 'knot')) {
      const [a, b] = people.map((id) => x.get(id));
      const aside = Math.abs(pointsOf(d)[0][0] - (a + b) / 2);
      assert.ok(aside < 1, `the knot of ${net} is ${aside} away from the middle`);
    }
  }
});

test('a line to a child bends at a distance from the card', () => {
  for (const ix of [buildIndex(ourTree()), bigFamily(60)]) {
    const { nodes, links } = timeline(ix, [...ix.byId.keys()][0]);
    const byId = new Map(nodes.map((node) => [node.id, node]));
    for (const { d, people } of links.filter(
      (link) => ['', 'step'].includes(link.look) && link.d.includes('Q'),
    )) {
      const { id, y, h } = byId.get(people.at(-1));
      const room = Number(d.match(/^M\S+ (\S+?)[LQ]/)[1]) - y - h;
      const bend = Number([...d.matchAll(/Q\S+ (\S+)/g)].at(-1)[1]) - y - h;
      const least = room > 0 ? Math.min(24, room / 2) : 24;
      assert.ok(bend > least - 1, `the line to ${id} bends ${bend} from the card`);
    }
  }
});

test('a line goes around a card to the bend of a sibling, not close under the sibling', () => {
  const card = (id, x, y) => ({ id, x, y, cw: 144, h: 186 });
  const nodes = [
    card('mother', -70, 240),
    card('father', 138, 305),
    card('older', 132, -60),
    card('younger', 306, -148),
    card('inTheWay', 310, 143),
  ];
  const family = { net: 'a', ids: ['mother', 'father'] };
  const kids = ['older', 'younger'].map((id) => ({ id, entry: 0 }));
  const links = drawLines(nodes, [family], [{ ...family, kids }]);
  const heights = kids.map(({ id }) => {
    const points = pointsOf(links.find(({ people }) => people?.at(-1) === id).d);
    return points.find(([x], i) => i > 0 && x !== points[0][0])[1];
  });
  assert.deepEqual(heights, [150, 150]);
  assertClear({ nodes, links });
});

test('the knot leaves the middle only when a line would run along the one of the parents', () => {
  const card = (id, x, y) => ({ id, x, y, cw: 144, h: 186 });
  const family = { net: 'a', ids: ['mother', 'father'] };
  const knotFor = (...others) => {
    const nodes = [card('mother', 0, 300), card('father', 700, 300), card('child', 120, -200), ...others];
    const links = drawLines(nodes, [family], [{ ...family, kids: [{ id: 'child', entry: 0 }] }]);
    assertClear({ nodes, links });
    return pointsOf(links.find(({ look }) => look === 'knot').d)[0];
  };
  assert.equal(knotFor()[0], 350);
  const [x, y] = knotFor(card('inTheWay', 350, 195)); // it stands right above the middle
  assert.ok(x > 72 && x < 350 - 72, `the knot is at ${x}`);
  assert.ok(Math.abs(y - 393) < 1);
});

test('with one partner much higher, the lines to the children are straight and start in the middle', () => {
  const card = (id, x, y) => ({ id, x, y, cw: 144, h: 186 });
  const family = { net: 'a', ids: ['mother', 'father'] };
  // The first child stands right above the middle, the others a bit aside of it.
  for (const aside of [0, 4, 15]) {
    const nodes = [
      card('mother', 64, 228),
      card('father', 256, -500),
      card('child', 160 + aside, -69),
      card('older', 0, -300),
    ];
    const kids = ['child', 'older'].map((id) => ({ id, entry: 0 }));
    const links = drawLines(nodes, [family], [{ ...family, kids }]);
    assertClear({ nodes, links });
    const knot = pointsOf(links.find(({ look }) => look === 'knot').d)[0];
    assert.equal(knot[0], 160);
    const [child, older] = kids.map(({ id }) =>
      pointsOf(links.find(({ people }) => people?.at(-1) === id).d),
    );
    assert.ok(
      child.every(([x]) => x === 160),
      `the line to the child: ${child}`,
    );
    assert.ok(older.slice(1).every(([x, y], i) => x === older[i][0] || y === older[i][1] || i > 0));
    assert.equal(older[1][0], 160, 'straight up from the knot');
  }
});

test('one wrong date does not move the relatives whose year is worked out', () => {
  const child = (id, ...parents) => parents.map((parent) => ({ parent_id: parent, child_id: id }));
  const ix = buildIndex({
    people: [
      { id: 'mother', birth_date: '1963' },
      { id: 'father', birth_date: '2024' }, // a mistake
      { id: 'daughter', birth_date: '' },
      { id: 'grandchild', birth_date: '2022' },
    ],
    parentChild: [...child('daughter', 'mother', 'father'), ...child('grandchild', 'daughter')],
    partnerships: [{ a_id: 'mother', b_id: 'father', kind: 'marriage' }],
  });
  assert.equal(birthYears(ix).get('daughter'), 1994);
});

test('a mistyped year does not make the net of lanes huge', () => {
  const card = (top) => ({ left: 0, right: 100, top, bottom: top + 186 });
  const lanes = laneNet([card(0), card(70000)], [], []).lanes[1];
  assert.ok(lanes.length < 500, `${lanes.length} lanes`);
});

test('the lines can come after the cards, and the same chart again has them at once', () => {
  const ix = bigFamily(40);
  const home = [...ix.byId.keys()][0];
  const later = timeline(ix, home, { stretch: { x: 1.13, y: 1.07 }, isLinesLater: true });
  assert.deepEqual(later.links, []);
  const found = later.lines();
  assert.ok(found.length > 0);
  const again = timeline(ix, home, { stretch: { x: 1.13, y: 1.07 }, isLinesLater: true });
  assert.equal(again.lines, undefined, 'known already');
  assert.equal(again.links, found);
  assert.deepEqual(timeline(ix, home, { stretch: { x: 1.13, y: 1.07 } }).links, found);
});
