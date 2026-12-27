// Finds the way for a line: as straight as possible, never over a card, not along other lines, and rarely across them.
const CLEARANCE = 9;
const BELOW = 24; // room under a card for the lines to that person
const BELOW_LEAST = 16; // the same, when a line does not fit otherwise
const APART = 9; // between lines of different couples
const COST = { bend: 1, crossing: 2.6, along: 60, tight: 6, pixel: 0.0015, away: 0.004 };
const HEIGHTS = 70;
const DETOURS = 48;

const cheapest = (list) => list.reduce((best, x) => (x.cost < best.cost ? x : best), { cost: Infinity });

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

/** `cards`: [{ id, left, right, top, bottom }]. A `net` is all the lines of one couple, which may touch one another. */
export function router(cards) {
  const boxes = cards.map(({ id, left, right, top, bottom }) => ({
    id,
    sides: [
      [left - CLEARANCE, right + CLEARANCE],
      [top - CLEARANCE, bottom + BELOW],
    ],
    closer: [
      [left - CLEARANCE, right + CLEARANCE],
      [top - CLEARANCE, bottom + BELOW_LEAST],
    ],
    edges: [
      [left, right],
      [top, bottom],
    ],
  }));
  const boxesAcross = [strips(), strips()];
  for (const box of boxes) [0, 1].forEach((axis) => boxesAcross[axis].add(box, ...box.sides[1 - axis]));
  const drawn = [strips(), strips()]; // horizontal and vertical pieces: { at, from, to, net }

  /** Lines may touch the cards they join, but not go over them. */
  let isCrowded = false;
  const roomOf = ({ id, sides, closer, edges }, skip) => {
    if (skip.includes(id)) return edges;
    return isCrowded ? closer : sides;
  };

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

  const search = (start, end, net, { wanted, skip, stub = 0 }, effort) => {
    if (Math.abs(start.x - end.x) < 0.5) {
      const cost = costOf(1, start.x, start.y, end.y, net, skip);
      if (cost < COST.along) return { cost, points: [[start.x, start.y], [start.x, end.y]] }; // prettier-ignore
    }
    const heights = Array.from(
      { length: HEIGHTS * effort },
      (_, i) => wanted + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * APART,
    );
    const leave = ({ x, y }) =>
      heights
        .map((height) => ({ height, cost: costOf(1, x, y, height, net, skip) }))
        .filter(({ cost }) => cost < Infinity);
    // The bend next to a card keeps its distance, unless there is no other way.
    const tightness = (height) => Math.max(0, 1 - Math.abs(height - end.y) / (stub || 1));
    const up = leave(start);
    const down = leave(end).map(({ height, cost }) => {
      const tight = stub && tightness(height);
      return { height, cost: cost + (tight && COST.bend + tight * COST.tight) };
    });
    const arrival = new Map(down.map(({ height, cost }) => [height, cost]));
    const simple = cheapest(
      up
        .filter(({ height }) => arrival.has(height))
        .map(({ height, cost }) => ({
          cost:
            cost +
            arrival.get(height) +
            costOf(0, height, start.x, end.x, net, skip) +
            Math.abs(height - wanted) * COST.away +
            2 * COST.bend,
          points: [[start.x, start.y], [start.x, height], [end.x, height], [end.x, end.y]], // prettier-ignore
        })),
    );
    if (simple.cost < 4 * COST.bend) return simple;

    const beside = boxes.flatMap(({ sides: [[left, right]] }) =>
      [1, 10, 19, 28].flatMap((step) => [left - step, right + step]),
    );
    const reachOf = (ways, x) =>
      ways
        .map((way) => ({ ...way, reach: clearAround(way.height, x, skip) }))
        .sort((p, q) => p.cost - q.cost);
    const [ups, downs] = [reachOf(up, start.x), reachOf(down, end.x)];
    let found = simple;
    const best = (ways, x, to) => {
      const good = [];
      for (const { height, cost, reach } of ways) {
        if (to < reach[0] || to > reach[1] || cost + 4 * COST.bend >= found.cost) continue;
        good.push({ height, cost: cost + costOf(0, height, x, to, net, skip) });
      }
      return good.sort((p, q) => p.cost - q.cost).slice(0, 3);
    };
    for (const x of nearest(beside, start.x, end.x, DETOURS * effort)) {
      const arrivals = best(downs, end.x, x);
      if (!arrivals.length) continue;
      for (const a of best(ups, start.x, x))
        for (const b of arrivals) {
          const sofar = a.cost + b.cost + 4 * COST.bend;
          if (sofar >= found.cost) continue;
          const cost = sofar + costOf(1, x, a.height, b.height, net, skip);
          if (cost < found.cost)
            found = { cost, points: [[start.x, start.y], [start.x, a.height], [x, a.height], [x, b.height], [end.x, b.height], [end.x, end.y]] }; // prettier-ignore
        }
    }
    return found;
  };

  /**
   * The best way between two points that a line leaves vertically, as { cost, points }.
   * `wanted`: the height for the horizontal part, if possible. `stub`: how far from the end the line should bend.
   */
  const connect = (start, end, net, options) => {
    let way = search(start, end, net, options, 1);
    if (way.cost >= COST.along) way = cheapest([way, search(start, end, net, options, 4)]);
    if (way.cost < COST.along) return way;
    isCrowded = true;
    way = cheapest([way, search(start, end, net, options, 4)]);
    isCrowded = false;
    return way;
  };

  let clashes = 0;
  /** Remembers a drawn line, so that the next ones keep away from it. `skip`: cards it starts or ends at. */
  const keep = (points, net, skip) =>
    points.slice(1).forEach((b, i) => {
      const a = points[i];
      const axis = Math.abs(a[1] - b[1]) < 0.5 ? 0 : 1;
      const [from, to] = [a[axis], b[axis]].sort((p, q) => p - q);
      if (to - from < 0.5) return;
      if (costOf(axis, a[1 - axis], from, to, net, skip) >= COST.along) clashes++;
      drawn[axis].add({ at: a[1 - axis], from, to, net }, a[1 - axis]);
    });

  /** `clashes()`: how many pieces run along others or over a card, as there was no better way. */
  return { costOf, connect, keep, clashes: () => clashes };
}

/** An SVG path through the points, with rounded corners. */
export function roundedPath(points, radius = 22) {
  const isSame = (a, b) => Math.abs(a[0] - b[0]) < 0.5 && Math.abs(a[1] - b[1]) < 0.5;
  const isStraight = (a, b, c) =>
    [0, 1].some((axis) => Math.abs(a[axis] - b[axis]) < 0.5 && Math.abs(b[axis] - c[axis]) < 0.5);
  const way = [];
  for (const point of points) {
    if (way.length && isSame(way.at(-1), point)) continue;
    if (way.length > 1 && isStraight(way.at(-2), way.at(-1), point)) way.pop();
    way.push(point);
  }
  const lengthOf = (i) => Math.hypot(way[i + 1][0] - way[i][0], way[i + 1][1] - way[i][1]);
  // Two corners share the piece between them, the first and the last piece have only one.
  const spareOf = (i) => (i === 0 || i === way.length - 2 ? lengthOf(i) : lengthOf(i) / 2);
  const towards = (a, b, share) => `${a[0] + (b[0] - a[0]) * share} ${a[1] + (b[1] - a[1]) * share}`;
  const corners = way.slice(1, -1).map((point, i) => {
    const size = Math.min(radius, spareOf(i), spareOf(i + 1));
    return `L${towards(point, way[i], size / lengthOf(i))}Q${point.join(' ')} ${towards(point, way[i + 2], size / lengthOf(i + 1))}`;
  });
  return `M${way[0].join(' ')}${corners.join('')}L${way.at(-1).join(' ')}`;
}
