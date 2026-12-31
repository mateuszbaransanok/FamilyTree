// The lines of the timeline: between the sides of partners, and from parents up to children.
import { groupBy } from '../lib/collections.js';
import { curve, roundedPath } from './timeline-curve.js';
import { SNAP, middleOf } from './timeline-places.js';
import { BELOW_CARD, closestLane, laneNet } from './timeline-lanes.js';
import { router } from './timeline-routes.js';
import { untangle } from './timeline-untangle.js';

const SIDE = 14; // from a card to the nearest bend beside it
const CLOSEST = 9.4; // from a card to a line beside it, a bit more than BESIDE_CARD in timeline-lanes.js
const ALONG = 2 * SIDE; // how far a line may run along the one between the parents
export const ENTRIES = [0, 22, -22, 44, -44]; // when several couples are the parents of one child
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

/** The horizontal pieces of a line. Those that go on in one another are one. */
function flatPieces(points) {
  const pieces = [];
  points.slice(1).forEach(([x, y], i) => {
    const [fromX, fromY] = points[i];
    if (y !== fromY) return;
    const ends = [fromX, x];
    const before = i > 0 && points[i - 1][1] === y && pieces.pop();
    if (before) ends.push(before.low, before.high);
    pieces.push({ y, low: Math.min(...ends), high: Math.max(...ends) });
  });
  return pieces;
}

/**
 * The point of the couple's line at a place, or as close to it as the horizontal pieces allow. It is on a lane, so that the lines come straight to it,
 * and below the children (`bendAt`) when there is a choice.
 */
function knotOn({ points, heightAt }, wanted, { lanes: [columns], bendAt }) {
  if (heightAt) {
    const [from, to] = [points[0][0] + SIDE, points.at(-1)[0] - SIDE];
    const x = closestLane(columns, wanted, from, to);
    return [x, heightAt(x)];
  }
  const isAbove = ({ y }) => y < bendAt;
  const distance = ({ low, high }) => Math.max(0, low + SIDE - wanted, wanted - high + SIDE);
  const [{ y, low, high }] = flatPieces(points).sort(
    (a, b) => isAbove(a) - isAbove(b) || distance(a) - distance(b) || a.y - b.y,
  );
  const room = Math.min(SIDE, (high - low) / 2);
  const inside = Math.max(low + room, Math.min(high - room, wanted));
  return [closestLane(columns, inside, low + room, high - room), y];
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
function entryOf({ node, entry }, from = Infinity) {
  const x = node.x + (ENTRIES[entry] ?? 0);
  return Math.abs(x - from) < SNAP ? from : x;
}

const reachOf = (people) => Math.max(...people.map(({ x }) => x)) - Math.min(...people.map(({ x }) => x));
/** The shortest lines go first, to the best places. */
const byReach = (a, b) => reachOf(a.all) - reachOf(b.all);

/**
 * The height of the horizontal line above which all the children are: close below them, or in the middle of a narrow gap above the parents.
 * When there is room, it goes also below the partners of the children, so that it does not cross the lines between them.
 */
function bendUnder(kids, partners, parents, start) {
  const bottomOf = (node) => node.y + node.h;
  const parentsTop = Math.min(...parents.map(({ y }) => y));
  const [low, high] = [Math.min(...kids.map(({ x }) => x)), Math.max(...kids.map(({ x }) => x))];
  const inWay = partners.filter((node) => {
    const isBetween = node.x > low && node.x < high;
    return isBetween && parentsTop - bottomOf(node) >= BELOW_CARD;
  });
  const lowest = Math.max(...[...kids, ...inWay].map(bottomOf));
  const room = (parentsTop > lowest ? parentsTop : start) - lowest;
  return lowest + (room > 0 ? Math.min(BELOW_CARD, room / 2) : BELOW_CARD);
}

/** A family with its cards: where its line starts, where it ends at each child, and at what height it bends. */
function homeOf(family, byId, partnersOf) {
  const parents = family.ids.map((id) => byId.get(id));
  const middle = middleOf(parents.map(({ x }) => x));
  const kids = family.kids
    .map((kid) => ({ ...kid, node: byId.get(kid.id) }))
    .sort((a, b) => Math.abs(entryOf(a, middle) - middle) - Math.abs(entryOf(b, middle) - middle)); // the straight lines first
  const start = middleOf(parents.map(parents.length > 1 ? halfUp : ({ y }) => y));
  const partners = kids.flatMap(({ id }) => partnersOf(id));
  const bendAt = bendUnder(
    kids.map(({ node }) => node),
    partners,
    parents,
    start,
  );
  return { ...family, parents, middle, kids, bendAt, all: [...parents, ...kids.map(({ node }) => node)] };
}

const rectOf = ({ x, y, cw, h }) => ({ left: x - cw / 2, right: x + cw / 2, top: y, bottom: y + h });

/** Two lanes in each narrow gap between neighbours, as close to the cards as they may be, so that two lines fit there side by side. */
function narrowLanes(cards) {
  const isBeside = (a, b) => a.top < b.bottom && b.top < a.bottom;
  return cards.flatMap((a) =>
    cards
      .filter((b) => b.left > a.right && b.left - a.right < 3 * SIDE && isBeside(a, b))
      .flatMap((b) => [a.right + CLOSEST, b.left - CLOSEST]),
  );
}

/** The ways between the cards, with a lane at each place where a line would like to run. */
function routesFor(cards, pairs, sides, homes) {
  const xs = [
    ...cards.flatMap(({ left, right }) => [left - SIDE, right + SIDE]),
    ...narrowLanes(cards),
    ...pairs.map(({ all }) => middleOf(all.map(({ x }) => x))),
    ...homes.flatMap(({ middle, kids }) => [middle, ...kids.map((kid) => entryOf(kid, middle))]),
    ...homes.flatMap(({ kids }) => kids.map((kid) => entryOf(kid))),
  ];
  const ys = [
    ...sides.flatMap(([start, end]) => [start[1], end[1], (start[1] + end[1]) / 2]),
    ...homes.map(({ bendAt }) => bendAt),
  ];
  const lanes = laneNet(cards, xs, ys);
  return { ...lanes, connect: router(lanes) };
}

/** The lines of one family, each from the card of a child down to the knot. */
function birthLines(routes, { kids, bendAt }, { number, point, way }) {
  const linesTo = (knot) =>
    kids.map((kid) => {
      const bottom = kid.node.y + kid.node.h;
      return routes
        .connect([entryOf(kid, knot[0]), bottom], knot, number, { axis: 1, ceiling: bottom, bendAt })
        .reverse();
    });
  const aside = (lines) => Math.max(...lines.map(alongCouple));

  const lines = linesTo(point);
  // The knot leaves the middle only when a line would run along the couple's one: it goes to where that line turns up.
  if (way && aside(lines) > ALONG) {
    const turn = lines.find((points) => alongCouple(points) > ALONG)[2];
    const moved = knotOn(way, turn[0], { lanes: routes.lanes, bendAt });
    const movedLines = linesTo(moved);
    if (aside(movedLines) < aside(lines)) return { number, knot: moved, lines: movedLines };
  }
  return { number, knot: point, lines };
}

/** A halo in the colour of the background goes under each net, so that at a crossing one line passes over the other. */
export const withHalos = (lines) =>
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
  const partnersOf = (id) =>
    pairs.filter(({ ids }) => ids.includes(id)).map(({ all }) => all.find((node) => node.id !== id));
  const sides = sidesOf(pairs);
  const cards = nodes.map(rectOf);
  const homes = families.map((family) => homeOf(family, byId, partnersOf)).sort(byReach);
  const routes = routesFor(cards, pairs, sides, homes);
  const ceilings = new Map(homes.map(({ net, bendAt }) => [net, bendAt]));

  // 1. The couples. Lines with the same number may touch one another.
  const ways = new Map();
  const mates = pairs.map(({ net, ids }, i) => {
    const number = i + 1;
    const way = coupleLine(routes, ...sides[i], number, ceilings.get(net));
    routes.keep(way.points, number);
    ways.set(net, { ...way, number });
    return { net, people: ids, look: 'mate', d: way.d ?? roundedPath(way.points) };
  });

  // 2. Room for the knots in the middle of the couples, before any line to a child.
  const starts = homes.map(({ net, middle, parents, bendAt }, i) => {
    const way = ways.get(net);
    // These lines may touch the curve between the parents, but not run along a bent line.
    const number = way?.d ? way.number : pairs.length + i + 1;
    if (!way) return { number, point: [parents[0].x, parents[0].y] };
    const point = knotOn(way, middle, { lanes: routes.lanes, bendAt });
    routes.leaveRoom(point, number);
    return { number, point, way };
  });

  // 3. The children. The first families do not know yet where the others will go, so those who cross someone try once more.
  const found = homes.map((home, i) => {
    const birth = birthLines(routes, home, starts[i]);
    birth.lines.forEach((points) => routes.keep(points, birth.number));
    return birth;
  });
  untangle(
    found,
    [...ways.values()],
    (i) => {
      starts.forEach(({ point, number, way }) => way && routes.leaveRoom(point, number));
      return birthLines(routes, homes[i], starts[i]);
    },
    routes,
  );

  // Not quite of zero length, because a canvas leaves such lines out.
  const dots = homes.flatMap(({ net, ids }, i) =>
    starts[i].way ? [{ net, d: `M${found[i].knot.join(' ')}h0.01`, people: ids, look: 'knot' }] : [],
  );
  const births = homes.flatMap(({ net, ids, isStep, kids }, i) =>
    kids.map(({ id }, n) => {
      const points = found[i].lines[n];
      return {
        net,
        people: [...ids, id],
        look: isStep ? 'step' : '',
        end: points.at(-1),
        d: roundedPath(points),
      };
    }),
  );

  return [...withHalos([...mates, ...births]), ...dots];
}
