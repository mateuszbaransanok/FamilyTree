import test from 'node:test';
import assert from 'node:assert/strict';
import { buildIndex, defaultRoot } from '../js/family/family-index.js';
import { lineage } from '../js/tree/lineage.js';
import { generationsOf } from '../js/tree/lineage-cards.js';
import { assignTracks } from '../js/tree/lineage-lines.js';
import { orderRows } from '../js/tree/lineage-order.js';
import { personX } from '../js/tree/layout.js';
import { ourTree, twoLineages } from './helpers/families.js';
import { assertNoOverlap } from './helpers/layout.js';

const charts = [ourTree(), twoLineages()].map((data) => {
  const ix = buildIndex(data);
  return { ix, chart: lineage(ix, [...ix.byId.keys()][0]) };
});
const isInAge = (ix, chart) => {
  const placeOf = (id) => personX(cardWith(chart, id), id);
  const parentsOf = (id) => String(ix.biological(id).sort());
  return [...ix.byId.keys()].every((id) =>
    ix
      .biological(id)
      .flatMap(ix.children)
      .filter((other) => parentsOf(other) === parentsOf(id))
      .filter((other) => ix.byId.get(id).birth_date < ix.byId.get(other).birth_date)
      .every((other) => placeOf(id) < placeOf(other)),
  );
};
const cardWith = ({ nodes }, id) => nodes.find((node) => node.rows.some((row) => row.id === id));

test('in the tree everyone stands once, with their partners, above their parents', () => {
  for (const { ix, chart } of charts) {
    assertNoOverlap(chart);
    const drawn = chart.nodes.flatMap((node) => node.rows.map(({ id }) => id));
    assert.deepEqual([...drawn].sort(), [...ix.byId.keys()].sort());
    for (const id of drawn) {
      for (const parent of ix.parents(id)) assert.ok(cardWith(chart, parent).y > cardWith(chart, id).y);
    }
  }
});

test('partners share a card, unless one of them was also with a parent or a child of the other', () => {
  const [{ ix, chart }] = charts;
  const apart = [...ix.byId.keys()].flatMap((id) =>
    ix
      .partners(id)
      .filter((mate) => id < mate && cardWith(chart, mate) !== cardWith(chart, id))
      .map((mate) => [id, mate]),
  );
  assert.equal(apart.length, 1);
  assert.ok(apart[0].includes('barbara'));
  const line = chart.links.find(({ look }) => look === 'apart');
  assert.deepEqual([...line.people].sort(), apart[0].sort());
});

test('a father stands to the left of the mother', () => {
  for (const { ix, chart } of charts)
    for (const node of chart.nodes.filter(({ rows }) => rows.length === 2)) {
      const sexes = node.rows.map(({ id }) => ix.byId.get(id).sex);
      assert.notDeepEqual(sexes, ['F', 'M']);
    }
});

test('in the tree a line leads to every child and goes over no card', () => {
  for (const { ix, chart } of charts) {
    const lines = chart.links.filter((link) => link.people);
    for (const id of ix.byId.keys())
      if (ix.parents(id).length)
        assert.ok(
          lines.some(({ people }) => people.at(-1) === id),
          id,
        );
    for (const { d, people } of lines) {
      const numbers = d.match(/-?[\d.]+(e-?\d+)?/g).map(Number);
      const node = cardWith(chart, people.at(-1));
      assert.ok(Math.abs(numbers.at(-2) - personX(node, people.at(-1))) < 70);
      for (let i = 2; i < numbers.length; i += 2) {
        const [x0, y0, x1, y1] = numbers.slice(i - 2, i + 2);
        for (const { x, y, cw, h, key } of chart.nodes) {
          const isApart =
            Math.max(x0, x1) <= x - cw / 2 || Math.min(x0, x1) >= x + cw / 2 ||
            Math.max(y0, y1) <= y + 0.01 || Math.min(y0, y1) >= y + h - 0.01; // prettier-ignore
          assert.ok(isApart, `a line of ${people} goes over ${key}`);
        }
      }
    }
  }
});

test('ties that go in a circle do not stop the chart', () => {
  const people = ['a', 'b', 'c'].map((id) => ({ id, first_name: id }));
  const parentChild = [['a', 'b'], ['b', 'c'], ['c', 'a']].map(([parent_id, child_id]) => ({ parent_id, child_id })); // prettier-ignore
  assert.equal(lineage(buildIndex({ people, parentChild, partnerships: [] }), 'a').nodes.length, 3);
});

/** A small family. `people`: ids with the sex, `ties`: [parent, child, kind]. */
function small(people, ties, couples = []) {
  const ix = buildIndex({
    people: Object.entries(people).map(([id, sex]) => ({ id, first_name: id, sex })),
    parentChild: ties.map(([parent_id, child_id, kind]) => ({ parent_id, child_id, kind })),
    partnerships: couples.map(([a_id, b_id]) => ({ a_id, b_id, kind: 'marriage' })),
  });
  const chart = lineage(ix, ix.byId.keys().next().value);
  assertNoOverlap(chart);
  return chart;
}
/** Where the lines to a child start: one place for each line, counted from the person given. */
const startsOf = (chart, child, person) =>
  chart.links
    .filter(({ people }) => people?.at(-1) === child)
    .map(({ d }) => Math.round(+/^M(\S+)/.exec(d)[1] - personX(cardWith(chart, person), person)));

test('a line to a child starts between two parents, also when one of them had more partners', () => {
  const kid = [['dad', 'kid'], ['mum', 'kid']]; // prettier-ignore
  assert.deepEqual(startsOf(small({ dad: 'M', mum: 'F', kid: 'F' }, kid), 'kid', 'mum'), [-64]);
  const people = { dad: 'M', mum: 'F', kid: 'F', wife: 'F', other: 'M' };
  const more = [...kid, ['dad', 'other'], ['wife', 'other']];
  const chart = small(people, more, [['dad', 'wife']]);
  assert.deepEqual([startsOf(chart, 'kid', 'mum'), startsOf(chart, 'other', 'wife')], [[-64], [64]]);
});

test('partners with children stand next to each other, and for those who cannot the line is above the mother', () => {
  const people = { dad: 'M', w1: 'F', w2: 'F', w3: 'F', w4: 'F', a: '', b: '', c: '' };
  const couples = ['w1', 'w2', 'w3', 'w4'].map((id) => ['dad', id]);
  const two = small(people, [['dad', 'a'], ['w3', 'a'], ['dad', 'b'], ['w4', 'b']], couples); // prettier-ignore
  const starts = (chart, ...pairs) => pairs.map(([kid, mum]) => Math.abs(startsOf(chart, kid, mum)[0]));
  assert.deepEqual(starts(two, ['a', 'w3'], ['b', 'w4']), [64, 64]);
  const ties = [['dad', 'a'], ['w1', 'a'], ['dad', 'b'], ['w2', 'b'], ['dad', 'c'], ['w3', 'c']]; // prettier-ignore
  const three = small(people, ties, couples);
  assert.deepEqual(starts(three, ['a', 'w1'], ['b', 'w2'], ['c', 'w3']), [64, 64, 0]);
});

test('a chain of partners stands so that every child comes from between the parents', () => {
  const people = {
    katrin: 'F',
    kris: 'M',
    kira: 'F',
    greg: 'M',
    jo: 'F',
    colin: 'M',
    milena: 'F',
    zuza: 'F',
  };
  const ties = [['kris', 'colin'], ['katrin', 'colin'], ['kris', 'milena'], ['kira', 'milena'], ['greg', 'zuza'], ['jo', 'zuza']]; // prettier-ignore
  const chart = small(people, ties, [['kira', 'greg']]);
  assert.equal(cardWith(chart, 'kira').rows.length, 5);
  for (const [kid, mum] of [
    ['colin', 'katrin'],
    ['milena', 'kira'],
    ['zuza', 'jo'],
  ])
    // prettier-ignore
    assert.equal(Math.abs(startsOf(chart, kid, mum)[0]), 64, kid);
});

test('a biological father goes before a foster mother or a step-mother, and stands in when there is no mother', () => {
  for (const kind of ['adoptive', 'foster', 'step']) {
    const ties = [['dad', 'kid', 'biological'], ['wife', 'kid', kind]]; // prettier-ignore
    const chart = small({ dad: 'M', wife: 'F', kid: 'M' }, ties, [['dad', 'wife']]);
    assert.deepEqual(startsOf(chart, 'kid', 'dad'), [0], kind);
  }
});

test('a marriage of cousins and a large family still fit in rows', () => {
  const data = ourTree();
  data.partnerships.push({ a_id: 'magda', b_id: 'tomek' });
  data.people.push({ id: 'x' });
  data.parentChild.push({ parent_id: 'magda', child_id: 'x' }, { parent_id: 'tomek', child_id: 'x' });
  assertNoOverlap(lineage(buildIndex(data), 'jan'));

  const ties = [];
  let parents = ['r'];
  for (let row = 0; row < 4; row++)
    parents = parents.flatMap((id) =>
      [1, 2, 3, 4, 5].map((i) => (ties.push([id, `${id}.${i}`]), `${id}.${i}`)),
    );
  const start = performance.now();
  const chart = small(Object.fromEntries(['r', ...ties.map(([, kid]) => kid)].map((id) => [id, ''])), ties);
  assert.equal(chart.nodes.length, 781);
  assert.ok(performance.now() - start < 3000);
});

test('hiding generations and people outside the scope leaves the others in their rows', () => {
  const [{ ix }] = charts;
  const numbers = generationsOf(ix);
  const levels = [...new Set(numbers.values())].sort((a, b) => a - b).slice(1, 3);
  const only = new Set([...numbers].filter(([, number]) => levels.includes(number)).map(([id]) => id));
  const part = lineage(ix, 'jan', { only });
  assert.equal(part.nodes.flatMap(({ rows }) => rows).length, only.size);
  assert.equal(new Set(part.nodes.map(({ y }) => y)).size, 2);
  assert.equal(lineage(ix, 'jan', { only: new Set(['jan', 'maria']) }).nodes.length, 2);
});

test('the person found is in the middle, not their whole card', () => {
  const node = { x: 100, rows: [{ id: 'a' }, { id: 'b' }] };
  assert.deepEqual([personX(node, 'a'), personX(node, 'b')], [36, 164]);
});

test('brothers and sisters stand from the oldest, always in the tree, and in “Generations” unless lines would cross', () => {
  const [{ ix, chart }] = charts;
  assert.ok(isInAge(ix, lineage(ix, chart.nodes[0].id, { isAgeFirm: true })));
  assert.ok(!isInAge(ix, chart));

  const item = (name, row, place) => ({ name, row, place, cw: 100, up: [], down: [] });
  const tie = (low, high) => {
    const made = { low, high, lowAt: 0, highAt: 0 };
    low.up.push(made);
    high.down.push(made);
  };
  // The older of two brothers has a child on the right, next to someone whose place is fixed by age too.
  const [older, younger, third] = [item('older', 0, 0), item('younger', 0, 1), item('third', 0, 2)];
  const [left, right] = [item('left', 1, 0), item('right', 1, 1)];
  tie(older, right);
  tie(younger, left);
  const orderWith = (isFirm) => {
    const rows = [
      [older, younger, third],
      [left, right],
    ];
    const groups = [
      [older, younger, third],
      [left, right],
    ];
    orderRows(rows, groups, isFirm);
    return rows.map((row) => row.map(({ name }) => name).join(' '));
  };
  assert.deepEqual(orderWith(true), ['older younger third', 'left right']);
  const [low, high] = orderWith(false);
  assert.ok(low.indexOf('older') < low.indexOf('younger') !== high.indexOf('left') < high.indexOf('right'));
  assert.ok(low.endsWith('third'), 'the order that costs nothing stays');
});

test('a chart laid out again with other room keeps the order of people', () => {
  const [{ ix, chart }] = charts;
  const orderIn = ({ nodes }) => [...nodes].sort((a, b) => a.y - b.y || a.x - b.x).map(({ key }) => key);
  const wide = lineage(ix, [...ix.byId.keys()][0], { gap: 200, stretch: { x: 2, y: 1 } });
  assert.deepEqual(orderIn(wide), orderIn(chart));
});

test('an order that contradicts an earlier one is left out, and nobody is lost', () => {
  const item = (name, place) => ({ name, place, cw: 100, up: [], down: [] });
  const [a, b, c] = [item('a', 3), item('b', 2), item('c', 1)];
  const row = [a, b, c];
  orderRows(
    [row],
    [
      [a, b],
      [b, c],
      [c, a],
    ],
  );
  assert.deepEqual(
    row.map(({ name }) => name),
    ['a', 'b', 'c'],
  );
});

test('lines turn at such heights that they do not cross without need, also with another line in between', () => {
  const turns = [
    { from: 0, to: [40, 120] },
    { from: 55, to: [200] },
    { from: 130, to: [280] },
  ];
  assignTracks(turns);
  const [first, second, third] = turns.map(({ track }) => track);
  assert.ok(third < second && second < first);
});

test('every row has the number of its generation, also when the oldest ones are hidden', () => {
  for (const { ix } of charts) {
    const levels = generationsOf(ix);
    const oldest = Math.min(...levels.values());
    const only = new Set([...levels].filter(([, level]) => level > oldest).map(([id]) => id));
    const { nodes, generations } = lineage(ix, defaultRoot(ix), { only });
    assert.equal(generations[0].number, 2);
    for (const { y, h, rows } of nodes)
      for (const { id } of rows)
        assert.equal(
          generations.find(({ middle }) => middle === y + h / 2).number,
          levels.get(id) - oldest + 1,
        );
  }
});
