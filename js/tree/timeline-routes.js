// Finds the way for a line: the cheapest one on the net of lanes. It never goes over a card. All the other rules are
// the prices below, in pixels of extra way.
import { BELOW_CARD, laneFrom } from './timeline-lanes.js';

const PRICE = {
  bend: 900,
  crossing: 2200, // of another line
  // For each pixel:
  nearLine: 40, // along another line
  nearCard: 16, // along a card
  back: 8, // away from the other end
  above: 60, // up, above the children it leads to
  offHeight: 5, // from the height at which it should bend
};

/** Things to visit from the cheapest one. Prices are whole numbers, and a new one is never lower than the last visited. */
function queue() {
  const waiting = [];
  let price = 0;
  return {
    add: (item, itsPrice) => (waiting[Math.max(price, itsPrice)] ??= []).push(item),
    next() {
      while (price < waiting.length && !waiting[price]?.length) price++;
      return waiting[price]?.pop();
    },
  };
}

/** `net`: from laneNet(). */
export function router({ lanes, steps, isOnCard, isNearCard, isNearLine, isCrossing }) {
  const width = lanes[0].length;
  // A state is a cell with the axis of the line in it.
  const states = 2 * width * lanes[1].length;
  const best = new Float64Array(states);
  const cameFrom = new Int32Array(states);
  const placeOf = (state) => [lanes[0][(state >> 1) % width], lanes[1][Math.floor((state >> 1) / width)]];
  const stateAt = (point, axis) => {
    const [x, y] = point.map((place, i) => laneFrom(lanes[i], place));
    return 2 * (y * width + x) + axis;
  };

  /**
   * The points of the cheapest way between two points.
   * `axis`: along which one it leaves both of them, 0 for horizontal and 1 for vertical.
   * `ceiling`: the height above which it should not go. `bendAt`: the height for the first and the last bend.
   * `flatAt`: the place where it has to be horizontal.
   */
  return (start, end, net, { axis: outAxis, ceiling = -Infinity, bendAt = null, flatAt = null }) => {
    const [first, goal] = [stateAt(start, outAxis), stateAt(end, outAxis)];
    const [startX, endX] = [first, goal].map((state) => placeOf(state)[0]);
    const waiting = queue();
    best.fill(Infinity);

    /** The least that is still to pay, so that the search goes towards the end. */
    const restFrom = (state) => {
      const [dx, dy] = placeOf(state).map((place, i) => Math.abs(end[i] - place));
      const isAside = (outAxis ? dx : dy) > 0.01;
      const bends = (state & 1) === outAxis ? isAside * 2 : 1;
      return dx + dy + bends * PRICE.bend;
    };
    const reach = (state, price, from) => {
      if (price >= best[state]) return;
      best[state] = price;
      cameFrom[state] = from;
      waiting.add(state, Math.round(price + restFrom(state)));
    };

    const bendPrice = ([x, y]) => {
      const isOutermost = bendAt !== null && (x === startX || x === endX);
      return PRICE.bend + (isOutermost ? Math.abs(y - bendAt) * PRICE.offHeight : 0);
    };
    /** Of one pixel along an axis, from a place to the next one. `piece`: the cell which knows what is between them. */
    const pixelPrice = (axis, piece, place, next) => {
      const isRising = axis === 1 && next < place[1] && next < ceiling;
      const isBack = (next - place[axis]) * (end[axis] - place[axis]) <= 0;
      const isInFlat = axis === 1 && flatAt !== null && Math.abs(place[0] - flatAt) < BELOW_CARD;
      return (
        1 +
        (isNearLine(axis, piece, net) || isInFlat ? PRICE.nearLine : 0) +
        (isNearCard(axis, piece) ? PRICE.nearCard : 0) +
        (isBack ? PRICE.back : 0) +
        (isRising ? PRICE.above : 0)
      );
    };
    const goOn = (state, sign) => {
      const [cell, axis, place] = [state >> 1, state & 1, placeOf(state)];
      const number = axis ? Math.floor(cell / width) : cell % width;
      const next = lanes[axis][number + sign];
      const nextCell = cell + sign * steps[axis];
      const piece = Math.min(cell, nextCell);
      if (next === undefined || isOnCard(axis, piece)) return;
      const way = Math.abs(next - place[axis]) * pixelPrice(axis, piece, place, next);
      const crossing = isCrossing(axis, nextCell, net) ? PRICE.crossing : 0;
      reach(2 * nextCell + axis, best[state] + way + crossing, state);
    };

    reach(first, 0, -1);
    for (let state = waiting.next(); state !== undefined && state !== goal; state = waiting.next()) {
      reach(state ^ 1, best[state] + bendPrice(placeOf(state)), state);
      goOn(state, -1);
      goOn(state, 1);
    }

    if (best[goal] === Infinity) return [start, end];
    const bends = [];
    for (let state = goal; state !== first; state = cameFrom[state])
      if (cameFrom[state] === (state ^ 1)) bends.unshift(placeOf(state));
    return [start, ...bends, end];
  };
}
