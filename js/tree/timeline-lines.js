// The lines of the timeline: dashed between partners, solid from parents to children.
import { groupBy } from '../lib/collections.js';
import { curve, roundedPath } from './timeline-curve.js';
import { SNAP, middleOf } from './timeline-places.js';
import { cheapest, router } from './timeline-routes.js';

const STUB = 24; // from a card to the nearest bend
const SIDE = 14; // the same, beside a card
const FREE = 8; // a line between partners that costs less has nothing in its way
const ENTRIES = [0, 22, -22, 44, -44]; // when several couples are the parents of one child

const halfUp = (node) => node.y + node.h / 2;

/** Two bends beside the lower partner, so that the children stand above the higher part. */
function besidePartner(routes, [from, start], [to, end], net, skip) {
  const shifts = [0, 12, -12, 24, -24];
  const options = shifts.flatMap((up) =>
    shifts.flatMap((down) =>
      [0, 10, 20].map((away) => {
        const [first, last] = [start + up, end + down];
        const x = first < last ? to - SIDE - away : from + SIDE + away;
        const points = [[from, first], [x, first], [x, last], [to, last]]; // prettier-ignore
        const farness = (Math.abs(up) + Math.abs(down) + away) * 0.01;
        return { points, cost: routes.costOfLine(points, net, skip) + farness };
      }),
    ),
  );
  return cheapest(options);
}

/** From the side of one partner to the side of the other: a curve, or only `points` when something stands in its way. */
function coupleLine(routes, left, right, net) {
  const [start, end] = [[left.x + left.cw / 2, halfUp(left)], [right.x - right.cw / 2, halfUp(right)]]; // prettier-ignore
  const skip = [left.id, right.id];
  const soft = curve(start, end);
  const isClear = routes.costOf(0, soft.middle.y, start[0], end[0], net, skip) < Infinity;
  if (isClear && routes.costOfLine(soft.points, net, skip) < FREE) return soft;

  const bent = besidePartner(routes, start, end, net, skip);
  if (bent.cost < FREE) return bent;

  const [out, back] = [
    { x: start[0] + SIDE, y: start[1] },
    { x: end[0] - SIDE, y: end[1] },
  ];
  const wanted = Math.min(left.y, right.y) - STUB;
  return { points: [start, ...routes.connect(out, back, net, { wanted, skip }), end] };
}

/** Where the children's line leaves the couple's one: in the middle, or as close to it as the horizontal pieces allow. */
function knotOn({ points, middle }, wanted) {
  if (middle) return middle;
  const flat = points
    .slice(1)
    .map((b, i) => ({ y: b[1], isFlat: points[i][1] === b[1], ends: [points[i][0], b[0]] }))
    .filter(({ isFlat }) => isFlat)
    .map(({ y, ends }) => ({ y, low: Math.min(...ends), high: Math.max(...ends) }));
  const distance = ({ low, high }) => Math.max(0, low + SIDE - wanted, wanted - high + SIDE);
  const [{ y, low, high }] = flat.sort((a, b) => distance(a) - distance(b) || a.y - b.y);
  const room = Math.min(SIDE, (high - low) / 2);
  return { x: Math.max(low + room, Math.min(high - room, wanted)), y };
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
      const cards = [node.id, ...skip];
      const points = routes.connect(from, end, net, { wanted, skip: cards, stub: stubTo(end.y) });
      routes.keep(points, net, cards);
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
