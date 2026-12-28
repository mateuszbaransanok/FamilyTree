import assert from 'node:assert/strict';

/** No two cards of the layout lie on each other, and none is there twice. */
export function assertNoOverlap(L) {
  for (const a of L.nodes)
    for (const b of L.nodes)
      if (a !== b)
        assert.ok(
          Math.abs(a.x - b.x) >= (a.cw + b.cw) / 2 || a.y + a.h <= b.y || b.y + b.h <= a.y,
          `${a.key} overlaps ${b.key}`,
        );
  assert.equal(new Set(L.nodes.map((n) => n.key)).size, L.nodes.length, 'unique keys');
}
