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
/** The size of twigs and leaves follows the size of the tree, because a larger one is seen from further away. */
const UNIT = { width: 1700, least: 1.1, most: 4 };
const GOAL_AREA = 330;
const GOALS = [120, 2400];
/** Finer branches start only here and there, so they grow long and divide, instead of standing side by side like a comb. */
const START_EVERY = 9;
/** The crown is fuller than an ellipse, for which this would be 2, but not at the top, which is round, with the middle the highest. */
const FULLNESS = 2.7;
const TOP_FULLNESS = 2;
/** The wavy edge of the crown is this much closer at its sides, where it is not to be narrower. */
const WAVY_SIDES = 0.93;
/** The middle of the crown, for half of its width. In a wide tree, where the branches are sparse, it gets more of them, or there would be a hole where nobody is. */
const MIDDLE = 0.5;
const MOST_IN_MIDDLE = 1200;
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

/** How far from the middle of such an ellipse a place is: 1 at its edge. `side`, `rise`: the same across and down alone. */
const outTo = (side, rise, isLow) => {
  const fullness = isLow ? FULLNESS : TOP_FULLNESS;
  return (Math.abs(side) ** fullness + Math.abs(rise) ** fullness) ** (1 / fullness);
};

/** How many goals fill an ellipse. */
const countIn = (across, down) => (Math.PI * across * down) / GOAL_AREA;

/** Goals for the finer branches, evenly in an ellipse, whose lower part may be flatter: `below` times as high as the upper one. */
function goalsIn({ rx, y0, y1, below = 1, wave }, unit, random, count = null) {
  const [across, down] = [rx / unit, (y1 - y0) / (1 + below) / unit];
  const number = count ?? Math.round(clamp(countIn(across, down), ...GOALS));
  const cy = y0 / unit + down;
  return cloud(random, number, { cy, rx: across, ry: down, below, above: 1, wave }).map(({ x, y }) => {
    const isLow = y > cy;
    const [side, rise] = [x / across, (y - cy) / (isLow ? down * below : down)];
    const fuller = Math.hypot(side, rise) / outTo(side, rise, isLow);
    return { x: x * fuller, y: cy + (y - cy) * fuller };
  });
}

/** More goals in the middle of a crown so large that they are sparse in it. */
function goalsInMiddle(crown, unit, random) {
  const [across, down] = [crown.rx / unit, (crown.y1 - crown.y0) / (1 + crown.below) / unit];
  const sparse = 1 - Math.min(1, GOALS[1] / countIn(across, down));
  const count = Math.round(Math.min(MOST_IN_MIDDLE, countIn(across * MIDDLE, down) * sparse));
  return goalsIn({ ...crown, rx: crown.rx * MIDDLE }, unit, random, count);
}

/**
 * More goals around the cards that stand out of the crown, mostly in a wide youngest row at the top, where the crown narrows,
 * so that they too are among leaves. `cards`: where the photo is in the middle of `y`.
 */
function goalsNear(cards, { rx, y0, y1, below = 1 }, unit, random) {
  const down = (y1 - y0) / (1 + below);
  const cy = y0 + down;
  const isIn = (x, y) => outTo(x / rx, (y - cy) / (y > cy ? down * below : down), y > cy) <= 1;
  return cards
    .filter(({ x, y, cw }) => !isIn(Math.abs(x) + cw / 2 + AROUND, y - FACE))
    .flatMap(({ x, y, cw, h }) => {
      const [width, height] = [cw + AROUND * 2, h + AROUND];
      const count = Math.round((width * height) / unit ** 2 / GOAL_AREA);
      return Array.from({ length: count }, () => ({
        x: (x + (random() - 0.5) * width) / unit,
        y: (y - FACE - AROUND + random() * height) / unit,
      }));
    });
}

const startsOn = (chains) =>
  chains.flatMap((chain) => chain.filter((_, k) => k === chain.length - 1 || k % START_EVERY === 4));

/** The finer branches and roots with leaves, added to the ones that hold people. */
function growAround({ points, chains }, { crown, roots, starts, ground, unit }, random) {
  const first = points.length;
  grow(
    points,
    starts.crown,
    [...goalsIn(crown, unit, random), ...goalsInMiddle(crown, unit, random), ...crown.near],
    random,
    'up',
  );
  const firstRoot = points.length;
  const isBelow = ({ x, y }) => y > ground / unit + 30 + Math.abs(x) * 0.03;
  grow(points, starts.roots, goalsIn(roots, unit, random).filter(isBelow), random, 'down');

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
    y0: places.crownTop,
    y1: isOne ? FORK : BELOW_CARD,
    below: 0.62,
    wave: -1,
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
  if (isSketch) {
    const reach = Math.max(rx, under.rx);
    return { ...layout, nodes: cards, bounds: { x0: -reach, x1: reach, y0: crown.y0, y1: under.y1 } };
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
      crown: {
        ...crown,
        rx: rx / WAVY_SIDES,
        near: goalsNear(
          nodes.filter(({ row }) => row > 0),
          crown,
          unit,
          random,
        ),
      },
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
    ...cards.flatMap(({ x, cw }) => [x - cw / 2, x + cw / 2]),
  ];
  const ys = [...wood.points.map(({ y }) => y * unit), ...cards.flatMap(({ y, h }) => [y, y + h])];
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
