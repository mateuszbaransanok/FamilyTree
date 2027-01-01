// Where the people of the illustrated tree are: the narrowest generation at the trunk, the younger ones above it among the
// branches, and the older ones below it among the roots. Within a generation the order is the one from lineage(). The rules:
// 1. Every generation has its own row. In the crown it is one line, but everyone stands a little higher or lower on it.
// 2. Two generations never meet, so a child is always above the parents.
// 3. In a wide tree the rows are further apart, so that people fill the whole crown.
// 4. Wide empty places in all the generations at once are closed.
import { groupBy, sum } from '../lib/collections.js';
import { mix } from './bough.js';
import { clamp } from '../lib/numbers.js';
import { FACE, H, personX } from './layout.js';

/** Between generations. In a wide tree there is more, so that people fill the whole crown, and not only its bottom. */
const ROW = H + 232;
const MOST_ROW = { crown: 1000, roots: 680 };
const APART = 40; // from one row to the next one, at least, with what they sway
/** How high the people reach in the crown, and how deep among the roots, for half of the width. */
const FILLED = { crown: 0.62, roots: 0.5 };
const LEAST_CROWN = 760; // half of the width
const CROWN_WIDTH = 0.85; // for its height
export const AROUND = 100; // leaves and roots beyond the outermost people
const FULL_UP_TO = 0.97; // the part of the height of the people up to which the crown is full, also where nobody is
/** Many people side by side would make the crown as flat as a hedge, so a wide one is also round above them: from this half of the width, up to this part of the distance between generations. */
const WIDE = { from: 1600, to: 4000, over: 0.6 };
const EMPTY = { crown: 200, roots: 90 }; // the widest place without anyone in any generation
const SWAY = 13;
/** How much higher or lower a card may stand than its generation: a part of the distance between generations, up to a limit, so that the generation is still seen as a line. */
const LIFT = { part: 0.2, most: 130 };
const UNDER_GROUND = [270, 520]; // from the ground to the first photos among the roots, more in a wide tree
const RISE = 90; // the outer roots are shallower
const OVER_TRUNK = 150; // more room for the trunk to divide above its people
const NEARLY_ALL = 0.8;
/** With nobody high in the crown, it is this high for half of its width, up to a limit, so that people are never lost below it. */
const CROWN_HEIGHT = 0.9;
const LOW_CROWN = 1500;
const OVER_PEOPLE = 240; // leaves above the highest photo
export const FORK = -150; // where the trunk divides above its people, and the crown begins
const CARD_MIDDLE = H / 2 - FACE; // below the photo

/** How many of the people are in the row, or are ancestors, descendants, or partners of these. */
function reachOf(ix, ids, isHere) {
  const kin = new Set(ids.flatMap((id) => [id, ...ix.ancestors(id), ...ix.descendants(id)]));
  for (const id of [...kin]) ix.mates(id).forEach((other) => kin.add(other));
  return [...kin].filter(isHere).length;
}

/**
 * The generation for the trunk, out of `rows` of cards with the IDs of their people, the oldest one first. It is the one with the
 * fewest cards, however many people are on each, of those that nearly everyone comes from or leads to: the last grandchild
 * alone in the youngest row is narrow too, but the rest of the family does not meet there. Out of equal ones it is the
 * oldest, so that as many people as possible are among the leaves.
 */
function trunkRow(ix, rows) {
  const here = new Set(rows.flat(2));
  const reach = rows.map((cards) => reachOf(ix, cards.flat(), (id) => here.has(id)));
  const enough = Math.max(...reach) * NEARLY_ALL;
  const able = rows.map((_, i) => i).filter((i) => reach[i] >= enough);
  return able.reduce((best, i) => (rows[i].length < rows[best].length ? i : best));
}

/** The middle of the nodes and how far they reach from it. */
function spanOf(nodes) {
  const x0 = Math.min(...nodes.map(({ x, cw }) => x - cw / 2));
  const x1 = Math.max(...nodes.map(({ x, cw }) => x + cw / 2));
  return { middle: (x0 + x1) / 2, half: (x1 - x0) / 2 };
}

/** The x of a line with corners at the given height. */
function crossing(points, y) {
  const i = points.findIndex(([, b], k) => k && points[k - 1][1] >= y && b <= y);
  return points[Math.max(0, i)][0];
}

/** The place in a row that is the closest to `x` and free: between the cards, or anywhere beyond the last ones. */
function gapNear(cards, x) {
  const sorted = [...cards].sort((a, b) => a.x - b.x);
  const gaps = sorted.slice(1).map((card, i) => {
    const before = sorted[i];
    return (before.x + before.cw / 2 + card.x - card.cw / 2) / 2;
  });
  const [first, last] = [sorted[0], sorted.at(-1)];
  const [start, end] = [first.x - first.cw / 2 - 40, last.x + last.cw / 2 + 40];
  if (x < start || x > end) return x;
  const all = [start, ...gaps, end];
  return all.reduce((a, b) => (Math.abs(b - x) < Math.abs(a - x) ? b : a));
}

/**
 * From 0 to 1, as if by chance, but always the same for this person. Not from the name, because then the card would move, and the
 * whole tree grow again, after every correction of it.
 */
const chanceOf = (id) =>
  ([...id].reduce((all, letter) => (all * 31 + letter.codePointAt(0)) % 1e6, 0) * 0.618034) % 1;

/**
 * A generation in the crown is not level: everyone stands up to `most` higher or lower. Not by age, because brothers and sisters
 * stand from the oldest one, so they would make stairs. Of a couple, the one whose parents are in the tree counts. A card alone
 * in its generation stays in the middle.
 */
function scatterHeights(ix, placed, most) {
  const crown = placed.filter(({ row }) => row > 0);
  for (const generation of groupBy(crown, ({ row }) => row).values()) {
    if (generation.length === 1) continue;
    for (const node of generation) {
      const ids = node.rows.map(({ id }) => id);
      const heir = ids.find((id) => ix.parents(id).length) ?? ids[0];
      node.y -= most * (2 * chanceOf(heir) - 1);
    }
  }
}

/** Moves the nodes closer where there is nobody in any generation. Returns the new x for the old one. */
function closer(nodes, most) {
  const cuts = []; // [from, how much to take away]
  let edge = -Infinity;
  for (const { x, cw } of [...nodes].sort((a, b) => a.x - a.cw / 2 - b.x + b.cw / 2)) {
    const left = x - cw / 2;
    if (left - edge > most && edge > -Infinity) cuts.push([edge, left - edge - most]);
    edge = Math.max(edge, x + cw / 2);
  }
  return (x) => x - sum(cuts.map(([from, extra]) => clamp(x - from - most / 2, 0, extra)));
}

/**
 * The trunk stands at x = 0, and its people at y = 0. `groundOf(isOne, half)`: how far below them the ground is.
 * `stretch`, `gap`: see layout.js, `spare`: see look.js.
 * Every node gets its new `x` and `y`, and `row`: 0 at the trunk, more in the crown, less among the roots.
 */
export function placeNodes(ix, { nodes, links }, { stretch, gap, spare }, groundOf) {
  const tops = [...new Set(nodes.map(({ y }) => y))].sort((a, b) => b - a);
  const cardsIn = (top) => nodes.filter(({ y }) => y === top).map(({ rows }) => rows.map(({ id }) => id));
  const trunk = trunkRow(ix, tops.map(cardsIn));
  const rowOf = ({ y }) => tops.indexOf(y) - trunk;
  const part = (isIn) => nodes.filter((node) => isIn(rowOf(node)));
  const parts = {
    crown: part((row) => row > 0),
    trunk: part((row) => row === 0).sort((a, b) => a.x - b.x),
    roots: part((row) => row < 0),
  };
  const packed = sum(parts.trunk.map(({ cw }) => cw + gap)) - gap;
  const [crown, roots] = [closer(parts.crown, EMPTY.crown), closer(parts.roots, EMPTY.roots)];
  const moved = { crown: (x) => crown(x) * stretch.x, roots: (x) => roots(x) * stretch.x };
  const spanIn = (key) =>
    parts[key].length
      ? spanOf(parts[key].map((node) => ({ ...node, x: moved[key](node.x) })))
      : { middle: 0, half: 0 };
  const spans = {
    crown: spanIn('crown'),
    trunk: { middle: 0, half: (packed * stretch.x) / 2 },
    roots: spanIn('roots'),
  };
  const partOf = (row) => (row < 0 ? 'roots' : 'crown');
  const sideways = (x, row) => moved[partOf(row)](x) - spans[partOf(row)].middle;
  const half = Math.max(...Object.values(spans).map((span) => span.half));
  const ground = groundOf(parts.trunk.length === 1, half) * stretch.y;
  const highest = tops.length - 1 - trunk;
  const isOne = parts.trunk.length === 1;
  const across = Math.max(
    Math.max(spans.crown.half, spans.trunk.half) + AROUND,
    spans.roots.half * 1.1,
    LEAST_CROWN,
  );
  const under = clamp(across * 0.09, ...UNDER_GROUND) * stretch.y ** 0.5;
  const usual = {
    crown: clamp((across * FILLED.crown) / Math.max(1, highest), ROW, MOST_ROW.crown),
    roots: clamp((spans.roots.half * FILLED.roots) / Math.max(1, trunk), ROW, MOST_ROW.roots),
  };
  const gaps = { crown: usual.crown * stretch.y, roots: usual.roots * stretch.y };
  const [cardHeight] = nodes.map(({ h }) => h);
  /** How much can be taken from the distance between two rows before their cards meet. */
  const roomIn = (key) => Math.max(0, gaps[key] - cardHeight - APART);
  const rootReach = Math.max(1, spans.roots.half);
  /** How much shallower the outer roots may be at most, for every row down. The last row bends the most, so a card there may meet its neighbour from the other row. */
  const mostRise = () => {
    const widest = Math.max(0, ...parts.roots.map(({ cw }) => cw));
    return roomIn('roots') / (1 + trunk * Math.min(1, (2 * widest) / rootReach));
  };
  const rise = Math.min(RISE, (spans.roots.half * 0.4) / Math.max(1, trunk), mostRise());

  /** Half of the width of the whole crown. A high one is wider than its people, unless their cards should be as large as possible. */
  const rx = Math.max(across, highest * usual.crown * CROWN_WIDTH * stretch.x * spare);
  const roundTop = -Math.min(rx, LOW_CROWN) * CROWN_HEIGHT * stretch.y;
  const crownTopOver = (y) => Math.min(y - OVER_PEOPLE, roundTop);
  /** How much lower the people in the crown are, to stand in the middle of its height, as far as there is room above the trunk. */
  const lower = () => {
    if (!isOne || !highest) return 0;
    const [first, last] = [1, highest].map((row) => -row * gaps.crown - OVER_TRUNK);
    const middle = (crownTopOver(last) + FORK) / 2;
    return clamp(middle - (first + last) / 2 - CARD_MIDDLE, 0, gaps.crown - ROW);
  };
  const down = lower();

  /** Generations in the crown are level, see also scatterHeights(). Among the roots they sway a little, and the outer ones are shallower. */
  const heightAt = (x, row) => {
    if (!row) return 0;
    if (row > 0) return -row * gaps.crown - (isOne ? OVER_TRUNK : 0) + down;
    const away = clamp(x / rootReach, -1, 1) ** 2;
    const sway = SWAY * Math.sin(x * 0.011 + row * 2);
    return ground + under - (row + 1) * (gaps.roots - away * rise) + sway;
  };

  const placed = new Map();
  let left = -packed / 2;
  for (const node of parts.trunk) {
    const x = (left + node.cw / 2) * stretch.x;
    placed.set(node, { ...node, x, y: heightAt(x, 0), row: 0 });
    left += node.cw + gap;
  }
  for (const key of ['crown', 'roots'])
    for (const node of parts[key]) {
      const row = rowOf(node);
      const x = sideways(node.x, row);
      placed.set(node, { ...node, x, y: heightAt(x, row), row });
    }
  const mostLift = Math.min(roomIn('crown') / 2, gaps.crown * LIFT.part, LIFT.most);
  scatterHeights(ix, [...placed.values()], mostLift);
  const nodeOf = new Map(nodes.flatMap((node) => node.rows.map(({ id }) => [id, node])));

  /** Where a line from parents to a child goes between their rows, from below: { x, y, row }. */
  const waysOf = ({ people, points }) => {
    const high = nodeOf.get(people.at(-1));
    const low = people.map((id) => nodeOf.get(id)).find((node) => node.y === points[0][1]);
    const between = tops.filter((top) => top < low.y && top > high.y);
    const start = { x: placed.get(low).x + points[0][0] - low.x, y: placed.get(low).y, row: rowOf(low) };
    const ways = between.map((top) => {
      const row = tops.indexOf(top) - trunk;
      const x = row ? sideways(crossing(points, top + high.h / 2), row) : 0;
      return { x, y: heightAt(x, row), row };
    });
    return [start, ...ways];
  };
  /** The top of the round part of the crown, see illustration-crown.js. The leaves of families stand out of it. */
  const topOfCrown = () => {
    if (highest < 1) return roundTop;
    const topmost = Math.min(...[...placed.values()].map(({ y }) => y));
    const isWide = clamp((rx - WIDE.from) / (WIDE.to - WIDE.from), 0, 1);
    const overPeople = topmost * FULL_UP_TO - gaps.crown * WIDE.over * isWide;
    if (highest > 1) return Math.min(overPeople, roundTop * FULL_UP_TO);
    // The only generation in the crown of one person or couple stands in the middle of its height.
    const middle = heightAt(0, 1) + CARD_MIDDLE;
    return Math.min(overPeople, roundTop, isOne ? middle * 2 - FORK : 0);
  };
  const placeOf = (id) => {
    const node = placed.get(nodeOf.get(id));
    return { id, x: personX(node, id), y: node.y, row: node.row };
  };
  return {
    nodes: [...placed.values()],
    lines: links.filter(({ points }) => points).map((line) => ({ ...line, ways: waysOf(line) })),
    nodeOf: (id) => placed.get(nodeOf.get(id)),
    placeOf,
    spans,
    half,
    ground,
    isOne,
    under,
    rx,
    fullTop: topOfCrown(),
    rowHeight: gaps.crown,
    /** From `start`, usually the trunk, to a place in the crown, between the cards of the rows on the way. */
    upTo: ({ x, y, row }, start = { x: 0, y: 0 }) =>
      Array.from({ length: Math.max(0, row - 1) }, (_, i) => i + 1)
        .filter((between) => heightAt(0, between) < start.y - gaps.crown * 0.4)
        .map((between) => {
          const cards = [...placed.values()].filter((node) => node.row === between);
          const done = (start.y - heightAt(0, between)) / (start.y - y);
          const gapX = gapNear(cards, mix(start.x, x, done));
          return { x: gapX, y: heightAt(gapX, between) + 40 };
        }),
  };
}
