// The shape of the crown of the illustrated tree. The rules, see also crown.js:
// 1. The crown has a full round part over everyone, so there is no hole where nobody is.
// 2. Every branch of the family adds a clump of its own, the larger the more people are on it. That is why the crown is uneven.
import { clamp } from '../lib/numbers.js';
import { FULL, crownFrom } from './crown.js';
import { AROUND, FORK } from './illustration-places.js';
import { BELOW_CARD } from './illustration-trunk.js';

const BESIDE = 0.05; // how far a clump reaches beyond its people, at least, for half of the width of the crown
/** How high a clump reaches above and below its people: for half of its width, but between two parts of the distance between generations. */
const HIGH = { rise: 0.4, least: 0.3, most: 0.9 };
/** A clump over each card, and one over it with all the descendants of its people. */
function clumpsOfFamilies(ix, nodes, { rx, rowHeight }) {
  const crown = nodes.filter(({ row }) => row > 0);
  const over = (cards) => {
    const x0 = Math.min(...cards.map(({ x, cw }) => x - cw / 2));
    const x1 = Math.max(...cards.map(({ x, cw }) => x + cw / 2));
    const half = (x1 - x0) / 2 + Math.max(AROUND, rx * BESIDE);
    const high = clamp(half * HIGH.rise, rowHeight * HIGH.least, rowHeight * HIGH.most);
    const heights = cards.map(({ y }) => y);
    return {
      x: (x0 + x1) / 2,
      rx: half,
      y0: Math.min(...heights) - high,
      y1: Math.max(...heights) + high + BELOW_CARD,
    };
  };
  return crown.flatMap((node) => {
    const ids = new Set(node.rows.flatMap(({ id }) => [...ix.descendants(id)]));
    const branch = crown.filter(({ rows }) => rows.some(({ id }) => ids.has(id)));
    return branch.length ? [over([node]), over([node, ...branch])] : [over([node])];
  });
}

/** The crown as its `parts`, each round: { x, rx, y0, y1 }, and the edges of all of them. */
export function crownOf(ix, places) {
  const { nodes, rx, fullTop, isOne } = places;
  const full = { x: 0, rx, y0: fullTop, y1: isOne ? FORK : BELOW_CARD, ...FULL };
  return crownFrom([full, ...clumpsOfFamilies(ix, nodes, places)]);
}
