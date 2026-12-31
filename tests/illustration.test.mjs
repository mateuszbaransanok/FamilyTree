import test from 'node:test';
import assert from 'node:assert/strict';
import { buildIndex } from '../js/family/family-index.js';
import { scopeOf } from '../js/person/scope.js';
import { grow } from '../js/tree/backdrop-shape.js';
import { illustration } from '../js/tree/illustration.js';
import { sideBySide } from '../js/tree/illustration-trunk.js';
import { FACE, H, personX } from '../js/tree/layout.js';
import { bigFamily, ourTree } from './helpers/families.js';

const placesOf = ({ nodes }) =>
  nodes.flatMap((node) =>
    node.rows.map(({ id }) => ({ id, x: personX(node, id), y: node.y + FACE, row: node.row })),
  );

test('nobody covers anyone, children are above their parents, and branches reach them', () => {
  const ours = buildIndex(ourTree());
  const wide = bigFamily(300);
  const cases = [
    [ours, [...ours.byId.keys()][0]],
    [wide, 'p0'],
    ...['line', 'relatives', 'ancestors', 'chosen'].map((scope) => [
      wide,
      'p150',
      scopeOf(wide, ['p150'], scope),
    ]),
  ];
  for (const [ix, home, only = null] of cases) {
    const { nodes, links, wood, bounds } = illustration(ix, home, { only });
    const people = placesOf({ nodes });
    assert.deepEqual(people.map(({ id }) => id).sort(), [...(only || ix.byId.keys())].sort());
    const at = new Map(people.map((place) => [place.id, place]));
    for (const [i, a] of nodes.entries())
      for (const b of nodes.slice(i + 1))
        assert.ok(
          Math.abs(a.x - b.x) * 2 >= a.cw + b.cw - 1 || Math.abs(a.y - b.y) > a.h,
          `${a.key} ${b.key}`,
        );
    for (const a of people) {
      assert.ok(a.x > bounds.x0 && a.x < bounds.x1 && a.y > bounds.y0 && a.y < bounds.y1);
      for (const child of ix.children(a.id))
        if (at.has(child)) {
          assert.ok(at.get(child).y < a.y, `${child} above ${a.id}`);
          assert.ok(
            links.some(({ people: ids }) => ids.at(-1) === child),
            `a branch to ${child}`,
          );
        }
    }
    assert.ok(wood.points.every(({ x, y, w }) => [x, y, w].every(Number.isFinite) && w >= 0));
    assert.ok(wood.chains.every((chain) => chain.length > 1 && chain.every((i) => wood.points[i])));
    assert.ok(links.every(({ d }) => !/NaN|undefined/.test(d)));
  }
});

test('the trunk is at the generation with the fewest cards that nearly everyone comes from or leads to', () => {
  const trunkOf = (ix, home, only = null) =>
    placesOf(illustration(ix, home, { only }))
      .filter(({ row }) => !row)
      .map(({ id }) => id)
      .sort();
  const ix = bigFamily(300);
  // One card each: the couple is the trunk, and the child is in the crown.
  assert.deepEqual(trunkOf(ix, 'p150', scopeOf(ix, ['p150'], 'ancestors')), [...ix.parents('p150')].sort());
  assert.ok(trunkOf(ix, 'p150', scopeOf(ix, ['p150'], 'descendants')).includes('p150'));

  // The only great-grandchild is no trunk, though the generation is the narrowest.
  const pairs = 'a-b1 a-b2 a-b3 a2-b1 a2-b2 a2-b3 b1-c'.split(' ').map((pair) => pair.split('-'));
  const small = buildIndex({
    people: ['a', 'a2', 'b1', 'b2', 'b3', 'c'].map((id) => ({ id, first_name: id })),
    parentChild: pairs.map(([parent_id, child_id]) => ({ parent_id, child_id })),
    partnerships: [{ a_id: 'a', b_id: 'a2', kind: 'marriage' }],
  });
  assert.deepEqual(trunkOf(small, 'a'), ['a', 'a2']);
});

test('the only child above the trunk is in the middle of the height of the crown', () => {
  const ix = bigFamily(300);
  const { nodes, wood } = illustration(ix, 'p150', { only: scopeOf(ix, ['p150'], 'ancestors') });
  const child = nodes.find(({ rows }) => rows.some(({ id }) => id === 'p150'));
  const top = Math.min(...wood.points.map(({ y }) => y * wood.unit));
  const bottom = -150; // where the trunk divides
  const place = (child.y + child.h / 2 - bottom) / (top - bottom);
  assert.ok(place > 0.4 && place < 0.6, String(place));
});

test('limbs side by side fill the trunk from edge to edge, in the order of where they lead', () => {
  const wood = { x: 10, half: 100 };
  const limbs = [
    ['right', { x: 900, weight: 1 }],
    ['left', { x: -50, weight: 6 }],
    ['middle', { x: 40, weight: 2 }],
  ];
  const starts = [...sideBySide(limbs, wood)];
  assert.deepEqual(
    starts.map(([key]) => key),
    ['left', 'middle', 'right'],
  );
  const edges = starts.map(([, { x, half }]) => [x - half, x + half]);
  assert.ok(Math.abs(edges[0][0] + 90) < 1e-6 && Math.abs(edges.at(-1)[1] - 110) < 1e-6);
  edges.slice(1).forEach(([left], i) => assert.ok(left <= edges[i][1], 'no gap between them'));
  assert.deepEqual([...sideBySide([limbs[0]], wood)], [['right', { x: 10, half: 100 }]]);
});

test('a branch is the person, their descendants and the partners of all of them', () => {
  const wide = bigFamily(300);
  const of = (scope) => scopeOf(wide, ['p150'], scope);
  const partners = [...of('descendants')].flatMap((id) => wide.partners(id));
  assert.deepEqual([...of('branch')].sort(), [...new Set([...of('descendants'), ...partners])].sort());
});

test('a finer branch or root is never thicker than what it grows out of', () => {
  const ix = bigFamily(150);
  const { wood } = illustration(ix, [...ix.byId.keys()][0]);
  const { points } = wood;
  assert.deepEqual(
    points.filter((p) => p.up >= 0 && p.w > points[p.up].w + 1e-9),
    [],
  );
});

/** Three generations, where a couple in the middle one has no parents, like most people who married into a family. */
function familyWithInLaws() {
  const people = [];
  const parentChild = [];
  const partnerships = [];
  const add = (id) => people.push({ id, first_name: id }) && id;
  const couple = (id) => {
    partnerships.push({ a_id: add(id), b_id: add(`${id}-2`), kind: 'married' });
    return [id, `${id}-2`];
  };
  const child = (parents, id) =>
    parents.forEach((parent_id) => parentChild.push({ parent_id, child_id: id }));
  for (let i = 0; i < 6; i++) {
    const old = couple(`old${i}`);
    for (let k = 0; k <= i * 2; k++) {
      const young = couple(`young${i}-${k}`);
      child(old, young[0]);
      if (k % 2) child(couple(`in-laws${i}-${k}`), young[1]);
      for (let n = 0; n < k; n++) child(young, add(`kid${i}-${k}-${n}`));
    }
  }
  return buildIndex({ people, parentChild, partnerships });
}

test('a branch above a card is never thicker than the one that holds the card', () => {
  for (const ix of [buildIndex(ourTree()), bigFamily(300), familyWithInLaws()]) {
    const { nodes, wood } = illustration(ix, [...ix.byId.keys()][0]);
    const limbs = wood.chains
      .slice(1) // without the trunk
      .map((chain) => chain.map((i) => wood.points[i]))
      .filter((line) => line.every(({ up }) => up < 0))
      .map((line) => line.map(({ x, y, w }) => ({ x: x * wood.unit, y: y * wood.unit, w: w * wood.unit })));
    let checked = 0;
    for (const { key, x, y, cw, row } of nodes.filter((node) => node.row >= 0)) {
      const isAt = (point, height) => Math.abs(point.x - x) < cw / 2 && Math.abs(point.y - height) < 1;
      const under = y + H - 4;
      const below = limbs.filter((line) => isAt(line.at(-1), y + FACE)).map((line) => line.at(-13).w); // where the last bend starts
      const above = limbs
        .filter((line) => isAt(line[0], under) && line.at(-1).y < y)
        .map((line) => line.find((point) => point.y < y).w);
      if (!below.length || !above.length) continue;
      checked++;
      assert.ok(Math.max(...above) <= Math.max(...below) * 1.01, `${key} in row ${row}`);
    }
    assert.ok(checked > 5);
  }
});

test('the lower the generation, the thicker its branches', () => {
  for (const ix of [buildIndex(ourTree()), familyWithInLaws()]) {
    const { nodes, wood } = illustration(ix, [...ix.byId.keys()][0]);
    const ends = wood.chains.slice(1).filter((chain) => chain.length > 13);
    /** The widths of the branches that lead to the cards of the row, where their last bend starts. */
    const widths = (row) =>
      nodes
        .filter((node) => node.row === row)
        .flatMap(({ x, y, cw }) =>
          ends.filter((chain) => {
            const end = wood.points[chain.at(-1)];
            return Math.abs(end.x * wood.unit - x) < cw / 2 && Math.abs(end.y * wood.unit - y - FACE) < 1;
          }),
        )
        .map((chain) => wood.points[chain.at(-13)].w);
    const average = (list) => list.reduce((a, b) => a + b, 0) / list.length;
    const rows = [...new Set(nodes.map(({ row }) => row))].filter((row) => row >= 0).sort((a, b) => a - b);
    const thick = rows
      .map(widths)
      .filter((list) => list.length)
      .map(average);
    assert.ok(thick.length > 1);
    thick.slice(1).forEach((width, i) => assert.ok(width < thick[i], `row ${i + 1}: ${thick}`));
  }
});

test('the crown is the highest in the middle, also when the youngest are only at its sides', () => {
  const people = [{ id: 'root', first_name: 'root' }];
  const parentChild = [];
  const child = (parent_id, id) => {
    people.push({ id, first_name: id });
    parentChild.push({ parent_id, child_id: id });
    return id;
  };
  for (let i = 0; i < 9; i++) {
    let last = child('root', `child${i}`);
    if (i < 3 || i > 5) for (let k = 0; k < 4; k++) last = child(last, `${last}-${k}`);
  }
  for (const ix of [
    buildIndex({ people, parentChild, partnerships: [] }),
    buildIndex(ourTree()),
    bigFamily(300),
  ]) {
    const { wood } = illustration(ix, [...ix.byId.keys()][0]);
    const leaves = wood.leaves.flat().map(({ at }) => wood.points[at]);
    const reach = Math.max(...leaves.map(({ x }) => Math.abs(x)));
    /** The height of the highest leaves in this part of the width: 0 in the middle, 1 at the edge. */
    const top = (from, to) =>
      Math.max(
        ...leaves
          .filter(({ x }) => Math.abs(x) >= from * reach && Math.abs(x) <= to * reach)
          .map(({ y }) => -y),
      );
    assert.ok(top(0, 0.2) > top(0.3, 0.6));
    assert.ok(top(0, 0.2) > top(0.6, 1) * 1.05);
  }
});

test('the generations in the crown bend like a dome', () => {
  for (const ix of [buildIndex(ourTree()), familyWithInLaws()]) {
    const { nodes } = illustration(ix, [...ix.byId.keys()][0]);
    const crown = nodes.filter(({ row }) => row > 0);
    const reach = Math.max(...crown.map(({ x }) => Math.abs(x)));
    for (const row of new Set(crown.map((node) => node.row))) {
      const heights = (isIn) =>
        crown.filter((node) => node.row === row && isIn(Math.abs(node.x) / reach)).map(({ y }) => y);
      const [middle, sides] = [heights((away) => away < 0.3), heights((away) => away > 0.8)];
      if (middle.length && sides.length) assert.ok(Math.max(...middle) < Math.min(...sides), `row ${row}`);
    }
  }
});

test('the tree stays the same object until its limbs change, so that it is not grown and drawn again', () => {
  const ix = bigFamily(60);
  const { wood } = illustration(ix, 'p0');
  assert.equal(illustration(bigFamily(60), 'p0').wood, wood, 'the same family read again');
  const other = illustration(bigFamily(61), 'p0').wood;
  assert.notEqual(other, wood);
  assert.deepEqual(illustration(ix, 'p0').wood, wood, 'grown again, and the same');
});

test('branches grow to the nearest goals', () => {
  const points = [
    { x: -100, y: 0 },
    { x: 100, y: 0 },
  ];
  grow(points, [0, 1], [{ x: -100, y: -60 }, { x: 130, y: -50 }], () => 0.5, 'up'); // prettier-ignore
  const from = (i) => (points[i].up === undefined ? i : from(points[i].up));
  const nearest = (x, y) =>
    points.map((p, i) => ({ i, far: Math.hypot(p.x - x, p.y - y) })).sort((a, b) => a.far - b.far)[0];
  for (const [x, y, start] of [
    [-100, -60, 0],
    [130, -50, 1],
  ]) {
    // prettier-ignore
    const { i, far } = nearest(x, y);
    assert.ok(far <= 19);
    assert.equal(from(i), start);
  }
});
