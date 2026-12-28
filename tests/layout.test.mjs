import test from 'node:test';
import { nextPlace } from '../js/tree/places.js';
import assert from 'node:assert/strict';
import { ourTree } from './helpers/families.js';
import { buildIndex } from '../js/family/family-index.js';
import { relations } from '../js/family/kin.js';
import { lastOpen, nextClosed } from '../js/tree/folding.js';
import { PAD, TILE, layout, personX } from '../js/tree/layout.js';

const data = ourTree();
const ix = buildIndex(data);
function assertNoOverlap(L) {
  for (const a of L.nodes)
    for (const b of L.nodes)
      if (a !== b)
        assert.ok(
          Math.abs(a.x - b.x) >= (a.cw + b.cw) / 2 || a.y + a.h <= b.y || b.y + b.h <= a.y,
          `${a.key} overlaps ${b.key}`,
        );
  assert.equal(new Set(L.nodes.map((n) => n.key)).size, L.nodes.length, 'unique keys');
}

test('cards do not overlap, for every person and every level of expanding', () => {
  for (const id of ix.byId.keys())
    for (const max of [0, 1, 2, 99]) assertNoOverlap(layout(ix, id, (_, d) => d < max));
});

test('a child without the other parent has a minus of their own', () => {
  const d = {
    people: ['o', 'x', 'y', 'k', 'z'].map((id) => ({ id })),
    parentChild: [
      ['o', 'k'],
      ['o', 'z'],
      ['x', 'z'],
    ].map(([p, c]) => ({ parent_id: p, child_id: c })),
    partnerships: [
      { a_id: 'o', b_id: 'x' },
      { a_id: 'o', b_id: 'y' },
    ],
  };
  const L = layout(buildIndex(d), 'o', (key) => key !== 'd:o|x');
  assert.deepEqual(
    L.nodes[0].folds.map((f) => [f.key, f.open]),
    [
      ['d:o|', true],
      ['d:o|x', false],
    ],
  );
  assert.deepEqual(
    L.nodes[0].kids.map((k) => k.id),
    ['k'],
  );
});

test('a large family: 5 children over 5 generations', () => {
  const big = { people: [{ id: 'r' }], parentChild: [], partnerships: [] };
  let gen = ['r'];
  for (let g = 0; g < 4; g++)
    gen = gen.flatMap((p) =>
      Array.from({ length: 5 }, (_, i) => {
        const id = `${p}.${i}`;
        big.people.push({ id });
        big.parentChild.push({ parent_id: p, child_id: id });
        return id;
      }),
    );
  const t = performance.now();
  const bix = buildIndex(big);
  const all = layout(bix, 'r', () => true);
  assert.equal(all.nodes.length, 781);
  assert.ok(performance.now() - t < 1000);
  const top = layout(bix, 'r', (_, d) => d < 1);
  assert.equal(top.nodes.at(-1).folds[0].hidden, 155);
});

test('couples and whole generations stand on one level', () => {
  const L = layout(ix, 'jan', () => true);
  for (const d of [1, 2, 3, 4])
    assert.equal(new Set(L.nodes.filter((n) => n.depth === d).map((n) => n.y)).size, 1);
  const henryk = L.nodes.find((n) => n.id === 'henryk');
  assert.deepEqual(
    henryk.rows.map((r) => r.id),
    ['henryk', 'lucyna', 'barbara', 'halina'],
  );
  assert.equal(henryk.cw, 4 * TILE + 2 * PAD);
});

test('only seven siblings split into two columns', () => {
  const kids = (n) => {
    const d = { people: [{ id: 'r' }], parentChild: [], partnerships: [] };
    for (let i = 0; i < n; i++) {
      d.people.push({ id: `k${i}` });
      d.parentChild.push({ parent_id: 'r', child_id: `k${i}` });
    }
    const L = layout(buildIndex(d), 'r', () => true);
    assertNoOverlap(L);
    return new Set(L.nodes.map((x) => x.x)).size;
  };
  assert.equal(kids(6), 7);
  assert.equal(kids(9), 3);
});

test('a marriage of cousins does not loop the layout', () => {
  const d = ourTree();
  d.partnerships.push({ a_id: 'magda', b_id: 'tomek' });
  d.people.push({ id: 'x' });
  d.parentChild.push({ parent_id: 'magda', child_id: 'x' }, { parent_id: 'tomek', child_id: 'x' });
  const i = buildIndex(d);
  assertNoOverlap(layout(i, 'jan', () => true));
  assertNoOverlap(layout(i, 'x', () => true));
});

test('a partner of the father and later of his son stands next to both', () => {
  const L = layout(ix, 'jan', () => true);
  assertNoOverlap(L);
  const where = L.nodes.filter((n) => n.rows.some((r) => r.id === 'barbara'));
  assert.deepEqual(where.map((n) => n.id).sort(), ['henryk', 'robert']);
});

test('the child of the couple below stands first, and the line leads straight to them', () => {
  const L = layout(ix, 'jan', () => true);
  for (const n of L.nodes) {
    assert.equal(n.rows[0].id, n.id);
    assert.ok(n.rows.slice(1).every((r) => r.mate));
    assert.equal(n.own, PAD + TILE / 2 - n.cw / 2);
  }
});

test('children stand above their parents, and lines join the edges of the cards', () => {
  const { nodes, links } = layout(ix, 'jan', () => true);
  for (const n of nodes) for (const kid of n.kids) assert.ok(kid.y + kid.h < n.y);
  const edges = (pick) => new Set(nodes.map(pick));
  const tops = edges((n) => n.y);
  const bottoms = edges((n) => n.y + n.h);
  for (const { d } of links) {
    assert.ok(tops.has(+/^M\S+ (\S+?)V/.exec(d)[1]), d);
    assert.ok(bottoms.has(+/V(\S+)$/.exec(d)[1]), d);
  }
});

test('only the parents of the root stand below it', () => {
  const below = (id) => {
    const L = layout(ix, id, () => true);
    assert.equal(L.nodes[0].id, id);
    assertNoOverlap(L);
    return L.nodes.filter((n) => n.y > L.nodes[0].y).flatMap((n) => n.rows.map((r) => r.id));
  };
  assert.deepEqual(below('jan'), []);
  assert.deepEqual(below('jozef').sort(), ['maria', 'tadeusz']);
  assert.equal(below('hania').length, 2);
});

test('with several partners children come out above the right one', () => {
  const n = layout(ix, 'jozef', () => true).nodes[0];
  assert.deepEqual(
    n.rows.map((r) => r.id),
    ['jozef', 'renata', 'iwona', 'sylwia'],
  );
  for (const k of n.kids) {
    const mate = n.rows.findIndex((r) => r.mate && ix.biological(k.id).includes(r.id));
    assert.equal(k.port, PAD + (mate + 0.5) * TILE - n.cw / 2);
  }
});

test('each couple collapses only its own children', () => {
  const see = (...shut) => {
    const L = layout(ix, 'jozef', (key) => !shut.includes(key));
    const [n] = L.nodes;
    assertNoOverlap(L);
    assert.equal(n.rows.length, 4);
    assert.deepEqual(
      n.folds.map((f) => f.mate),
      ['renata', 'iwona', 'sylwia'],
    );
    return [n.kids.map((k) => k.id).join(), n.folds.map((f) => f.hidden).join()];
  };
  assert.deepEqual(see(), ['oskar,nina,adam,maja', '0,0,0']);
  assert.deepEqual(see('d:jozef|iwona'), ['oskar,maja', '0,2,0']);
  assert.deepEqual(see('d:jozef|renata', 'd:jozef|iwona', 'd:jozef|sylwia'), ['', '1,2,1']);
});

test('collapsing and expanding one generation at a time', () => {
  const open = new Map();
  const draw = () => layout(ix, 'jan', (k, d) => open.get(k) ?? d < 2);
  const last = () => Math.max(...draw().nodes.map((n) => n.depth));
  const seen = [last()];
  for (let i = 0; i < 4; i++) {
    nextClosed(draw()).forEach((k) => open.set(k, true));
    seen.push(last());
  }
  assert.deepEqual(seen, [2, 3, 4, 4, 4]);
  assert.equal(draw().nodes.length, layout(ix, 'jan', () => true).nodes.length);
  for (let i = 0; i < 5; i++) {
    lastOpen(draw()).forEach((k) => open.set(k, false));
    seen.push(last());
  }
  assert.deepEqual(seen.slice(5), [3, 2, 1, 0, 0]);
  // expanding reaches everyone, also a branch collapsed by hand lower than the others
  open.clear();
  open.set('d:maria|tadeusz', false);
  assert.ok(nextClosed(draw()).includes('d:maria|tadeusz'));
  assert.ok(nextClosed(draw()).length > 1);
});

test('stepmother: the child stands above the biological parents, and next to her as a stepchild', () => {
  const at = (id) => {
    const L = layout(ix, id, () => true);
    assertNoOverlap(L);
    return L.nodes[0];
  };
  assert.equal(at('jozef').folds.find((f) => f.kids.includes('oskar')).mate, 'renata');
  const s = at('sylwia');
  const kid = s.kids.find((k) => k.id === 'oskar');
  assert.deepEqual(
    [s.folds.find((f) => f.kids.includes('oskar')).mate, relations(ix, 'sylwia').get(kid.id)],
    ['jozef', 'stepson'],
  );
  assert.deepEqual(ix.parents('oskar'), ['jozef', 'renata', 'sylwia'], 'biological ones first');
  assert.ok(!ix.partners('renata').includes('sylwia'), 'a mother and a stepmother are not a couple');
  assert.deepEqual(
    layout(ix, 'oskar', () => true)
      .nodes.at(-1)
      .rows.map((r) => relations(ix, 'oskar').get(r.id)),
    ['father', 'mother', 'stepmother'],
  );
});

test('moving on to the next place of a person goes from left to right and starts again', () => {
  const at = (key, x, ...ids) => ({ key, x, y: 0, rows: ids.map((id) => ({ id })) });
  const nodes = [at('right', 9, 'spouse', 'me'), at('left', 1, 'me', 'spouse'), at('other', 5, 'aunt')];
  const visited = [];
  for (let last, i = 0; i < 3; i++) visited.push((last = nextPlace(nodes, 'me', last).key));
  assert.deepEqual(visited, ['left', 'right', 'left']);
  assert.equal(nextPlace(nodes, 'me', 'other').key, 'left');
  assert.equal(nextPlace(nodes, 'nobody'), undefined);
});

test('the person found is in the middle, not their whole card', () => {
  const node = { x: 100, rows: [{ id: 'a' }, { id: 'b' }] };
  assert.deepEqual([personX(node, 'a'), personX(node, 'b')], [36, 164]);
  assert.equal(personX({ x: 100, rows: [{ id: 'a' }] }, 'a'), 100);
});
