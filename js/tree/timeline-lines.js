// The lines of the timeline: dashed between partners, solid from parents to children.
import { groupBy } from '../lib/collections.js';
import { curve } from './timeline-curve.js';
import { SNAP, middleOf } from './timeline-places.js';
import { roundedPath, router } from './timeline-routes.js';

const STUB = 24; // from a card to the nearest bend
const SIDE = 14; // the same, beside a card
const CORNER = 30; // corners of a card are left free
const ENTRIES = [0, 22, -22, 44, -44]; // when several couples are the parents of one child

const halfUp = (node) => node.y + node.h / 2;

/** From the side of one partner to the side of the other: a curve, or `points` when something stands in its way. */
function coupleLine(routes, left, right, net) {
  const from = left.x + left.cw / 2;
  const to = right.x - right.cw / 2;
  const ends = { skip: [left.id, right.id] };
  const soft = curve([from, halfUp(left)], [to, halfUp(right)]);
  const [[, start], [half], , [, end]] = soft.points;
  const along = [[0, start, from, half], [1, half, start, end], [0, end, half, to]]; // prettier-ignore
  const price = along.reduce((sum, piece) => sum + routes.costOf(...piece, net, ends.skip), 0);
  const isClear = routes.costOf(0, (start + end) / 2, from, to, net, ends.skip) < Infinity;
  if (price < 8 && isClear) return soft;

  const top = Math.max(left.y, right.y) + CORNER;
  const bottom = Math.min(left.y + left.h, right.y + right.h) - CORNER;
  const middle = Math.min(bottom, Math.max(top, (halfUp(left) + halfUp(right)) / 2));
  const heights = Array.from({ length: 21 }, (_, i) => middle + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 5);
  const straight = heights
    .filter((y) => y >= top && y <= bottom)
    .map((y) => ({ y, cost: routes.costOf(0, y, from, to, net, ends.skip) + Math.abs(y - middle) * 0.01 }))
    .sort((a, b) => a.cost - b.cost)[0];
  if (straight?.cost < 8) return { points: [[from, straight.y], [to, straight.y]] }; // prettier-ignore

  // Two bends beside the lower partner, so that the children stand above the higher part.
  const shifts = [0, 12, -12, 24, -24];
  const options = shifts.flatMap((up) =>
    shifts.flatMap((down) =>
      [0, 10, 20].map((away) => {
        const [first, last] = [halfUp(left) + up, halfUp(right) + down];
        const x = first < last ? to - SIDE - away : from + SIDE + away;
        const pieces = [[0, first, from, x], [1, x, first, last], [0, last, x, to]]; // prettier-ignore
        const cost = pieces.reduce((sum, piece) => sum + routes.costOf(...piece, net, ends.skip), 0);
        const points = [[from, first], [x, first], [x, last], [to, last]]; // prettier-ignore
        return { points, cost: cost + (Math.abs(up) + Math.abs(down) + away) * 0.01 };
      }),
    ),
  );
  const [bent] = options.sort((a, b) => a.cost - b.cost);
  if (bent.cost < 8) return { points: bent.points };

  // Around other cards. Each end leaves its card where no other line does.
  const leave = (node, side, sign) =>
    shifts
      .flatMap((shift) =>
        [0, 10, 20].map((away) => ({ x: side + sign * (SIDE + away), y: halfUp(node) + shift })),
      )
      .map((point) => ({
        ...point,
        cost:
          routes.costOf(0, point.y, side, point.x, net, ends.skip) +
          routes.costOf(1, point.x, point.y - STUB, point.y + STUB, net, ends.skip),
      }))
      .sort((a, b) => a.cost - b.cost)[0];
  const [out, back] = [leave(left, from, 1), leave(right, to, -1)];
  const wanted = Math.min(left.y, right.y) - STUB;
  const way = routes.connect(out, back, net, { wanted, ...ends });
  return { points: [[from, out.y], ...(way.points || []), [to, back.y]] };
}

/** Where the children's line leaves the couple's one. */
function knotOn({ points, yAt }, wanted) {
  if (yAt) {
    const [low, high] = [points[0][0], points.at(-1)[0]];
    const x = Math.max(low + SIDE, Math.min(high - SIDE, wanted));
    return { x, y: yAt(x) };
  }
  const flat = points
    .slice(1)
    .map((b, i) => ({
      y: b[1],
      low: Math.min(points[i][0], b[0]),
      high: Math.max(points[i][0], b[0]),
      isFlat: points[i][1] === b[1],
    })) // prettier-ignore
    .filter(({ isFlat }) => isFlat);
  const distance = ({ low, high }) => Math.max(0, low + SIDE - wanted, wanted - high + SIDE);
  const [best] = flat.sort((a, b) => distance(a) - distance(b) || a.y - b.y);
  const room = Math.min(SIDE, (best.high - best.low) / 2);
  return { x: Math.max(best.low + room, Math.min(best.high - room, wanted)), y: best.y };
}

/** From one point to each of the children, the straight lines first. */
function childLines(routes, from, kids, net, skip) {
  const lowest = Math.max(...kids.map(({ node }) => node.y + node.h));
  // The bend is a fixed distance from the card, or half-way when the children are right above the parents.
  const stubTo = (bottom) => (from.y > bottom ? Math.min(STUB, (from.y - bottom) / 2) : STUB);
  const wanted = lowest + stubTo(lowest);
  return kids
    .map((kid) => ({ ...kid, x: kid.node.x + (ENTRIES[kid.entry] ?? 0) }))
    .map((kid) => (Math.abs(kid.x - from.x) < SNAP ? { ...kid, x: from.x } : kid))
    .sort((a, b) => Math.abs(a.x - from.x) - Math.abs(b.x - from.x))
    .map(({ node, x }) => {
      const end = { x, y: node.y + node.h };
      const way = routes.connect(from, end, net, { wanted, skip: [node.id, ...skip], stub: stubTo(end.y) });
      const points = way.points || [[from.x, from.y], [from.x, wanted], [x, wanted], [x, end.y]]; // prettier-ignore
      routes.keep(points, net, [node.id, ...skip]);
      return { points, kid: node };
    });
}

/** The lines of all the couples and families between the cards, as `links` to draw. `clashes`: how many had too little room. */
export function drawLines(nodes, couples, families) {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const nodesOf = (ids) => ids.map((id) => byId.get(id));
  const reach = (people) => Math.max(...people.map(({ x }) => x)) - Math.min(...people.map(({ x }) => x));
  const byReach = (a, b) => reach(a.all) - reach(b.all); // the shortest lines get the best places
  const routes = router(
    nodes.map(({ id, x, y, cw, h }) => ({ id, left: x - cw / 2, right: x + cw / 2, top: y, bottom: y + h })),
  );

  const lines = [];
  const ways = new Map();
  for (const { net, ids, all } of couples.map((c) => ({ ...c, all: nodesOf(c.ids) })).sort(byReach)) {
    const way = coupleLine(routes, ...[...all].sort((a, b) => a.x - b.x), net);
    routes.keep(way.points, net, ids);
    ways.set(net, way);
    lines.push({ net, people: ids, look: 'mate', d: way.d, length: way.length, points: way.points });
  }
  const dots = [];
  const withNodes = families.map((family) => {
    const kids = family.kids.map(({ id, entry }) => ({ node: byId.get(id), entry }));
    const parents = nodesOf(family.ids);
    return { ...family, kids, parents, all: [...parents, ...kids.map(({ node }) => node)] };
  });
  for (const { net, ids, isStep, kids, parents } of withNodes.sort(byReach)) {
    const way = ids.length > 1 && ways.get(net);
    const wanted = middleOf(parents.map(({ x }) => x));
    const from = way ? knotOn(way, wanted) : { x: parents[0].x, y: parents[0].y };
    for (const { points, kid } of childLines(routes, from, kids, net, way ? [] : ids))
      lines.push({ net, points, people: [...ids, kid.id], look: isStep ? 'step' : '' });
    if (way) dots.push({ net, d: `M${from.x} ${from.y}h0`, people: ids, look: 'knot' });
  }

  // A halo in the colour of the background goes under each net, so that at a crossing one line passes over the other.
  const drawn = lines.map(({ points, ...line }) => ({ ...line, d: line.d || roundedPath(points) }));
  const nets = [...groupBy(drawn, (line) => line.net).values()].flatMap((net) => [
    ...net.map(({ d }) => ({ d, look: 'halo' })),
    ...net,
  ]);
  return { links: [...nets, ...dots], clashes: routes.clashes() };
}
