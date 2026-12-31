// The view called “Tree”: the family on a tree like the one in the background of the other views. The branches and roots that
// connect people are bent lines, and the finer ones grow out of them in the same way as in the background.
import {
  addLeaves,
  cloud,
  countEnds,
  findForks,
  findHeirs,
  grow,
  randomFrom,
  smooth,
  taperOf,
} from './backdrop-shape.js';
import { bough, clamp, mix, narrowed } from './bough.js';
import { limbsOfFamily } from './illustration-limbs.js';
import { AROUND, FORK, placeNodes } from './illustration-places.js';
import { BELOW_CARD, groundBelow, trunkLine, trunkOf } from './illustration-trunk.js';
import { FACE, GAP, NO_STRETCH } from './layout.js';
import { lineage } from './lineage.js';

const EDGE = 30;
const CLUMP = [0.7, 1.35]; // how far a clump of leaves reaches, for the distance between two goals of the branches
const CLUMPS = 7; // the larger they are, the fewer: the distance between two goals for one more point of a branch without a clump
/** The size of twigs and leaves follows the size of the tree, because a larger one is seen from further away. */
const UNIT = { width: 1700, least: 1.1, most: 4 };
const GOAL_AREA = 330;
const GOALS = [120, 2400];
/** Finer branches start only here and there, so they grow long and divide, instead of standing side by side like a comb. */
const START_EVERY = 9;
/** The crown is fuller than an ellipse, for which this would be 2. */
const FULLNESS = 2.3;
const ROUND = 2;
/** The leaves over everyone who comes from the same people: how far beyond them, for half of the width of the crown, and how high for half of their own width, between two parts of the distance between generations. */
const BESIDE = 0.05;
const HIGH = { rise: 0.4, least: 0.3, most: 0.9 };
/** The branches in the crown are sparser than the roots, so that the sky shows through the leaves. */
const CROWN_AREA = 560;
const MOST_IN_CROWN = 2300;
/** The finer branches are thicker than in the background, because the limbs are too. */
const THICKER = 1.25;
/** The free roots under the trunk: where they lead across it in its half widths, and how far below the ground they start. */
const FEET = [
  [-0.9, 10],
  [-0.45, 24],
  [0.03, 34],
  [0.5, 24],
  [0.92, 9],
];

const SURFACE = 0.3; // half of the width of the thick roots to both sides, for the width of the trunk
const BUTTRESS = 0.07; // the same for the free roots under it, the outer ones twice as thick

/** What leaves the foot of the trunk besides the roots to people: [key, { x: where it leads, weight }], see rootStarts(). */
const footRoots = ({ width }) => [
  ...[-1, 1].map((side) => [`surface${side}`, { x: side * Infinity, weight: width * SURFACE }]),
  ...FEET.map(([across], k) => [
    `foot${k}`,
    { x: (across * width) / 2, weight: width * BUTTRESS * (Math.abs(across) > 0.8 ? 2 : 1) },
  ]),
];

/** Roots under the trunk, from their places at its foot, a little apart and down. More grow on from their ends. */
const freeRoots = ({ width, ground }, feet, random) =>
  FEET.map(([across, down], k) => {
    const { x, half } = feet.get(`foot${k}`);
    const line = [
      { x: x * 0.6, y: ground - 70 },
      { x, y: ground + 24 },
      { x: x + across * width * 0.25, y: ground + 50 + down * 4 },
    ];
    return bough(line, half, half * 0.5, random, { taper: 1.2, straight: 1 }); // its beginning is hidden in the trunk
  });

/** Thick roots to both sides, from their place at the foot of the trunk. Above the people they stay just below the ground, and beyond them they go down. */
const surfaceRoots = ({ width, ground }, { reach, taken, room, deep }, feet, random) =>
  [-1, 1].map((side) => {
    const foot = feet.get(`surface${side}`);
    const sag = deep * mix(0.75, 1.2, random());
    const line = [1, 0.6, 0.28].map((part) => {
      const x = mix(width, reach, part);
      const free = sag * part ** 1.3;
      const above = (room * x) / Math.max(x, taken);
      return { x: side * x, y: ground + (x < taken ? Math.min(above, free) : free) };
    });
    const start = [
      { x: foot.x, y: ground + 4 },
      { x: foot.x * 0.6, y: ground - 50 }, // inside the trunk, which is narrower higher up
    ];
    return narrowed(bough([...line, ...start], 2, foot.half, random, { taper: 1.5, lean: 0.2 }), {
      last: foot.half * 0.25,
    }); // its end is hidden in the trunk
  });

/** The lines, all in units: `points` and `chains` as in backdrop-shape.js. What `isHidden` in the trunk has no bark of its own. */
function framework(lines, unit, isHidden) {
  const points = [];
  const chains = lines.map((line) =>
    line.map((place) => {
      const { x, y, half } = place;
      return (
        points.push({
          x: x / unit,
          y: y / unit,
          w: (half * 2) / unit,
          up: -1,
          isHidden: isHidden(place, line),
        }) - 1
      );
    }),
  );
  return { points, chains };
}

/** Whether a place is in an ellipse, whose lower part may be flatter: `below` times as high as the upper one. */
const isIn = ({ x: middle = 0, rx, y0, y1, below = 1, fullness = ROUND }, { x, y }) => {
  const down = (y1 - y0) / (1 + below);
  const away = (y - y0 - down) / (y > y0 + down ? down * below : down);
  return Math.abs((x - middle) / rx) ** fullness + Math.abs(away) ** fullness <= 1;
};

/** Goals for the finer roots, evenly in an ellipse. */
function goalsInGround({ rx, y0, y1 }, unit, random) {
  const [across, down] = [rx / unit, (y1 - y0) / 2 / unit];
  const count = Math.round(clamp((Math.PI * across * down) / GOAL_AREA, ...GOALS));
  return cloud(random, count, { cy: y0 / unit + down, rx: across, ry: down, below: 1, above: 1 });
}

/**
 * The round clumps of leaves that the crown is made of: one over each card, and one over it with all the descendants of its people. So every
 * branch of the family has its own, the larger one the more people it holds, and smaller ones of the families on it.
 */
function clumpsOfFamilies(ix, nodes, { rx, rowHeight }) {
  const crown = nodes.filter(({ row }) => row > 0);
  const over = (cards) => {
    const x0 = Math.min(...cards.map(({ x, cw }) => x - cw / 2));
    const x1 = Math.max(...cards.map(({ x, cw }) => x + cw / 2));
    const half = (x1 - x0) / 2 + Math.max(AROUND, rx * BESIDE);
    const high = clamp(half * HIGH.rise, rowHeight * HIGH.least, rowHeight * HIGH.most);
    const y = cards.map((card) => card.y);
    return { x: (x0 + x1) / 2, rx: half, y0: Math.min(...y) - high, y1: Math.max(...y) + high + BELOW_CARD };
  };
  return crown.flatMap((node) => {
    const ids = new Set(node.rows.flatMap(({ id }) => [...ix.descendants(id)]));
    const branch = crown.filter(({ rows }) => rows.some(({ id }) => ids.has(id)));
    return branch.length ? [over([node]), over([node, ...branch])] : [over([node])];
  });
}

const edgesOf = (parts) => ({
  x0: Math.min(...parts.map(({ x = 0, rx }) => x - rx)),
  x1: Math.max(...parts.map(({ x = 0, rx }) => x + rx)),
  y0: Math.min(...parts.map(({ y0 }) => y0)),
  y1: Math.max(...parts.map(({ y1 }) => y1)),
});

/** How far apart the goals in the crown are. In a large one it is more, so that there are never too many. */
function stepIn(parts, unit) {
  const { x0, x1, y0, y1 } = edgesOf(parts);
  return Math.max(Math.sqrt(CROWN_AREA) * unit, Math.sqrt(((x1 - x0) * (y1 - y0)) / MOST_IN_CROWN));
}

/**
 * Goals for the finer branches, evenly in all the `parts` of the crown: the full one and the clumps of families. So the crown is
 * uneven like a real one, and the higher a family reaches, the higher its leaves are.
 */
function goalsInCrown(parts, step, unit, random) {
  const { x0, x1, y0, y1 } = edgesOf(parts);
  const goals = [];
  for (let top = y0; top < y1; top += step)
    for (let left = x0; left < x1; left += step) {
      const place = { x: left + random() * step, y: top + random() * step };
      if (parts.some((part) => isIn(part, place))) goals.push({ x: place.x / unit, y: place.y / unit });
    }
  return goals;
}

const startsOn = (chains) =>
  chains.flatMap((chain) => chain.filter((_, k) => k === chain.length - 1 || k % START_EVERY === 4));

/** A clump of leaves around every end of a twig and here and there along it. Together they make the crown full. */
function clumpsAt(points, heirs, [from, to], apart, random) {
  const every = Math.round(apart / CLUMPS);
  return points
    .map((_, at) => at)
    .slice(from, to)
    .filter((at) => heirs[at] < 0 || at % every === 0)
    .map((at) => ({ at, size: apart * mix(...CLUMP, random()), turn: random() * Math.PI }));
}

/** The finer branches and roots with leaves, added to the ones that hold people. */
function growAround({ points, chains }, { crown, roots, starts, ground, unit }, random) {
  const first = points.length;
  const step = stepIn(crown, unit);
  grow(points, starts.crown, goalsInCrown(crown, step, unit, random), random, 'up');
  const firstRoot = points.length;
  const isBelow = ({ x, y }) => y > ground / unit + 30 + Math.abs(x) * 0.03;
  grow(points, starts.roots, goalsInGround(roots, unit, random).filter(isBelow), random, 'down');

  const ends = countEnds(points, first);
  const heirs = findHeirs(points, ends, first);
  smooth(points, heirs);
  const caps = [];
  for (let i = first; i < points.length; i++) {
    const p = points[i];
    caps[i] = p.up < first ? points[p.up].w * (p.up === chains[0].at(-1) ? 1 : 0.6) : caps[p.up];
    const away = i < firstRoot ? null : Math.hypot(p.x, p.y - ground / unit);
    const below = p.up < first ? Infinity : points[p.up].w; // never thicker than what it grows out of
    p.w = Math.min(caps[i], taperOf(ends[i], away) * THICKER, below);
  }
  return {
    unit,
    points,
    chains: [...chains, ...findForks(points, heirs, first)],
    leaves: addLeaves(points, ends, heirs, [first, firstRoot], random),
    clumps: clumpsAt(points, heirs, [first, firstRoot], step / unit, random),
  };
}

/** The order of the family is the same for every sketch of the chart, and finding it takes long. `only` is made anew for every chart. */
let lastOrder = null;
function orderOf(everyone, home, only, gap) {
  const isSame =
    lastOrder?.everyone === everyone &&
    lastOrder.home === home &&
    lastOrder.only === only &&
    lastOrder.gap === gap;
  // Limbs that cross look natural, so brothers and sisters stand by age.
  if (!isSame)
    lastOrder = {
      everyone,
      home,
      only,
      gap,
      layout: lineage(everyone, home, { only, gap, isAgeFirm: true }),
    };
  return lastOrder.layout;
}

/** Growing the branches takes the longest, so the last tree stays as long as the limbs with people are the same, e.g. after a corrected date that moves nobody, or back from another view. */
let lastWood = null;
function woodAround(framed, places, random) {
  const key = JSON.stringify([framed, places]);
  if (lastWood?.key !== key) lastWood = { key, wood: growAround(framed, places, random) };
  return lastWood.wood;
}

/**
 * The same shape as from lineage(), and `wood`: the tree for drawTree(), whose points are `unit` times smaller.
 * The narrowest generation is at the trunk, see illustration-places.js. `isSketch`: only the cards and roughly the bounds, because growing
 * the branches takes the longest.
 */
export function illustration(
  everyone,
  home,
  { only = null, stretch = NO_STRETCH, gap = GAP, isSketch = false } = {},
) {
  const layout = orderOf(everyone, home, only, gap);
  const { ix } = layout;
  const random = randomFrom(29);
  const places = placeNodes(ix, layout, { stretch, gap }, groundBelow);
  const { nodes, spans, half, ground, isOne, rx, under: room } = places;
  const isBare = isOne && nodes.every(({ row }) => row <= 0);
  const trunk = trunkOf({ isOne, half, ground, isBare, held: spans.trunk.half });
  const heights = nodes.map(({ y }) => y);
  const lowest = Math.max(...heights);
  const unit = clamp((rx * 2) / UNIT.width, UNIT.least, UNIT.most);
  const taken = lowest > ground ? spans.roots.half + 120 : 0; // by the people among the roots
  const crown = {
    rx,
    y0: places.fullTop,
    y1: isOne ? FORK : BELOW_CARD,
    below: 0.62,
    fullness: FULLNESS,
  };
  const depth = Math.max(
    lowest > ground ? lowest + BELOW_CARD - ground : 240,
    Math.min(rx * 0.27, 1200) * stretch.y,
  );
  const under = {
    rx: Math.max(lowest > ground ? spans.roots.half + AROUND : 0, rx * 0.8),
    y0: ground - depth,
    y1: ground + depth,
  };
  const cards = nodes.map((node) => ({ ...node, y: node.y - FACE }));
  const leafy = [crown, ...clumpsOfFamilies(ix, nodes, places)];
  if (isSketch) {
    const { x0, x1, y0 } = edgesOf(leafy);
    const bounds = { x0: Math.min(x0, -under.rx), x1: Math.max(x1, under.rx), y0, y1: under.y1 };
    return { ...layout, nodes: cards, bounds };
  }
  const { above, roots, links, feet } = limbsOfFamily(ix, places, {
    trunk,
    unit,
    random,
    footRoots: footRoots(trunk),
  });
  roots.push(
    ...surfaceRoots(
      trunk,
      { reach: rx * 0.62, taken, room: room - BELOW_CARD, deep: rx * 0.2 },
      feet,
      random,
    ),
    ...freeRoots(trunk, feet, random),
  );
  const middle = trunkLine(trunk);
  // What has no bark of its own, because other wood covers it. Under several cards the bark of the limbs goes down the trunk to
  // the ground, where the bark of the roots begins, so that they flow into each other.
  const isRoot = new Set(roots);
  const isHidden = ({ y }, line) => {
    if (isBare) return false;
    if (isRoot.has(line)) return y < ground;
    if (line === middle) return !isOne || y < trunk.neck;
    return isOne && y > trunk.neck && y < ground;
  };
  const { points, chains } = framework([middle, ...above, ...roots], unit, isHidden);
  const wood = woodAround(
    { points, chains },
    {
      crown: leafy,
      roots: under,
      ground,
      unit,
      starts: {
        crown: above.length
          ? startsOn(chains.slice(1, 1 + above.length)).filter((i) => !points[i].isHidden)
          : [chains[0].at(-1)],
        roots: startsOn(chains.slice(1 + above.length)).filter((i) => points[i].y * unit > ground),
      },
    },
    random,
  );
  const xs = [
    ...wood.points.map(({ x }) => x * unit),
    ...wood.clumps.flatMap(({ at, size }) => [-size, size].map((away) => (wood.points[at].x + away) * unit)),
    ...cards.flatMap(({ x, cw }) => [x - cw / 2, x + cw / 2]),
  ];
  const ys = [
    ...wood.points.map(({ y }) => y * unit),
    ...wood.clumps.map(({ at, size }) => (wood.points[at].y - size) * unit),
    ...cards.flatMap(({ y, h }) => [y, y + h]),
  ];
  return {
    ...layout,
    nodes: cards,
    links,
    wood,
    bounds: {
      x0: Math.min(...xs) - EDGE,
      x1: Math.max(...xs) + EDGE,
      y0: Math.min(...ys) - EDGE,
      y1: Math.max(...ys) + EDGE,
    },
  };
}
