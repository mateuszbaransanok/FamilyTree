// Finds the way for a line: as straight as possible, never over a card, not along other lines, and rarely across them.
const CLEARANCE = 9;
const BELOW = 24; // room under a card for the lines to that person
const BELOW_LEAST = 16; // the same, when a line does not fit otherwise
const APART = 9; // between lines of different couples
const COST = { bend: 1, crossing: 2.6, along: 60, tight: 6, pixel: 0.0015, away: 0.004 };
const HEIGHTS = 70;
const DETOURS = 48;

export const cheapest = (list, none = { cost: Infinity }) =>
  list.reduce((best, x) => (x.cost < best.cost ? x : best), none);

/** Finds things near a place quickly: they are kept in strips of equal width. */
function strips(width = 200) {
  const lists = new Map();
  const none = [];
  return {
    add(item, from, to = from) {
      for (let i = Math.floor(from / width); i <= Math.floor(to / width); i++) {
        if (!lists.has(i)) lists.set(i, []);
        lists.get(i).push(item);
      }
    },
    at: (place) => lists.get(Math.floor(place / width)) || none,
    each(from, to, visit) {
      for (let i = Math.floor(from / width); i <= Math.floor(to / width); i++) lists.get(i)?.forEach(visit);
    },
  };
}

/** A card with free space around it, as [[left, right], [top, bottom]]. */
const spaceAround = ({ left, right, top, bottom }, beside, below) => [
  [left - beside, right + beside],
  [top - beside, bottom + below],
];
const xy = ({ x, y }) => [x, y];

/** `cards`: [{ id, left, right, top, bottom }]. A `net` is all the lines of one couple, which may touch one another. */
export function router(cards) {
  const boxes = cards.map((card) => ({
    id: card.id,
    edges: spaceAround(card, 0, 0),
    usual: spaceAround(card, CLEARANCE, BELOW),
    crowded: spaceAround(card, CLEARANCE, BELOW_LEAST),
  }));
  const boxesAcross = [strips(), strips()];
  for (const box of boxes) [0, 1].forEach((axis) => boxesAcross[axis].add(box, ...box.usual[1 - axis]));
  const drawn = [strips(), strips()]; // horizontal and vertical pieces: { at, from, to, net }

  let room = 'usual'; // or 'crowded'
  /** Lines may touch the cards they join (`skip`), but not go over them. */
  const roomOf = (box, skip) => (skip.includes(box.id) ? box.edges : box[room]);

  /** The cost of a piece along an axis (0: horizontal), at a place on the other one. `skip`: cards it starts or ends at. */
  const costOf = (axis, at, a, b, net, skip = []) => {
    const [from, to] = a < b ? [a, b] : [b, a];
    if (to - from < 0.5) return 0;
    for (const box of boxesAcross[axis].at(at)) {
      const sides = roomOf(box, skip);
      const [along, across] = [sides[axis], sides[1 - axis]];
      if (at > across[0] && at < across[1] && to > along[0] && from < along[1]) return Infinity;
    }
    let cost = (to - from) * COST.pixel;
    drawn[axis].each(at - APART, at + APART, (o) => {
      if (o.net !== net && Math.abs(o.at - at) < APART && o.to > from - APART && o.from < to + APART)
        cost += COST.along;
    });
    drawn[1 - axis].each(from - 4, to + 4, (o) => {
      if (o.net !== net && o.at > from - 4 && o.at < to + 4 && at > o.from - 4 && at < o.to + 4)
        cost += COST.crossing;
    });
    return cost;
  };

  /** How far a horizontal line can go from `x` to each side before it meets a card. */
  const clearAround = (y, x, skip) => {
    const reach = [-Infinity, Infinity];
    for (const box of boxesAcross[0].at(y)) {
      const [[left, right], [top, bottom]] = roomOf(box, skip);
      if (y <= top || y >= bottom) continue;
      if (right <= x) reach[0] = Math.max(reach[0], right);
      else if (left >= x) reach[1] = Math.min(reach[1], left);
      else return [x, x];
    }
    return reach;
  };

  const nearest = (list, a, b, count) => {
    const distance = (x) => Math.max(0, Math.min(a, b) - x, x - Math.max(a, b));
    return [...new Set(list)].sort((p, q) => distance(p) - distance(q)).slice(0, count);
  };

  /** Around the cards that stand in the way: up to one height, aside, and on at another height. */
  const detour = ({ start, end, ways, price, skip }, direct, tries) => {
    const beside = boxes.flatMap(({ usual: [[left, right]] }) =>
      [1, 10, 19, 28].flatMap((step) => [left - step, right + step]),
    );
    const heightsAt = (x, side) =>
      ways
        .filter((way) => way[side] < Infinity)
        .map((way) => ({ height: way.height, cost: way[side], reach: clearAround(way.height, x, skip) }))
        .sort((p, q) => p.cost - q.cost);
    const [ups, downs] = [heightsAt(start.x, 'up'), heightsAt(end.x, 'down')];
    let found = direct;
    /** The three best heights at which a line can go from `x` to `to`. */
    const best = (heights, x, to) =>
      heights
        .filter(({ cost, reach }) => to >= reach[0] && to <= reach[1] && cost + 4 * COST.bend < found.cost)
        .map(({ height, cost }) => ({ height, cost: cost + price(0, height, x, to) }))
        .sort((p, q) => p.cost - q.cost)
        .slice(0, 3);
    for (const x of nearest(beside, start.x, end.x, tries)) {
      const arrivals = best(downs, end.x, x);
      if (!arrivals.length) continue;
      for (const a of best(ups, start.x, x))
        for (const b of arrivals) {
          const sofar = a.cost + b.cost + 4 * COST.bend;
          if (sofar >= found.cost) continue;
          const cost = sofar + price(1, x, a.height, b.height);
          if (cost < found.cost)
            found = { cost, points: [xy(start), [start.x, a.height], [x, a.height], [x, b.height], [end.x, b.height], xy(end)] }; // prettier-ignore
        }
    }
    return found;
  };

  /** Straight when possible, then with one horizontal part, then around the cards. */
  const search = (start, end, net, { wanted, skip, stub = 0 }, effort) => {
    const price = (axis, at, a, b) => costOf(axis, at, a, b, net, skip);
    if (Math.abs(start.x - end.x) < 0.5) {
      const cost = price(1, start.x, start.y, end.y);
      if (cost < COST.along) return { cost, points: [xy(start), [start.x, end.y]] };
    }
    // The bend next to a card keeps its distance, unless there is no other way.
    const tightCost = (height) => {
      const tightness = stub && Math.max(0, 1 - Math.abs(height - end.y) / stub);
      return tightness && COST.bend + tightness * COST.tight;
    };
    /** Heights for the horizontal part, with the cost of getting there from both ends. */
    const ways = Array.from({ length: HEIGHTS * effort }, (_, i) => {
      const height = wanted + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * APART;
      return {
        height,
        up: price(1, start.x, start.y, height),
        down: price(1, end.x, end.y, height) + tightCost(height),
      };
    });
    const direct = cheapest(
      ways
        .filter(({ up, down }) => up + down < Infinity)
        .map(({ height, up, down }) => ({
          cost:
            up +
            down +
            price(0, height, start.x, end.x) +
            Math.abs(height - wanted) * COST.away +
            2 * COST.bend,
          points: [xy(start), [start.x, height], [end.x, height], xy(end)],
        })),
    );
    if (direct.cost < 4 * COST.bend) return direct;
    return detour({ start, end, ways, price, skip }, direct, DETOURS * effort);
  };

  /**
   * The points of the best way between two places that a line leaves vertically.
   * `wanted`: the height for the horizontal part, if possible. `stub`: how far from the end the line should bend.
   */
  const connect = (start, end, net, options) => {
    const { wanted } = options;
    let way = { cost: Infinity, points: [xy(start), [start.x, wanted], [end.x, wanted], xy(end)] };
    // Each attempt takes longer or leaves less room than the one before.
    const attempts = [[1, 'usual'], [4, 'usual'], [4, 'crowded']]; // prettier-ignore
    for (const [effort, howMuch] of attempts) {
      room = howMuch;
      way = cheapest([way, search(start, end, net, options, effort)], way);
      if (way.cost < COST.along) break;
    }
    room = 'usual';
    return way.points;
  };

  /** The straight pieces of a line, as the first arguments of costOf(). */
  const piecesOf = (points) =>
    points.slice(1).map((b, i) => {
      const a = points[i];
      const axis = Math.abs(a[1] - b[1]) < 0.5 ? 0 : 1;
      return [axis, a[1 - axis], a[axis], b[axis]];
    });
  const costOfLine = (points, net, skip) =>
    piecesOf(points).reduce((sum, piece) => sum + costOf(...piece, net, skip), 0);

  let clashes = 0;
  /** Remembers a drawn line, so that the next ones keep away from it. `skip`: cards it starts or ends at. */
  const keep = (points, net, skip) =>
    piecesOf(points).forEach(([axis, at, a, b]) => {
      const [from, to] = a < b ? [a, b] : [b, a];
      if (to - from < 0.5) return;
      if (costOf(axis, at, from, to, net, skip) >= COST.along) clashes++;
      drawn[axis].add({ at, from, to, net }, at);
    });

  /** `clashes()`: how many pieces run along others or over a card, as there was no better way. */
  return { costOf, costOfLine, connect, keep, clashes: () => clashes };
}
