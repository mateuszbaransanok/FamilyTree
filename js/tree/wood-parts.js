// Parts of the illustrated tree: what of it reaches into a rectangle, so that only that has to be drawn.
import { reachOfClump } from './backdrop-draw.js';

export const LEAF = 30; // how far a leaf reaches from its point, in units

/** Where the points of the tree are, without wind. */
export const dotsOf = ({ points, unit }) => points.map(({ x, y }) => ({ x: x * unit, y: y * unit }));

/** The edges of the places, with some room around. */
export function boxAround(places, room) {
  const box = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity };
  for (const { x, y } of places) {
    box.x0 = Math.min(box.x0, x - room);
    box.x1 = Math.max(box.x1, x + room);
    box.y0 = Math.min(box.y0, y - room);
    box.y1 = Math.max(box.y1, y + room);
  }
  return box;
}

const touches = (a, b) => a.x0 <= b.x1 && a.x1 >= b.x0 && a.y0 <= b.y1 && a.y1 >= b.y0;

/** The edges of every branch. */
export const boxesOf = ({ points, chains, unit }, dots) =>
  chains.map((chain) => {
    const thickest = Math.max(...chain.map((i) => points[i].w));
    return boxAround(
      chain.map((i) => dots[i]),
      (thickest + 2) * unit,
    );
  });

const known = new WeakMap();

/** What is needed to draw pieces of this tree, counted once: { wood, dots, boxes }. */
export function partsOf(wood) {
  if (!known.has(wood)) {
    const dots = dotsOf(wood);
    known.set(wood, { wood, dots, boxes: boxesOf(wood, dots) });
  }
  return known.get(wood);
}

/** The tree with only what reaches into the `box`. `boxes`: from boxesOf(). */
export function treeIn(box, wood, { dots, boxes }) {
  const room = LEAF * wood.unit;
  const near = dots.map(
    ({ x, y }) => x > box.x0 - room && x < box.x1 + room && y > box.y0 - room && y < box.y1 + room,
  );
  return {
    points: wood.points,
    chains: wood.chains.filter((_, i) => !i || touches(boxes[i], box)), // the first one is the trunk, which is drawn in its own way
    leaves: wood.leaves.map((leaves) => leaves.filter(({ at }) => near[at])),
    clumps: wood.clumps.filter(({ at, size }) =>
      touches(boxAround([dots[at]], reachOfClump(size) * wood.unit), box),
    ),
  };
}
