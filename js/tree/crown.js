// The leafy crown of a drawn tree, for the one in the background and the one with the family on it. A crown is made of round `parts`,
// { x, rx, y0, y1 }: a full one, and clumps that stand out of it. The finer branches grow evenly everywhere inside, and their leaves
// leave some sky between them.
import { mix } from './bough.js';

/** The full part is fuller than an ellipse, for which this would be 2, and flatter at the bottom. */
export const FULL = { fullness: 2.3, below: 0.62 };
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

/** The parts with the edges of all of them. */
export const crownFrom = (parts) => ({
  parts,
  x0: Math.min(...parts.map((part) => part.x - part.rx)),
  x1: Math.max(...parts.map((part) => part.x + part.rx)),
  y0: Math.min(...parts.map(({ y0 }) => y0)),
  y1: Math.max(...parts.map(({ y1 }) => y1)),
});

/** Goals for the finer branches, evenly in the whole crown, and how far `apart` they are. Both in units. */
export function goalsInCrown({ parts, x0, x1, y0, y1 }, unit, random, area = GOAL_AREA) {
  const apart = Math.max(Math.sqrt(area) * unit, Math.sqrt(((x1 - x0) * (y1 - y0)) / MOST_GOALS));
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
