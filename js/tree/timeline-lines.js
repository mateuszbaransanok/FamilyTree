// The lines of the timeline: dashed between partners, solid from parents to children.
import { groupBy } from '../lib/collections.js';
import { curve, roundedPath } from './timeline-curve.js';
import { SNAP, middleOf } from './timeline-places.js';
import { BELOW_CARD, laneNet } from './timeline-lanes.js';
import { router } from './timeline-routes.js';

const SIDE = 14; // from a card to the nearest bend beside it
const ENTRIES = [0, 22, -22, 44, -44]; // when several couples are the parents of one child
const EXITS = [0, -24, 24, -48, 48]; // when several partners are on the same side

const halfUp = (node) => node.y + node.h / 2;

/** From the side of one partner to the side of the other: a curve, or only `points` when something stands in its way. */
function coupleLine({ isFree, connect }, start, end, net, ceiling) {
  const [out, back] = [[start[0] + SIDE, start[1]], [end[0] - SIDE, end[1]]]; // prettier-ignore
  const soft = curve(start, end);
  const { x, y } = soft.middle;
  const corners = [out, [x, out[1]], [x, back[1]], back];
  if (isFree(corners, net) && isFree([[out[0], y], [back[0], y]], net)) return soft; // prettier-ignore
  return { points: [start, ...connect(out, back, net, { axis: 0, ceiling, flatAt: x }), end] };
}

/** The point of the couple's line at a place, or as close to it as the horizontal pieces allow. */
function knotOn({ points, heightAt }, wanted) {
  if (heightAt) {
    const [from, to] = [points[0][0] + SIDE, points.at(-1)[0] - SIDE];
    const x = Math.max(from, Math.min(to, wanted));
    return [x, heightAt(x)];
  }
  const flat = points
    .slice(1)
    .map((b, i) => ({ y: b[1], isFlat: points[i][1] === b[1], ends: [points[i][0], b[0]] }))
    .filter(({ isFlat }) => isFlat)
    .map(({ y, ends }) => ({ y, low: Math.min(...ends), high: Math.max(...ends) }));
  const distance = ({ low, high }) => Math.max(0, low + SIDE - wanted, wanted - high + SIDE);
  const [{ y, low, high }] = flat.sort((a, b) => distance(a) - distance(b) || a.y - b.y);
  const room = Math.min(SIDE, (high - low) / 2);
  return [Math.max(low + room, Math.min(high - room, wanted)), y];
}

/** How far a line from a knot runs close along the couple's line before it turns up to the child. */
const alongCouple = ([knot, bend, corner]) =>
  corner && Math.abs(bend[1] - knot[1]) < BELOW_CARD ? Math.abs(corner[0] - knot[0]) : 0;

/** Where the lines of the couples start and end, on the sides of the cards: [[x, y], [x, y]] for each one. */
function sidesOf(pairs) {
  const taken = new Map();
  const side = ({ id, x, y, cw, h }, sign) => {
    const key = `${id} ${sign}`;
    const count = taken.get(key) ?? 0;
    taken.set(key, count + 1);
    return [x + (sign * cw) / 2, y + h / 2 + (EXITS[count] ?? 0)];
  };
  return pairs.map(({ all }) => {
    const [left, right] = [...all].sort((a, b) => a.x - b.x);
    return [side(left, 1), side(right, -1)];
  });
}

/** Where a line ends at a child: in the middle of the card, or a bit aside when that makes it straight. */
function entryOf({ node, entry }, from) {
  const x = node.x + (ENTRIES[entry] ?? 0);
  return Math.abs(x - from) < SNAP ? from : x;
}

const reachOf = (people) => Math.max(...people.map(({ x }) => x)) - Math.min(...people.map(({ x }) => x));
/** The shortest lines go first, to the best places. */
const byReach = (a, b) => reachOf(a.all) - reachOf(b.all);

/** A family with its cards: where its line starts, where it ends at each child, and at what height it bends. */
function homeOf(family, byId) {
  const parents = family.ids.map((id) => byId.get(id));
  const middle = middleOf(parents.map(({ x }) => x));
  const kids = family.kids
    .map((kid) => ({ ...kid, node: byId.get(kid.id) }))
    .map((kid) => ({ ...kid, x: entryOf(kid, middle) }))
    .sort((a, b) => Math.abs(a.x - middle) - Math.abs(b.x - middle)); // the straight lines first
  // The same bend for all of them, or half-way when they are right above the parents.
  const lowest = Math.max(...kids.map(({ node }) => node.y + node.h));
  const room = middleOf(parents.map(parents.length > 1 ? halfUp : ({ y }) => y)) - lowest;
  const bendAt = lowest + (room > 0 ? Math.min(BELOW_CARD, room / 2) : BELOW_CARD);
  return { ...family, parents, middle, kids, bendAt, all: [...parents, ...kids.map(({ node }) => node)] };
}

/** The ways between the cards, with a lane at each place where a line would like to run. */
function routesFor(nodes, pairs, sides, homes) {
  const cards = nodes.map(({ x, y, cw, h }) => ({
    left: x - cw / 2,
    right: x + cw / 2,
    top: y,
    bottom: y + h,
  }));
  const xs = [
    ...cards.flatMap(({ left, right }) => [left - SIDE, right + SIDE]),
    ...pairs.map(({ all }) => middleOf(all.map(({ x }) => x))),
    ...homes.flatMap(({ middle, kids }) => [middle, ...kids.map(({ x }) => x)]),
  ];
  const ys = [
    ...sides.flatMap(([start, end]) => [start[1], end[1], (start[1] + end[1]) / 2]),
    ...homes.map(({ bendAt }) => bendAt),
  ];
  const lanes = laneNet(cards, xs, ys);
  return { ...lanes, connect: router(lanes) };
}

/** A halo in the colour of the background goes under each net, so that at a crossing one line passes over the other. */
const withHalos = (lines) =>
  [...groupBy(lines, (line) => line.net).values()].flatMap((net) => [
    ...net.map(({ d }) => ({ d, look: 'halo' })),
    ...net,
  ]);

/** The lines of all the couples and families between the cards, as `links` to draw. */
export function drawLines(nodes, couples, families) {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const pairs = couples
    .map((couple) => ({ ...couple, all: couple.ids.map((id) => byId.get(id)) }))
    .sort(byReach);
  const homes = families.map((family) => homeOf(family, byId)).sort(byReach);
  const sides = sidesOf(pairs);
  const routes = routesFor(nodes, pairs, sides, homes);
  const ceilings = new Map(homes.map(({ net, bendAt }) => [net, bendAt]));

  // 1. The couples. Lines with the same number may touch one another.
  const ways = new Map();
  const mates = pairs.map(({ net, ids }, i) => {
    const number = i + 1;
    const way = coupleLine(routes, ...sides[i], number, ceilings.get(net));
    routes.keep(way.points, number);
    ways.set(net, { ...way, number });
    return { net, people: ids, look: 'mate', d: way.d ?? roundedPath(way.points), length: way.length };
  });

  // 2. Room for the knots in the middle of the couples, before any line to a child.
  const starts = homes.map(({ net, middle, parents }, i) => {
    const way = ways.get(net);
    // These lines may touch the curve between the parents, but not run along a bent line.
    const number = way?.d ? way.number : pairs.length + i + 1;
    if (!way) return { number, point: [parents[0].x, parents[0].y] };
    const point = knotOn(way, middle);
    routes.leaveRoom(point, number);
    return { number, point, way };
  });

  // 3. The children, each from the card down to the knot.
  const dots = [];
  const births = homes.flatMap(({ net, ids, isStep, kids, bendAt }, i) => {
    const { number, point, way } = starts[i];
    const linesTo = (knot) =>
      kids.map(({ node, x }) => {
        const bottom = node.y + node.h;
        return routes.connect([x, bottom], knot, number, { axis: 1, ceiling: bottom, bendAt }).reverse();
      });
    const aside = (lines) => Math.max(...lines.map(alongCouple));

    let [knot, lines] = [point, linesTo(point)];
    // The knot leaves the middle only when a line would run along the couple's one: it goes to where that line turns up.
    if (way && aside(lines) > SIDE) {
      const turn = lines.find((points) => alongCouple(points) > SIDE)[2];
      const moved = knotOn(way, turn[0]);
      const movedLines = linesTo(moved);
      if (aside(movedLines) < aside(lines)) [knot, lines] = [moved, movedLines];
    }

    if (way) dots.push({ net, d: `M${knot.join(' ')}h0`, people: ids, look: 'knot' });
    return kids.map(({ id }, n) => {
      routes.keep(lines[n], number);
      return { net, people: [...ids, id], look: isStep ? 'step' : '', d: roundedPath(lines[n]) };
    });
  });

  return [...withHalos([...mates, ...births]), ...dots];
}
