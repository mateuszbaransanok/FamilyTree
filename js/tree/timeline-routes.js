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
  offHeight: 8, // from the height at which it should bend
};

const AROUND = 400; // how far beyond its two ends a line looks for a way at first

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
  const best = new Float64Array(states).fill(Infinity);
  const reached = []; // states to be cleared before the next line
  const cameFrom = new Int32Array(states);
  const isDone = new Uint8Array(states); // its cheapest way is known
  const xOf = (state) => lanes[0][(state >> 1) % width];
  const yOf = (state) => lanes[1][Math.floor((state >> 1) / width)];
  const placeOf = (state) => [xOf(state), yOf(state)];
  const stateAt = (point, axis) => {
    const [x, y] = point.map((place, i) => laneFrom(lanes[i], place));
    return 2 * (y * width + x) + axis;
  };

  /**
   * The points of the cheapest way between two points, or null when there is none within `around` to the sides.
   * `axis`: along which one it leaves both of them, 0 for horizontal and 1 for vertical.
   * `ceiling`: the height above which it should not go. `bendAt`: the height for the first and the last bend.
   * `flatAt`: the place where it has to be horizontal.
   */
  const find = (around, start, end, net, options) => {
    const { axis: outAxis, ceiling = -Infinity, bendAt = null, flatAt = null } = options;
    const [first, goal] = [stateAt(start, outAxis), stateAt(end, outAxis)];
    const [startX, endX] = [xOf(first), xOf(goal)];
    const [leftmost, rightmost] = [Math.min(startX, endX) - around, Math.max(startX, endX) + around];
    const waiting = queue();
    for (const state of reached) {
      best[state] = Infinity;
      isDone[state] = 0;
    }
    reached.length = 0;

    /** The least that is still to pay, so that the search goes towards the end. */
    const restFrom = (state) => {
      const dx = Math.abs(end[0] - xOf(state));
      const dy = Math.abs(end[1] - yOf(state));
      const isAside = (outAxis ? dx : dy) > 0.01;
      const bends = (state & 1) === outAxis ? isAside * 2 : 1;
      return dx + dy + bends * PRICE.bend;
    };
    const reach = (state, price, from) => {
      if (price >= best[state]) return;
      isDone[state] = 0;
      if (best[state] === Infinity) reached.push(state);
      best[state] = price;
      cameFrom[state] = from;
      waiting.add(state, Math.round(price + restFrom(state)));
    };

    const bendPrice = (state) => {
      const x = xOf(state);
      const isOutermost = bendAt !== null && (x === startX || x === endX);
      return PRICE.bend + (isOutermost ? Math.abs(yOf(state) - bendAt) * PRICE.offHeight : 0);
    };
    /** Of one pixel along an axis, from a state to the next place. `piece`: the cell which knows what is between them. */
    const pixelPrice = (axis, piece, state, next) => {
      const here = axis ? yOf(state) : xOf(state);
      const isRising = axis === 1 && next < here && next < ceiling;
      const isBack = (next - here) * (end[axis] - here) <= 0;
      const isInFlat = axis === 1 && flatAt !== null && Math.abs(xOf(state) - flatAt) < BELOW_CARD;
      return (
        1 +
        (isNearLine(axis, piece, net) || isInFlat ? PRICE.nearLine : 0) +
        (isNearCard(axis, piece) ? PRICE.nearCard : 0) +
        (isBack ? PRICE.back : 0) +
        (isRising ? PRICE.above : 0)
      );
    };
    const goOn = (state, sign) => {
      const cell = state >> 1;
      const axis = state & 1;
      const number = axis ? Math.floor(cell / width) : cell % width;
      const next = lanes[axis][number + sign];
      const nextCell = cell + sign * steps[axis];
      const piece = Math.min(cell, nextCell);
      if (next === undefined || isOnCard(axis, piece)) return;
      if (axis === 0 && (next < leftmost || next > rightmost)) return;
      const way = Math.abs(next - lanes[axis][number]) * pixelPrice(axis, piece, state, next);
      const crossing = isCrossing(axis, nextCell, net) ? PRICE.crossing : 0;
      reach(2 * nextCell + axis, best[state] + way + crossing, state);
    };

    reach(first, 0, -1);
    for (let state = waiting.next(); state !== undefined && state !== goal; state = waiting.next()) {
      if (isDone[state]) continue;
      isDone[state] = 1;
      reach(state ^ 1, best[state] + bendPrice(state), state);
      goOn(state, -1);
      goOn(state, 1);
    }

    if (best[goal] === Infinity) return null;
    const bends = [];
    for (let state = goal; state !== first; state = cameFrom[state])
      if (cameFrom[state] === (state ^ 1)) bends.unshift(placeOf(state));
    return [start, ...bends, end];
  };
  return (start, end, ...rest) =>
    find(AROUND, start, end, ...rest) ?? find(Infinity, start, end, ...rest) ?? [start, end];
}
