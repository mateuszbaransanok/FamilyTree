import test from 'node:test';
import assert from 'node:assert/strict';
import { ourTree } from './helpers/families.js';
import { buildIndex } from '../js/family/family-index.js';
import { otherBranches } from '../js/tree/folding.js';
import { layout } from '../js/tree/layout.js';
import { plan, rows } from '../js/tree/plan.js';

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
const whole = (i, home, max) => {
  const p = plan(i, null, home, max);
  return { ...p, L: layout(i, p.roots, (k) => !p.shut.has(k)) };
};
const shown = (L) => new Set(L.nodes.flatMap((n) => n.rows.map((r) => r.id)));
const graph = (ids, kids, pairs = []) =>
  buildIndex({
    people: [...ids].map((id) => ({ id })),
    parentChild: kids.map(([p, c]) => ({ parent_id: p, child_id: c })),
    partnerships: pairs.map(([a, b]) => ({ a_id: a, b_id: b })),
  });

test('after loading everyone is visible and expanded, and children of two families only once', () => {
  for (const home of ix.byId.keys()) {
    const { L } = whole(ix, home);
    assertNoOverlap(L);
    assert.equal(shown(L).size, ix.byId.size);
    const own = L.nodes.filter((n) => !n.ghost).map((n) => n.id);
    assert.equal(new Set(own).size, own.length);
  }
  // m (child of a) and j (child of b) have k: k is in one family, in the other the couple has a plus
  const { roots, shut, L } = whole(graph('abmjk', ['am', 'bj', 'mk', 'jk'], ['mj']), 'm');
  assert.deepEqual(
    [roots, [...shut], L.nodes.filter((n) => n.id === 'k').length],
    [['a', 'b'], ['d:j|m'], 1],
  );
});

test('unrelated families stand side by side: mine first, then from the largest', () => {
  const { roots, L } = whole(graph('abcdefgz', ['ab', 'cd', 'ce', 'cf']), 'b');
  assert.deepEqual(roots, ['a', 'c', 'g', 'z']);
  assertNoOverlap(L);
  const top = L.nodes.filter((n) => n.depth === 0);
  assert.ok(top.every((n, i) => n.y === 0 && (!i || n.x > top[i - 1].x)));
  assert.equal(
    shown(whole(graph('abc', ['ab', 'bc', 'ca']), 'a').L).size,
    3,
    'a loop in the data loses nobody',
  );
});

test('many families are arranged in rows that suit the shape of the window', () => {
  const i = graph('abcdefghij', ['ab', 'cd', 'ce', 'cf']);
  const { roots, L } = whole(i, 'b');
  const size = (x) => [x.bounds.x1 - x.bounds.x0, x.bounds.y1 - x.bounds.y0];
  for (const aspect of [0.4, 1, 1.6]) {
    const M = layout(i, roots, () => true, rows(L, aspect));
    const need = (x) => Math.max(size(x)[0] / aspect, size(x)[1]);
    assertNoOverlap(M);
    assert.ok(need(M) < need(L) && shown(M).size === 10);
  }
  assert.equal(rows(L, 100).size, 0);
});

test('a tree that is too large starts with its youngest generations collapsed', () => {
  const ids = Array.from({ length: 63 }, (_, i) => `x${i}`);
  const i = graph(
    ids,
    ids.slice(1).map((c, n) => [`x${n >> 1}`, c]),
  );
  assert.deepEqual(
    [63, 62, 31, 30, 1].map((max) => whole(i, 'x0', max).L.nodes.length),
    [63, 31, 31, 15, 1],
  );
  assert.equal(
    whole(i, 'x0', 30).L.nodes.some((n) => n.folds.some((f) => !f.open)),
    true,
  );
});

test('"One at a time" leaves at most one open couple on a level, also across unrelated families', () => {
  const d = ourTree();
  const kid = (p, c) => d.parentChild.push({ parent_id: p, child_id: c, kind: 'biological' });
  d.people.push(...['o1', 'o2', 'o3'].map((id) => ({ id })));
  kid('o1', 'o2');
  kid('o2', 'o3');
  const i = buildIndex(d);
  const { roots } = plan(i, null, 'jozef');
  const shut = new Set();
  const open = (k) => !shut.has(k);
  const draw = () => layout(i, roots, open);
  const levels = (L) => {
    const c = {};
    L.nodes.forEach((n) =>
      n.folds.forEach((f) => {
        if (f.open) c[n.depth] = (c[n.depth] || 0) + 1;
      }),
    );
    return Object.values(c);
  };
  assert.ok(roots.length > 1 && Math.max(...levels(draw())) > 1);
  const keep = (id) => {
    const L = draw();
    const n = L.nodes.find((x) => x.id === id);
    otherBranches(L, n, n.folds.find((f) => f.open)?.key).forEach((k) => shut.add(k));
  };
  keep('jozef');
  const L = draw();
  assert.ok(
    levels(L).every((n) => n === 1) &&
      L.nodes.some((n) => n.id === 'jozef' && n.open) &&
      !L.nodes.some((n) => n.id === 'o2'),
    'the other family collapses too',
  );
  [...shut].filter((k) => k.startsWith('d:o1|')).forEach((k) => shut.delete(k));
  keep('o1');
  assert.deepEqual(
    draw()
      .nodes.filter((n) => n.open)
      .map((n) => n.id),
    ['o1'],
    'opening another family collapses mine',
  );
});
