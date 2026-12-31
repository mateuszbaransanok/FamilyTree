// The shape of the crown of the illustrated tree, and its leaves. The rules:
// 1. The crown has a full round part over everyone, so there is no hole where nobody is.
// 2. Every branch of the family adds a clump of its own, the larger the more people are on it. That is why the crown is uneven.
// 3. The finer branches grow evenly everywhere inside, and their leaves leave some sky between them.
import { clamp, mix } from './bough.js';
import { AROUND, FORK } from './illustration-places.js';
import { BELOW_CARD } from './illustration-trunk.js';

/** The full part is fuller than an ellipse, for which this would be 2, and flatter at the bottom. */
const FULL = { fullness: 2.3, below: 0.62 };
const BESIDE = 0.05; // how far a clump reaches beyond its people, at least, for half of the width of the crown
/** How high a clump reaches above and below its people: for half of its width, but between two parts of the distance between generations. */
const HIGH = { rise: 0.4, least: 0.3, most: 0.9 };
/** Every branch grows towards a goal. This is the area for one, in square units, unless there would be too many. */
const GOAL_AREA = 560;
const MOST_GOALS = 2300;
/** Clumps of leaves seen from afar: how far each reaches, for the distance between two goals. `every`: units of that distance for one more point of a branch between two clumps. */
const LEAVES = { least: 0.7, most: 1.35, every: 7 };

/** Whether a place is in this part of the crown. */
const isIn = ({ x: middle, rx, y0, y1, below = 1, fullness = 2 }, { x, y }) => {
  const down = (y1 - y0) / (1 + below);
  const away = (y - y0 - down) / (y > y0 + down ? down * below : down);
  return Math.abs((x - middle) / rx) ** fullness + Math.abs(away) ** fullness <= 1;
};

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
  const parts = [full, ...clumpsOfFamilies(ix, nodes, places)];
  return {
    parts,
    x0: Math.min(...parts.map((part) => part.x - part.rx)),
    x1: Math.max(...parts.map((part) => part.x + part.rx)),
    y0: Math.min(...parts.map(({ y0 }) => y0)),
    y1: Math.max(...parts.map(({ y1 }) => y1)),
  };
}

/** Goals for the finer branches, evenly in the whole crown, and how far `apart` they are. All in units. */
export function goalsInCrown({ parts, x0, x1, y0, y1 }, unit, random) {
  const apart = Math.max(Math.sqrt(GOAL_AREA) * unit, Math.sqrt(((x1 - x0) * (y1 - y0)) / MOST_GOALS));
  const goals = [];
  for (let top = y0; top < y1; top += apart)
    for (let left = x0; left < x1; left += apart) {
      const place = { x: left + random() * apart, y: top + random() * apart };
      if (parts.some((part) => isIn(part, place))) goals.push({ x: place.x / unit, y: place.y / unit });
    }
  return { goals, apart: apart / unit };
}

/** The mass of leaves for drawTree(), around every end of a twig and here and there along it, on the points `from`–`to`. The larger they are, the fewer. */
export function massOfLeaves(heirs, [from, to], apart, random) {
  const every = Math.round(apart / LEAVES.every);
  const clumps = [];
  for (let at = from; at < to; at++)
    if (heirs[at] < 0 || at % every === 0)
      clumps.push({
        at,
        size: apart * mix(LEAVES.least, LEAVES.most, random()),
        turn: random() * Math.PI,
      });
  return clumps;
}
