import { FULL, crownFrom, goalsInCrown, massOfLeaves } from './crown.js';

const STEP = 18;
const APART = STEP * 0.45; // between points
const REACHED = 19;
const MAX_ROUNDS = 130;
const SMOOTHING = 3;
const BRANCH_WIDTH = 2.2;
const ROOT_WIDTH = 1.9;
const BRANCH_TAPER = 0.61;
const ROOT_TAPER = 0.72;
/** The trunk widens towards the ground. */
const FLARE = 0.75;
const FLARE_HEIGHT = 120;
/** Roots are the thickest where they leave the trunk. */
const ROOT_FLARE = 2.2;
const ROOT_FLARE_LENGTH = 190;
/** Shorter side roots look like thorns. */
const MIN_ROOT_POINTS = 4;
/** Branches bend towards the light, roots into the ground. */
const UPWARDS = -0.22;
const DOWNWARDS = 0.12;
const GOLDEN_ANGLE = 2.39996;
/** From the lowest leaves to the top of the full part of the crown. */
const CROWN = { y0: -690, y1: -250 };
/** The clumps that stand out of the crown, as if from families: [middle, half of the width, both for the width of the tree, top, bottom]. */
const CLUMPS = [
  [-0.36, 0.13, -590, -330],
  [-0.2, 0.15, -750, -430],
  [0.06, 0.12, -725, -450],
  [0.25, 0.15, -690, -400],
  [0.4, 0.1, -560, -320],
];
/** The trunk ends in a wedge below the ground, between the roots. */
const WEDGE = { x: 2, y: 30, up: -1 };
const WEDGE_WIDTH = 0.8;
const TRUNK = [
  [1, 6],
  [3, -34],
  [7, -72],
  [5, -112],
  [-3, -150],
  [-6, -186],
  [0, -220],
];
/** The first point of each root and the point of the trunk it grows from. */
const ROOTS = [
  [-78, 22, 2],
  [-36, 46, 1],
  [3, 62, 1],
  [40, 46, 1],
  [80, 20, 2],
];
const TONES = 3;

/** A fixed seed, so that the tree looks the same every time. */
export const randomFrom = (seed) => {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
};

/** Evenly scattered targets in an ellipse with a wavy edge. `below`, `above`: how much to flatten it at the bottom and at the top. */
export function cloud(random, count, { cy, rx, ry, below, above }) {
  return Array.from({ length: count }, (_, i) => {
    const turn = i * GOLDEN_ANGLE + random() * 0.5;
    const r = Math.sqrt((i + 0.5) / count) * (0.9 + 0.06 * Math.sin(turn * 5) + 0.04 * Math.sin(turn * 11));
    const y = Math.sin(turn) * r;
    return {
      x: Math.cos(turn) * r * rx + (random() - 0.5) * 16,
      y: cy + y * ry * (y > 0 ? below : above) + (random() - 0.5) * 16,
    };
  });
}

/** Says whether a place is far enough from all the points. They are divided into squares, so that only the nearest ones are checked. */
function roomAround(points) {
  const squares = new Map();
  const squareOf = (place) => Math.floor(place / APART);
  const add = (p) => {
    const key = `${squareOf(p.x)},${squareOf(p.y)}`;
    if (squares.has(key)) squares.get(key).push(p);
    else squares.set(key, [p]);
  };
  const isFree = (x, y) => {
    const [column, row] = [squareOf(x), squareOf(y)];
    for (let i = column - 1; i <= column + 1; i++)
      for (let j = row - 1; j <= row + 1; j++)
        if (squares.get(`${i},${j}`)?.some((p) => Math.hypot(p.x - x, p.y - y) < APART)) return false;
    return true;
  };
  points.forEach(add);
  return { add, isFree };
}

/**
 * Gives every goal the nearest tip, when one is closer than what it had: `nearest` and `distance`. With thousands of both, comparing
 * each with each is what the whole tree would wait for, so the tips are sorted by x, and each goal looks to both sides only as far
 * as something closer can be.
 */
function findNearest(goals, tips, points) {
  const order = tips
    .map((i, turn) => ({ i, turn, x: points[i].x, y: points[i].y }))
    .sort((a, b) => a.x - b.x);
  const xs = Float64Array.from(order, ({ x }) => x);
  for (const goal of goals) {
    let turn = -1; // of the nearest one from these tips: out of two equally close the earlier one counts
    const look = (tip) => {
      const distance = Math.hypot(goal.x - tip.x, goal.y - tip.y);
      const isCloser = distance < goal.distance || (distance === goal.distance && tip.turn < turn);
      if (!isCloser) return;
      goal.distance = distance;
      goal.nearest = tip.i;
      turn = tip.turn;
    };
    let [low, high] = [0, xs.length];
    while (low < high) {
      const middle = (low + high) >> 1;
      if (xs[middle] < goal.x) low = middle + 1;
      else high = middle;
    }
    let [left, right] = [low - 1, low];
    while (left >= 0 || right < xs.length) {
      const toLeft = left >= 0 ? goal.x - xs[left] : Infinity;
      const toRight = right < xs.length ? xs[right] - goal.x : Infinity;
      if (Math.min(toLeft, toRight) > goal.distance) break;
      look(order[toLeft < toRight ? left-- : right++]);
    }
  }
}

/** Branches grow towards the targets, so they fill the whole space and do not cross. */
export function grow(points, starts, goals, random, direction) {
  const bend = direction === 'up' ? UPWARDS : DOWNWARDS;
  const room = roomAround(points);
  let tips = starts;
  let left = goals.map((goal) => ({ ...goal, nearest: -1, distance: Infinity }));
  for (let round = 0; round < MAX_ROUNDS && left.length && tips.length; round++) {
    findNearest(left, tips, points);
    left = left.filter((goal) => goal.distance > REACHED);
    const pulls = new Map();
    for (const { x, y, nearest, distance } of left) {
      const pull = pulls.get(nearest) || { x: 0, y: 0 };
      pull.x += (x - points[nearest].x) / distance;
      pull.y += (y - points[nearest].y) / distance;
      pulls.set(nearest, pull);
    }
    tips = [];
    for (const [i, pull] of pulls) {
      const strength = Math.hypot(pull.x, pull.y) || 1;
      const angle = Math.atan2(pull.y / strength + bend, pull.x / strength) + (random() - 0.5) * 0.6;
      const x = points[i].x + Math.cos(angle) * STEP;
      const y = points[i].y + Math.sin(angle) * STEP;
      if (!room.isFree(x, y)) continue;
      const point = { x, y, up: i };
      room.add(point);
      tips.push(points.push(point) - 1);
    }
  }
}

/** The thickest continuation of every point, or -1 at an end. Points before `first` do not count. */
export function findHeirs(points, ends, first = 0) {
  const heirs = points.map(() => -1);
  points.forEach(({ up }, i) => {
    if (up >= first && (heirs[up] < 0 || ends[i] > ends[heirs[up]])) heirs[up] = i;
  });
  return heirs;
}

/** Rounds off the zigzags: every point moves towards the middle between its neighbours along the thickest branch. */
export function smooth(points, heirs) {
  for (let round = 0; round < SMOOTHING; round++) {
    const before = points.map(({ x, y }) => ({ x, y }));
    points.forEach((p, i) => {
      if (p.up < 0 || heirs[i] < 0) return;
      const [a, b] = [before[p.up], before[heirs[i]]];
      p.x = (p.x * 2 + a.x + b.x) / 4;
      p.y = (p.y * 2 + a.y + b.y) / 4;
    });
  }
}

/** Whole branches from the fork to the tip, each as a list of points. Those from `first` on grow out of the earlier ones. */
export function findForks(points, heirs, first = 1) {
  const chainFrom = (i) => {
    const chain = [];
    for (let next = i; next >= 0; next = heirs[next]) chain.push(next);
    return chain;
  };
  const forks = points.map((_, i) => i).filter((i) => i >= first && heirs[points[i].up] !== i);
  return forks.map((i) => [points[i].up, ...chainFrom(i)]);
}

/** Clusters at the tips and single leaves along the twigs, divided by tone. */
export function addLeaves(points, ends, heirs, [from, to], random) {
  const leaves = Array.from({ length: TONES }, () => []);
  const add = (at, spread, scatter) => {
    const { x, y, up } = points[at];
    const angle = Math.atan2(y - points[up].y, x - points[up].x);
    leaves[Math.floor(random() * TONES)].push({
      at,
      angle: angle + (random() - 0.5) * spread,
      size: 9 + random() * 9,
      dx: (random() - 0.5) * scatter,
      dy: (random() - 0.5) * scatter,
    });
  };
  for (let i = from; i < to; i++) {
    const [count, spread, scatter] = heirs[i] < 0 ? [8, 3.8, 20] : [ends[i] < 4 ? 3 : 0, 4.6, 12];
    for (let n = 0; n < count; n++) add(i, spread, scatter);
  }
  return leaves;
}

/** The area for one branch, for the width of the tree: a narrow one, as on a phone, has little room, so its branches are denser. */
const areaFor = (width) => Math.min(560, Math.max(240, width * 0.4));

const crownOf = (width) =>
  crownFrom([
    { x: 0, rx: width * 0.46, ...CROWN, ...FULL },
    ...CLUMPS.map(([x, rx, y0, y1]) => ({ x: x * width, rx: rx * width, y0, y1 })),
  ]);

/** How many ends grow from each segment. Ends have 1. Points before `first` do not count. */
export function countEnds(points, first = 1) {
  const ends = points.map(() => 0);
  for (let i = points.length - 1; i >= first; i--) {
    ends[i] ||= 1;
    ends[points[i].up] += ends[i];
  }
  return ends;
}

/** The width of a branch with this many ends, or of a root when it is `away` from the trunk. */
export function taperOf(ends, away = null) {
  if (away === null) return BRANCH_WIDTH * ends ** BRANCH_TAPER;
  const closeness = Math.max(0, 1 - away / ROOT_FLARE_LENGTH);
  return ROOT_WIDTH * ends ** ROOT_TAPER * (1 + ROOT_FLARE * closeness ** 1.5);
}

/**
 * A tree about 1000 high and `ratio` times as wide. The y axis points down, the ground is at 0.
 * `points`: { x, y, up: previous point, w: width }, `chains`: whole branches as lists of points,
 * `leaves`: a list for every tone, from the furthest: { at, angle, size, dx, dy }, `clumps`: the mass of leaves behind them.
 */
export function shape(ratio) {
  const random = randomFrom(29);
  const width = Math.min(2.6, Math.max(0.5, ratio)) * 1000;
  const points = [{ ...WEDGE }];

  for (const [x, y] of TRUNK) points.push({ x, y, up: points.length - 1 });
  const firstBranch = points.length;
  const { goals, apart } = goalsInCrown(crownOf(width), 1, random, areaFor(width));
  grow(points, [firstBranch - 1], goals, random, 'up');

  const firstRoot = points.length;
  const feet = ROOTS.map(([x, y, up]) => points.push({ x, y, up }) - 1);
  const rootSize = Math.round(170 + (300 * width) / 1000);
  const ground = { cy: 60, rx: width * 0.4, ry: 190, below: 1, above: 0 };
  const rootGoals = cloud(random, rootSize, ground).filter((g) => g.y > 45 + Math.abs(g.x) * 0.03);
  grow(points, feet, rootGoals, random, 'down');

  const ends = countEnds(points);
  const crownEnds = ends[firstBranch - 1];
  const heirs = findHeirs(points, ends);
  smooth(points, heirs);
  points.forEach((p, i) => {
    if (i >= firstRoot) {
      p.w = taperOf(ends[i], Math.hypot(p.x, p.y));
      return;
    }
    const flare = 1 + FLARE * Math.max(0, 1 + p.y / FLARE_HEIGHT) ** 2;
    p.w = taperOf(i < firstBranch ? crownEnds : ends[i]) * (i ? flare : WEDGE_WIDTH);
  });

  const trunk = [0];
  while (heirs[trunk.at(-1)] >= 0) trunk.push(heirs[trunk.at(-1)]);

  return {
    points,
    chains: [trunk, ...findForks(points, heirs)].filter(
      (chain) => chain[1] < firstRoot || chain.length >= MIN_ROOT_POINTS,
    ),
    leaves: addLeaves(points, ends, heirs, [firstBranch, firstRoot], random),
    clumps: massOfLeaves(heirs, [firstBranch, firstRoot], apart, random),
  };
}
