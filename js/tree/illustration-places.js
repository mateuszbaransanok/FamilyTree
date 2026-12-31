// Where the people of the illustrated tree are: the narrowest generation at the trunk, the younger ones above it among the
// branches, and the older ones below it among the roots. Within a generation the order is the one from lineage().
import { sum } from '../lib/collections.js';
import { clamp, mix } from './bough.js';
import { FACE, H, personX } from './layout.js';

/** Between generations. In a wide tree there is more, so that people fill the whole crown, and not only its bottom. */
const ROW = H + 232;
const MOST_ROW = { crown: 1000, roots: 680 };
const LEAST_ROW = H + 148; // at the edges of the crown, which is lower there
const APART = 40; // from one row to the next one, at least, with what they sway
/** How high the people reach in the crown, and how deep among the roots, for half of the width. */
const FILLED = { crown: 0.62, roots: 0.5 };
const LEAST_CROWN = 760; // half of the width
const CROWN_WIDTH = 0.85; // for its height
export const AROUND = 100; // leaves and roots beyond the outermost people
const EMPTY = { crown: 200, roots: 90 }; // the widest place without anyone in any generation
const SWAY = 13;
const UNDER_GROUND = [270, 520]; // from the ground to the first photos among the roots, more in a wide tree
/** The generations in the crown bend like a dome, up to this part of the distance between two of them, but every child stays this much above the parents. */
const MOST_ARCH = 0.9;
const LEAST_RISE = 150;
const MOST_OF_FREE = 0.6; // of the room between two rows, for neighbours in them who bend differently
const RISE = 90; // the outer roots are shallower
const OVER_TRUNK = 150; // more room for the trunk to divide above its people
const NEARLY_ALL = 0.8;
/** With nobody high in the crown, it is this high for half of its width, up to a limit, so that people are never lost below it. */
const CROWN_HEIGHT = 0.9;
const LOW_CROWN = 1500;
const OVER_PEOPLE = 240; // leaves above the highest photo
/** How much higher the crown is in the middle, for half of its width, so that its top is round also over a wide youngest row. */
const DOME = 0.07;
const MOST_DOME = 450;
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

/** The gap between the cards of a row that is the closest to `x`. */
function gapNear(cards, x) {
  const sorted = [...cards].sort((a, b) => a.x - b.x);
  const gaps = sorted.slice(1).map((card, i) => {
    const before = sorted[i];
    return (before.x + before.cw / 2 + card.x - card.cw / 2) / 2;
  });
  const [first, last] = [sorted[0], sorted.at(-1)];
  const all = [first.x - first.cw / 2 - 40, ...gaps, last.x + last.cw / 2 + 40];
  return all.reduce((a, b) => (Math.abs(b - x) < Math.abs(a - x) ? b : a));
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
 * `stretch`, `gap`: see layout.js.
 * Every node gets its new `x` and `y`, and `row`: 0 at the trunk, more in the crown, less among the roots.
 */
export function placeNodes(ix, { nodes, links }, { stretch, gap }, groundOf) {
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
  const nodeOf = new Map(nodes.flatMap((node) => node.rows.map(({ id }) => [id, node])));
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
  const reach = {
    crown: Math.max(1, spans.crown.half, spans.trunk.half),
    roots: Math.max(1, spans.roots.half),
  };
  const freeIn = (key) => Math.max(0, gaps[key] - nodes[0].h - APART);
  const slopeIn = (key) => Math.min(1, (2 * Math.max(0, ...parts[key].map(({ cw }) => cw))) / reach[key]);
  /** The most that the ends of a row can come closer to the next one. `bent`: how many times more the last row bends, so that a card there may meet its neighbour from the other row. */
  const mostBend = (key, bent, arched = 0) =>
    Math.max(0, freeIn(key) - arched * slopeIn(key)) / (1 + bent * slopeIn(key));
  const awayAt = (x, row) => clamp(x / reach[partOf(row)], -1, 1) ** 2;
  /** How much lower the ends of every generation in the crown are than its middle. The older ones among them bend less, by `squeeze` each. */
  const arch = highest
    ? Math.min(gaps.crown * MOST_ARCH, (freeIn('crown') * MOST_OF_FREE) / slopeIn('crown'))
    : 0;
  const squeeze = Math.max(
    0,
    Math.min(gaps.crown - Math.max(LEAST_ROW, gaps.crown * 0.55), mostBend('crown', highest / 2, arch)),
  );
  const bentAt = (x, row) => (arch + (row - highest / 2) * squeeze) * awayAt(x, row);
  /** The part of this bend with which every child is still above the parents. */
  const bentPart = () => {
    const limits = links.flatMap(({ points, people }) => {
      const [child, ...parents] = points ? people.map((id) => nodeOf.get(id)).reverse() : [];
      const row = child ? rowOf(child) : 0;
      if (row <= 0) return [];
      return parents.map((parent) => {
        const from = Math.max(0, rowOf(parent));
        const lower =
          bentAt(sideways(child.x, row), row) - (from ? bentAt(sideways(parent.x, from), from) : 0);
        // The first ones above the only person or couple may be lower than usual, see lower().
        const above =
          isOne && !from ? (row - 1) * gaps.crown + Math.min(ROW, gaps.crown) : (row - from) * gaps.crown;
        return lower > 0 ? (above - LEAST_RISE) / lower : 1;
      });
    });
    return clamp(Math.min(1, ...limits), 0, 1);
  };
  const bend = bentPart();
  const rise = Math.min(RISE, (spans.roots.half * 0.4) / Math.max(1, trunk), mostBend('roots', trunk));

  /** Half of the width of the whole crown. */
  const rx = Math.max(across, highest * usual.crown * CROWN_WIDTH * stretch.x);
  const dome = Math.min(rx * DOME, MOST_DOME) * stretch.y;
  const crownTopOver = (y) =>
    Math.min(y - OVER_PEOPLE - dome, -Math.min(rx, LOW_CROWN) * CROWN_HEIGHT * stretch.y);
  /** How much lower the people in the crown are, to stand in the middle of its height, as far as there is room above the trunk. */
  const lower = () => {
    if (!isOne || !highest) return 0;
    const [first, last] = [1, highest].map((row) => -row * gaps.crown - OVER_TRUNK);
    const middle = (crownTopOver(last) + FORK) / 2;
    return clamp(middle - (first + last) / 2 - CARD_MIDDLE, 0, gaps.crown - ROW);
  };
  const down = lower();

  /** The top of the crown falls to the sides, and its bottom rises, like in a round one. */
  const heightAt = (x, row) => {
    const away = awayAt(x, row);
    const sway = SWAY * Math.sin(x * 0.011 + row * 2);
    if (row < 0) return ground + under - (row + 1) * (gaps.roots - away * rise) + sway;
    const round = bentAt(x, row) * bend;
    if (!row) return isOne ? 0 : round;
    return -row * gaps.crown - (isOne ? OVER_TRUNK : 0) + down + round + sway;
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
    /** The only person or couple in the crown stands in the middle of it. */
    crownTop: Math.min(
      crownTopOver(Math.min(...[...placed.values()].map(({ y }) => y))),
      isOne && highest === 1 ? 2 * (down - gaps.crown - OVER_TRUNK + CARD_MIDDLE) - FORK : 0,
    ),
    /** From the trunk to a place in the crown, between the cards of the rows on the way. */
    upTo: ({ x, row }) =>
      Array.from({ length: Math.max(0, row - 1) }, (_, i) => {
        const cards = [...placed.values()].filter((node) => node.row === i + 1);
        const between = gapNear(cards, mix(0, x, (i + 1) / row));
        return { x: between, y: heightAt(between, i + 1) + 40 };
      }),
  };
}
