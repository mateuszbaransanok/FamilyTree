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
import { BELOW_CARD, limbsOfFamily } from './illustration-limbs.js';
import { FORK, placeNodes } from './illustration-places.js';
import { FACE, GAP, NO_STRETCH } from './layout.js';
import { lineage } from './lineage.js';

const AROUND = 100; // leaves and roots beyond the outermost people
const EDGE = 30;
/** The size of twigs and leaves follows the size of the tree, because a larger one is seen from further away. */
const UNIT = { width: 1700, least: 1.1, most: 4 };
const GOAL_AREA = 330;
const GOALS = [120, 2400];
const TRUNK_POINTS = 24;
/** Finer branches start only here and there, so they grow long and divide, instead of standing side by side like a comb. */
const START_EVERY = 9;
/** The crown is fuller than an ellipse, for which this would be 2. */
const FULLNESS = 2.7;
/** The finer branches are thicker than in the background, because the limbs are too. */
const THICKER = 1.25;
/** Where the free roots leave the trunk: across it in its half widths, below the ground, and the point of the trunk. */
const FEET = [
  [-0.9, 10, 2],
  [-0.45, 24, 1],
  [0.03, 34, 1],
  [0.5, 24, 1],
  [0.92, 9, 2],
];

/** One person or couple is on the trunk itself. More of them stand above it, each on a limb. */
const trunkSize = (isOne, half) =>
  isOne
    ? { width: clamp(190 + half * 0.07, 220, 380), ground: BELOW_CARD + clamp(half * 0.2, 170, 340) }
    : { width: clamp(80 + half * 0.1, 120, 700), ground: BELOW_CARD + clamp(half * 0.25, 200, 1200) };

/** `isSplit`: branches start beside its top, so it narrows to nothing between them. Otherwise it is only a little narrower there, without corners. */
function trunkLine({ width, ground, top, narrow }, isSplit) {
  return Array.from({ length: TRUNK_POINTS + 1 }, (_, i) => {
    const t = i / TRUNK_POINTS;
    const flare = 1 + 0.7 * (1 - t) ** 3.2;
    const split = isSplit
      ? 1 - clamp((t - 0.72) / 0.28, 0, 1) ** 1.6
      : 1 - 0.5 * clamp((t - 0.82) / 0.18, 0, 1) ** 2;
    const wedge = 0.15 + 0.85 * Math.sin((Math.min(1, i / 5) * Math.PI) / 2); // it ends between the roots, without corners
    return {
      x: Math.sin(t * 3.4) * width * 0.1 * (1 - t),
      y: mix(ground + width * 0.32, top, t),
      half: (width / 2) * flare * mix(1, narrow, t) * split * wedge,
    };
  });
}

/** Thick roots to both sides. Above the people they stay just below the ground, and beyond them they go down. */
const surfaceRoots = ({ width, ground }, { reach, taken, room, deep }, random) =>
  [-1, 1].map((side) => {
    const sag = deep * mix(0.75, 1.2, random());
    const line = [1, 0.6, 0.28].map((part) => {
      const x = mix(width, reach, part);
      const free = sag * part ** 1.3;
      const above = (room * x) / Math.max(x, taken);
      return { x: side * x, y: ground + (x < taken ? Math.min(above, free) : free) };
    });
    const start = [
      { x: side * width * 0.72, y: ground + 8 },
      { x: side * width * 0.22, y: ground - 100 },
    ];
    return narrowed(bough([...line, ...start], 2, width * 0.21, random, 1.5), { last: width * 0.05 }); // its end is hidden in the trunk
  });

/** The lines, all in units: `points` and `chains` as in backdrop-shape.js. */
function framework(lines, unit) {
  const points = [];
  const chains = lines.map((line) =>
    line.map(({ x, y, half }) => points.push({ x: x / unit, y: y / unit, w: (half * 2) / unit, up: -1 }) - 1),
  );
  return { points, chains };
}

/** Goals for the finer branches, evenly in an ellipse, whose lower part may be flatter: `below` times as high as the upper one. */
function goalsIn({ rx, y0, y1, below = 1 }, unit, random) {
  const [across, down] = [rx / unit, (y1 - y0) / (1 + below) / unit];
  const count = Math.round(clamp((Math.PI * across * down) / GOAL_AREA, ...GOALS));
  const cy = y0 / unit + down;
  return cloud(random, count, { cy, rx: across, ry: down, below, above: 1 }).map(({ x, y }) => {
    const [side, rise] = [Math.abs(x / across), Math.abs((y - cy) / (y > cy ? down * below : down))];
    const fuller = Math.hypot(side, rise) / (side ** FULLNESS + rise ** FULLNESS) ** (1 / FULLNESS);
    return { x: x * fuller, y: cy + (y - cy) * fuller };
  });
}

const startsOn = (chains) =>
  chains.flatMap((chain) => chain.filter((_, k) => k === chain.length - 1 || k % START_EVERY === 4));

/** The finer branches and roots with leaves, added to the ones that hold people. */
function growAround({ points, chains }, { crown, roots, starts, ground, unit, trunk }, random) {
  const first = points.length;
  grow(points, starts.crown, goalsIn(crown, unit, random), random, 'up');
  const firstRoot = points.length;
  const feet = FEET.map(([across, down, up]) => {
    const x = (across * trunk.width) / 2 / unit;
    return points.push({ x, y: ground / unit + down, up: chains[0][up] }) - 1;
  });
  const isBelow = ({ x, y }) => y > ground / unit + 30 + Math.abs(x) * 0.03;
  grow(points, [...feet, ...starts.roots], goalsIn(roots, unit, random).filter(isBelow), random, 'down');

  const ends = countEnds(points, first);
  const heirs = findHeirs(points, ends, first);
  smooth(points, heirs);
  const caps = [];
  const left = []; // how many points of the branch there still are, so that a short root is no stump
  for (let i = points.length - 1; i >= first; i--) left[i] = heirs[i] < 0 ? 0 : left[heirs[i]] + 1;
  const isMain = new Set(feet); // these leave the trunk as thick as buttresses
  for (let i = first; i < points.length; i++) {
    const p = points[i];
    caps[i] = p.up < first ? points[p.up].w * (p.up === chains[0].at(-1) ? 1 : 0.6) : caps[p.up];
    const away = i < firstRoot ? null : Math.hypot(p.x, p.y - ground / unit);
    if (heirs[p.up] === i && isMain.has(p.up)) isMain.add(i);
    const buttress = !isMain.has(i) ? 0 : Math.max(0, 1 - (away * unit) / (trunk.width * 1.5)) ** 1.5;
    p.w = Math.min(
      caps[i],
      taperOf(ends[i], away) * THICKER + (buttress * Math.min(1, left[i] / 8) * trunk.width * 0.4) / unit,
    );
  }
  return {
    points,
    chains: [...chains, ...findForks(points, heirs, first)],
    leaves: addLeaves(points, ends, heirs, [first, firstRoot], random),
  };
}

/**
 * The same shape as from lineage(), and `wood`: the tree for drawTree(), whose points are `unit` times smaller.
 * The narrowest generation is at the trunk, see illustration-places.js. `isSketch`: only the cards and roughly the bounds, because growing
 * the branches takes the longest.
 */
export function illustration(
  everyone,
  home,
  { stretch = NO_STRETCH, gap = GAP, isSketch = false, ...options } = {},
) {
  const layout = lineage(everyone, home, { ...options, gap, isAgeFirm: true }); // limbs that cross look natural
  const { ix } = layout;
  const random = randomFrom(29);
  const places = placeNodes(ix, layout, { stretch, gap }, (isOne, half) => trunkSize(isOne, half).ground);
  const { nodes, spans, half, ground, isOne, rx, under: room } = places;
  const size = trunkSize(isOne, half);
  const fork = ground - (ground - BELOW_CARD) * 0.5;
  const isBare = isOne && nodes.every(({ row }) => row <= 0);
  const narrow = isOne ? 0.45 : 0.78; // how much of its width is left at the top
  const trunk = { ...size, ground, fork, narrow, top: isOne ? FORK : fork - size.width * 0.25 };
  const heights = nodes.map(({ y }) => y);
  const lowest = Math.max(...heights);
  const unit = clamp((rx * 2) / UNIT.width, UNIT.least, UNIT.most);
  const taken = lowest > ground ? spans.roots.half + 120 : 0; // by the people among the roots
  const crown = {
    rx,
    y0: places.crownTop,
    y1: isOne ? FORK : BELOW_CARD,
    below: 0.62,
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
  const { above, roots, links } = limbsOfFamily(ix, places, { trunk, unit, random });
  roots.push(...surfaceRoots(trunk, { reach: rx * 0.62, taken, room: room - 170, deep: rx * 0.2 }, random));
  const { points, chains } = framework([trunkLine(trunk, isOne && !isBare), ...above, ...roots], unit);
  const wood = growAround(
    { points, chains },
    {
      crown,
      roots: under,
      ground,
      unit,
      trunk,
      starts: {
        crown: above.length ? startsOn(chains.slice(1, 1 + above.length)) : [chains[0].at(-1)],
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
    wood: { ...wood, unit },
    bounds: {
      x0: Math.min(...xs) - EDGE,
      x1: Math.max(...xs) + EDGE,
      y0: Math.min(...ys) - EDGE,
      y1: Math.max(...ys) + EDGE,
    },
  };
}
