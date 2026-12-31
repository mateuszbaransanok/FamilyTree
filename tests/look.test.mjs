import test from 'node:test';
import assert from 'node:assert/strict';
import { buildIndex } from '../js/family/family-index.js';
import { scopeOf } from '../js/person/scope.js';
import { MOST_ROOM, SIZES, layoutOptions } from '../js/tree/look.js';
import { layoutInShape, ratioOf } from '../js/tree/shape.js';
import { VIEWS } from '../js/tree/views.js';
import { bigFamily, ourTree } from './helpers/families.js';
import { assertNoOverlap } from './helpers/layout.js';

const ours = buildIndex(ourTree());
const big = bigFamily(150);
const families = [
  [ours, 'jozef', null],
  [big, 'p60', scopeOf(big, ['p60'], 'line')],
  [big, 'p140', scopeOf(big, ['p140'], 'ancestors')], // deep roots
];
const chart = (mode, [ix, home, only], size, ratio) =>
  layoutInShape(
    (stretch, isSketch) =>
      VIEWS[mode].layout(ix, home, { only, isSketch, ...layoutOptions(size, mode, stretch) }),
    ({ bounds }) => bounds,
    ratio,
    MOST_ROOM.chart,
  );
/** The least room between two cards, sideways or up. */
const leastRoomIn = ({ nodes }) =>
  Math.min(
    ...nodes.flatMap((a, i) =>
      nodes
        .slice(i + 1)
        .map((b) => Math.max(Math.abs(a.x - b.x) - (a.cw + b.cw) / 2, b.y - a.y - a.h, a.y - b.y - b.h)),
    ),
  );
/** How wide a photo is on a screen of the given ratio that is 1 high, up to a constant. */
const photoOn = ({ bounds: { x0, x1, y0, y1 } }, ratio) => Math.min(ratio / (x1 - x0), 1 / (y1 - y0));

for (const mode of Object.keys(VIEWS))
  test(`the chart fills the screen, larger people stay apart: ${mode}`, () => {
    for (const family of families) {
      const usual = chart(mode, family, 1, 1.8);
      const [small, large] = SIZES.map((size) => chart(mode, family, size, 1.8));
      for (const layout of [usual, small, large]) {
        assertNoOverlap(layout);
        assert.ok(leastRoomIn(layout) > 12, String(leastRoomIn(layout)));
        const widths = layout.nodes.map(({ cw, rows }) => cw / rows.length);
        assert.ok(Math.min(...widths) >= 128, 'the cards keep their proportions');
        if (family[0] !== ours) continue; // the other one is too narrow for a screen even with the most room
        const off = ratioOf(layout.bounds) / 1.8;
        assert.ok(off > 0.94 && off < 1.06, String(off)); // the shape is chosen on a sketch without the finer branches
      }
      assert.ok(photoOn(small, 1.8) < photoOn(usual, 1.8) * 0.75);
      assert.ok(photoOn(large, 1.8) >= photoOn(usual, 1.8));
      assert.ok(leastRoomIn(chart(mode, family, SIZES[1], 0.5)) > 12);
    }
  });

for (const mode of Object.keys(VIEWS))
  test(`the slider makes people larger in a picture of a large family too: ${mode}`, () => {
    for (const ratio of [1.4, 1 / 1.4]) {
      const [usual, larger, largest] = [1, 1.1, SIZES[1]].map((size) =>
        photoOn(chart(mode, [big, 'p60', null], size, ratio), ratio),
      );
      assert.ok(larger > usual * 1.05, `${ratio}: ${larger / usual}`);
      assert.ok(largest > usual * 1.15, `${ratio}: ${largest / usual}`);
    }
  });
